'use strict';

const path = require('path');
const {
  THEMES,
  FORMATS,
  QUALITIES,
  SUBTITLE_FORMATS,
  DEFAULT_FORMAT,
  DEFAULT_QUALITY,
  DEFAULT_SUBTITLE_FORMAT,
  DEFAULT_SUBTITLE_LANGS
} = require('./constants');

const BASE_DEFAULTS = {
  theme: 'system',
  format: DEFAULT_FORMAT,
  quality: DEFAULT_QUALITY,
  outputDir: '',
  playlist: false,
  compatibility: true,
  subtitles: false,
  subtitleLangs: DEFAULT_SUBTITLE_LANGS,
  subtitleFormat: DEFAULT_SUBTITLE_FORMAT,
  sponsorBlock: false,
  verboseLogs: false
};

const EDITABLE_KEYS = [
  'theme',
  'format',
  'quality',
  'outputDir',
  'playlist',
  'compatibility',
  'subtitles',
  'subtitleLangs',
  'subtitleFormat',
  'sponsorBlock',
  'verboseLogs'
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

function buildDefaults(downloadsDir) {
  return {
    ...BASE_DEFAULTS,
    outputDir: cleanPath(downloadsDir)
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
}

function createStore(downloadsDir) {
  if (store) {
    return store;
  }

  const Store = require('electron-store');
  defaults = buildDefaults(downloadsDir);
  store = new Store({ name: 'config', defaults });
  store.store = normalizeSettings(store.store, defaults);
  return store;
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
  store.store = merged;
  return merged;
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
      channels: []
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

module.exports = {
  BASE_DEFAULTS,
  EDITABLE_KEYS,
  buildDefaults,
  normalizeSettings,
  createStore,
  getSettings,
  updateSettings,
  getLibrary,
  saveLibrary,
  addLibraryItem,
  removeLibraryItem,
  getChannels,
  saveChannels
};
