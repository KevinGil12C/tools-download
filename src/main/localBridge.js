'use strict';

const http = require('http');
const crypto = require('crypto');

const HOST = '127.0.0.1';
const DEFAULT_PORT = 48921;
const MAX_BODY_BYTES = 64 * 1024;
const MAX_CONCURRENT = 1;
const MAX_LOG_LINES = 50;
const MAX_JOBS = 200;
const JOB_TTL_MS = 24 * 60 * 60 * 1000;
const ALLOWED_ORIGIN_PREFIXES = ['chrome-extension://', 'moz-extension://'];

function isAllowedOrigin(origin) {
  if (!origin) {
    return true;
  }
  if (origin === 'null') {
    return true;
  }
  return ALLOWED_ORIGIN_PREFIXES.some((prefix) => origin.startsWith(prefix));
}

function setCors(_req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, X-Bridge-Token'
  );
  res.setHeader('Access-Control-Max-Age', '600');
}

function sendJson(res, status, payload) {
  const body = payload === null ? '' : JSON.stringify(payload);
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Content-Length', String(Buffer.byteLength(body)));
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    let tooLarge = false;
    req.on('data', (chunk) => {
      if (tooLarge) {
        return;
      }
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        tooLarge = true;
        reject(new Error('Cuerpo de solicitud demasiado grande.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!tooLarge) {
        resolve(Buffer.concat(chunks).toString('utf8'));
      }
    });
    req.on('error', reject);
  });
}

function nowIso() {
  return new Date().toISOString();
}

function createLocalBridge(options = {}) {
  const port = Number(options.port) || DEFAULT_PORT;
  const appInfo = options.appInfo || {};
  const getSettings =
    typeof options.getSettings === 'function' ? options.getSettings : () => ({});
  const createDownload = options.createDownload;
  const token = typeof options.token === 'string' ? options.token.trim() : '';
  const onJobEvent =
    typeof options.onJobEvent === 'function' ? options.onJobEvent : null;

  function emitJob(event, job) {
    if (!onJobEvent) {
      return;
    }
    try {
      onJobEvent({ event, job: publicJob(job) });
    } catch (_error) {
      // ignore listener errors
    }
  }

  if (typeof createDownload !== 'function') {
    throw new Error('createDownload es obligatorio para el puente local.');
  }

  const jobs = new Map();
  const queue = [];
  let server = null;
  let started = false;
  let activeCount = 0;
  let startInfo = {
    ok: false,
    running: false,
    host: HOST,
    port,
    error: null
  };

  function tokenMatches(req) {
    if (!token) {
      return true;
    }
    const provided = req.headers['x-bridge-token'];
    if (typeof provided !== 'string') {
      return false;
    }
    const expectedBuffer = Buffer.from(token, 'utf8');
    const providedBuffer = Buffer.from(provided, 'utf8');
    return (
      expectedBuffer.length === providedBuffer.length &&
      crypto.timingSafeEqual(expectedBuffer, providedBuffer)
    );
  }

  function pruneJobs() {
    const now = Date.now();
    for (const [id, job] of jobs) {
      if (!job.completedAt) {
        continue;
      }
      const settled = ['completed', 'error', 'cancelled'].includes(job.status);
      if (settled && now - Date.parse(job.completedAt) > JOB_TTL_MS) {
        jobs.delete(id);
      }
    }
    if (jobs.size <= MAX_JOBS) {
      return;
    }
    const settledJobs = [...jobs.values()]
      .filter((job) =>
        ['completed', 'error', 'cancelled'].includes(job.status)
      )
      .sort((a, b) => String(a.completedAt).localeCompare(String(b.completedAt)));
    while (jobs.size > MAX_JOBS && settledJobs.length > 0) {
      const oldest = settledJobs.shift();
      jobs.delete(oldest.id);
    }
  }

  function getInfo() {
    return {
      ...startInfo,
      active: activeCount,
      queued: queue.length,
      jobs: jobs.size,
      authRequired: Boolean(token)
    };
  }

  function publicJob(job) {
    const safeOptions = { ...job.options };
    delete safeOptions.outputDir;
    return {
      id: job.id,
      status: job.status,
      url: job.options.url,
      options: safeOptions,
      progress: { ...job.progress },
      files: [...job.files],
      log: [...job.log],
      error: job.error,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
      completedAt: job.completedAt
    };
  }

  function touch(job) {
    job.updatedAt = nowIso();
  }

  function setStatus(job, status) {
    job.status = status;
    touch(job);
  }

  function wireJob(job) {
    job.download.on('progress', (progress) => {
      job.progress = {
        percent: progress.percent,
        size: progress.size,
        speed: progress.speed,
        eta: progress.eta
      };
      touch(job);
      emitJob('progress', job);
    });

    job.download.on('log', (entry) => {
      job.log.push(entry.message);
      if (job.log.length > MAX_LOG_LINES) {
        job.log.shift();
      }
      touch(job);
    });

    job.download.on('done', (result) => {
      job.files = Array.isArray(result.files) ? [...result.files] : [];
      job.progress.percent = 100;
      job.completedAt = nowIso();
      setStatus(job, 'completed');
      emitJob('done', job);
    });

    job.download.on('error', (error) => {
      job.error = error.message;
      job.completedAt = nowIso();
      setStatus(job, /cancel/i.test(error.message) ? 'cancelled' : 'error');
      emitJob('error', job);
    });
  }

  function pump() {
    while (activeCount < MAX_CONCURRENT && queue.length > 0) {
      const id = queue.shift();
      const job = jobs.get(id);
      if (!job || job.status !== 'queued') {
        continue;
      }

      activeCount += 1;
      setStatus(job, 'downloading');
      Promise.resolve(job.download.start())
        .then((result) => {
          job.files = Array.isArray(result.files) ? [...result.files] : [];
          job.progress.percent = 100;
          job.completedAt = nowIso();
          setStatus(job, 'completed');
        })
        .catch((error) => {
          if (job.status === 'cancelled') {
            return;
          }
          job.error = error.message;
          job.completedAt = nowIso();
          setStatus(job, 'error');
        })
        .finally(() => {
          activeCount -= 1;
          pump();
        });
    }
  }

  function enqueue(input) {
    pruneJobs();
    const settings = getSettings() || {};
    const download = createDownload({ ...settings, ...(input || {}) });
    const id = crypto.randomUUID();
    const job = {
      id,
      status: 'queued',
      options: { ...download.options },
      progress: { percent: 0, size: '', speed: '', eta: '' },
      files: [],
      log: [],
      error: null,
      createdAt: nowIso(),
      updatedAt: nowIso(),
      completedAt: null,
      download
    };

    jobs.set(id, job);
    wireJob(job);
    queue.push(id);
    emitJob('queued', job);
    pump();
    return id;
  }

  function cancelJob(id) {
    const job = jobs.get(id);
    if (!job || job.status === 'completed' || job.status === 'error') {
      return false;
    }

    const queuedIndex = queue.indexOf(id);
    if (queuedIndex !== -1) {
      queue.splice(queuedIndex, 1);
      job.completedAt = nowIso();
      setStatus(job, 'cancelled');
      if (job.download && typeof job.download.fail === 'function') {
        job.download.fail(new Error('Descarga cancelada por el usuario.'));
      }
      return true;
    }

    if (job.download && !job.download.isSettled) {
      return job.download.abort();
    }
    return false;
  }

  async function handleRequest(req, res) {
    setCors(req, res);

    let url;
    try {
      url = new URL(req.url, `http://${HOST}:${port}`);
    } catch (_error) {
      sendJson(res, 400, { ok: false, error: 'URL invalida.' });
      return;
    }

    const origin = req.headers.origin;
    if (origin && !isAllowedOrigin(origin)) {
      sendJson(res, 403, { ok: false, error: 'Origen no permitido.' });
      return;
    }

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    const segments = url.pathname.split('/').filter(Boolean);

    if (req.method === 'GET' && url.pathname === '/health') {
      sendJson(res, 200, {
        ok: true,
        running: true,
        name: appInfo.name || 'Tools Download',
        version: appInfo.version || '0.0.0',
        bridge: { host: HOST, port },
        authRequired: Boolean(token)
      });
      return;
    }

    if (!tokenMatches(req)) {
      sendJson(res, 401, {
        ok: false,
        error: 'Token del puente invalido o ausente.'
      });
      return;
    }

    if (req.method === 'GET' && url.pathname === '/downloads') {
      sendJson(res, 200, {
        ok: true,
        downloads: [...jobs.values()].map(publicJob)
      });
      return;
    }

    if (req.method === 'POST' && url.pathname === '/download') {
      try {
        const raw = await readBody(req);
        const payload = raw ? JSON.parse(raw) : {};
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
          throw new Error('El cuerpo debe ser un objeto JSON.');
        }
        const id = enqueue(payload);
        sendJson(res, 202, {
          ok: true,
          id,
          status: 'queued',
          statusUrl: `/status/${id}`
        });
      } catch (error) {
        sendJson(res, 400, { ok: false, error: error.message });
      }
      return;
    }

    if (req.method === 'GET' && segments[0] === 'status' && segments[1]) {
      const job = jobs.get(segments[1]);
      if (!job) {
        sendJson(res, 404, { ok: false, error: 'Descarga no encontrada.' });
        return;
      }
      sendJson(res, 200, { ok: true, download: publicJob(job) });
      return;
    }

    if (
      req.method === 'POST' &&
      ((segments[0] === 'cancel' && segments[1]) ||
        (segments[0] === 'download' && segments[1] && segments[2] === 'cancel'))
    ) {
      const id = segments[1];
      sendJson(res, 200, { ok: cancelJob(id), id });
      return;
    }

    sendJson(res, 404, { ok: false, error: 'Ruta no encontrada.' });
  }

  function start() {
    return new Promise((resolve) => {
      if (server && started) {
        resolve(getInfo());
        return;
      }

      server = http.createServer((req, res) => {
        handleRequest(req, res).catch((error) => {
          if (!res.headersSent) {
            sendJson(res, 500, { ok: false, error: error.message });
          }
        });
      });

      let settled = false;
      server.once('error', (error) => {
        started = false;
        startInfo = {
          ok: false,
          running: false,
          host: HOST,
          port,
          error: error.message
        };
        if (!settled) {
          settled = true;
          resolve(startInfo);
        }
      });

      server.listen(port, HOST, () => {
        started = true;
        startInfo = {
          ok: true,
          running: true,
          host: HOST,
          port,
          error: null
        };
        if (!settled) {
          settled = true;
          resolve(startInfo);
        }
      });
    });
  }

  function stop() {
    return new Promise((resolve) => {
      for (const job of jobs.values()) {
        if (job.download && !job.download.isSettled) {
          if (job.status === 'queued' && typeof job.download.fail === 'function') {
            setStatus(job, 'cancelled');
            job.download.fail(new Error('Descarga cancelada por el usuario.'));
          } else {
            job.download.abort();
          }
        } else if (job.status === 'queued') {
          setStatus(job, 'cancelled');
        }
      }
      queue.length = 0;
      activeCount = 0;

      if (!server) {
        started = false;
        resolve();
        return;
      }

      try {
        if (typeof server.closeAllConnections === 'function') {
          server.closeAllConnections();
        }
        server.close(() => {
          started = false;
          resolve();
        });
      } catch (_error) {
        started = false;
        resolve();
      }
    });
  }

  return {
    HOST,
    cancelJob,
    enqueue,
    getInfo,
    port,
    start,
    stop
  };
}

module.exports = {
  DEFAULT_PORT,
  HOST,
  MAX_BODY_BYTES,
  MAX_CONCURRENT,
  createLocalBridge
};
