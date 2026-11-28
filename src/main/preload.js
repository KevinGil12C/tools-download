'use strict';

const { contextBridge, ipcRenderer } = require('electron');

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
  getAppInfo: () => ipcRenderer.invoke('app:info'),
  openExternal: (url) => ipcRenderer.invoke('app:open-external', url),
  readClipboard: () => ipcRenderer.invoke('clipboard:read'),
  writeClipboard: (text) => ipcRenderer.invoke('clipboard:write', text),
  openExtensionDir: () => ipcRenderer.invoke('app:open-extension-dir'),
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
  getChannels: () => ipcRenderer.invoke('channels:get'),
  saveChannels: (channels) => ipcRenderer.invoke('channels:save', channels),
  chooseOutputDirectory: () => ipcRenderer.invoke('dialog:choose-output'),
  openOutputDirectory: (folder) => ipcRenderer.invoke('app:open-output', folder),
  fileExists: (filePath) => ipcRenderer.invoke('app:file-exists', filePath),
  openFile: (filePath) => ipcRenderer.invoke('app:open-file', filePath),
  showInFolder: (filePath) => ipcRenderer.invoke('app:show-in-folder', filePath),
  getBridgeStatus: () => ipcRenderer.invoke('bridge:status'),
  inspectMedia: (options) => ipcRenderer.invoke('media:inspect', options),
  listMedia: (options) => ipcRenderer.invoke('media:list', options),
  searchMedia: (options) => ipcRenderer.invoke('media:search', options),
  downloadSubtitles: (options) =>
    ipcRenderer.invoke('subtitles:download', options),
  openSubtitleFile: () => ipcRenderer.invoke('dialog:open-subtitle'),
  saveSubtitleFile: (payload) =>
    ipcRenderer.invoke('subtitles:save-file', payload),
  saveMetadataExport: (payload) => ipcRenderer.invoke('export:save', payload),
  getDependencyVersions: () => ipcRenderer.invoke('deps:versions'),
  updateYtDlp: () => ipcRenderer.invoke('deps:update-ytdlp'),
  startDownload: (options) => ipcRenderer.invoke('download:start', options),
  abortDownload: () => ipcRenderer.invoke('download:abort'),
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
