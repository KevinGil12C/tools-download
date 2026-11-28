'use strict';

const fs = require('fs');
const path = require('path');

const templatePath = path.join(
  __dirname,
  '..',
  'node_modules',
  'app-builder-lib',
  'templates',
  'nsis',
  'portable.nsi'
);

const marker = '; tools-download: stdio heredada';
const anchor = '  System::Call \'Kernel32::SetEnvironmentVariable(t, t)i ("PORTABLE_EXECUTABLE_APP_FILENAME", "${APP_FILENAME}").r0\'';
const patched = [
  anchor,
  '  ' + marker,
  '  System::Call \'kernel32::GetCurrentProcessId()i.r1\'',
  '  System::Call \'kernel32::GetStdHandle(i -10)p.r2\'',
  '  System::Call \'kernel32::GetStdHandle(i -11)p.r3\'',
  '  System::Call \'kernel32::GetStdHandle(i -12)p.r4\'',
  '  System::Call \'Kernel32::SetEnvironmentVariable(t, t)i ("TOOLS_DOWNLOAD_HOST_PID", "$1").r0\'',
  '  System::Call \'Kernel32::SetEnvironmentVariable(t, t)i ("TOOLS_DOWNLOAD_STDIN_HANDLE", "$2").r0\'',
  '  System::Call \'Kernel32::SetEnvironmentVariable(t, t)i ("TOOLS_DOWNLOAD_STDOUT_HANDLE", "$3").r0\'',
  '  System::Call \'Kernel32::SetEnvironmentVariable(t, t)i ("TOOLS_DOWNLOAD_STDERR_HANDLE", "$4").r0\''
].join('\n');

if (!fs.existsSync(templatePath)) {
  throw new Error('No se encontro la plantilla portable de electron-builder.');
}

const current = fs.readFileSync(templatePath, 'utf8');
if (current.includes(marker)) {
  console.log('[OK] La plantilla portable ya expone stdio.');
  process.exit(0);
}

if (!current.includes(anchor)) {
  throw new Error('No se encontro el bloque de variables portable.');
}

fs.writeFileSync(templatePath, current.replace(anchor, patched), 'utf8');
console.log('[OK] Plantilla portable parcheada para exponer stdio.');
