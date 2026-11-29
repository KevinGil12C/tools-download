'use strict';

const fs = require('fs');
const path = require('path');
const https = require('https');
const { execFileSync } = require('child_process');
const {
  app,
  BrowserWindow,
  Menu,
  Notification,
  clipboard,
  dialog,
  ipcMain,
  shell
} = require('electron');
const {
  APP_NAME,
  APP_VERSION,
  APP_ID,
  APP_AUTHOR,
  APP_WEB,
  APP_REPO,
  APP_UPDATE_MANIFEST_URL,
  APP_SUPPORT_EMAIL,
  APP_LICENSE
} = require('./constants');
const {
  hasCliArgs,
  parseArgs,
  formatHelp,
  formatVersion,
  CliError
} = require('./cli');
const { createCliOutput } = require('./cliConsole');
const {
  createStore,
  getSettings,
  updateSettings,
  buildDefaults,
  getBridgeToken,
  getLibrary,
  saveLibrary,
  addLibraryItem,
  removeLibraryItem,
  getQueue,
  saveQueue,
  getChannels,
  saveChannels,
  getSeenVideos,
  addSeenVideos,
  setLastUpdateCheck
} = require('./store');
const {
  createDownload,
  downloadSubtitles,
  extractMetadata,
  fetchPlaylistOrChannel,
  formatMetadataExport,
  getAvailableQualities,
  getDependencyVersions,
  searchMedia,
  updateYtDlp
} = require('./downloader');
const { createProcessJob, probeMedia } = require('./processor');
const { createLocalBridge } = require('./localBridge');

const rawArgs = process.argv.slice(process.defaultApp ? 2 : 1);
const cliMode = hasCliArgs(rawArgs);
const cliOutput = cliMode ? createCliOutput() : null;
const hasSingleInstanceLock = cliMode ? true : app.requestSingleInstanceLock();

if (!cliMode && !hasSingleInstanceLock) {
  app.quit();
}

let mainWindow = null;
let splashWindow = null;
const activeDownloads = new Map();
let activeProcess = null;
let cliDownload = null;
let localBridge = null;
let channelMonitorTimer = null;
let channelMonitorStartTimer = null;
let channelMonitorRunning = false;
let updateCheckTimer = null;

function applyDownloadDefaults(options = {}) {
  const merged = { ...options };
  const settings = getSettings();
  if (merged.resumeDownloads === undefined) {
    merged.resumeDownloads = settings.resumeDownloads !== false;
  }
  if (merged.downloadArchive == null && settings.skipDownloaded !== false) {
    merged.downloadArchive = path.join(app.getPath('userData'), 'download-archive.txt');
  }
  if (merged.cookiesFile === undefined) {
    merged.cookiesFile = settings.cookiesFile || '';
  }
  if (merged.cookiesFromBrowser === undefined) {
    merged.cookiesFromBrowser = settings.cookiesFromBrowser || 'none';
  }
  if (merged.browserProfile === undefined) {
    merged.browserProfile = settings.browserProfile || '';
  }
  return merged;
}

app.setAppUserModelId(APP_ID);

if (cliMode) {
  process.on('SIGINT', () => {
    if (cliDownload) {
      cliDownload.abort();
    }
  });
}

function writeCli(stdout, stderr, code) {
  cliOutput.write(stdout, 'stdout');
  cliOutput.write(stderr, 'stderr');
  cliOutput.end().then(() => app.exit(code));
}

function sendToRenderer(sender, channel, payload) {
  if (sender && !sender.isDestroyed()) {
    sender.send(channel, payload);
  }
}

function notifyUser(title, body) {
  try {
    if (!getSettings().notifications || !Notification.isSupported()) {
      return false;
    }
    const notification = new Notification({ title, body });
    notification.show();
    return true;
  } catch (_error) {
    return false;
  }
}

function readInstalledExtensionDir() {
  if (process.platform !== 'win32') {
    return '';
  }
  try {
    const output = execFileSync(
      'reg',
      ['query', 'HKCU\\Software\\ToolsDownload', '/v', 'InstallDir'],
      { encoding: 'utf8', windowsHide: true, timeout: 5000 }
    );
    const match = output.match(/InstallDir\s+REG_(?:SZ|EXPAND_SZ)\s+(.+)$/m);
    if (!match) {
      return '';
    }
    const dir = path.join(match[1].trim(), 'extension');
    return fs.existsSync(dir) ? dir : '';
  } catch (_error) {
    return '';
  }
}

function getExtensionDirInfo() {
  const installedDir = readInstalledExtensionDir();
  const installedCandidates = installedDir
    ? [path.join(installedDir, 'extension'), path.join(installedDir, 'resources', 'extension')]
    : [];
  const candidates = [
    ...installedCandidates,
    process.resourcesPath ? path.join(process.resourcesPath, 'extension') : '',
    path.join(__dirname, '..', '..', 'extension')
  ].filter(Boolean);
  const found = candidates.find((dir) => fs.existsSync(dir)) || '';
  let source = 'development';
  if (found && installedCandidates.includes(found)) {
    source = 'installed';
  } else if (app.isPackaged) {
    source = process.env.PORTABLE_EXECUTABLE_DIR ? 'portable' : 'resources';
  }
  return {
    ok: Boolean(found),
    path: found,
    source,
    mode: app.isPackaged ? (process.env.PORTABLE_EXECUTABLE_DIR ? 'portable' : 'installed') : 'development'
  };
}

function versionParts(value) {
  return String(value || '')
    .replace(/^v/i, '')
    .split(/[.\-+]/)
    .map((part) => Number.parseInt(part, 10) || 0);
}

function compareVersions(left, right) {
  const a = versionParts(left);
  const b = versionParts(right);
  const size = Math.max(a.length, b.length);
  for (let index = 0; index < size; index += 1) {
    const diff = (a[index] || 0) - (b[index] || 0);
    if (diff !== 0) {
      return diff > 0 ? 1 : -1;
    }
  }
  return 0;
}

function fetchJson(url, accept) {
  return new Promise((resolve, reject) => {
    const request = https.get(
      url,
      {
        headers: {
          'User-Agent': `${APP_NAME}/${APP_VERSION}`,
          ...(accept ? { Accept: accept } : {})
        }
      },
      (response) => {
        if (response.statusCode !== 200) {
          response.resume();
          const error = new Error(`HTTP ${response.statusCode}`);
          error.statusCode = response.statusCode;
          reject(error);
          return;
        }
        let raw = '';
        response.setEncoding('utf8');
        response.on('data', (chunk) => {
          raw += chunk;
          if (raw.length > 512000) {
            request.destroy(new Error('La respuesta es demasiado grande.'));
          }
        });
        response.on('end', () => {
          try {
            resolve(JSON.parse(raw));
          } catch (_error) {
            reject(new Error('No se pudo leer la respuesta JSON.'));
          }
        });
      }
    );
    request.setTimeout(10000, () => {
      request.destroy(new Error('Tiempo de espera al consultar actualizaciones.'));
    });
    request.on('error', reject);
  });
}

function buildUpdateResult(data, source) {
  const latestVersion = String(data.tag_name || data.version || '').trim();
  setLastUpdateCheck(new Date().toISOString());
  return {
    ok: true,
    latestVersion,
    currentVersion: APP_VERSION,
    updateAvailable: Boolean(latestVersion) && compareVersions(latestVersion, APP_VERSION) > 0,
    url: data.html_url || data.url || `${APP_REPO}/releases`,
    publishedAt: data.published_at || data.publishedAt || '',
    notes: String(data.body || data.notes || '').trim().slice(0, 2000),
    source,
    hasPublishedRelease: source === 'github'
  };
}

async function checkForUpdates() {
  const repoParts = new URL(APP_REPO).pathname.split('/').filter(Boolean);
  if (repoParts.length < 2) {
    throw new Error('No se pudo determinar el repositorio oficial.');
  }

  try {
    const release = await fetchJson(
      `https://api.github.com/repos/${repoParts[0]}/${repoParts[1]}/releases/latest`,
      'application/vnd.github+json'
    );
    return buildUpdateResult(release, 'github');
  } catch (_error) {}


  try {
    const manifest = await fetchJson(APP_UPDATE_MANIFEST_URL);
    return buildUpdateResult(manifest, 'manifest');
  } catch (_manifestError) {
    return buildUpdateResult(
      { version: APP_VERSION, url: `${APP_REPO}/releases` },
      'local'
    );
  }
}

function notifyUpdate(result) {
  if (!result || !result.updateAvailable) {
    return;
  }
  notifyUser(
    'Hay una actualizacion disponible',
    `Version ${result.latestVersion}. Abre Ajustes > General para ver los detalles.`
  );
  sendToRenderer(mainWindow && mainWindow.webContents, 'updates:available', result);
}

function scheduleUpdateCheck() {
  if (updateCheckTimer) {
    clearTimeout(updateCheckTimer);
    updateCheckTimer = null;
  }
  if (!getSettings().updateCheck) {
    return;
  }
  updateCheckTimer = setTimeout(() => {
    updateCheckTimer = null;
    checkForUpdates().then(notifyUpdate).catch(() => {});
  }, 5000);
}

async function runChannelMonitor() {
  if (channelMonitorRunning) {
    return;
  }
  if (!getSettings().monitorChannels) {
    return;
  }
  channelMonitorRunning = true;
  try {
    const channels = getChannels();
    if (channels.length === 0) {
      return;
    }
    const known = new Set(getSeenVideos());
    const firstRun = known.size === 0;
    const newIds = [];
    const freshGroups = [];

    for (const channel of channels) {
      if (!channel || !channel.url) {
        continue;
      }
      const data = await fetchPlaylistOrChannel({ url: channel.url, limit: 10 });
      const fresh = [];
      for (const entry of data.entries || []) {
        const id = String(entry.id || entry.url || '');
        if (!id || known.has(id)) {
          continue;
        }
        known.add(id);
        newIds.push(id);
        fresh.push(entry);
      }
      if (fresh.length) {
        freshGroups.push({ channel: channel.title || channel.url, entries: fresh });
      }
    }

    if (newIds.length) {
      addSeenVideos(newIds);
    }
    if (firstRun || freshGroups.length === 0) {
      return;
    }
    for (const group of freshGroups) {
      const titles = group.entries.map((entry) => entry.title).filter(Boolean).slice(0, 3);
      const body = `${group.channel}: ${titles.join(', ')}${group.entries.length > 3 ? '...' : ''}`;
      notifyUser('Nuevos videos en canales monitorizados', body);
      sendToRenderer(mainWindow && mainWindow.webContents, 'monitor:newvideo', group);
    }
  } finally {
    channelMonitorRunning = false;
  }
}

function restartChannelMonitor() {
  if (channelMonitorTimer) {
    clearInterval(channelMonitorTimer);
    channelMonitorTimer = null;
  }
  if (channelMonitorStartTimer) {
    clearTimeout(channelMonitorStartTimer);
    channelMonitorStartTimer = null;
  }
  const settings = getSettings();
  if (!settings.monitorChannels) {
    return;
  }
  channelMonitorStartTimer = setTimeout(() => {
    channelMonitorStartTimer = null;
    runChannelMonitor().catch(() => {});
  }, 6000);
  channelMonitorTimer = setInterval(() => {
    runChannelMonitor().catch(() => {});
  }, settings.channelMonitorHours * 3600000);
}

function mergeRecords(existing, incoming, keyFields, limit) {
  const result = new Map();
  for (const item of [...(incoming || []), ...(existing || [])]) {
    if (!item || typeof item !== 'object') {
      continue;
    }
    const key = keyFields.map((field) => String(item[field] || '')).join('|');
    if (!keyFields.every((field) => item[field])) {
      continue;
    }
    if (!result.has(key)) {
      result.set(key, item);
    }
  }
  return [...result.values()].slice(0, limit);
}

const MEDIA_EXTENSIONS = new Set([
  '.mp4',
  '.mkv',
  '.webm',
  '.mov',
  '.avi',
  '.flv',
  '.m4v',
  '.mp3',
  '.m4a',
  '.wav'
]);
const SUBTITLE_EXTENSIONS = new Set(['.srt', '.vtt', '.ass']);
const OPENABLE_EXTENSIONS = new Set([
  ...MEDIA_EXTENSIONS,
  ...SUBTITLE_EXTENSIONS
]);

function comparablePath(value) {
  const resolved = path.resolve(String(value || ''));
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function isInsidePath(child, parent) {
  if (!child || !parent) {
    return false;
  }
  const relative = path.relative(comparablePath(parent), comparablePath(child));
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

function isLibraryFile(filePath) {
  const target = comparablePath(filePath);
  return getLibrary().some(
    (item) => item && item.filePath && comparablePath(item.filePath) === target
  );
}

function isAllowedOpenPath(filePath) {
  if (typeof filePath !== 'string' || !filePath.trim()) {
    return false;
  }
  const resolved = path.resolve(filePath);
  const extension = path.extname(resolved).toLowerCase();
  if (!OPENABLE_EXTENSIONS.has(extension)) {
    return false;
  }
  const outputDir = getSettings().outputDir;
  return (outputDir && isInsidePath(resolved, outputDir)) || isLibraryFile(resolved);
}

function isAllowedSubtitlePath(filePath, openedPaths) {
  if (typeof filePath !== 'string' || !filePath.trim()) {
    return false;
  }
  const resolved = path.resolve(filePath);
  if (!SUBTITLE_EXTENSIONS.has(path.extname(resolved).toLowerCase())) {
    return false;
  }
  const outputDir = getSettings().outputDir;
  return (
    (outputDir && isInsidePath(resolved, outputDir)) ||
    openedPaths.has(comparablePath(resolved))
  );
}

async function runCli() {
  try {
    const result = parseArgs(rawArgs, {
      defaultOutputDir: app.getPath('downloads')
    });

    if (result.help) {
      writeCli(formatHelp(), '', 0);
      return;
    }

    if (result.version) {
      writeCli(formatVersion(), '', 0);
      return;
    }

    if (result.options.exportJson) {
      const metadata = await extractMetadata({
        url: result.options.url,
        playlist: result.options.playlist
      });
      const jsonText = JSON.stringify(metadata, null, 2);
      if (result.options.exportJsonPath) {
        await fs.promises.mkdir(path.dirname(result.options.exportJsonPath), {
          recursive: true
        });
        await fs.promises.writeFile(
          result.options.exportJsonPath,
          `${jsonText}\n`,
          'utf8'
        );
        writeCli(
          `Metadatos exportados en: ${result.options.exportJsonPath}\n`,
          '',
          0
        );
      } else {
        writeCli(`${jsonText}\n`, '', 0);
      }
      return;
    }

    const downloader = createDownload(result.options);
    cliDownload = downloader;

    downloader.on('progress', (progress) => {
      const details = [
        progress.speed ? `a ${progress.speed}` : '',
        progress.eta ? `ETA ${progress.eta}` : ''
      ]
        .filter(Boolean)
        .join(' ');
      cliOutput.write(
        `${progress.percent.toFixed(1)}% de ${progress.size}${details ? ` ${details}` : ''}\n`,
        'stdout'
      );
    });

    downloader.on('log', ({ message }) => {
      cliOutput.write(`${message}\n`, 'stderr');
    });

    try {
      const downloaded = await downloader.start();
      const files = downloaded.files.length
        ? downloaded.files.map((file) => `- ${file}`).join('\n')
        : '- (no se pudo determinar la ruta final)';
      writeCli(`Descarga completada:\n${files}\n`, '', 0);
    } finally {
      cliDownload = null;
    }
  } catch (error) {
    const message =
      error instanceof CliError
        ? error.message
        : `Error inesperado: ${error.message}`;
    writeCli('', `${message}\n\nUsa --help para ver las opciones.\n`, 1);
  }
}

function registerIpc(downloadsDir) {
  const openedSubtitlePaths = new Set();

  ipcMain.handle('app:info', () => ({
    name: APP_NAME,
    version: APP_VERSION,
    id: APP_ID,
    author: APP_AUTHOR,
    web: APP_WEB,
    repo: APP_REPO,
    supportEmail: APP_SUPPORT_EMAIL,
    license: APP_LICENSE,
    platform: process.platform,
    isPackaged: app.isPackaged
  }));

  ipcMain.handle('app:open-external', async (_event, targetUrl) => {
    if (typeof targetUrl !== 'string' || !targetUrl.trim()) {
      return { ok: false, error: 'URL vacia.' };
    }
    try {
      const parsed = new URL(targetUrl.trim());
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'mailto:') {
        return { ok: false, error: 'Solo se permiten enlaces https:// o mailto:.' };
      }
      await shell.openExternal(parsed.toString());
      return { ok: true };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  });

  ipcMain.handle('clipboard:read', () => clipboard.readText() || '');
  ipcMain.handle('clipboard:write', (_event, text) => {
    clipboard.writeText(String(text || ''));
    return true;
  });

  ipcMain.handle('app:get-extension-dir', () => getExtensionDirInfo());

  ipcMain.handle('app:open-extension-dir', async () => {
    const info = getExtensionDirInfo();
    if (!info.ok) {
      return { ok: false, error: 'Carpeta extension/ no encontrada en esta instalacion.' };
    }
    const err = await shell.openPath(info.path);
    return err ? { ok: false, error: err } : { ok: true, ...info };
  });

  ipcMain.handle('app:read-license', async () => {
    const licensePath = path.join(__dirname, '..', '..', 'build', 'license.txt');
    try {
      const content = await fs.promises.readFile(licensePath, 'utf8');
      return { ok: true, content: content.replace(/^\uFEFF/, '') };
    } catch (_error) {
      return {
        ok: true,
        content: [
          'Tools Download — Licencia MIT',
          `Autor: ${APP_AUTHOR}`,
          `Web: ${APP_WEB}`,
          `Repositorio: ${APP_REPO}`,
          `Soporte: ${APP_SUPPORT_EMAIL}`,
          '',
          'Uso responsable, ejecucion 100% local sin telemetria y software provisto tal cual bajo Licencia MIT.'
        ].join('\n')
      };
    }
  });

  ipcMain.handle('app:set-titlebar-theme', (_event, resolvedTheme) => {
    if (!mainWindow || mainWindow.isDestroyed() || process.platform !== 'win32') {
      return false;
    }
    if (typeof mainWindow.setTitleBarOverlay !== 'function') {
      return false;
    }
    const isDark = resolvedTheme === 'dark';
    mainWindow.setTitleBarOverlay({
      color: isDark ? '#10141D' : '#F1F5F9',
      symbolColor: isDark ? '#F1F5F9' : '#0F172A',
      height: 34
    });
    return true;
  });

  ipcMain.handle('app:defaults', () => buildDefaults(downloadsDir));

  ipcMain.handle('settings:get', () => getSettings());

  ipcMain.handle('settings:update', (_event, partial) => {
    const settings = updateSettings(partial);
    restartChannelMonitor();
    scheduleUpdateCheck();
    return settings;
  });

  ipcMain.handle('library:get', () => getLibrary());
  ipcMain.handle('library:add', (_event, item) => addLibraryItem(item));
  ipcMain.handle('library:remove', (_event, id) => removeLibraryItem(id));
  ipcMain.handle('queue:get', () => getQueue());
  ipcMain.handle('queue:save', (_event, items) => saveQueue(items || []));
  ipcMain.handle('channels:get', () => getChannels());
  ipcMain.handle('channels:save', (_event, channels) => saveChannels(channels));
  ipcMain.handle('monitor:check', async () => {
    await runChannelMonitor();
    return { ok: true };
  });
  ipcMain.handle('updates:check', () => checkForUpdates());

  ipcMain.handle('library:export', async (event) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
    const settings = getSettings();
    const result = await dialog.showSaveDialog(owner, {
      title: 'Exportar biblioteca y canales',
      defaultPath: path.join(
        settings.outputDir || downloadsDir,
        'tools-download-library.json'
      ),
      filters: [{ name: 'JSON', extensions: ['json'] }]
    });
    if (result.canceled || !result.filePath) {
      return { ok: false, canceled: true };
    }
    const payload = {
      format: 'tools-download-library',
      version: 1,
      exportedAt: new Date().toISOString(),
      library: getLibrary(),
      channels: getChannels(),
      settings: {
        format: settings.format,
        quality: settings.quality,
        subtitleLangs: settings.subtitleLangs,
        platformProfiles: settings.platformProfiles
      }
    };
    await fs.promises.writeFile(
      result.filePath,
      `${JSON.stringify(payload, null, 2)}\n`,
      'utf8'
    );
    return { ok: true, filePath: result.filePath };
  });

  ipcMain.handle('library:import', async (event) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
    const result = await dialog.showOpenDialog(owner, {
      title: 'Importar biblioteca y canales',
      defaultPath: getSettings().outputDir || downloadsDir,
      properties: ['openFile'],
      filters: [{ name: 'JSON', extensions: ['json'] }]
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { ok: false, canceled: true };
    }
    const raw = await fs.promises.readFile(result.filePaths[0], 'utf8');
    let payload;
    try {
      payload = JSON.parse(raw.replace(/^\uFEFF/, ''));
    } catch (_error) {
      throw new Error('El archivo seleccionado no contiene JSON valido.');
    }
    if (!payload || typeof payload !== 'object') {
      throw new Error('El archivo de biblioteca no es valido.');
    }
    const incomingLibrary = Array.isArray(payload.library) ? payload.library : [];
    const incomingChannels = Array.isArray(payload.channels) ? payload.channels : [];
    const library = mergeRecords(getLibrary(), incomingLibrary, ['id'], 500);
    const channels = mergeRecords(getChannels(), incomingChannels, ['url'], 200);
    saveLibrary(library);
    saveChannels(channels);
    return {
      ok: true,
      filePath: result.filePaths[0],
      libraryCount: library.length,
      channelCount: channels.length
    };
  });

  ipcMain.handle('dialog:choose-output', async (event) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
    const result = await dialog.showOpenDialog(owner, {
      title: 'Seleccionar carpeta de descargas',
      defaultPath: getSettings().outputDir || downloadsDir,
      properties: ['openDirectory', 'createDirectory']
    });

    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    return result.filePaths[0];
  });

  ipcMain.handle('app:open-output', async (_event, target) => {
    const candidate = typeof target === 'string' ? target.trim() : '';
    const folder = candidate || getSettings().outputDir;
    try {
      const stats = await fs.promises.stat(folder);
      if (!stats.isDirectory()) {
        return { ok: false, error: 'La ruta no es una carpeta.' };
      }
      const error = await shell.openPath(folder);
      return error ? { ok: false, error } : { ok: true };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  });

  ipcMain.handle('download:start', (event, overrides) => {
    const input = overrides || {};
    const jobId = String(input.jobId || `td-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`);
    const options = applyDownloadDefaults({ ...getSettings(), ...input, jobId });
    const download = createDownload(options);
    activeDownloads.set(jobId, download);

    download.on('progress', (progress) => {
      sendToRenderer(event.sender, 'download:progress', { ...progress, jobId });
    });
    download.on('command', (entry) => {
      sendToRenderer(event.sender, 'download:command', { ...entry, jobId });
    });
    download.on('log', (entry) => {
      sendToRenderer(event.sender, 'download:log', { ...entry, jobId });
    });
    download.on('done', (result) => {
      sendToRenderer(event.sender, 'download:done', { ...result, jobId });
      const name = (result.files && result.files[0] && path.basename(result.files[0])) || 'descarga';
      notifyUser('Descarga completada', name);
    });
    download.on('error', (error) => {
      const message =
        (error && error.message) || String(error || 'Error desconocido del descargador.');
      sendToRenderer(event.sender, 'download:error', {
        message,
        jobId
      });
      if (!/cancel/i.test(message)) {
        notifyUser('Descarga fallida', message);
      }
    });

    download.start().catch(() => {}).finally(() => {
      activeDownloads.delete(jobId);
    });

    return { started: true, jobId };
  });

  ipcMain.handle('download:abort', (_event, jobId) => {
    if (jobId) {
      const download = activeDownloads.get(String(jobId));
      if (!download || download.isSettled) return false;
      return download.abort();
    }
    for (const download of activeDownloads.values()) {
      if (!download.isSettled) return download.abort();
    }
    return false;
  });

  ipcMain.handle('bridge:status', () =>
    localBridge ? localBridge.getInfo() : { ok: false, running: false }
  );

  ipcMain.handle('bridge:token', () => getBridgeToken());

  ipcMain.handle('media:inspect', (_event, options) =>
    extractMetadata(options || {})
  );

  ipcMain.handle('media:qualities', (_event, options) =>
    getAvailableQualities(options || {})
  );

  ipcMain.handle('media:list', (_event, options) =>
    fetchPlaylistOrChannel(options || {})
  );

  ipcMain.handle('media:search', (_event, options) =>
    searchMedia(options || {})
  );

  ipcMain.handle('subtitles:download', async (event, overrides) => {
    const options = { ...getSettings(), ...(overrides || {}) };
    const job = downloadSubtitles(options);
    job.on('command', (entry) => {
      sendToRenderer(event.sender, 'download:command', entry);
    });
    job.on('log', (entry) => {
      sendToRenderer(event.sender, 'download:log', entry);
    });
    return job.start();
  });

  ipcMain.handle('dialog:open-subtitle', async (event) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
    const result = await dialog.showOpenDialog(owner, {
      title: 'Abrir archivo de subtitulos',
      defaultPath: getSettings().outputDir || downloadsDir,
      properties: ['openFile'],
      filters: [{ name: 'Subtitulos', extensions: ['srt', 'vtt', 'ass'] }]
    });
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    const filePath = result.filePaths[0];
    openedSubtitlePaths.add(comparablePath(filePath));
    const content = await fs.promises.readFile(filePath, 'utf8');
    return { filePath, content };
  });

  ipcMain.handle('dialog:choose-cookies', async (event) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
    const settings = getSettings();
    const result = await dialog.showOpenDialog(owner, {
      title: 'Seleccionar archivo de cookies',
      defaultPath: settings.cookiesFile || settings.outputDir || downloadsDir,
      properties: ['openFile'],
      filters: [
        { name: 'Cookies Netscape', extensions: ['txt', 'cookies'] },
        { name: 'Todos los archivos', extensions: ['*'] }
      ]
    });
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    return result.filePaths[0];
  });

  ipcMain.handle('subtitles:save-file', async (event, payload) => {
    const data = payload && typeof payload === 'object' ? payload : {};
    const content = typeof data.content === 'string' ? data.content : '';
    const saveAs = Boolean(data.saveAs);
    let usedDialog = false;
    let targetPath = typeof data.filePath === 'string' ? data.filePath.trim() : '';

    if (!targetPath || saveAs) {
      usedDialog = true;
      const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
      const result = await dialog.showSaveDialog(owner, {
        title: 'Guardar subtitulos',
        defaultPath:
          targetPath ||
          path.join(getSettings().outputDir || downloadsDir, 'subtitulos.srt'),
        filters: [
          { name: 'SubRip (.srt)', extensions: ['srt'] },
          { name: 'WebVTT (.vtt)', extensions: ['vtt'] },
          { name: 'Advanced SubStation (.ass)', extensions: ['ass'] }
        ]
      });
      if (result.canceled || !result.filePath) {
        return { ok: false, canceled: true };
      }
      targetPath = result.filePath;
    }

    const ext = path.extname(targetPath).toLowerCase();
    if (!SUBTITLE_EXTENSIONS.has(ext)) {
      return { ok: false, error: 'Solo se permiten archivos .srt, .vtt o .ass.' };
    }

    if (
      !saveAs &&
      !usedDialog &&
      !isAllowedSubtitlePath(targetPath, openedSubtitlePaths)
    ) {
      return {
        ok: false,
        error:
          'La ruta de subtitulos no esta permitida. Usa Guardar como para elegir otra ubicacion.'
      };
    }

    await fs.promises.writeFile(targetPath, content, 'utf8');
    return { ok: true, filePath: targetPath };
  });

  ipcMain.handle('export:save', async (event, payload) => {
    const data = payload && typeof payload === 'object' ? payload : {};
    const formatted = formatMetadataExport(
      data.entries || [],
      data.format || 'json',
      data.fields
    );
    const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
    const baseName =
      typeof data.suggestedName === 'string' && data.suggestedName.trim()
        ? data.suggestedName.trim().replace(/[<>:"/\\|?*]+/g, '_')
        : 'exportacion-tools-download';
    const result = await dialog.showSaveDialog(owner, {
      title: 'Exportar metadatos',
      defaultPath: path.join(
        getSettings().outputDir || downloadsDir,
        `${baseName}.${formatted.extension}`
      ),
      filters: [
        {
          name: formatted.extension.toUpperCase(),
          extensions: [formatted.extension]
        }
      ]
    });
    if (result.canceled || !result.filePath) {
      return { ok: false, canceled: true };
    }
    await fs.promises.writeFile(result.filePath, formatted.content, 'utf8');
    return { ok: true, filePath: result.filePath };
  });

  ipcMain.handle('deps:versions', () => getDependencyVersions());
  ipcMain.handle('deps:update-ytdlp', () => updateYtDlp());

  ipcMain.handle('app:file-exists', async (_event, filePath) => {
    if (!isAllowedOpenPath(filePath)) {
      return false;
    }
    try {
      const stats = await fs.promises.stat(filePath);
      return stats.isFile();
    } catch (_error) {
      return false;
    }
  });

  ipcMain.handle('app:open-file', async (_event, filePath) => {
    if (!isAllowedOpenPath(filePath)) {
      return { ok: false, error: 'Ruta no permitida.' };
    }
    try {
      const error = await shell.openPath(path.resolve(filePath));
      return error ? { ok: false, error } : { ok: true };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  });

  ipcMain.handle('app:show-in-folder', (_event, filePath) => {
    if (!isAllowedOpenPath(filePath)) {
      return { ok: false, error: 'Ruta no permitida.' };
    }
    shell.showItemInFolder(path.resolve(filePath));
    return { ok: true };
  });

  ipcMain.handle('dialog:choose-media', async (event) => {
    const owner = BrowserWindow.fromWebContents(event.sender) || mainWindow;
    const result = await dialog.showOpenDialog(owner, {
      title: 'Seleccionar archivo multimedia',
      defaultPath: getSettings().outputDir || downloadsDir,
      properties: ['openFile'],
      filters: [
        {
          name: 'Video y Audio',
          extensions: ['mp4', 'mkv', 'webm', 'mov', 'avi', 'flv', 'm4v', 'mp3', 'm4a', 'wav']
        }
      ]
    });
    if (result.canceled || result.filePaths.length === 0) {
      return null;
    }
    return result.filePaths[0];
  });

  ipcMain.handle('processor:probe', (_event, inputPath) => {
    const extension = path.extname(String(inputPath || '')).toLowerCase();
    if (!MEDIA_EXTENSIONS.has(extension)) {
      return Promise.reject(
        new Error('Solo se permiten archivos de video o audio compatibles.')
      );
    }
    return probeMedia(inputPath);
  });

  ipcMain.handle('processor:start', (event, overrides) => {
    if (activeProcess && !activeProcess.isSettled) {
      throw new Error('Ya hay un procesamiento FFmpeg en curso.');
    }

    const settings = getSettings();
    const safeOverrides = { ...(overrides || {}) };
    delete safeOverrides.outputPath;
    const extension = path
      .extname(String(safeOverrides.inputPath || ''))
      .toLowerCase();
    if (!MEDIA_EXTENSIONS.has(extension)) {
      throw new Error('Solo se permiten archivos de video o audio compatibles.');
    }
    const job = createProcessJob({
      outputDir: settings.outputDir,
      verboseLogs: settings.verboseLogs,
      ...safeOverrides
    });
    activeProcess = job;

    job.on('progress', (progress) => {
      sendToRenderer(event.sender, 'processor:progress', progress);
    });
    job.on('command', (entry) => {
      sendToRenderer(event.sender, 'processor:command', entry);
    });
    job.on('log', (entry) => {
      sendToRenderer(event.sender, 'processor:log', entry);
    });
    job.on('done', (result) => {
      sendToRenderer(event.sender, 'processor:done', result);
      notifyUser('Procesamiento completado', path.basename(result.outputFile || 'archivo'));
    });
    job.on('error', (error) => {
      sendToRenderer(event.sender, 'processor:error', {
        message: error.message
      });
      if (!/cancel/i.test(error.message)) {
        notifyUser('Error en Taller FFmpeg', error.message);
      }
    });

    job.start().catch(() => {}).finally(() => {
      if (activeProcess === job) {
        activeProcess = null;
      }
    });

    return { started: true, outputPath: job.options.outputPath };
  });

  ipcMain.handle('processor:abort', () => {
    if (!activeProcess || activeProcess.isSettled) {
      return false;
    }
    return activeProcess.abort();
  });
}

function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: 440,
    height: 280,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    resizable: false,
    center: true,
    skipTaskbar: true,
    show: false,
    backgroundColor: '#00000000',
    icon: path.join(__dirname, '..', '..', 'img', 'icon.ico'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  splashWindow.once('ready-to-show', () => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.show();
      splashWindow.webContents
        .executeJavaScript(`window.__setSplashVersion(${JSON.stringify(APP_VERSION)})`)
        .catch(() => {});
    }
  });

  splashWindow.on('closed', () => {
    splashWindow = null;
  });

  splashWindow.loadFile(path.join(__dirname, '..', 'renderer', 'splash.html'));
  return splashWindow;
}

function updateSplash(text, percent) {
  if (!splashWindow || splashWindow.isDestroyed()) {
    return;
  }
  splashWindow.webContents
    .executeJavaScript(
      `window.__setSplashState && window.__setSplashState(${JSON.stringify(text)}, ${Number(percent) || 0})`
    )
    .catch(() => {});
}

function closeSplashWithFade() {
  if (!splashWindow || splashWindow.isDestroyed()) {
    return;
  }
  const win = splashWindow;
  win.webContents
    .executeJavaScript('window.__fadeOutSplash && window.__fadeOutSplash()')
    .catch(() => {});
  setTimeout(() => {
    if (!win.isDestroyed()) {
      win.close();
    }
  }, 210);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 660,
    show: false,
    title: APP_NAME,
    backgroundColor: '#090C10',
    autoHideMenuBar: true,
    titleBarStyle: process.platform === 'win32' ? 'hidden' : 'default',
    ...(process.platform === 'win32'
      ? {
          titleBarOverlay: {
            color: '#0D1117',
            symbolColor: '#F0F6FC',
            height: 34
          }
        }
      : {}),
    icon: path.join(__dirname, '..', '..', 'img', 'icon.ico'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  });

  Menu.setApplicationMenu(null);

  mainWindow.once('ready-to-show', () => {
    updateSplash('Listo', 100);
    setTimeout(() => {
      closeSplashWithFade();
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.show();
      }
    }, 180);
  });

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event) => {
    event.preventDefault();
  });
  mainWindow.webContents.on('will-attach-webview', (event) => {
    event.preventDefault();
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
}

async function startGui() {
  createSplashWindow();
  updateSplash('Iniciando motor local...', 25);

  const downloadsDir = app.getPath('downloads');
  createStore(downloadsDir);
  registerIpc(downloadsDir);

  updateSplash('Verificando binarios yt-dlp y FFmpeg...', 55);
  getDependencyVersions().catch(() => {});

  updateSplash('Levantando puente de extensión 127.0.0.1:48921...', 82);
  localBridge = createLocalBridge({
    appInfo: { name: APP_NAME, version: APP_VERSION },
    token: getBridgeToken(),
    getSettings,
    createDownload: (options) => createDownload(applyDownloadDefaults(options)),
    onJobEvent: ({ event, job }) => {
      if (event === 'done' && job && Array.isArray(job.files)) {
        const lower = String(job.url || '').toLowerCase();
        const platform =
          lower.includes('youtube.com') || lower.includes('youtu.be')
            ? 'youtube'
            : lower.includes('tiktok.com')
              ? 'tiktok'
              : lower.includes('instagram.com')
                ? 'instagram'
                : 'other';
        for (const filePath of job.files) {
          try {
            addLibraryItem({
              id: `${job.id}-${path.basename(filePath)}`,
              title: path.basename(filePath),
              filePath,
              url: job.url || '',
              platform,
              format: (job.options && job.options.format) || 'mp4',
              createdAt: new Date().toISOString()
            });
          } catch (_error) {}
        }
        notifyUser(
          'Descarga completada desde la extension',
          `${job.files.length} archivo(s).`
        );
      }
      if (event === 'error' && job && job.error) {
        notifyUser('Descarga fallida desde la extension', job.error);
      }
      if (mainWindow && !mainWindow.isDestroyed()) {
        sendToRenderer(mainWindow.webContents, 'bridge:job', { event, job });
      }
    }
  });

  const bridgeInfo = await localBridge.start();
  if (!bridgeInfo.ok) {
    process.stderr.write(
      `No se pudo abrir el puente local en ${bridgeInfo.host}:${bridgeInfo.port}: ${bridgeInfo.error}\n`
    );
  }

  createWindow();
  restartChannelMonitor();
  scheduleUpdateCheck();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
}

if (hasSingleInstanceLock) {
  if (!cliMode) {
    app.on('second-instance', () => {
      if (!mainWindow || mainWindow.isDestroyed()) {
        return;
      }
      if (mainWindow.isMinimized()) {
        mainWindow.restore();
      }
      mainWindow.show();
      mainWindow.focus();
    });
  }

  app.whenReady()
    .then(() => {
      if (cliMode) {
        return runCli();
      }
      return startGui();
    })
    .catch((error) => {
      process.stderr.write(`Error al iniciar ${APP_NAME}: ${error.message}\n`);
      if (!cliMode) {
        dialog.showErrorBox(APP_NAME, `No se pudo iniciar la aplicacion.\n${error.message}`);
      }
      app.exit(1);
    });

  app.on('before-quit', () => {
    if (channelMonitorTimer) {
      clearInterval(channelMonitorTimer);
      channelMonitorTimer = null;
    }
    if (channelMonitorStartTimer) {
      clearTimeout(channelMonitorStartTimer);
      channelMonitorStartTimer = null;
    }
    if (updateCheckTimer) {
      clearTimeout(updateCheckTimer);
      updateCheckTimer = null;
    }
    for (const download of activeDownloads.values()) {
      if (!download.isSettled) {
        download.abort();
      }
    }
    if (activeProcess && !activeProcess.isSettled) {
      activeProcess.abort();
    }
    if (localBridge) {
      localBridge.stop().catch(() => {});
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
