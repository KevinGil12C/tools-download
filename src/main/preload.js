'use strict';

const { contextBridge, ipcRenderer, webUtils } = require('electron');

const DOWNLOAD_CHANNELS = {
  progress: 'download:progress',
  command: 'download:command',
  log: 'download:log',
  done: 'download:done',
  error: 'download:error'
};

const PROCESSOR_CHANNELS = {
  progress: 'processor:progress',
  command: 'processor:command',
  log: 'processor:log',
  done: 'processor:done',
  error: 'processor:error'
};

function subscribe(channel, listener) {
  if (typeof listener !== 'function') {
    return () => {};
  }
  const wrapped = (_event, payload) => listener(payload);
  ipcRenderer.on(channel, wrapped);
  return () => ipcRenderer.removeListener(channel, wrapped);
}

const api = {
  getPathForFile: (file) => {
    if (!webUtils || typeof webUtils.getPathForFile !== 'function') {
      return '';
    }
    try {
      return webUtils.getPathForFile(file) || '';
    } catch (_error) {
      return '';
    }
  },
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  openExternal: (url) => ipcRenderer.invoke('app:open-external', url),
  readClipboard: () => ipcRenderer.invoke('clipboard:read'),
  writeClipboard: (text) => ipcRenderer.invoke('clipboard:write', text),
  openExtensionDir: () => ipcRenderer.invoke('app:open-extension-dir'),
  getExtensionDir: () => ipcRenderer.invoke('app:get-extension-dir'),
  readLicense: () => ipcRenderer.invoke('app:read-license'),
  setTitlebarTheme: (theme) =>
    ipcRenderer.invoke('app:set-titlebar-theme', theme),
  onBridgeJob: (listener) => subscribe('bridge:job', listener),
  getDefaults: () => ipcRenderer.invoke('app:defaults'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (partial) => ipcRenderer.invoke('settings:update', partial),
  getLibrary: () => ipcRenderer.invoke('library:get'),
  addLibraryItem: (item) => ipcRenderer.invoke('library:add', item),
  removeLibraryItem: (id) => ipcRenderer.invoke('library:remove', id),
  exportLibrary: () => ipcRenderer.invoke('library:export'),
  importLibrary: () => ipcRenderer.invoke('library:import'),
  getQueue: () => ipcRenderer.invoke('queue:get'),
  saveQueue: (items) => ipcRenderer.invoke('queue:save', items),
  getChannels: () => ipcRenderer.invoke('channels:get'),
  saveChannels: (channels) => ipcRenderer.invoke('channels:save', channels),
  checkChannelMonitor: () => ipcRenderer.invoke('monitor:check'),
  checkForUpdates: () => ipcRenderer.invoke('updates:check'),
  onMonitorNewVideo: (listener) => subscribe('monitor:newvideo', listener),
  onUpdatesAvailable: (listener) => subscribe('updates:available', listener),
  chooseOutputDirectory: () => ipcRenderer.invoke('dialog:choose-output'),
  openOutputDirectory: (folder) => ipcRenderer.invoke('app:open-output', folder),
  fileExists: (filePath) => ipcRenderer.invoke('app:file-exists', filePath),
  openFile: (filePath) => ipcRenderer.invoke('app:open-file', filePath),
  showInFolder: (filePath) => ipcRenderer.invoke('app:show-in-folder', filePath),
  getBridgeStatus: () => ipcRenderer.invoke('bridge:status'),
  getBridgeToken: () => ipcRenderer.invoke('bridge:token'),
  inspectMedia: (options) => ipcRenderer.invoke('media:inspect', options),
  getAvailableQualities: (options) => ipcRenderer.invoke('media:qualities', options),
  listMedia: (options) => ipcRenderer.invoke('media:list', options),
  searchMedia: (options) => ipcRenderer.invoke('media:search', options),
  downloadSubtitles: (options) =>
    ipcRenderer.invoke('subtitles:download', options),
  openSubtitleFile: () => ipcRenderer.invoke('dialog:open-subtitle'),
  chooseCookiesFile: () => ipcRenderer.invoke('dialog:choose-cookies'),
  saveSubtitleFile: (payload) =>
    ipcRenderer.invoke('subtitles:save-file', payload),
  saveMetadataExport: (payload) => ipcRenderer.invoke('export:save', payload),
  getDependencyVersions: () => ipcRenderer.invoke('deps:versions'),
  updateYtDlp: () => ipcRenderer.invoke('deps:update-ytdlp'),
  startDownload: (options) => ipcRenderer.invoke('download:start', options),
  abortDownload: (jobId) => ipcRenderer.invoke('download:abort', jobId),
  onDownloadProgress: (listener) =>
    subscribe(DOWNLOAD_CHANNELS.progress, listener),
  onDownloadCommand: (listener) =>
    subscribe(DOWNLOAD_CHANNELS.command, listener),
  onDownloadLog: (listener) => subscribe(DOWNLOAD_CHANNELS.log, listener),
  onDownloadDone: (listener) => subscribe(DOWNLOAD_CHANNELS.done, listener),
  onDownloadError: (listener) => subscribe(DOWNLOAD_CHANNELS.error, listener),
  chooseMediaFile: () => ipcRenderer.invoke('dialog:choose-media'),
  probeMedia: (inputPath) => ipcRenderer.invoke('processor:probe', inputPath),
  startProcess: (options) => ipcRenderer.invoke('processor:start', options),
  abortProcess: () => ipcRenderer.invoke('processor:abort'),
  onProcessProgress: (listener) =>
    subscribe(PROCESSOR_CHANNELS.progress, listener),
  onProcessCommand: (listener) =>
    subscribe(PROCESSOR_CHANNELS.command, listener),
  onProcessLog: (listener) => subscribe(PROCESSOR_CHANNELS.log, listener),
  onProcessDone: (listener) => subscribe(PROCESSOR_CHANNELS.done, listener),
  onProcessError: (listener) => subscribe(PROCESSOR_CHANNELS.error, listener)
};

contextBridge.exposeInMainWorld('toolsDownload', Object.freeze(api));
