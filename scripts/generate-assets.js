#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..');
const IMG_DIR = path.join(ROOT, 'img');

const COLORS = {
  top: [26, 115, 232],
  bottom: [11, 87, 208],
  arrow: [255, 255, 255]
};

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let index = 0; index < buffer.length; index += 1) {
    crc = CRC_TABLE[(crc ^ buffer[index]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuffer = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

function insideRoundedRect(x, y, left, top, right, bottom, radius) {
  const centerX = Math.max(left + radius, Math.min(x, right - radius));
  const centerY = Math.max(top + radius, Math.min(y, bottom - radius));
  const dx = x - centerX;
  const dy = y - centerY;
  return dx * dx + dy * dy <= radius * radius;
}

function insideTriangle(px, py, ax, ay, bx, by, cx, cy) {
  const d1 = (px - bx) * (ay - by) - (ax - bx) * (py - by);
  const d2 = (px - cx) * (by - cy) - (bx - cx) * (py - cy);
  const d3 = (px - ax) * (cy - ay) - (cx - ax) * (py - ay);
  const hasNegative = d1 < 0 || d2 < 0 || d3 < 0;
  const hasPositive = d1 > 0 || d2 > 0 || d3 > 0;
  return !(hasNegative && hasPositive);
}

function mix(from, to, amount) {
  return from + (to - from) * amount;
}

function renderLogo(size) {
  const supersample = 4;
  const workSize = size * supersample;
  const output = Buffer.alloc(size * size * 4);

  const margin = size * 0.055;
  const radius = size * 0.225;
  const left = margin;
  const top = margin;
  const right = size - margin;
  const bottom = size - margin;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let red = 0;
      let green = 0;
      let blue = 0;
      let alpha = 0;

      for (let sy = 0; sy < supersample; sy += 1) {
        for (let sx = 0; sx < supersample; sx += 1) {
          const fx = x + (sx + 0.5) / supersample;
          const fy = y + (sy + 0.5) / supersample;

          if (!insideRoundedRect(fx, fy, left, top, right, bottom, radius)) {
            continue;
          }

          const gradient = Math.min(
            1,
            Math.max(0, (fy - top) / (bottom - top))
          );
          let pixelRed = mix(COLORS.top[0], COLORS.bottom[0], gradient);
          let pixelGreen = mix(COLORS.top[1], COLORS.bottom[1], gradient);
          let pixelBlue = mix(COLORS.top[2], COLORS.bottom[2], gradient);

          const shaft =
            fx >= size * 0.452 &&
            fx <= size * 0.548 &&
            fy >= size * 0.2 &&
            fy <= size * 0.56;

          const head = insideTriangle(
            fx,
            fy,
            size * 0.3,
            size * 0.52,
            size * 0.7,
            size * 0.52,
            size * 0.5,
            size * 0.76
          );

          const tray = insideRoundedRect(
            fx,
            fy,
            size * 0.27,
            size * 0.81,
            size * 0.73,
            size * 0.89,
            size * 0.04
          );

          if (shaft || head || tray) {
            pixelRed = COLORS.arrow[0];
            pixelGreen = COLORS.arrow[1];
            pixelBlue = COLORS.arrow[2];
          }

          red += pixelRed;
          green += pixelGreen;
          blue += pixelBlue;
          alpha += 255;
        }
      }

      const samples = supersample * supersample;
      const offset = (y * size + x) * 4;
      if (alpha > 0) {
        const covered = alpha / 255;
        output[offset] = Math.round(red / covered);
        output[offset + 1] = Math.round(green / covered);
        output[offset + 2] = Math.round(blue / covered);
        output[offset + 3] = Math.round(alpha / samples);
      }
    }
  }

  return encodePng(size, size, output);
}

function encodeIco(pngBuffer) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(1, 4);

  const entry = Buffer.alloc(16);
  entry[0] = 0;
  entry[1] = 0;
  entry[2] = 0;
  entry[3] = 0;
  entry.writeUInt16LE(1, 4);
  entry.writeUInt16LE(32, 6);
  entry.writeUInt32LE(pngBuffer.length, 8);
  entry.writeUInt32LE(22, 12);

  return Buffer.concat([header, entry, pngBuffer]);
}

const SVG = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512" role="img" aria-label="Tools Download">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#1a73e8"/>
      <stop offset="1" stop-color="#0b57d0"/>
    </linearGradient>
  </defs>
  <rect x="28" y="28" width="456" height="456" rx="115" fill="url(#bg)"/>
  <rect x="231" y="102" width="50" height="185" rx="8" fill="#ffffff"/>
  <path d="M154 266h204L256 389z" fill="#ffffff"/>
  <rect x="138" y="415" width="236" height="41" rx="20" fill="#ffffff"/>
</svg>
`;

function main() {
  fs.mkdirSync(IMG_DIR, { recursive: true });

  const logo = renderLogo(512);
  fs.writeFileSync(path.join(IMG_DIR, 'logo.png'), logo);

  const iconPng = renderLogo(256);
  fs.writeFileSync(path.join(IMG_DIR, 'icon.ico'), encodeIco(iconPng));

  fs.writeFileSync(path.join(IMG_DIR, 'logo.svg'), SVG, 'utf8');

  process.stdout.write('[OK] img/logo.png\n');
  process.stdout.write('[OK] img/icon.ico\n');
  process.stdout.write('[OK] img/logo.svg\n');
}

try {
  main();
} catch (error) {
  process.stderr.write(`[ERROR] ${error.message}\n`);
  process.exitCode = 1;
}
