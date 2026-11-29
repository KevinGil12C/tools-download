'use strict';

const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const {
  FORMATS,
  QUALITIES,
  AUDIO_QUALITIES,
  DEFAULT_AUDIO_QUALITY,
  SUBTITLE_FORMATS,
  COOKIE_BROWSERS,
  DEFAULT_SUBTITLE_FORMAT,
  DEFAULT_SUBTITLE_LANGS,
  DEFAULT_COOKIES_FILE
} = require('./constants');
const { normalizeUrl } = require('./cli');

const AUDIO_FORMATS = new Set(['mp3', 'm4a']);
const RESULT_EXTENSIONS = new Set([
  '.mp4',
  '.mkv',
  '.webm',
  '.mov',
  '.avi',
  '.flv',
  '.m4v',
  '.mp3',
  '.m4a',
  '.wav',
  '.srt',
  '.vtt',
  '.ass'
]);
const COMPATIBILITY_ARGS = [
  '-c:v libx264',
  '-preset veryfast',
  '-crf 20',
  '-pix_fmt yuv420p',
  '-c:a aac',
  '-b:a 192k',
  '-movflags +faststart',
  '-threads 2'
].join(' ');
const REMUX_COMPATIBILITY_ARGS = [
  '-c copy',
  '-movflags +faststart',
  '-threads 2'
].join(' ');

const DEFAULT_TIMEOUT_MS = 600000;
const POSTPROCESS_TIMEOUT_MS = 900000;
const SOCKET_TIMEOUT_SECONDS = 60;
const MAX_FORBIDDEN_RETRIES = 1;
const FORBIDDEN_RETRY_DELAY_MS = 1500;
const NO_COMPATIBLE_FORMAT_RE =
  /requested format is not available|no matching format found/i;
const DEFAULT_SPONSORBLOCK_CATEGORIES = 'sponsor,selfpromo,interaction';
const EXPORT_FIELDS = [
  'index',
  'id',
  'title',
  'url',
  'uploader',
  'duration',
  'viewCount',
  'uploadDate'
];

function sanitizePlaylistItems(value) {
  if (typeof value !== 'string') {
    return '';
  }
  const cleaned = value.replace(/\s+/g, '');
  if (!cleaned) {
    return '';
  }
  if (!/^[0-9,:-]+$/.test(cleaned)) {
    throw new Error(
      'Seleccion de items invalida. Usa numeros, comas o rangos (ej. 1,3,5-8).'
    );
  }
  return cleaned;
}

function sanitizeSponsorBlock(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return DEFAULT_SPONSORBLOCK_CATEGORIES;
  }
  const cleaned = value.replace(/\s+/g, '').toLowerCase();
  if (!/^[a-z0-9_,.-]+$/.test(cleaned)) {
    return DEFAULT_SPONSORBLOCK_CATEGORIES;
  }
  return cleaned;
}

function sanitizeCookiesFromBrowser(value, profile = '') {
  const raw = typeof value === 'string' ? value.trim() : '';
  if (!raw) {
    return '';
  }
  const parts = raw.split(':');
  const browser = parts[0].trim().toLowerCase();
  if (browser === 'none' || !COOKIE_BROWSERS.includes(browser)) {
    return '';
  }
  const inlineProfile = parts.slice(1).join(':').trim().replace(/[\r\n]+/g, ' ').slice(0, 60);
  const extraProfile = typeof profile === 'string' ? profile.trim().replace(/[\r\n]+/g, ' ').slice(0, 60) : '';
  const selected = inlineProfile || extraProfile;
  return selected ? `${browser}:${selected}` : browser;
}

function sanitizeCookiesFile(value) {
  const raw =
    typeof value === 'string'
      ? value.trim().replace(/^["']|["']$/g, '').trim()
      : '';
  if (!raw || raw === DEFAULT_COOKIES_FILE) {
    return '';
  }
  const resolved = path.resolve(raw);
  let stats;
  try {
    stats = fs.statSync(resolved);
  } catch (_error) {
    throw new Error(`Archivo de cookies no encontrado: ${resolved}`);
  }
  if (!stats.isFile()) {
    throw new Error(`La ruta de cookies no es un archivo: ${resolved}`);
  }
  return resolved;
}

function friendlyErrorMessage(text, options = {}) {
  const detail = String(text || '').trim();
  if (!detail) {
    return '';
  }
  const url = String(options.url || '');
  const isTwitter =
    /\[twitter\]|twitter\.com/i.test(detail) ||
    /(?:^|\/\/)www\.(?:x|twitter)\.com/i.test(url) ||
    /(?:^|\/\/)x\.com/i.test(url);
  const isBlocked =
    /No video could be found in this tweet|Video #\d+ is unavailable|TweetTombstone|age[- ]restricted|sensitive/i.test(
      detail
    );
  const isInstagram =
    /\[instagram\]|instagram\.com/i.test(detail) ||
    /instagram\.com/i.test(url);
  const isInstagramLoginRequired =
    /redirected to the login page|rate-limit|exceeded the rate-limit|use --cookies/i.test(
      detail
    );
  if (isInstagram && isInstagramLoginRequired) {
    const cookieHint = options.cookiesFile
      ? 'El archivo de cookies configurado no tuvo acceso; verifica que pertenezca a una cuenta con acceso al reel.'
      : options.cookiesFromBrowser
        ? 'Prueba con Firefox o con un archivo cookies.txt; en Windows las cookies de Chromium/Edge pueden fallar.'
        : 'En Ajustes elige Cookies del navegador o un archivo cookies.txt de una cuenta autorizada.';
    return [
      'Instagram limitó el acceso anónimo y redirigió el reel a la página de inicio de sesión.',
      'Abre el enlace con una cuenta que pueda ver el reel y comprueba que sea público.',
      cookieHint,
      'Si el reel es privado o tu cuenta no tiene acceso, no se puede descargar desde esta sesión.'
    ].join(' ');
  }
  if (!isTwitter || !isBlocked) {
    return detail;
  }
  const cookieHint = options.cookiesFile
    ? 'El archivo de cookies configurado no tuvo acceso; revisa que corresponda a la cuenta correcta.'
    : options.cookiesFromBrowser
      ? 'Prueba con Firefox o con un archivo cookies.txt; en Windows las cookies de Chromium/Edge pueden fallar.'
      : 'En Ajustes elige Firefox en Cookies del navegador o un archivo cookies.txt; en Windows las cookies de Chromium/Edge pueden fallar.';
  return [
    'X/Twitter no expone este video sin una sesión autorizada: puede estar marcado como sensible, restringido por edad o haber sido eliminado.',
    'Abre el enlace en X con una cuenta que tenga permitido ver contenido sensible y comprueba que el video sea público.',
    cookieHint,
    'Usa el enlace directo del tweet sin el sufijo /video/1 y actualiza yt-dlp desde Ajustes.'
  ].join(' ');
}

function formatFailureMessage(errorLines, code, options) {
  const detail = errorLines.slice(-8).join('\n').trim();
  const friendly = friendlyErrorMessage(detail, options);
  if (!friendly || friendly === detail) {
    return detail || `yt-dlp termino con codigo ${code}.`;
  }
  const first =
    detail
      .split('\n')
      .find((line) => /ERROR:/i.test(line)) || detail.split('\n')[0];
  return `yt-dlp termino con codigo ${code}. ${friendly} Motivo de yt-dlp: ${first}`;
}

function cleanupPartialFiles(outputDir, since) {
  try {
    const entries = fs.readdirSync(outputDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile() || !/\.(part|ytdl)(\.|$)/i.test(entry.name)) {
        continue;
      }
      const fullPath = path.join(outputDir, entry.name);
      const stats = fs.statSync(fullPath);
      if (stats.mtimeMs >= Number(since || 0) - 2000) {
        fs.unlinkSync(fullPath);
      }
    }
  } catch (_error) {}
}

function binaryCandidates() {
  const candidates = [];
  if (process.resourcesPath) {
    candidates.push(path.join(process.resourcesPath, 'bin'));
  }
  candidates.push(path.join(__dirname, '..', '..', 'resources', 'bin'));
  return candidates.filter((dir, index, all) => all.indexOf(dir) === index);
}

function resolveBinaries() {
  for (const dir of binaryCandidates()) {
    const binaries = {
      binDir: dir,
      ytDlp: path.join(dir, 'yt-dlp.exe'),
      ffmpeg: path.join(dir, 'ffmpeg.exe'),
      ffprobe: path.join(dir, 'ffprobe.exe')
    };
    const ready = [binaries.ytDlp, binaries.ffmpeg, binaries.ffprobe].every(
      (file) => fs.existsSync(file) && fs.statSync(file).isFile()
    );
    if (ready) {
      return binaries;
    }
  }

  throw new Error(
    'No se encontraron los binarios en resources/bin. Ejecuta npm run fetch:bin.'
  );
}

function normalizeDownloadOptions(options = {}) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) {
    throw new Error('Las opciones de descarga deben ser un objeto.');
  }

  const url = normalizeUrl(options.url || '');
  const format = String(options.format || 'mp4').trim().toLowerCase();
  if (!FORMATS.includes(format)) {
    throw new Error(`Formato invalido. Usa: ${FORMATS.join(', ')}.`);
  }

  const quality = String(options.quality || '1080').trim().toLowerCase();
  if (!QUALITIES.includes(quality)) {
    throw new Error(`Calidad invalida. Usa: ${QUALITIES.join(', ')}.`);
  }
  const audioQuality = String(options.audioQuality || DEFAULT_AUDIO_QUALITY)
    .trim()
    .toUpperCase();
  if (!AUDIO_QUALITIES.includes(audioQuality)) {
    throw new Error(`Calidad de audio invalida. Usa: ${AUDIO_QUALITIES.join(', ')}.`);
  }

  const outputDirValue =
    typeof options.outputDir === 'string' ? options.outputDir.trim() : '';
  if (!outputDirValue) {
    throw new Error('La carpeta de salida es obligatoria.');
  }

  const timeoutMs = Number(options.timeoutMs);
  const subtitleFormat = String(
    options.subtitleFormat || DEFAULT_SUBTITLE_FORMAT
  )
    .trim()
    .toLowerCase();
  const subLangs =
    typeof options.subLangs === 'string' && options.subLangs.trim()
      ? options.subLangs.trim()
      : typeof options.subtitleLangs === 'string' &&
          options.subtitleLangs.trim()
        ? options.subtitleLangs.trim()
        : DEFAULT_SUBTITLE_LANGS;

  const playlistItems = sanitizePlaylistItems(options.playlistItems || '');
  const sponsorBlock = Boolean(options.sponsorBlock);
  const sponsorBlockCategories = sanitizeSponsorBlock(
    options.sponsorBlockCategories
  );
  const subtitlesOnly = Boolean(options.subtitlesOnly);
  const resumeDownloads = options.resumeDownloads !== false;
  const downloadArchive =
    typeof options.downloadArchive === 'string' && options.downloadArchive.trim()
      ? path.resolve(options.downloadArchive.trim())
      : '';
  const cookiesFromBrowser = sanitizeCookiesFromBrowser(
    options.cookiesFromBrowser,
    options.browserProfile
  );
  const cookiesFile = sanitizeCookiesFile(options.cookiesFile);

  return {
    url,
    format,
    quality,
    audioQuality,
    outputDir: path.resolve(outputDirValue),
    playlist: Boolean(options.playlist || playlistItems),
    playlistItems,
    resumeDownloads,
    downloadArchive,
    compatibility: options.compatibility !== false,
    compatibilityStrict: options.compatibilityStrict !== false,
    subs: Boolean(options.subs || options.subtitles || subtitlesOnly),
    subtitlesOnly,
    subLangs,
    subtitleFormat: SUBTITLE_FORMATS.includes(subtitleFormat)
      ? subtitleFormat
      : DEFAULT_SUBTITLE_FORMAT,
    sponsorBlock,
    sponsorBlockCategories,
    cookiesFromBrowser,
    cookiesFile,
    verboseLogs: Boolean(options.verboseLogs),
    timeoutMs:
      Number.isFinite(timeoutMs) && timeoutMs > 0
        ? timeoutMs
        : DEFAULT_TIMEOUT_MS,
    pathLogFile:
      typeof options.pathLogFile === 'string' && options.pathLogFile.trim()
        ? path.resolve(options.pathLogFile.trim())
        : path.join(
            path.resolve(outputDirValue),
            `.td-paths-${process.pid}-${Date.now()}-${Math.random()
              .toString(36)
              .slice(2)}.txt`
          )
  };
}

function formatSelector(quality) {
  const maxHeight = quality === 'best' ? '' : `[height<=${quality}]`;
  return [
    `bestvideo${maxHeight}[vcodec^=avc1]+bestaudio[acodec^=mp4a]`,
    `bestvideo${maxHeight}+bestaudio`,
    `best${maxHeight}`,
    'best'
  ].join('/');
}

function compatibleSelector(quality) {
  const maxHeight = quality === 'best' ? '' : `[height<=${quality}]`;
  return [
    `bestvideo${maxHeight}[vcodec^=avc1]+bestaudio[acodec^=mp4a]`,
    `best${maxHeight}[vcodec^=avc1][acodec^=mp4a]`,
    'best[vcodec^=avc1][acodec^=mp4a]'
  ].join('/');
}

function webmSelector(quality) {
  const maxHeight = quality === 'best' ? '' : `[height<=${quality}]`;
  return [
    `bestvideo${maxHeight}[vcodec^=vp9]+bestaudio[acodec^=opus]`,
    `bestvideo${maxHeight}+bestaudio`,
    `best${maxHeight}`,
    'best'
  ].join('/');
}

function buildArgs(options, binaries) {
  const template = options.playlist
    ? '%(playlist_index)s - %(title)s [%(id)s].%(ext)s'
    : '%(title)s [%(id)s].%(ext)s';
  const pathLogFile =
    options.pathLogFile ||
    path.join(
      options.outputDir,
      `.td-paths-${process.pid}-${Date.now()}-${Math.random()
        .toString(36)
        .slice(2)}.txt`
    );

  const args = [
    '--ignore-config',
    '--no-warnings',
    '--newline',
    '--no-colors',
    '--color',
    'never',
    '--no-simulate',
    '--print-to-file',
    'after_move:%(filepath)s',
    String(pathLogFile).replace(/%/g, '%%'),
    '--retries',
    '3',
    '--socket-timeout',
    String(SOCKET_TIMEOUT_SECONDS),
    ...(options.resumeDownloads !== false
      ? ['--continue', '--no-overwrites']
      : []),
    ...(options.downloadArchive
      ? ['--download-archive', options.downloadArchive]
      : []),
    '--ffmpeg-location',
    binaries.binDir,
    '-o',
    path.join(options.outputDir, template),
    options.playlist ? '--yes-playlist' : '--no-playlist'
  ];

  if (options.cookiesFile) {
    args.push('--cookies', options.cookiesFile);
  } else if (options.cookiesFromBrowser) {
    args.push('--cookies-from-browser', options.cookiesFromBrowser);
  }

  if (options.playlist && options.playlistItems) {
    args.push('--playlist-items', options.playlistItems);
  }

  if (options.subtitlesOnly) {
    args.push(
      '--skip-download',
      '--write-subs',
      '--write-auto-subs',
      '--sub-langs',
      options.subLangs || DEFAULT_SUBTITLE_LANGS,
      '--convert-subs',
      options.subtitleFormat || DEFAULT_SUBTITLE_FORMAT
    );
  } else if (AUDIO_FORMATS.has(options.format)) {
    args.push(
      '-f',
      'bestaudio/best',
      '-x',
      '--audio-format',
      options.format,
      '--audio-quality',
      options.audioQuality || DEFAULT_AUDIO_QUALITY
    );
  } else {
    const strictCompatibility =
      options.format === 'mp4' &&
      options.compatibility !== false &&
      options.compatibilityStrict !== false;
    const selector =
      options.format === 'webm'
        ? webmSelector(options.quality)
        : strictCompatibility
          ? compatibleSelector(options.quality)
          : formatSelector(options.quality);
    args.push('-f', selector, '--merge-output-format', options.format);

    if (options.format === 'mp4') {
      if (options.compatibility !== false) {
        args.push(
          '--recode-video',
          'mp4',
          '--postprocessor-args',
          `ffmpeg:${strictCompatibility ? REMUX_COMPATIBILITY_ARGS : COMPATIBILITY_ARGS}`
        );
      } else {
        args.push('--remux-video', 'mp4');
      }
    } else {
      args.push('--remux-video', options.format);
    }
  }

  if (!options.subtitlesOnly && options.subs) {
    args.push(
      '--write-subs',
      '--write-auto-subs',
      '--sub-langs',
      options.subLangs || DEFAULT_SUBTITLE_LANGS,
      '--convert-subs',
      options.subtitleFormat || DEFAULT_SUBTITLE_FORMAT
    );
  }

  if (!options.subtitlesOnly && options.sponsorBlock) {
    args.push(
      '--sponsorblock-remove',
      options.sponsorBlockCategories || DEFAULT_SPONSORBLOCK_CATEGORIES
    );
  }

  args.push(options.url);
  return args;
}

function parseProgressLine(line) {
  const match = line.match(
    /^\[download\]\s+(\d+(?:\.\d+)?)%\s+of\s+~?([\d.]+\s*[A-Za-z]+)(?:\s+at\s+(\S+))?(?:\s+ETA\s+(\S+))?/i
  );
  if (!match) {
    return null;
  }
  const speed = match[3] && !/^unknown$/i.test(match[3]) ? match[3] : '';
  const eta = match[4] && !/^unknown$/i.test(match[4]) ? match[4] : '';
  return {
    percent: Number(match[1]),
    size: match[2],
    speed,
    eta,
    raw: line
  };
}

function inferLevel(line) {
  if (/^(ERROR:|\[[^\]]*error[^\]]*\])/i.test(line)) {
    return 'error';
  }
  if (/^WARNING:/i.test(line)) {
    return 'warning';
  }
  return 'info';
}

function extractPaths(line) {
  const destination = line.match(/^\[[^\]]+\]\s+Destination:\s*(.+)$/i);
  const merged = line.match(
    /^\[(?:ffmpeg|Merger)\]\s+Merging formats into\s+"?(.+?)"?\s*$/i
  );
  const moved = line.match(/^\[MoveFile\]\s+.+?\s+->\s+(.+)$/i);
  const cached = line.match(
    /^\[download\]\s+(.+?)\s+has already been downloaded/i
  );

  if (cached) {
    return [cached[1].trim().replace(/^"|"$/g, '')];
  }
  if (destination) {
    return [destination[1].trim().replace(/^"|"$/g, '')];
  }
  if (merged) {
    return [merged[1].trim().replace(/^"|"$/g, '')];
  }
  if (moved) {
    return [moved[1].trim().replace(/^"|"$/g, '')];
  }
  return [];
}

async function findRecentFiles(outputDir, since) {
  try {
    const entries = await fs.promises.readdir(outputDir, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
      if (!entry.isFile()) {
        continue;
      }
      if (!RESULT_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
        continue;
      }
      const fullPath = path.join(outputDir, entry.name);
      const stats = await fs.promises.stat(fullPath);
      if (stats.mtimeMs >= since && stats.size > 0) {
        files.push(fullPath);
      }
    }
    return files.sort();
  } catch (_error) {
    return [];
  }
}

async function readPrintedPaths(filePath) {
  if (!filePath) {
    return [];
  }
  try {
    const text = await fs.promises.readFile(filePath, 'utf8');
    return text
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  } catch (_error) {
    return [];
  }
}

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

class Download extends EventEmitter {
  constructor(options) {
    super();
    this.on('error', () => {});
    this.options = normalizeDownloadOptions(options);
    this.cancelled = false;
    this.settled = false;
    this.files = [];
    this.child = null;
    this.timer = null;
    this.retryTimer = null;
    this.retriesUsed = 0;
    this.compatibilityFallbackUsed = false;
    this.inPostProcessing = false;
    this.sawForbidden = false;
    this.startedAt = 0;
    this.buffer = '';
    this.errorLines = [];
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
    this.clearTimer();
    this.cleanupPathLog();
    if (this.startedAt > 0) {
      cleanupPartialFiles(this.options.outputDir, this.startedAt);
    }
    const failure =
      error instanceof Error
        ? error
        : new Error(String(error || 'Error desconocido del descargador.'));
    this.emit('error', failure);
    this.rejectPromise(failure);
  }

  succeed(files) {
    if (this.settled) {
      return;
    }
    this.settled = true;
    this.clearTimer();
    this.cleanupPathLog();
    if (this.startedAt > 0) {
      cleanupPartialFiles(this.options.outputDir, this.startedAt);
    }
    let totalBytes = 0;
    for (const file of files) {
      try {
        totalBytes += fs.statSync(file).size || 0;
      } catch (_error) {
        // ignore stat errors
      }
    }
    const result = {
      files,
      totalBytes,
      format: this.options.format,
      quality: this.options.quality,
      cancelled: false
    };
    this.emit('done', result);
    this.resolvePromise(result);
  }

  clearTimer() {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.retryTimer) {
      clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
  }

  cleanupPathLog() {
    const filePath = this.options && this.options.pathLogFile;
    if (!filePath) {
      return;
    }
    try {
      fs.unlinkSync(filePath);
    } catch (_error) {
      // ignore cleanup errors
    }
  }

  resetTimer() {
    this.clearTimer();
    if (this.settled || this.options.timeoutMs <= 0) {
      return;
    }
    const timeoutMs = this.inPostProcessing
      ? Math.max(this.options.timeoutMs, POSTPROCESS_TIMEOUT_MS)
      : this.options.timeoutMs;
    this.timer = setTimeout(() => {
      this.cancelled = true;
      killProcessTree(this.child);
      this.fail(new Error('Tiempo de espera agotado sin respuesta del descargador.'));
    }, timeoutMs);
  }

  handleLine(line) {
    const text = line.trim();
    if (!text) {
      return;
    }

    if (
      /^\[ffmpeg\]|^\[Merger\]|^\[VideoConvertor\]|^\[postprocessor\]|Post-processing|Post-process/i.test(
        text
      )
    ) {
      this.inPostProcessing = true;
    }

    this.resetTimer();

    const progress = parseProgressLine(text);
    if (progress) {
      this.emit('progress', progress);
      return;
    }

    this.emit('log', { level: inferLevel(text), message: text });

    if (/^ERROR:/i.test(text)) {
      this.errorLines.push(text);
      this.errorLines = this.errorLines.slice(-12);
    }

    if (/HTTP Error 403|403:\s*Forbidden/i.test(text)) {
      this.sawForbidden = true;
    }

    for (const file of extractPaths(text)) {
      if (file && !this.files.includes(file)) {
        this.files.push(file);
      }
    }
  }

  consume(chunk) {
    this.buffer += chunk.toString('utf8');
    const lines = this.buffer.split(/\r?\n/);
    this.buffer = lines.pop() || '';
    for (const line of lines) {
      this.handleLine(line);
    }
  }

  flushBuffer() {
    if (this.buffer.trim()) {
      this.handleLine(this.buffer);
    }
    this.buffer = '';
  }

  abort() {
    if (this.settled) {
      return false;
    }
    this.cancelled = true;
    killProcessTree(this.child);
    this.fail(new Error('Descarga cancelada por el usuario.'));
    return true;
  }

  async start() {
    if (this.promiseStarted) {
      return this.promise;
    }
    this.promiseStarted = true;
    this.startedAt = Date.now() - 2000;

    try {
      await fs.promises.mkdir(this.options.outputDir, { recursive: true });
      this.binaries = resolveBinaries();
      this.args = buildArgs(this.options, this.binaries);
      const args = this.args;
      this.command = [this.binaries.ytDlp, ...args]
        .map((part) => (/\s/.test(part) ? `"${part}"` : part))
        .join(' ');
      this.emit('command', { command: this.command, args });
      if (this.options.cookiesFile && this.options.cookiesFromBrowser) {
        this.emit('log', {
          level: 'warning',
          message: 'Archivo de cookies activo: tiene prioridad sobre el navegador.'
        });
      }
      if (this.options.verboseLogs) {
        this.emit('log', { level: 'info', message: `CMD: ${this.command}` });
      }

      this.spawnChild();
    } catch (error) {
      this.fail(error);
    }

    return this.promise;
  }

  scheduleRetry(delayMs, rebuildArgs = false) {
    this.retryTimer = setTimeout(() => {
      this.retryTimer = null;
      if (this.settled || this.cancelled) {
        return;
      }
      try {
        if (rebuildArgs) {
          this.args = buildArgs(this.options, this.binaries);
          this.command = [this.binaries.ytDlp, ...this.args]
            .map((part) => (/\s/.test(part) ? `"${part}"` : part))
            .join(' ');
          this.emit('command', { command: this.command, args: this.args });
        }
        this.spawnChild();
      } catch (error) {
        this.fail(error);
      }
    }, delayMs);
  }

  spawnChild() {
    this.errorLines = [];
    this.inPostProcessing = false;
    this.child = spawn(this.binaries.ytDlp, this.args, {
      cwd: this.options.outputDir,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: false
    });

    this.resetTimer();
    this.child.stdout.on('data', (chunk) => this.consume(chunk));
    this.child.stderr.on('data', (chunk) => this.consume(chunk));
    this.child.on('error', (error) => {
      this.fail(new Error(`No se pudo ejecutar yt-dlp: ${error.message}`));
    });
    this.child.on('close', async (code, signal) => {
      this.clearTimer();
      this.flushBuffer();
      if (this.settled) {
        return;
      }
      if (this.cancelled || signal) {
        this.fail(new Error('Descarga cancelada por el usuario.'));
        return;
      }
      if (code !== 0) {
        const errorText = this.errorLines.join('\n');
        if (
          this.options.format === 'mp4' &&
          this.options.compatibility !== false &&
          this.options.compatibilityStrict &&
          !this.compatibilityFallbackUsed &&
          NO_COMPATIBLE_FORMAT_RE.test(errorText)
        ) {
          this.compatibilityFallbackUsed = true;
          this.options.compatibilityStrict = false;
          this.sawForbidden = false;
          this.files = [];
          this.emit('log', {
            level: 'warning',
            message:
              'No hay una versión H.264/AAC compatible. Reintentando con transcodificación...'
          });
          this.scheduleRetry(FORBIDDEN_RETRY_DELAY_MS, true);
          return;
        }
        if (
          this.sawForbidden &&
          this.retriesUsed < MAX_FORBIDDEN_RETRIES &&
          !this.cancelled
        ) {
          this.retriesUsed += 1;
          this.sawForbidden = false;
          this.files = [];
          this.emit('log', {
            level: 'warning',
            message: `HTTP 403 del servidor. Reintentando descarga (${this.retriesUsed}/${MAX_FORBIDDEN_RETRIES})...`
          });
          this.scheduleRetry(FORBIDDEN_RETRY_DELAY_MS);
          return;
        }
        this.fail(formatFailureMessage(this.errorLines, code, this.options));
        return;
      }

      const printed = await readPrintedPaths(this.options.pathLogFile);
      const candidates = [...printed, ...this.files].map((file) =>
        path.isAbsolute(file)
          ? path.resolve(file)
          : path.resolve(this.options.outputDir, file)
      );
      const known = candidates.filter((file) => {
        try {
          return fs.statSync(file).isFile();
        } catch (_error) {
          return false;
        }
      });
      let files = [...new Set(known)];
      if (files.length === 0) {
        const recent = await findRecentFiles(
          this.options.outputDir,
          this.startedAt
        );
        files = [...new Set(recent)];
      }
      this.cleanupPathLog();
      this.succeed(files);
    });
  }
}

function createDownload(options) {
  return new Download(options);
}

function extractMetadata(options = {}) {
  return new Promise((resolve, reject) => {
    let url;
    try {
      url = normalizeUrl(options.url || '');
    } catch (error) {
      reject(error);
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
      '--ignore-config',
      '--no-warnings',
      '--dump-single-json',
      '--socket-timeout',
      String(SOCKET_TIMEOUT_SECONDS)
    ];

    if (options.playlist || options.flatPlaylist) {
      args.push('--flat-playlist', '--yes-playlist');
    } else {
      args.push('--no-playlist');
    }

    const limit = Number(options.limit);
    if (Number.isInteger(limit) && limit > 0) {
      args.push('--playlist-end', String(limit));
    }

    args.push(url);

    const child = spawn(binaries.ytDlp, args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: false
    });

    let stdout = '';
    let stderr = '';
    const timeoutMs =
      Number.isFinite(Number(options.timeoutMs)) &&
      Number(options.timeoutMs) > 0
        ? Number(options.timeoutMs)
        : 60000;

    const timer = setTimeout(() => {
      killProcessTree(child);
      reject(new Error('Tiempo de espera agotado al extraer metadatos.'));
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(new Error(`No se pudo ejecutar yt-dlp: ${error.message}`));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        const detail = stderr.trim() || `yt-dlp termino con codigo ${code}.`;
        reject(new Error(detail));
        return;
      }
      try {
        resolve(JSON.parse(stdout));
      } catch (_error) {
        reject(new Error('No se pudo analizar el JSON de metadatos devuelto por yt-dlp.'));
      }
    });
  });
}

function normalizeEntry(entry, index, fallbackUploader) {
  const id = entry && entry.id ? String(entry.id) : '';
  let entryUrl = (entry && (entry.webpage_url || entry.url)) || '';
  if (entryUrl && !/^https?:\/\//i.test(entryUrl) && id) {
    entryUrl = `https://www.youtube.com/watch?v=${id}`;
  }
  const thumbnails = Array.isArray(entry && entry.thumbnails)
    ? entry.thumbnails
    : [];
  const thumbnail =
    (entry && entry.thumbnail) ||
    (thumbnails.length ? thumbnails[thumbnails.length - 1].url : '') ||
    '';

  return {
    index: Number(entry && entry.playlist_index) || index + 1,
    id,
    title: (entry && entry.title) || `Elemento ${index + 1}`,
    url: entryUrl,
    uploader:
      (entry && (entry.uploader || entry.channel)) || fallbackUploader || '',
    duration: Number(entry && entry.duration) || 0,
    viewCount: Number(entry && entry.view_count) || 0,
    uploadDate: (entry && entry.upload_date) || '',
    thumbnail
  };
}

async function fetchPlaylistOrChannel(options = {}) {
  const limit =
    Number.isInteger(Number(options.limit)) && Number(options.limit) > 0
      ? Number(options.limit)
      : 50;
  const raw = await extractMetadata({
    url: options.url,
    flatPlaylist: true,
    playlist: true,
    limit,
    timeoutMs: options.timeoutMs || 60000
  });

  const fallbackUploader =
    raw.uploader || raw.channel || raw.playlist_uploader || '';
  const rawEntries = Array.isArray(raw.entries)
    ? raw.entries.filter(Boolean)
    : [raw];
  const entries = rawEntries.map((item, idx) =>
    normalizeEntry(item, idx, fallbackUploader)
  );

  return {
    id: raw.id || '',
    title: raw.title || raw.channel || 'Lista multimedia',
    uploader: fallbackUploader,
    channelUrl: raw.channel_url || raw.uploader_url || raw.webpage_url || '',
    type: raw._type || (Array.isArray(raw.entries) ? 'playlist' : 'video'),
    count: entries.length,
    entries
  };
}

function downloadSubtitles(options = {}) {
  return createDownload({
    ...options,
    subtitlesOnly: true,
    subs: true
  });
}

function escapeCsvCell(value) {
  const text = value === null || value === undefined ? '' : String(value);
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function formatMetadataExport(entries, format = 'json', fields = EXPORT_FIELDS) {
  const list = Array.isArray(entries) ? entries : [];
  const selectedFields =
    Array.isArray(fields) && fields.length > 0
      ? fields.filter((field) => EXPORT_FIELDS.includes(field))
      : EXPORT_FIELDS;
  const activeFields = selectedFields.length ? selectedFields : EXPORT_FIELDS;
  const normalizedFormat = String(format || 'json').trim().toLowerCase();

  const projected = list.map((item) => {
    const row = {};
    for (const field of activeFields) {
      row[field] = item && item[field] !== undefined ? item[field] : '';
    }
    return row;
  });

  if (normalizedFormat === 'json') {
    return {
      extension: 'json',
      content: `${JSON.stringify(projected, null, 2)}\n`
    };
  }

  if (normalizedFormat === 'csv') {
    const header = activeFields.map(escapeCsvCell).join(',');
    const rows = projected.map((row) =>
      activeFields.map((field) => escapeCsvCell(row[field])).join(',')
    );
    return {
      extension: 'csv',
      content: `\uFEFF${[header, ...rows].join('\r\n')}\r\n`
    };
  }

  if (normalizedFormat === 'excel' || normalizedFormat === 'xls') {
    const escapeXml = (val) =>
      String(val === null || val === undefined ? '' : val)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

    const headerCells = activeFields
      .map((field) => `<Cell><Data ss:Type="String">${escapeXml(field)}</Data></Cell>`)
      .join('');
    const bodyRows = projected
      .map((row) => {
        const cells = activeFields
          .map((field) => {
            const val = row[field];
            const type = typeof val === 'number' && Number.isFinite(val) ? 'Number' : 'String';
            return `<Cell><Data ss:Type="${type}">${escapeXml(val)}</Data></Cell>`;
          })
          .join('');
        return `<Row>${cells}</Row>`;
      })
      .join('\r\n');

    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<?mso-application progid="Excel.Sheet"?>',
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">',
      '<Worksheet ss:Name="ToolsDownload">',
      '<Table>',
      `<Row>${headerCells}</Row>`,
      bodyRows,
      '</Table>',
      '</Worksheet>',
      '</Workbook>'
    ].join('\r\n');

    return {
      extension: 'xls',
      content: xml
    };
  }

  throw new Error(`Formato de exportacion invalido: ${format}. Usa json, csv o excel.`);
}

function runBinaryCommand(executable, args, timeoutMs = 15000) {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, {
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: false
    });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      killProcessTree(child);
      reject(new Error('Tiempo de espera agotado al ejecutar el binario.'));
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString('utf8');
    });
    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString('utf8');
    });
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout: stdout.trim(), stderr: stderr.trim() });
    });
  });
}

async function getDependencyVersions() {
  const binaries = resolveBinaries();
  const [ytRes, ffRes, fpRes] = await Promise.all([
    runBinaryCommand(binaries.ytDlp, ['--version']),
    runBinaryCommand(binaries.ffmpeg, ['-version']),
    runBinaryCommand(binaries.ffprobe, ['-version'])
  ]);

  return {
    binDir: binaries.binDir,
    ytDlp: ytRes.stdout.split(/\r?\n/)[0] || 'desconocida',
    ffmpeg: ffRes.stdout.split(/\r?\n/)[0] || 'desconocida',
    ffprobe: fpRes.stdout.split(/\r?\n/)[0] || 'desconocida'
  };
}

async function updateYtDlp() {
  const binaries = resolveBinaries();
  const result = await runBinaryCommand(binaries.ytDlp, ['-U'], 90000);
  const versionRes = await runBinaryCommand(binaries.ytDlp, ['--version']);
  const combined = [result.stdout, result.stderr].filter(Boolean).join('\n');
  return {
    ok: result.code === 0,
    output: combined || 'Actualizacion finalizada.',
    version: versionRes.stdout.split(/\r?\n/)[0] || 'desconocida'
  };
}

async function searchMedia(options = {}) {
  const query = typeof options.query === 'string' ? options.query.trim() : '';
  if (!query) {
    throw new Error('Escribe una canción, artista o tema para buscar.');
  }
  const source =
    String(options.source || 'youtube').trim().toLowerCase() === 'soundcloud'
      ? 'scsearch'
      : 'ytsearch';
  const rawLimit = Number(options.limit);
  const limit =
    Number.isInteger(rawLimit) && rawLimit > 0 && rawLimit <= 30
      ? rawLimit
      : 15;

  const binaries = resolveBinaries();
  const target = `${source}${limit}:${query}`;
  const args = [
    '--ignore-config',
    '--no-warnings',
    '--flat-playlist',
    '--dump-single-json',
    '--socket-timeout',
    String(SOCKET_TIMEOUT_SECONDS),
    target
  ];

  const result = await runBinaryCommand(binaries.ytDlp, args, 45000);
  if (result.code !== 0) {
    throw new Error(
      result.stderr || `No se pudo completar la búsqueda (código ${result.code}).`
    );
  }

  let parsed;
  try {
    parsed = JSON.parse(result.stdout);
  } catch (_error) {
    throw new Error('No se pudo leer la respuesta de búsqueda de yt-dlp.');
  }

  const rawEntries = Array.isArray(parsed.entries)
    ? parsed.entries.filter(Boolean)
    : [];
  const entries = rawEntries.map((item, idx) => normalizeEntry(item, idx, ''));
  return {
    query,
    source: source === 'scsearch' ? 'soundcloud' : 'youtube',
    count: entries.length,
    entries
  };
}

async function getAvailableQualities(options = {}) {
  const metadata = await extractMetadata({
    url: options.url,
    playlist: false,
    timeoutMs: options.timeoutMs || 20000
  });
  const formats = Array.isArray(metadata.formats) ? metadata.formats : [];
  const heights = formats
    .filter((format) => format && format.vcodec && format.vcodec !== 'none')
    .map((format) => Number(format.height))
    .filter((height) => Number.isFinite(height) && height > 0);
  const bestHeight = heights.length ? Math.max(...heights) : 0;
  const allowed = QUALITIES.filter((quality) => quality !== 'best')
    .map(Number)
    .filter((height) => height <= bestHeight)
    .sort((a, b) => b - a)
    .map(String);

  return {
    ok: true,
    bestHeight,
    qualities: bestHeight ? [...allowed, 'best'] : ['best'],
    title: metadata.title || ''
  };
}

module.exports = {
  AUDIO_FORMATS,
  AUDIO_QUALITIES,
  COMPATIBILITY_ARGS,
  REMUX_COMPATIBILITY_ARGS,
  DEFAULT_SPONSORBLOCK_CATEGORIES,
  DEFAULT_TIMEOUT_MS,
  EXPORT_FIELDS,
  Download,
  buildArgs,
  cleanupPartialFiles,
  compatibleSelector,
  createDownload,
  downloadSubtitles,
  extractMetadata,
  fetchPlaylistOrChannel,
  formatMetadataExport,
  formatSelector,
  friendlyErrorMessage,
  getAvailableQualities,
  getDependencyVersions,
  inferLevel,
  normalizeDownloadOptions,
  parseProgressLine,
  resolveBinaries,
  sanitizeCookiesFile,
  sanitizeCookiesFromBrowser,
  sanitizePlaylistItems,
  searchMedia,
  updateYtDlp,
  webmSelector
};
