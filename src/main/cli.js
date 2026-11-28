'use strict';

const path = require('path');
const {
  APP_NAME,
  APP_VERSION,
  APP_AUTHOR,
  APP_WEB,
  APP_REPO,
  APP_SUPPORT_EMAIL,
  FORMATS,
  QUALITIES,
  DEFAULT_FORMAT,
  DEFAULT_QUALITY,
  DEFAULT_SUBTITLE_LANGS
} = require('./constants');

const OPTIONS = {
  '--url': { key: 'url', type: 'string' },
  '-u': { key: 'url', type: 'string' },
  '--format': { key: 'format', type: 'string' },
  '-f': { key: 'format', type: 'string' },
  '--quality': { key: 'quality', type: 'string' },
  '-q': { key: 'quality', type: 'string' },
  '--output': { key: 'outputDir', type: 'string' },
  '-o': { key: 'outputDir', type: 'string' },
  '--playlist': { key: 'playlist', type: 'boolean' },
  '-p': { key: 'playlist', type: 'boolean' },
  '--subs': { key: 'subs', type: 'optional-string' },
  '-s': { key: 'subs', type: 'optional-string' },
  '--export-json': { key: 'exportJson', type: 'optional-string' },
  '--help': { key: 'help', type: 'boolean' },
  '-h': { key: 'help', type: 'boolean' },
  '--version': { key: 'version', type: 'boolean' },
  '-v': { key: 'version', type: 'boolean' }
};

class CliError extends Error {
  constructor(message) {
    super(message);
    this.name = 'CliError';
  }
}

function flagName(token) {
  const equalsIndex = token.indexOf('=');
  return equalsIndex === -1 ? token : token.slice(0, equalsIndex);
}

function hasCliArgs(argv) {
  return argv.some((token) => {
    if (typeof token !== 'string' || !token.startsWith('-')) {
      return false;
    }
    return Object.prototype.hasOwnProperty.call(OPTIONS, flagName(token));
  });
}

function peekMetaFlags(argv) {
  let help = false;
  let version = false;
  for (const token of argv) {
    if (typeof token !== 'string') {
      continue;
    }
    const name = flagName(token);
    if (name === '--help' || name === '-h') {
      help = true;
    }
    if (name === '--version' || name === '-v') {
      version = true;
    }
  }
  return { help, version };
}

function stripQuotes(value) {
  const trimmed = String(value).trim();
  const quoted =
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"));
  return quoted ? trimmed.slice(1, -1).trim() : trimmed;
}

function normalizeUrl(value) {
  let candidate = stripQuotes(value);
  if (!candidate) {
    throw new CliError('La URL no puede estar vacia.');
  }
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch (_error) {
    throw new CliError(`URL invalida: ${value}`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new CliError('Solo se admiten URLs http:// o https://.');
  }
  if (!parsed.hostname) {
    throw new CliError(`URL invalida: ${value}`);
  }
  return parsed.toString();
}

function normalizeChoice(value, allowed, label, fallback) {
  if (value === undefined || value === null) {
    return fallback;
  }
  const candidate = String(value).trim().toLowerCase();
  if (!candidate) {
    throw new CliError(`El valor de ${label} no puede estar vacio.`);
  }
  if (!allowed.includes(candidate)) {
    throw new CliError(
      `Valor invalido para ${label}: ${value}. Usa: ${allowed.join(', ')}.`
    );
  }
  return candidate;
}

function normalizeOutputDir(value, defaultOutputDir) {
  let candidate = typeof value === 'string' ? stripQuotes(value) : '';
  if (!candidate) {
    candidate =
      typeof defaultOutputDir === 'string'
        ? stripQuotes(defaultOutputDir)
        : '';
  }
  if (!candidate) {
    throw new CliError(
      'No se pudo determinar la carpeta de descarga. Usa --output <ruta>.'
    );
  }
  return path.resolve(candidate);
}

function parseArgs(argv, context = {}) {
  const meta = peekMetaFlags(argv);
  if (meta.help) {
    return { help: true, version: false, options: null };
  }
  if (meta.version) {
    return { help: false, version: true, options: null };
  }

  const parsed = {
    url: '',
    format: DEFAULT_FORMAT,
    quality: DEFAULT_QUALITY,
    outputDir: '',
    playlist: false,
    subs: false,
    subLangs: DEFAULT_SUBTITLE_LANGS,
    exportJson: false,
    exportJsonPath: ''
  };
  const positionals = [];

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];

    if (token === '--') {
      positionals.push(...argv.slice(index + 1));
      break;
    }

    if (typeof token !== 'string' || !token.startsWith('-') || token === '-') {
      positionals.push(token);
      continue;
    }

    const name = flagName(token);
    const equalsIndex = token.indexOf('=');
    const inlineValue = equalsIndex === -1 ? null : token.slice(equalsIndex + 1);
    const spec = OPTIONS[name];

    if (!spec) {
      throw new CliError(`Opcion desconocida: ${name}`);
    }

    if (spec.key === 'help' || spec.key === 'version') {
      continue;
    }

    if (spec.type === 'optional-string') {
      let raw = inlineValue;
      if (
        raw === null &&
        index + 1 < argv.length &&
        !String(argv[index + 1]).startsWith('-')
      ) {
        raw = String(argv[index + 1]);
        index += 1;
      }

      if (raw === null) {
        parsed[spec.key] = true;
        continue;
      }

      const cleaned = stripQuotes(raw);
      const lowered = cleaned.toLowerCase();
      if (lowered === 'false' || lowered === '0') {
        parsed[spec.key] = false;
      } else if (lowered === 'true' || lowered === '1' || !cleaned) {
        parsed[spec.key] = true;
      } else if (spec.key === 'subs') {
        parsed.subs = true;
        parsed.subLangs = cleaned;
      } else if (spec.key === 'exportJson') {
        parsed.exportJson = true;
        parsed.exportJsonPath = path.resolve(cleaned);
      }
      continue;
    }

    if (spec.type === 'boolean') {
      let value = true;
      if (inlineValue !== null) {
        const normalized = inlineValue.trim().toLowerCase();
        if (normalized !== 'true' && normalized !== 'false') {
          throw new CliError(
            `Valor invalido para ${name}: ${inlineValue}. Usa true o false.`
          );
        }
        value = normalized === 'true';
      } else if (
        index + 1 < argv.length &&
        /^(true|false)$/i.test(String(argv[index + 1]).trim())
      ) {
        value = String(argv[index + 1]).trim().toLowerCase() === 'true';
        index += 1;
      }
      parsed[spec.key] = value;
      continue;
    }

    let value = inlineValue;
    if (value === null) {
      const next = argv[index + 1];
      if (next === undefined || (String(next).startsWith('-') && next !== '-')) {
        throw new CliError(`Falta el valor para ${name}.`);
      }
      value = next;
      index += 1;
    }
    parsed[spec.key] = value;
  }

  if (positionals.length > 0) {
    throw new CliError(`Argumento no reconocido: ${positionals[0]}`);
  }

  if (!parsed.url.trim()) {
    throw new CliError(
      'Falta la URL. Usa --url <enlace> o -u <enlace>.'
    );
  }

  return {
    help: false,
    version: false,
    options: {
      url: normalizeUrl(parsed.url),
      format: normalizeChoice(
        parsed.format,
        FORMATS,
        'formato',
        DEFAULT_FORMAT
      ),
      quality: normalizeChoice(
        parsed.quality,
        QUALITIES,
        'calidad',
        DEFAULT_QUALITY
      ),
      outputDir: normalizeOutputDir(parsed.outputDir, context.defaultOutputDir),
      playlist: Boolean(parsed.playlist),
      subs: Boolean(parsed.subs),
      subLangs: parsed.subLangs || DEFAULT_SUBTITLE_LANGS,
      exportJson: Boolean(parsed.exportJson),
      exportJsonPath: parsed.exportJsonPath || '',
      compatibility: true
    }
  };
}

function formatVersion() {
  return [
    `${APP_NAME} ${APP_VERSION}`,
    `Autor: ${APP_AUTHOR}`,
    `Web: ${APP_WEB}`,
    `Repositorio: ${APP_REPO}`,
    `Soporte: ${APP_SUPPORT_EMAIL}`,
    ''
  ].join('\n');
}

function formatHelp() {
  return [
    `${APP_NAME} ${APP_VERSION}`,
    `Autor: ${APP_AUTHOR}`,
    `Web: ${APP_WEB} | Soporte: ${APP_SUPPORT_EMAIL}`,
    `Repositorio: ${APP_REPO}`,
    '',
    'Uso:',
    '  tools-download --url <enlace> [opciones]',
    '  tools-download --help',
    '',
    'Opciones:',
    '  -u, --url <enlace>           URL del video, playlist o canal (obligatorio).',
    '  -f, --format <formato>       mp4 | mkv | webm | mp3 | m4a (por defecto: mp4).',
    '  -q, --quality <calidad>      2160 | 1440 | 1080 | 720 | 480 | best (por defecto: 1080).',
    '  -o, --output <ruta>          Carpeta de destino (por defecto: Descargas).',
    '  -p, --playlist               Descarga la playlist completa.',
    '  -s, --subs [idiomas]         Descarga subtitulos (.srt) (por defecto: es,en).',
    '      --export-json [archivo]  Exporta metadatos en JSON a stdout o a un archivo.',
    '  -h, --help                   Muestra esta ayuda.',
    '  -v, --version                Muestra la version y datos de soporte.',
    '',
    'Ejemplos:',
    '  tools-download -u="https://www.youtube.com/watch?v=..." --format=mp4 -q 1080',
    '  tools-download --url="https://youtu.be/..." --format=mp3 --output="C:\\Musica"',
    '  tools-download --url="https://youtu.be/..." --subs=es,en',
    '  tools-download --url="https://youtu.be/..." --export-json="metadatos.json"',
    '',
    'Nota: en CMD usa "start /wait tools-download ..." si necesitas bloquear el prompt.',
    ''
  ].join('\n');
}

module.exports = {
  OPTIONS,
  CliError,
  hasCliArgs,
  parseArgs,
  formatHelp,
  formatVersion,
  normalizeUrl,
  normalizeOutputDir
};
