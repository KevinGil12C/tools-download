'use strict';

const crypto = require('crypto');
const path = require('path');
const {
  THEMES,
  FORMATS,
  QUALITIES,
  AUDIO_QUALITIES,
  DEFAULT_AUDIO_QUALITY,
  SUBTITLE_FORMATS,
  COOKIE_BROWSERS,
  PLATFORM_KEYS,
  DEFAULT_FORMAT,
  DEFAULT_QUALITY,
  DEFAULT_SUBTITLE_FORMAT,
  DEFAULT_SUBTITLE_LANGS,
  DEFAULT_COOKIE_BROWSER,
  DEFAULT_COOKIES_FILE,
  DEFAULT_PLATFORM_PROFILES
} = require('./constants');

const BASE_DEFAULTS = {
  theme: 'system',
  format: DEFAULT_FORMAT,
  quality: DEFAULT_QUALITY,
  audioQuality: DEFAULT_AUDIO_QUALITY,
  outputDir: '',
  playlist: false,
  resumeDownloads: true,
  skipDownloaded: true,
  maxConcurrent: 1,
  compatibility: true,
  subtitles: false,
  subtitleLangs: DEFAULT_SUBTITLE_LANGS,
  subtitleFormat: DEFAULT_SUBTITLE_FORMAT,
  sponsorBlock: false,
  verboseLogs: false,
  notifications: true,
  cookiesFromBrowser: DEFAULT_COOKIE_BROWSER,
  browserProfile: '',
  cookiesFile: DEFAULT_COOKIES_FILE,
  platformProfiles: DEFAULT_PLATFORM_PROFILES,
  monitorChannels: false,
  channelMonitorHours: 6,
  updateCheck: true,
  lastUpdateCheck: ''
};

const EDITABLE_KEYS = [
  'theme',
  'format',
  'quality',
  'audioQuality',
  'outputDir',
  'playlist',
  'resumeDownloads',
  'skipDownloaded',
  'maxConcurrent',
  'compatibility',
  'subtitles',
  'subtitleLangs',
  'subtitleFormat',
  'sponsorBlock',
  'verboseLogs',
  'notifications',
  'cookiesFromBrowser',
  'browserProfile',
  'cookiesFile',
  'platformProfiles',
  'monitorChannels',
  'channelMonitorHours',
  'updateCheck'
];

let store = null;
let defaults = null;

function cleanPath(value) {
  if (typeof value !== 'string') {
    return '';
  }
  let cleaned = value.trim();
  const quoted =
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"));
  if (quoted) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  return cleaned;
}

function cleanBrowserProfile(value) {
  if (typeof value !== 'string') {
    return '';
  }
  return value.replace(/[\r\n\t]+/g, ' ').trim().slice(0, 60);
}

function normalizeCookiesFromBrowser(value) {
  const cleaned = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return COOKIE_BROWSERS.includes(cleaned) ? cleaned : DEFAULT_COOKIE_BROWSER;
}

function normalizePlatformProfiles(input) {
  const result = {};
  for (const key of PLATFORM_KEYS) {
    result[key] = { ...DEFAULT_PLATFORM_PROFILES[key] };
  }
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return result;
  }
  for (const key of PLATFORM_KEYS) {
    const value = input[key];
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      continue;
    }
    const target = result[key];
    const format = typeof value.format === 'string' ? value.format.trim().toLowerCase() : '';
    const quality = typeof value.quality === 'string' ? value.quality.trim().toLowerCase() : '';
    if (FORMATS.includes(format)) target.format = format;
    if (QUALITIES.includes(quality)) target.quality = quality;
    const audioQuality =
      typeof value.audioQuality === 'string'
        ? value.audioQuality.trim().toUpperCase()
        : '';
    if (AUDIO_QUALITIES.includes(audioQuality)) target.audioQuality = audioQuality;
    if (typeof value.compatibility === 'boolean') target.compatibility = value.compatibility;
    if (typeof value.subs === 'boolean') target.subs = value.subs;
    if (typeof value.subLangs === 'string' && value.subLangs.trim()) {
      target.subLangs = value.subLangs.trim().slice(0, 80);
    }
  }
  return result;
}

function buildDefaults(downloadsDir) {
  return {
    ...BASE_DEFAULTS,
    outputDir: cleanPath(downloadsDir),
    platformProfiles: normalizePlatformProfiles(null)
  };
}

function normalizeSettings(input, base = BASE_DEFAULTS) {
  const source = input && typeof input === 'object' ? input : {};
  const fallback = { ...BASE_DEFAULTS, ...(base || {}) };
  const result = { ...fallback };

  if (THEMES.includes(source.theme)) {
    result.theme = source.theme;
  }

  const format =
    typeof source.format === 'string' ? source.format.trim().toLowerCase() : '';
  if (FORMATS.includes(format)) {
    result.format = format;
  }

  const quality =
    typeof source.quality === 'string'
      ? source.quality.trim().toLowerCase()
      : '';
  if (QUALITIES.includes(quality)) {
    result.quality = quality;
  }

  const audioQuality =
    typeof source.audioQuality === 'string'
      ? source.audioQuality.trim().toUpperCase()
      : '';
  if (AUDIO_QUALITIES.includes(audioQuality)) {
    result.audioQuality = audioQuality;
  }

  if (typeof source.resumeDownloads === 'boolean') {
    result.resumeDownloads = source.resumeDownloads;
  }
  if (typeof source.skipDownloaded === 'boolean') {
    result.skipDownloaded = source.skipDownloaded;
  }
  const maxConcurrent = Number(source.maxConcurrent);
  if (Number.isFinite(maxConcurrent)) {
    result.maxConcurrent = Math.min(3, Math.max(1, Math.round(maxConcurrent)));
  }

  const outputDir = cleanPath(source.outputDir);
  if (outputDir) {
    result.outputDir = path.resolve(outputDir);
  }

  if (typeof source.playlist === 'boolean') {
    result.playlist = source.playlist;
  }

  if (typeof source.compatibility === 'boolean') {
    result.compatibility = source.compatibility;
  }

  if (typeof source.subtitles === 'boolean') {
    result.subtitles = source.subtitles;
  }

  if (typeof source.subtitleLangs === 'string' && source.subtitleLangs.trim()) {
    result.subtitleLangs = source.subtitleLangs.trim();
  }

  const subFormat =
    typeof source.subtitleFormat === 'string'
      ? source.subtitleFormat.trim().toLowerCase()
      : '';
  if (SUBTITLE_FORMATS.includes(subFormat)) {
    result.subtitleFormat = subFormat;
  }

  if (typeof source.sponsorBlock === 'boolean') {
    result.sponsorBlock = source.sponsorBlock;
  }

  if (typeof source.verboseLogs === 'boolean') {
    result.verboseLogs = source.verboseLogs;
  }

  if (typeof source.notifications === 'boolean') {
    result.notifications = source.notifications;
  }

  result.cookiesFromBrowser = normalizeCookiesFromBrowser(
    source.cookiesFromBrowser === undefined
      ? fallback.cookiesFromBrowser
      : source.cookiesFromBrowser
  );
  result.browserProfile = cleanBrowserProfile(
    source.browserProfile === undefined ? fallback.browserProfile : source.browserProfile
  );
  result.cookiesFile = cleanPath(
    source.cookiesFile === undefined ? fallback.cookiesFile : source.cookiesFile
  ).slice(0, 1024);
  result.platformProfiles = normalizePlatformProfiles(
    source.platformProfiles === undefined
      ? fallback.platformProfiles
      : source.platformProfiles
  );

  if (typeof source.monitorChannels === 'boolean') {
    result.monitorChannels = source.monitorChannels;
  }

  const monitorHours = Number(source.channelMonitorHours);
  if (Number.isInteger(monitorHours) && monitorHours >= 1 && monitorHours <= 168) {
    result.channelMonitorHours = monitorHours;
  }

  if (typeof source.updateCheck === 'boolean') {
    result.updateCheck = source.updateCheck;
  }

  if (typeof source.lastUpdateCheck === 'string') {
    result.lastUpdateCheck = source.lastUpdateCheck;
  }

  return result;
}

function pickEditable(partial) {
  const picked = {};
  for (const key of EDITABLE_KEYS) {
    if (Object.prototype.hasOwnProperty.call(partial, key)) {
      picked[key] = partial[key];
    }
  }
  return picked;
}

function validateProfileValue(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`El perfil ${label} debe ser un objeto.`);
  }
  if ('format' in value && !FORMATS.includes(String(value.format).trim().toLowerCase())) {
    throw new Error(`Formato invalido en el perfil ${label}.`);
  }
  if ('quality' in value && !QUALITIES.includes(String(value.quality).trim().toLowerCase())) {
    throw new Error(`Calidad invalida en el perfil ${label}.`);
  }
  if (
    'audioQuality' in value &&
    !AUDIO_QUALITIES.includes(String(value.audioQuality).trim().toUpperCase())
  ) {
    throw new Error(`Calidad de audio invalida en el perfil ${label}.`);
  }
  if ('compatibility' in value && typeof value.compatibility !== 'boolean') {
    throw new Error(`Compatibilidad invalida en el perfil ${label}.`);
  }
  if ('subs' in value && typeof value.subs !== 'boolean') {
    throw new Error(`Subtitulos invalidos en el perfil ${label}.`);
  }
  if ('subLangs' in value && typeof value.subLangs !== 'string') {
    throw new Error(`Idiomas de subtitulos invalidos en el perfil ${label}.`);
  }
}

function validatePartial(partial) {
  if (!partial || typeof partial !== 'object' || Array.isArray(partial)) {
    throw new Error('Los ajustes deben ser un objeto.');
  }

  if ('theme' in partial && !THEMES.includes(partial.theme)) {
    throw new Error(`Tema invalido. Usa: ${THEMES.join(', ')}.`);
  }

  if ('format' in partial) {
    const value =
      typeof partial.format === 'string'
        ? partial.format.trim().toLowerCase()
        : '';
    if (!FORMATS.includes(value)) {
      throw new Error(`Formato invalido. Usa: ${FORMATS.join(', ')}.`);
    }
  }

  if ('quality' in partial) {
    const value =
      typeof partial.quality === 'string'
        ? partial.quality.trim().toLowerCase()
        : '';
    if (!QUALITIES.includes(value)) {
      throw new Error(`Calidad invalida. Usa: ${QUALITIES.join(', ')}.`);
    }
  }

  if ('audioQuality' in partial) {
    const value =
      typeof partial.audioQuality === 'string'
        ? partial.audioQuality.trim().toUpperCase()
        : '';
    if (!AUDIO_QUALITIES.includes(value)) {
      throw new Error(`Calidad de audio invalida. Usa: ${AUDIO_QUALITIES.join(', ')}.`);
    }
  }

  for (const key of ['resumeDownloads', 'skipDownloaded']) {
    if (key in partial && typeof partial[key] !== 'boolean') {
      throw new Error(`El valor de ${key} debe ser booleano.`);
    }
  }

  if ('maxConcurrent' in partial) {
    const value = Number(partial.maxConcurrent);
    if (!Number.isFinite(value) || value < 1 || value > 3) {
      throw new Error('Las descargas simultaneas deben estar entre 1 y 3.');
    }
  }

  if ('outputDir' in partial) {
    const value = cleanPath(partial.outputDir);
    if (!value) {
      throw new Error('La carpeta de salida no puede estar vacia.');
    }
  }

  if ('playlist' in partial && typeof partial.playlist !== 'boolean') {
    throw new Error('El valor de playlist debe ser booleano.');
  }

  if (
    'compatibility' in partial &&
    typeof partial.compatibility !== 'boolean'
  ) {
    throw new Error('El valor de compatibilidad debe ser booleano.');
  }

  if ('subtitles' in partial && typeof partial.subtitles !== 'boolean') {
    throw new Error('El valor de subtitulos debe ser booleano.');
  }

  if ('subtitleLangs' in partial) {
    if (
      typeof partial.subtitleLangs !== 'string' ||
      !partial.subtitleLangs.trim()
    ) {
      throw new Error('Los idiomas de subtitulos deben ser una cadena valida.');
    }
  }

  if ('subtitleFormat' in partial) {
    const value =
      typeof partial.subtitleFormat === 'string'
        ? partial.subtitleFormat.trim().toLowerCase()
        : '';
    if (!SUBTITLE_FORMATS.includes(value)) {
      throw new Error(
        `Formato de subtitulos invalido. Usa: ${SUBTITLE_FORMATS.join(', ')}.`
      );
    }
  }

  if ('sponsorBlock' in partial && typeof partial.sponsorBlock !== 'boolean') {
    throw new Error('El valor de SponsorBlock debe ser booleano.');
  }

  if ('verboseLogs' in partial && typeof partial.verboseLogs !== 'boolean') {
    throw new Error('El valor de detalle de registros debe ser booleano.');
  }

  if ('notifications' in partial && typeof partial.notifications !== 'boolean') {
    throw new Error('El valor de notificaciones debe ser booleano.');
  }

  if ('cookiesFromBrowser' in partial) {
    const value = normalizeCookiesFromBrowser(partial.cookiesFromBrowser);
    if (!COOKIE_BROWSERS.includes(String(partial.cookiesFromBrowser).trim().toLowerCase())) {
      throw new Error(
        `Navegador de cookies invalido. Usa: ${COOKIE_BROWSERS.join(', ')}.`
      );
    }
    if (!value) {
      throw new Error('El navegador de cookies no puede estar vacio.');
    }
  }

  if ('browserProfile' in partial) {
    if (typeof partial.browserProfile !== 'string') {
      throw new Error('El perfil del navegador debe ser una cadena.');
    }
    if (partial.browserProfile.length > 60) {
      throw new Error('El perfil del navegador es demasiado largo.');
    }
  }

  if ('cookiesFile' in partial && typeof partial.cookiesFile !== 'string') {
    throw new Error('La ruta del archivo de cookies debe ser una cadena.');
  }
  if (typeof partial.cookiesFile === 'string' && partial.cookiesFile.length > 1024) {
    throw new Error('La ruta del archivo de cookies es demasiado larga.');
  }

  if ('platformProfiles' in partial) {
    const value = partial.platformProfiles;
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('Los perfiles por plataforma deben ser un objeto.');
    }
    for (const key of Object.keys(value)) {
      if (!PLATFORM_KEYS.includes(key)) {
        throw new Error(`Plataforma de perfil desconocida: ${key}.`);
      }
      validateProfileValue(value[key], key);
    }
  }

  if ('monitorChannels' in partial && typeof partial.monitorChannels !== 'boolean') {
    throw new Error('El monitor de canales debe ser booleano.');
  }

  if ('channelMonitorHours' in partial) {
    const value = Number(partial.channelMonitorHours);
    if (!Number.isInteger(value) || value < 1 || value > 168) {
      throw new Error('El intervalo de monitorizacion debe estar entre 1 y 168 horas.');
    }
  }

  if ('updateCheck' in partial && typeof partial.updateCheck !== 'boolean') {
    throw new Error('La verificacion de actualizaciones debe ser booleana.');
  }
}

function createStore(downloadsDir) {
  if (store) {
    return store;
  }

  const Store = require('electron-store');
  defaults = buildDefaults(downloadsDir);
  store = new Store({ name: 'config', defaults });
  const existingToken = store.get('bridgeToken');
  store.store = normalizeSettings(store.store, defaults);
  if (typeof existingToken === 'string' && existingToken.length >= 32) {
    store.set('bridgeToken', existingToken);
  }
  ensureBridgeToken();
  return store;
}

function ensureBridgeToken() {
  if (!store) {
    throw new Error('El almacen de ajustes no esta inicializado.');
  }
  const current = store.get('bridgeToken');
  if (typeof current === 'string' && current.length >= 32) {
    return current;
  }
  const token = crypto.randomBytes(24).toString('hex');
  store.set('bridgeToken', token);
  return token;
}

function getBridgeToken() {
  return ensureBridgeToken();
}

function getSettings() {
  if (!store) {
    throw new Error('El almacen de ajustes no esta inicializado.');
  }
  return normalizeSettings(store.store, defaults);
}

function updateSettings(partial) {
  if (!store) {
    throw new Error('El almacen de ajustes no esta inicializado.');
  }

  validatePartial(partial);
  const current = getSettings();
  const merged = normalizeSettings(
    { ...current, ...pickEditable(partial) },
    defaults
  );
  const token = store.get('bridgeToken');
  store.store = merged;
  if (typeof token === 'string' && token.length >= 32) {
    store.set('bridgeToken', token);
  }
  return merged;
}

function setLastUpdateCheck(iso) {
  if (!store) {
    throw new Error('El almacen de ajustes no esta inicializado.');
  }
  const current = getSettings();
  const token = store.get('bridgeToken');
  store.store = { ...current, lastUpdateCheck: String(iso || '') };
  if (typeof token === 'string' && token.length >= 32) {
    store.set('bridgeToken', token);
  }
  return current.lastUpdateCheck;
}

let dataStore = null;

function ensureDataStore() {
  if (dataStore) {
    return dataStore;
  }
  const Store = require('electron-store');
  dataStore = new Store({
    name: 'data',
    defaults: {
      library: [],
      channels: [],
      queue: [],
      seenVideos: []
    }
  });
  return dataStore;
}

function getLibrary() {
  const ds = ensureDataStore();
  const items = ds.get('library');
  return Array.isArray(items) ? items : [];
}

function saveLibrary(items) {
  if (!Array.isArray(items)) {
    throw new Error('La biblioteca debe ser una lista.');
  }
  const ds = ensureDataStore();
  ds.set('library', items);
  return items;
}

function addLibraryItem(item) {
  if (!item || typeof item !== 'object') {
    throw new Error('Elemento de biblioteca invalido.');
  }
  const current = getLibrary();
  const next = [item, ...current.filter((entry) => entry.id !== item.id)].slice(
    0,
    500
  );
  return saveLibrary(next);
}

function removeLibraryItem(id) {
  const current = getLibrary();
  const next = current.filter((entry) => entry.id !== id);
  return saveLibrary(next);
}

function getQueue() {
  const ds = ensureDataStore();
  const items = ds.get('queue');
  if (!Array.isArray(items)) {
    return [];
  }
  return items
    .filter((item) => item && typeof item === 'object' && item.url)
    .map((item) => ({
      ...item,
      status: item.status === 'downloading' ? 'queued' : item.status,
      stage: item.status === 'downloading' ? 'metadata' : item.stage || 'metadata',
      percent: 0,
      size: '',
      speed: '',
      eta: '',
      error: '',
      files: []
    }))
    .slice(0, 100);
}

function saveQueue(items) {
  if (!Array.isArray(items)) {
    throw new Error('La cola debe ser una lista.');
  }
  const ds = ensureDataStore();
  ds.set('queue', items.slice(0, 100));
  return items;
}

function getChannels() {
  const ds = ensureDataStore();
  const items = ds.get('channels');
  return Array.isArray(items) ? items : [];
}

function saveChannels(channels) {
  if (!Array.isArray(channels)) {
    throw new Error('Las suscripciones deben ser una lista.');
  }
  const ds = ensureDataStore();
  ds.set('channels', channels);
  return channels;
}

function getSeenVideos() {
  const ds = ensureDataStore();
  const items = ds.get('seenVideos');
  return Array.isArray(items) ? items : [];
}

function addSeenVideos(ids) {
  if (!Array.isArray(ids)) {
    throw new Error('Los videos vistos deben ser una lista.');
  }
  const ds = ensureDataStore();
  const current = getSeenVideos();
  const known = new Set(current);
  for (const id of ids) {
    if (typeof id === 'string' && id.trim()) {
      known.add(id.trim());
    }
  }
  const next = [...known].slice(-3000);
  ds.set('seenVideos', next);
  return next;
}

function isSeenVideo(id) {
  if (!id) {
    return false;
  }
  return getSeenVideos().includes(String(id));
}

module.exports = {
  BASE_DEFAULTS,
  EDITABLE_KEYS,
  buildDefaults,
  normalizeSettings,
  createStore,
  ensureBridgeToken,
  getBridgeToken,
  getSettings,
  updateSettings,
  setLastUpdateCheck,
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
  isSeenVideo
};
