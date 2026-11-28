'use strict';

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const { resolveBinaries } = require('./downloader');

const OPERATIONS = ['repair', 'trim', 'resize', 'extract-mp3', 'compress'];
const RESIZE_HEIGHTS = ['1080', '720', '480'];

function killProcessTree(child) {
  if (!child || !child.pid || child.exitCode !== null) {
    return;
  }
  if (process.platform === 'win32') {
    const killer = spawn(
      'taskkill',
      ['/PID', String(child.pid), '/T', '/F'],
      { windowsHide: true, stdio: 'ignore' }
    );
    killer.on('error', () => child.kill());
    return;
  }
  child.kill('SIGTERM');
}

function parseTimestampToSeconds(value) {
  if (value === undefined || value === null || value === '') {
    return null;
  }
  const text = String(value).trim();
  if (/^\d+(?:\.\d+)?$/.test(text)) {
    return Number(text);
  }
  const parts = text.split(':');
  if (parts.length < 2 || parts.length > 3) {
    return null;
  }
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) {
    return null;
  }
  if (nums.length === 2) {
    return nums[0] * 60 + nums[1];
  }
  return nums[0] * 3600 + nums[1] * 60 + nums[2];
}

function sanitizeTimeString(value, label) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return '';
  }
  const text = String(value).trim();
  if (!/^(?:\d+(?:\.\d+)?|\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?)$/.test(text)) {
    throw new Error(
      `Tiempo invalido para ${label}: ${value}. Usa segundos o formato HH:MM:SS.`
    );
  }
  return text;
}

function defaultOutputPath(inputPath, operation, resolution) {
  const dir = path.dirname(inputPath);
  const base = path.basename(inputPath, path.extname(inputPath));
  if (operation === 'repair') {
    return path.join(dir, `${base}_reparado.mp4`);
  }
  if (operation === 'trim') {
    return path.join(dir, `${base}_recorte.mp4`);
  }
  if (operation === 'resize') {
    return path.join(dir, `${base}_${resolution || '720'}p.mp4`);
  }
  if (operation === 'extract-mp3') {
    return path.join(dir, `${base}_320k.mp3`);
  }
  return path.join(dir, `${base}_comprimido.mp4`);
}

function normalizeProcessOptions(options = {}) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new Error('Las opciones de procesamiento deben ser un objeto.');
  }

  const inputPath =
    typeof options.inputPath === 'string' ? options.inputPath.trim() : '';
  if (!inputPath) {
    throw new Error('Debes seleccionar un archivo de entrada.');
  }
  const resolvedInput = path.resolve(inputPath);
  if (!fs.existsSync(resolvedInput) || !fs.statSync(resolvedInput).isFile()) {
    throw new Error(`El archivo de entrada no existe: ${resolvedInput}`);
  }

  const operation = String(options.operation || 'repair')
    .trim()
    .toLowerCase();
  if (!OPERATIONS.includes(operation)) {
    throw new Error(
      `Operacion invalida: ${operation}. Usa: ${OPERATIONS.join(', ')}.`
    );
  }

  const resolution = String(options.resolution || '720').trim();
  if (operation === 'resize' && !RESIZE_HEIGHTS.includes(resolution)) {
    throw new Error(
      `Resolucion invalida: ${resolution}. Usa: ${RESIZE_HEIGHTS.join(', ')}.`
    );
  }

  const startTime = sanitizeTimeString(options.startTime, 'inicio');
  const endTime = sanitizeTimeString(options.endTime, 'fin');
  if (operation === 'trim') {
    if (!startTime && !endTime) {
      throw new Error('Indica al menos un tiempo de inicio o fin para recortar.');
    }
    const startSec = parseTimestampToSeconds(startTime);
    const endSec = parseTimestampToSeconds(endTime);
    if (startSec !== null && endSec !== null && endSec <= startSec) {
      throw new Error('El tiempo de fin debe ser mayor al tiempo de inicio.');
    }
  }

  let outputPath =
    typeof options.outputPath === 'string' ? options.outputPath.trim() : '';
  if (!outputPath) {
    const outDir =
      typeof options.outputDir === 'string' && options.outputDir.trim()
        ? path.resolve(options.outputDir.trim())
        : path.dirname(resolvedInput);
    const fallback = defaultOutputPath(resolvedInput, operation, resolution);
    outputPath = path.join(outDir, path.basename(fallback));
  } else {
    outputPath = path.resolve(outputPath);
  }

  if (outputPath.toLowerCase() === resolvedInput.toLowerCase()) {
    const parsed = path.parse(outputPath);
    outputPath = path.join(parsed.dir, `${parsed.name}_procesado${parsed.ext}`);
  }

  return {
    inputPath: resolvedInput,
    outputPath,
    operation,
    resolution,
    startTime,
    endTime,
    verboseLogs: Boolean(options.verboseLogs)
  };
}

function buildFfmpegArgs(options) {
  const args = ['-y', '-hide_banner'];

  if (options.operation === 'trim' && options.startTime) {
    args.push('-ss', options.startTime);
  }

  args.push('-i', options.inputPath);

  if (options.operation === 'trim' && options.endTime) {
    if (options.startTime) {
      const startSec = parseTimestampToSeconds(options.startTime) || 0;
      const endSec = parseTimestampToSeconds(options.endTime);
      if (endSec !== null && endSec > startSec) {
        args.push('-t', String(endSec - startSec));
      }
    } else {
      args.push('-to', options.endTime);
    }
  }

  if (options.operation === 'repair' || options.operation === 'trim') {
    args.push(
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '20',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-movflags',
      '+faststart'
    );
  } else if (options.operation === 'resize') {
    args.push(
      '-vf',
      `scale=-2:${options.resolution}`,
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '21',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-movflags',
      '+faststart'
    );
  } else if (options.operation === 'extract-mp3') {
    args.push('-vn', '-c:a', 'libmp3lame', '-b:a', '320k');
  } else if (options.operation === 'compress') {
    args.push(
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '24',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-movflags',
      '+faststart'
    );
  }

  args.push(options.outputPath);
  return args;
}

function probeMedia(inputPath) {
  return new Promise((resolve, reject) => {
    const resolved = path.resolve(String(inputPath || '').trim());
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
      reject(new Error(`El archivo no existe: ${resolved}`));
      return;
    }

    let binaries;
    try {
      binaries = resolveBinaries();
    } catch (error) {
      reject(error);
      return;
    }

    const args = [
      '-v',
      'error',
      '-print_format',
      'json',
      '-show_format',
      '-show_streams',
      resolved
    ];

    const child = spawn(binaries.ffprobe, args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: false
    });

    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (error) => {
      reject(new Error(`No se pudo ejecutar ffprobe: ${error.message}`));
    });
    child.on('close', (code) => {
      if (code !== 0) {
        reject(
          new Error(stderr.trim() || `ffprobe termino con codigo ${code}.`)
        );
        return;
      }
      try {
        const parsed = JSON.parse(stdout);
        const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
        const video = streams.find((s) => s.codec_type === 'video');
        const audio = streams.find((s) => s.codec_type === 'audio');
        const format = parsed.format || {};
        resolve({
          path: resolved,
          duration: Number(format.duration) || 0,
          size: Number(format.size) || 0,
          formatName: format.format_name || '',
          videoCodec: video ? video.codec_name || '' : '',
          audioCodec: audio ? audio.codec_name || '' : '',
          width: video ? Number(video.width) || 0 : 0,
          height: video ? Number(video.height) || 0 : 0
        });
      } catch (_error) {
        reject(new Error('No se pudo analizar la salida de ffprobe.'));
      }
    });
  });
}

function parseFfmpegProgress(line, totalSeconds) {
  const timeMatch = line.match(/time=(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/);
  if (!timeMatch) {
    return null;
  }
  const currentSeconds =
    Number(timeMatch[1]) * 3600 +
    Number(timeMatch[2]) * 60 +
    Number(timeMatch[3]);
  const speedMatch = line.match(/speed=\s*([^\s]+)/);
  const percent =
    totalSeconds > 0
      ? Math.max(0, Math.min(99.9, (currentSeconds / totalSeconds) * 100))
      : 0;

  return {
    percent,
    currentSeconds,
    totalSeconds,
    speed: speedMatch ? speedMatch[1] : ''
  };
}

class MediaProcessor extends EventEmitter {
  constructor(options) {
    super();
    this.on('error', () => {});
    this.options = normalizeProcessOptions(options);
    this.cancelled = false;
    this.settled = false;
    this.child = null;
    this.buffer = '';
    this.command = '';
    this.totalSeconds = 0;
    this.resolvePromise = null;
    this.rejectPromise = null;
    this.promise = new Promise((resolve, reject) => {
      this.resolvePromise = resolve;
      this.rejectPromise = reject;
    });
  }

  get isSettled() {
    return this.settled;
  }

  fail(error) {
    if (this.settled) {
      return;
    }
    this.settled = true;
    this.emit('error', error);
    this.rejectPromise(error);
  }

  succeed(outputFile) {
    if (this.settled) {
      return;
    }
    this.settled = true;
    const result = {
      outputFile,
      operation: this.options.operation,
      duration: this.totalSeconds
    };
    this.emit('progress', {
      percent: 100,
      currentSeconds: this.totalSeconds,
      totalSeconds: this.totalSeconds,
      speed: ''
    });
    this.emit('done', result);
    this.resolvePromise(result);
  }

  handleLine(line) {
    const text = line.trim();
    if (!text) {
      return;
    }
    if (this.totalSeconds <= 0) {
      const durMatch = text.match(/Duration:\s*(\d{2}):(\d{2}):(\d{2}(?:\.\d+)?)/);
      if (durMatch) {
        this.totalSeconds =
          Number(durMatch[1]) * 3600 +
          Number(durMatch[2]) * 60 +
          Number(durMatch[3]);
      }
    }
    const progress = parseFfmpegProgress(text, this.totalSeconds);
    if (progress) {
      this.emit('progress', progress);
      return;
    }
    const level = /^error/i.test(text) ? 'error' : 'info';
    this.emit('log', { level, message: text });
  }

  consume(chunk) {
    this.buffer += chunk.toString('utf8');
    const lines = this.buffer.split(/[\r\n]+/);
    this.buffer = lines.pop() || '';
    for (const line of lines) {
      this.handleLine(line);
    }
  }

  abort() {
    if (this.settled) {
      return false;
    }
    this.cancelled = true;
    killProcessTree(this.child);
    this.fail(new Error('Procesamiento cancelado por el usuario.'));
    return true;
  }

  async start() {
    if (this.started) {
      return this.promise;
    }
    this.started = true;

    try {
      await fs.promises.mkdir(path.dirname(this.options.outputPath), {
        recursive: true
      });
      const binaries = resolveBinaries();
      const info = await probeMedia(this.options.inputPath).catch(() => ({
        duration: 0
      }));
      this.totalSeconds = info.duration || 0;

      if (this.options.operation === 'trim') {
        const startSec = parseTimestampToSeconds(this.options.startTime) || 0;
        const endSec = parseTimestampToSeconds(this.options.endTime);
        if (endSec !== null && endSec > startSec) {
          this.totalSeconds = endSec - startSec;
        } else if (this.totalSeconds > startSec) {
          this.totalSeconds = this.totalSeconds - startSec;
        }
      }

      const args = buildFfmpegArgs(this.options);
      this.command = [binaries.ffmpeg, ...args]
        .map((part) => (/\s/.test(part) ? `"${part}"` : part))
        .join(' ');
      this.emit('command', { command: this.command, args });
      if (this.options.verboseLogs) {
        this.emit('log', { level: 'info', message: `CMD: ${this.command}` });
      }

      this.child = spawn(binaries.ffmpeg, args, {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        shell: false
      });

      this.child.stdout.on('data', (chunk) => this.consume(chunk));
      this.child.stderr.on('data', (chunk) => this.consume(chunk));
      this.child.on('error', (error) => {
        this.fail(new Error(`No se pudo ejecutar ffmpeg: ${error.message}`));
      });
      this.child.on('close', (code, signal) => {
        if (this.buffer.trim()) {
          this.handleLine(this.buffer);
          this.buffer = '';
        }
        if (this.settled) {
          return;
        }
        if (this.cancelled || signal) {
          this.fail(new Error('Procesamiento cancelado por el usuario.'));
          return;
        }
        if (code !== 0) {
          this.fail(new Error(`ffmpeg termino con codigo ${code}.`));
          return;
        }
        this.succeed(this.options.outputPath);
      });
    } catch (error) {
      this.fail(error);
    }

    return this.promise;
  }
}

function createProcessJob(options) {
  return new MediaProcessor(options);
}

module.exports = {
  OPERATIONS,
  RESIZE_HEIGHTS,
  MediaProcessor,
  buildFfmpegArgs,
  createProcessJob,
  defaultOutputPath,
  normalizeProcessOptions,
  parseFfmpegProgress,
  parseTimestampToSeconds,
  probeMedia
};
