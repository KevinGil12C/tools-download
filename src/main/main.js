'use strict';

const fs = require('fs');
const path = require('path');
const {
  app,
  BrowserWindow,
  Menu,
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
  getLibrary,
  addLibraryItem,
  removeLibraryItem,
  getChannels,
  saveChannels
} = require('./store');
const {
  createDownload,
  downloadSubtitles,
  extractMetadata,
  fetchPlaylistOrChannel,
  formatMetadataExport,
  getDependencyVersions,
  searchMedia,
  updateYtDlp
} = require('./downloader');
const { createProcessJob, probeMedia } = require('./processor');
const { createLocalBridge } = require('./localBridge');

const rawArgs = process.argv.slice(process.defaultApp ? 2 : 1);
const cliMode = hasCliArgs(rawArgs);
const cliOutput = cliMode ? createCliOutput() : null;

let mainWindow = null;
let splashWindow = null;
let activeDownload = null;
let activeProcess = null;
let cliDownload = null;
let localBridge = null;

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

  ipcMain.handle('app:open-extension-dir', async () => {
    const candidates = [
      path.join(__dirname, '..', '..', 'extension'),
      process.resourcesPath ? path.join(process.resourcesPath, '..', 'extension') : ''
    ].filter(Boolean);
    const found = candidates.find((dir) => fs.existsSync(dir));
    if (!found) {
      return { ok: false, error: 'Carpeta extension/ no encontrada en esta instalacion.' };
    }
    const err = await shell.openPath(found);
    return err ? { ok: false, error: err } : { ok: true, path: found };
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

  ipcMain.handle('settings:update', (_event, partial) => updateSettings(partial));

  ipcMain.handle('library:get', () => getLibrary());
  ipcMain.handle('library:add', (_event, item) => addLibraryItem(item));
  ipcMain.handle('library:remove', (_event, id) => removeLibraryItem(id));
  ipcMain.handle('channels:get', () => getChannels());
  ipcMain.handle('channels:save', (_event, channels) => saveChannels(channels));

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
    if (activeDownload && !activeDownload.isSettled) {
      throw new Error('Ya hay una descarga en curso.');
    }

    const options = { ...getSettings(), ...(overrides || {}) };
    const download = createDownload(options);
    activeDownload = download;

    download.on('progress', (progress) => {
      sendToRenderer(event.sender, 'download:progress', progress);
    });
    download.on('command', (entry) => {
      sendToRenderer(event.sender, 'download:command', entry);
    });
    download.on('log', (entry) => {
      sendToRenderer(event.sender, 'download:log', entry);
    });
    download.on('done', (result) => {
      sendToRenderer(event.sender, 'download:done', result);
    });
    download.on('error', (error) => {
      sendToRenderer(event.sender, 'download:error', {
        message: error.message
      });
    });

    download.start().catch(() => {}).finally(() => {
      if (activeDownload === download) {
        activeDownload = null;
      }
    });

    return { started: true };
  });

  ipcMain.handle('download:abort', () => {
    if (!activeDownload || activeDownload.isSettled) {
      return false;
    }
    return activeDownload.abort();
  });

  ipcMain.handle('bridge:status', () =>
    localBridge ? localBridge.getInfo() : { ok: false, running: false }
  );

  ipcMain.handle('media:inspect', (_event, options) =>
    extractMetadata(options || {})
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
    const content = await fs.promises.readFile(filePath, 'utf8');
    return { filePath, content };
  });

  ipcMain.handle('subtitles:save-file', async (event, payload) => {
    const data = payload && typeof payload === 'object' ? payload : {};
    const content = typeof data.content === 'string' ? data.content : '';
    let targetPath = typeof data.filePath === 'string' ? data.filePath.trim() : '';

    if (!targetPath || data.saveAs) {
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
    if (!['.srt', '.vtt', '.ass'].includes(ext)) {
      return { ok: false, error: 'Solo se permiten archivos .srt, .vtt o .ass.' };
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
    if (typeof filePath !== 'string' || !filePath.trim()) {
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
    if (typeof filePath !== 'string' || !filePath.trim()) {
      return { ok: false, error: 'Ruta vacia.' };
    }
    try {
      const error = await shell.openPath(filePath);
      return error ? { ok: false, error } : { ok: true };
    } catch (error) {
      return { ok: false, error: error.message };
    }
  });

  ipcMain.handle('app:show-in-folder', (_event, filePath) => {
    if (typeof filePath !== 'string' || !filePath.trim()) {
      return { ok: false, error: 'Ruta vacia.' };
    }
    shell.showItemInFolder(filePath);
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

  ipcMain.handle('processor:probe', (_event, inputPath) => probeMedia(inputPath));

  ipcMain.handle('processor:start', (event, overrides) => {
    if (activeProcess && !activeProcess.isSettled) {
      throw new Error('Ya hay un procesamiento FFmpeg en curso.');
    }

    const settings = getSettings();
    const job = createProcessJob({
      outputDir: settings.outputDir,
      verboseLogs: settings.verboseLogs,
      ...(overrides || {})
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
    });
    job.on('error', (error) => {
      sendToRenderer(event.sender, 'processor:error', {
        message: error.message
      });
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
  try {
    await getDependencyVersions();
  } catch (_error) {
    // non-fatal during boot
  }

  updateSplash('Levantando puente de extensión 127.0.0.1:48921...', 82);
  localBridge = createLocalBridge({
    appInfo: { name: APP_NAME, version: APP_VERSION },
    getSettings,
    createDownload,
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
          } catch (_error) {
            // ignore persistence errors
          }
        }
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

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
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
  if (activeDownload && !activeDownload.isSettled) {
    activeDownload.abort();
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
