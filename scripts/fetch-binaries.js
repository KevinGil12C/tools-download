#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');
const zlib = require('zlib');
const { pipeline } = require('stream/promises');

const ROOT = path.resolve(__dirname, '..');
const BIN_DIR = path.join(ROOT, 'resources', 'bin');
const CACHE_DIR = path.join(ROOT, '.cache', 'binaries');

const YTDLP_URL =
  process.env.YTDLP_URL ||
  'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe';

const FFMPEG_URL =
  process.env.FFMPEG_ZIP_URL ||
  'https://github.com/BtbN/FFmpeg-Builds/releases/download/latest/ffmpeg-master-latest-win64-gpl.zip';

const MIN_YTDLP = 1 * 1024 * 1024;
const MIN_FFMPEG = 10 * 1024 * 1024;

const args = process.argv.slice(2);
const force = args.includes('--force') || args.includes('-F');
const help = args.includes('--help') || args.includes('-h');
const onlyArg = args.find((arg) => arg.startsWith('--only='));
const only = onlyArg ? onlyArg.split('=')[1].toLowerCase() : null;

function formatBytes(bytes) {
  if (!bytes) {
    return '0 B';
  }
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );
  const value = bytes / Math.pow(1024, index);
  return `${index === 0 ? value : value.toFixed(1)} ${units[index]}`;
}

function log(message) {
  process.stdout.write(`${message}\n`);
}

function fail(message) {
  process.stderr.write(`\n[ERROR] ${message}\n`);
  process.exitCode = 1;
}

function printHelp() {
  log('Uso: node scripts/fetch-binaries.js [opciones]');
  log('');
  log('Descarga yt-dlp.exe, ffmpeg.exe y ffprobe.exe en resources/bin/.');
  log('');
  log('Opciones:');
  log('  --force, -F          Vuelve a descargar aunque ya existan.');
  log('  --only=ytdlp         Solo descarga yt-dlp.');
  log('  --only=ffmpeg        Solo descarga FFmpeg (ffmpeg + ffprobe).');
  log('  --help, -h           Muestra esta ayuda.');
  log('');
  log('Variables de entorno opcionales:');
  log('  YTDLP_URL            URL alternativa para yt-dlp.exe.');
  log('  FFMPEG_ZIP_URL       URL alternativa del ZIP de FFmpeg.');
}

function ensureDirectories() {
  fs.mkdirSync(BIN_DIR, { recursive: true });
  fs.mkdirSync(CACHE_DIR, { recursive: true });
}

function assertExecutable(file, minBytes) {
  const stat = fs.statSync(file);
  if (stat.size < minBytes) {
    throw new Error(
      `${path.basename(file)} es demasiado pequeno (${formatBytes(
        stat.size
      )}); se esperaban al menos ${formatBytes(minBytes)}.`
    );
  }
  const fd = fs.openSync(file, 'r');
  const header = Buffer.alloc(2);
  try {
    fs.readSync(fd, header, 0, 2, 0);
  } finally {
    fs.closeSync(fd);
  }
  if (header[0] !== 0x4d || header[1] !== 0x5a) {
    throw new Error(`${path.basename(file)} no parece un ejecutable de Windows (MZ).`);
  }
}

function isValidExecutable(file, minBytes) {
  try {
    assertExecutable(file, minBytes);
    return true;
  } catch (_error) {
    return false;
  }
}

function replaceFile(source, destination) {
  fs.rmSync(destination, { force: true });
  fs.renameSync(source, destination);
}

function downloadFile(url, destination, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 10) {
      reject(new Error('Demasiadas redirecciones al descargar.'));
      return;
    }

    const client = url.startsWith('https:') ? https : http;
    const request = client.get(
      url,
      {
        headers: {
          'User-Agent':
            'tools-download-fetch/1.0 (+https://github.com/KevinGil12C/tools-download)',
          Accept: '*/*'
        }
      },
      (response) => {
        const status = response.statusCode || 0;

        if ([301, 302, 303, 307, 308].includes(status)) {
          response.resume();
          const location = response.headers.location;
          if (!location) {
            reject(new Error(`Redireccion sin Location (HTTP ${status}).`));
            return;
          }
          const nextUrl = new URL(location, url).toString();
          downloadFile(nextUrl, destination, redirects + 1).then(resolve, reject);
          return;
        }

        if (status !== 200) {
          response.resume();
          reject(new Error(`HTTP ${status} al descargar ${url}`));
          return;
        }

        const total = Number(response.headers['content-length'] || 0);
        const isTty = Boolean(process.stdout.isTTY);
        let received = 0;
        let lastPrint = 0;
        let lastLog = 0;
        const output = fs.createWriteStream(destination);

        response.on('data', (chunk) => {
          received += chunk.length;
          const now = Date.now();
          if (now - lastPrint < 400) {
            return;
          }
          lastPrint = now;
          const percent = total ? ` ${((received / total) * 100).toFixed(1)}%` : '';
          const line = `  ${path.basename(destination)}: ${formatBytes(received)}${
            total ? ` / ${formatBytes(total)}` : ''
          }${percent}`;
          if (isTty) {
            process.stdout.write(`\r${line}   `);
          } else if (now - lastLog >= 5000) {
            lastLog = now;
            log(line);
          }
        });

        pipeline(response, output)
          .then(() => {
            if (isTty) {
              process.stdout.write('\n');
            }
            resolve();
          })
          .catch((error) => {
            fs.rm(destination, { force: true }, () => {});
            reject(error);
          });
      }
    );

    request.on('error', (error) => {
      fs.rm(destination, { force: true }, () => {});
      reject(error);
    });

    request.setTimeout(120000, () => {
      request.destroy(new Error('Tiempo de espera agotado durante la descarga.'));
    });
  });
}

function findEndOfCentralDirectory(buffer) {
  const minOffset = Math.max(0, buffer.length - 22 - 0xffff);
  for (let offset = buffer.length - 22; offset >= minOffset; offset -= 1) {
    if (buffer.readUInt32LE(offset) === 0x06054b50) {
      return offset;
    }
  }
  throw new Error('ZIP invalido: no se encontro el directorio central.');
}

function readLocalEntry(buffer, localOffset, compressedSize, method, name) {
  if (buffer.readUInt32LE(localOffset) !== 0x04034b50) {
    throw new Error(`ZIP invalido: cabecera local incorrecta para ${name}.`);
  }
  const nameLength = buffer.readUInt16LE(localOffset + 26);
  const extraLength = buffer.readUInt16LE(localOffset + 28);
  const start = localOffset + 30 + nameLength + extraLength;
  const end = start + compressedSize;

  if (end > buffer.length) {
    throw new Error(`ZIP invalido: datos truncados para ${name}.`);
  }

  const compressed = buffer.subarray(start, end);
  if (method === 0) {
    return Buffer.from(compressed);
  }
  if (method === 8) {
    return zlib.inflateRawSync(compressed);
  }
  throw new Error(`Metodo de compresion no soportado (${method}) para ${name}.`);
}

function extractBinariesFromZip(buffer) {
  const eocd = findEndOfCentralDirectory(buffer);
  const totalEntries = buffer.readUInt16LE(eocd + 10);
  const centralOffset = buffer.readUInt32LE(eocd + 16);

  if (totalEntries === 0xffff || centralOffset === 0xffffffff) {
    throw new Error('El ZIP usa ZIP64, que este script no soporta.');
  }

  const result = new Map();
  let offset = centralOffset;

  for (let index = 0; index < totalEntries; index += 1) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) {
      throw new Error('ZIP invalido: entrada del directorio central incorrecta.');
    }

    const method = buffer.readUInt16LE(offset + 10);
    const compressedSize = buffer.readUInt32LE(offset + 20);
    const nameLength = buffer.readUInt16LE(offset + 28);
    const extraLength = buffer.readUInt16LE(offset + 30);
    const commentLength = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLength);

    offset += 46 + nameLength + extraLength + commentLength;

    const baseName = name.split('/').pop().toLowerCase();
    if (baseName !== 'ffmpeg.exe' && baseName !== 'ffprobe.exe') {
      continue;
    }
    if (result.has(baseName)) {
      continue;
    }

    result.set(
      baseName,
      readLocalEntry(buffer, localOffset, compressedSize, method, name)
    );
  }

  return result;
}

async function ensureYtDlp(shouldForce) {
  const destination = path.join(BIN_DIR, 'yt-dlp.exe');

  if (!shouldForce && isValidExecutable(destination, MIN_YTDLP)) {
    log(`[OK] yt-dlp.exe ya existe (${formatBytes(fs.statSync(destination).size)}).`);
    return;
  }

  log('[..] Descargando yt-dlp.exe desde GitHub...');
  const temporary = path.join(CACHE_DIR, 'yt-dlp.exe.part');
  await downloadFile(YTDLP_URL, temporary);
  assertExecutable(temporary, MIN_YTDLP);
  replaceFile(temporary, destination);
  log(`[OK] yt-dlp.exe listo (${formatBytes(fs.statSync(destination).size)}).`);
}

async function ensureFfmpeg(shouldForce) {
  const ffmpegPath = path.join(BIN_DIR, 'ffmpeg.exe');
  const ffprobePath = path.join(BIN_DIR, 'ffprobe.exe');

  if (
    !shouldForce &&
    isValidExecutable(ffmpegPath, MIN_FFMPEG) &&
    isValidExecutable(ffprobePath, MIN_FFMPEG)
  ) {
    log('[OK] ffmpeg.exe y ffprobe.exe ya existen.');
    return;
  }

  log('[..] Descargando FFmpeg (ZIP win64 GPL)...');
  const archivePath = path.join(CACHE_DIR, 'ffmpeg.zip.part');
  await downloadFile(FFMPEG_URL, archivePath);

  log('[..] Extrayendo ffmpeg.exe y ffprobe.exe...');
  const archive = fs.readFileSync(archivePath);
  const entries = extractBinariesFromZip(archive);
  fs.rmSync(archivePath, { force: true });

  for (const name of ['ffmpeg.exe', 'ffprobe.exe']) {
    const data = entries.get(name);
    if (!data) {
      throw new Error(`No se encontro ${name} dentro del ZIP de FFmpeg.`);
    }
    const temporary = path.join(CACHE_DIR, `${name}.part`);
    fs.writeFileSync(temporary, data);
    assertExecutable(temporary, MIN_FFMPEG);
    replaceFile(temporary, path.join(BIN_DIR, name));
    log(`[OK] ${name} listo (${formatBytes(data.length)}).`);
  }
}

function verifyInstallation() {
  log('');
  log('Binarios en resources/bin:');

  for (const name of ['yt-dlp.exe', 'ffmpeg.exe', 'ffprobe.exe']) {
    const file = path.join(BIN_DIR, name);
    if (fs.existsSync(file)) {
      log(`  [OK] ${name} (${formatBytes(fs.statSync(file).size)})`);
    } else {
      log(`  [--] ${name} no presente`);
    }
  }
}

async function main() {
  if (help) {
    printHelp();
    return;
  }

  if (process.platform !== 'win32') {
    log('[AVISO] Este proyecto apunta a Windows x64; los binarios son .exe.');
  }

  if (only && only !== 'ytdlp' && only !== 'ffmpeg') {
    fail('Valor invalido para --only. Usa "ytdlp" o "ffmpeg".');
    return;
  }

  ensureDirectories();

  if (!only || only === 'ytdlp') {
    await ensureYtDlp(force);
  }
  if (!only || only === 'ffmpeg') {
    await ensureFfmpeg(force);
  }

  verifyInstallation();
  log('');
  log('[LISTO] resources/bin preparado.');
}

main().catch((error) => {
  fail(error.message);
});
