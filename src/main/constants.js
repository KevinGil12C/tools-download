'use strict';

const pkg = require('../../package.json');

const APP_NAME = (pkg.build && pkg.build.productName) || 'Tools Download';
const APP_VERSION = pkg.version || '0.0.0';
const APP_ID =
  (pkg.build && pkg.build.appId) || 'com.kevingil12c.toolsdownload';
const APP_AUTHOR = 'Kevin Jesus Coyote Gil (@KevinGil12C / kevscl)';
const APP_WEB = 'https://kevscl.com';
const APP_REPO = 'https://github.com/KevinGil12C/tools-download';
const APP_UPDATE_MANIFEST_URL =
  'https://raw.githubusercontent.com/KevinGil12C/tools-download/main/version.json';
const APP_SUPPORT_EMAIL = 'developer@kevscl.com';
const APP_LICENSE = pkg.license || 'MIT';

const THEMES = ['system', 'light', 'dark'];
const FORMATS = ['mp4', 'mkv', 'webm', 'mp3', 'm4a'];
const QUALITIES = ['2160', '1440', '1080', '720', '480', 'best'];
const AUDIO_QUALITIES = ['320K', '256K', '192K', '128K'];
const DEFAULT_AUDIO_QUALITY = '320K';
const SUBTITLE_FORMATS = ['srt', 'vtt', 'ass'];
const COOKIE_BROWSERS = [
  'none',
  'chrome',
  'edge',
  'firefox',
  'brave',
  'opera',
  'vivaldi',
  'chromium',
  'safari',
  'librewolf'
];
const PLATFORM_KEYS = [
  'youtube',
  'tiktok',
  'instagram',
  'soundcloud',
  'facebook',
  'other'
];
const DEFAULT_FORMAT = 'mp4';
const DEFAULT_QUALITY = '1080';
const DEFAULT_SUBTITLE_FORMAT = 'srt';
const DEFAULT_SUBTITLE_LANGS = 'es,en';
const DEFAULT_COOKIE_BROWSER = 'none';
const DEFAULT_COOKIES_FILE = '';
const DEFAULT_PLATFORM_PROFILES = {
  youtube: {
    format: 'mp4',
    quality: '1080',
    compatibility: true,
    subs: false,
    audioQuality: DEFAULT_AUDIO_QUALITY,
    subLangs: 'es,en'
  },
  tiktok: {
    format: 'mp4',
    quality: 'best',
    compatibility: false,
    subs: false,
    audioQuality: DEFAULT_AUDIO_QUALITY,
    subLangs: 'es,en'
  },
  instagram: {
    format: 'mp4',
    quality: 'best',
    compatibility: false,
    subs: false,
    audioQuality: DEFAULT_AUDIO_QUALITY,
    subLangs: 'es,en'
  },
  soundcloud: {
    format: 'mp3',
    quality: 'best',
    compatibility: false,
    subs: false,
    audioQuality: DEFAULT_AUDIO_QUALITY,
    subLangs: 'es,en'
  },
  facebook: {
    format: 'mp4',
    quality: '720',
    compatibility: true,
    subs: false,
    audioQuality: DEFAULT_AUDIO_QUALITY,
    subLangs: 'es,en'
  },
  other: {
    format: 'mp4',
    quality: '1080',
    compatibility: true,
    subs: false,
    audioQuality: DEFAULT_AUDIO_QUALITY,
    subLangs: 'es,en'
  }
};

module.exports = {
  APP_NAME,
  APP_VERSION,
  APP_ID,
  APP_AUTHOR,
  APP_WEB,
  APP_REPO,
  APP_UPDATE_MANIFEST_URL,
  APP_SUPPORT_EMAIL,
  APP_LICENSE,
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
};
