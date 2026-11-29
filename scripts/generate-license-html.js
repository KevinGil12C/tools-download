'use strict';

const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const source = path.join(root, 'build', 'license.txt');
const target = path.join(root, 'build', 'license.html');

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stripBom(text) {
  return text.replace(/^\uFEFF/, '');
}

const lines = stripBom(fs.readFileSync(source, 'utf8'))
  .split(/\r?\n/)
  .map((line) => line.trimEnd());

let index = 0;
while (index < lines.length && /^=+$/.test(lines[index].trim())) {
  index += 1;
}
const title = lines[index++] || 'Tools Download';
const subtitle = lines[index++] || '';
while (index < lines.length && /^=+$/.test(lines[index].trim())) {
  index += 1;
}

const meta = [];
while (index < lines.length && !/^-{6,}$/.test(lines[index].trim())) {
  const line = lines[index++].trim();
  if (!line) {
    continue;
  }
  const match = line.match(/^([^:]+):\s+(.+)$/);
  if (match) {
    meta.push([match[1].trim(), match[2].trim()]);
  } else {
    meta.push(['', line]);
  }
}

const sections = [];
let current = null;
let paragraph = [];
let inList = false;

function flushParagraph() {
  if (current && paragraph.length) {
    current.blocks.push({ type: 'p', text: paragraph.join(' ') });
    paragraph = [];
  }
}

for (; index < lines.length; index += 1) {
  const raw = lines[index];
  const line = raw.trim();
  if (!line || /^-{6,}$/.test(line) || /^=+$/.test(line)) {
    flushParagraph();
    inList = false;
    continue;
  }
  const heading = line.match(/^(\d+)\.\s+(.+)$/);
  if (heading) {
    flushParagraph();
    current = {
      number: heading[1],
      title: heading[2],
      blocks: []
    };
    sections.push(current);
    inList = false;
    continue;
  }
  if (!current) {
    current = { number: '', title: 'Resumen', blocks: [] };
    sections.push(current);
  }
  if (line.startsWith('- ')) {
    flushParagraph();
    current.blocks.push({ type: 'li', text: line.slice(2).trim() });
    inList = true;
  } else if (
    inList &&
    /^\s+\S/.test(raw) &&
    current.blocks.length &&
    current.blocks[current.blocks.length - 1].type === 'li'
  ) {
    current.blocks[current.blocks.length - 1].text += ` ${line}`;
  } else {
    paragraph.push(line);
    inList = false;
  }
}
flushParagraph();

const metaHtml = meta
  .map(([label, value]) => {
    const heading = label ? `<span class="meta-label">${escapeHtml(label)}</span>` : '';
    return `<div class="meta-item">${heading}<span class="meta-value">${escapeHtml(value)}</span></div>`;
  })
  .join('\n');

const sectionsHtml = sections
  .map((section) => {
    const badge = section.number ? `<span class="badge">${escapeHtml(section.number)}</span>` : '';
    const paragraphs = section.blocks
      .filter((block) => block.type === 'p')
      .map((block) => `<p>${escapeHtml(block.text)}</p>`)
      .join('\n');
    const items = section.blocks
      .filter((block) => block.type === 'li')
      .map((block) => `<li>${escapeHtml(block.text)}</li>`)
      .join('\n');
    const body = items ? `${paragraphs}\n<ul>\n${items}\n</ul>` : paragraphs;
    return `<section class="card">\n<h2>${badge}${escapeHtml(section.title)}</h2>\n${body}\n</section>`;
  })
  .join('\n');

const html = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<title>${escapeHtml(title)}</title>
<style>
  body { margin: 0; padding: 20px 24px 28px; background: #f6f8fa; color: #1f2328; font-family: "Segoe UI", Arial, sans-serif; font-size: 13px; line-height: 1.55; }
  .hero { background: #0d1117; color: #ffffff; padding: 18px 20px; border-radius: 10px; }
  .hero h1 { margin: 0 0 6px; font-size: 19px; line-height: 1.3; }
  .hero p { margin: 0; color: #c9d1d9; font-size: 12px; }
  .meta { margin: 14px 0 4px; }
  .meta-item { display: inline-block; width: 49%; vertical-align: top; box-sizing: border-box; padding: 8px 12px; margin: 0 0 8px; background: #ffffff; border: 1px solid #d0d7de; border-radius: 8px; }
  .meta-label { display: block; color: #0969da; font-size: 11px; font-weight: bold; text-transform: uppercase; }
  .meta-value { display: block; color: #1f2328; word-wrap: break-word; }
  .card { background: #ffffff; border: 1px solid #d0d7de; border-left: 4px solid #0969da; border-radius: 8px; padding: 12px 16px; margin: 10px 0; }
  h2 { margin: 0 0 8px; font-size: 14px; color: #0969da; }
  .badge { display: inline-block; min-width: 20px; padding: 1px 6px; margin-right: 8px; background: #ddf4ff; border-radius: 10px; color: #0550ae; font-size: 12px; text-align: center; }
  p { margin: 6px 0; }
  ul { margin: 6px 0 4px; padding-left: 22px; }
  li { margin: 4px 0; }
  .footer { margin-top: 14px; padding-top: 10px; border-top: 1px solid #d0d7de; color: #57606a; font-size: 11px; }
</style>
</head>
<body>
<div class="hero">
  <h1>${escapeHtml(title)}</h1>
  <p>${escapeHtml(subtitle)}</p>
</div>
<div class="meta">
${metaHtml}
</div>
${sectionsHtml}
<div class="footer">Tools Download · Uso responsable · Soporte: developer@kevscl.com</div>
</body>
</html>
`;

fs.writeFileSync(target, `\uFEFF${html}\n`, 'utf8');
console.log(`[OK] ${path.relative(root, target)} generado desde license.txt (${sections.length} secciones).`);
