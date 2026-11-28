'use strict';

const pkg = require('../../package.json');

const APP_NAME = (pkg.build && pkg.build.productName) || 'Tools Download';
const APP_VERSION = pkg.version || '0.0.0';
const APP_ID =
  (pkg.build && pkg.build.appId) || 'com.kevingil12c.toolsdownload';
const APP_AUTHOR = 'Kevin Jesus Coyote Gil (@KevinGil12C / kevscl)';
const APP_WEB = 'https://kevscl.com';
const APP_REPO = 'https://github.com/KevinGil12C/tools-download';
const APP_SUPPORT_EMAIL = 'developer@kevscl.com';
const APP_LICENSE = pkg.license || 'MIT';

const THEMES = ['system', 'light', 'dark'];
const FORMATS = ['mp4', 'mkv', 'webm', 'mp3', 'm4a'];
const QUALITIES = ['2160', '1440', '1080', '720', '480', 'best'];
const SUBTITLE_FORMATS = ['srt', 'vtt', 'ass'];
const DEFAULT_FORMAT = 'mp4';
const DEFAULT_QUALITY = '1080';
const DEFAULT_SUBTITLE_FORMAT = 'srt';
const DEFAULT_SUBTITLE_LANGS = 'es,en';

module.exports = {
  APP_NAME,
  APP_VERSION,
  APP_ID,
  APP_AUTHOR,
  APP_WEB,
  APP_REPO,
  APP_SUPPORT_EMAIL,
  APP_LICENSE,
  THEMES,
  FORMATS,
  QUALITIES,
  SUBTITLE_FORMATS,
  DEFAULT_FORMAT,
  DEFAULT_QUALITY,
  DEFAULT_SUBTITLE_FORMAT,
  DEFAULT_SUBTITLE_LANGS
};
