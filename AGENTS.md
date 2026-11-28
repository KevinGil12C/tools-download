# AGENTS.md — Reglas de trabajo para Tools Download

> **LECTURA OBLIGATORIA ANTES DE EDITAR CUALQUIER ARCHIVO:**
> 1. Lee completo `PROGRESS.md` (tablero de fases + Handoff Log).
> 2. Lee este archivo completo.
> 3. Identifica la fase `[EN PROGRESO]` o la primera `[PENDIENTE]`.
> 4. Solo entonces empieza a escribir código.

Este repositorio es **Tools Download**, una aplicación **híbrida** (GUI + CLI),
**portable**, con **instalador NSIS** que registra el comando `tools-download`
en el `PATH` de Windows. Cualquier cambio debe preservar esa arquitectura.

- Repositorio: <https://github.com/KevinGil12C/tools-download>
- Autor: Kevin Jesus Coyote Gil (`@KevinGil12C` / `kevscl`)
- Sitio Web: <https://kevscl.com>
- Soporte oficial: `developer@kevscl.com`
- Licencia: MIT

---

## 1. Orden de trabajo por fases

El proyecto evoluciona en **8 fases** definidas en `PROGRESS.md`:

1. Base, instalador NSIS, EULA (`build/license.txt` UTF-8 con BOM),
   `build/installer.nsh`, `build/path-manager.ps1`, `scripts/fetch-binaries.js`
   y `img/`.
2. Core Electron + parser CLI híbrida (`--url`, `--format`, `--quality`,
   `--output`, `--playlist`, `--subs`, `--export-json`, `--help`, `--version`)
   + store + preload.
3. Motor `yt-dlp` avanzado (videos, playlists con selección de ítems, canales
   con `--flat-playlist`, buscador `ytsearch`/`scsearch` sin API keys,
   subtítulos `.srt`/`.vtt`, extracción de metadatos, SponsorBlock y
   anti-congelamiento H.264 + AAC + `+faststart`).
4. Taller FFmpeg local (`src/main/processor.js`: reparar video congelado,
   cortar tramo inicio/fin, convertir resolución, extraer MP3 320 kbps y
   comprimir CRF 24).
5. Puente HTTP local sin CORS (`src/main/localBridge.js` en
   `http://127.0.0.1:48921`, sincronizado en vivo con la GUI y Biblioteca).
6. Interfaz gráfica completa multi-vista de ancho completo con Splash Screen
   nativo (`splash.html`), 11 vistas (incluyendo `Buscar Música` estilo aTube
   Catcher y `Soporte y Legal` con EULA completo), rail colapsable, tema
   claro/oscuro, descargas silenciosas, skeleton loaders, Material Symbols y
   SweetAlert2 local.
7. Extensión de navegador Manifest V3 (`extension/`).
8. Compilación final (`Tools-Download-Setup.exe` y
   `Tools-Download-Portable.exe`), validación y `README.md`.

Reglas:

- **No adelantes fases** salvo que el usuario lo pida explícitamente.
- **No rompas fases marcadas `[COMPLETADO]`.** Si necesitas tocarlas, hazlo de
  forma retrocompatible y explica el motivo en el Handoff Log.
- Al terminar una fase: valida, marca `[COMPLETADO]` y **actualiza
  `PROGRESS.md`** (checkboxes + Handoff Log con fecha, archivos y siguiente paso).
- Si dejas trabajo a medias, marca `[EN PROGRESO]`, documenta el bloqueo y los
  comandos que fallaron en el Handoff Log.

---

## 2. Invariantes de arquitectura (NO NEGOCIABLES)

### 2.1 Un solo binario, dos modos
- `src/main/main.js` decide el modo al arrancar.
- **Modo CLI (headless):** si existen flags `--url/-u`, `--format/-f`,
  `--quality/-q`, `--output/-o`, `--playlist/-p`, `--subs/-s`, `--export-json`,
  `--version/-v` o `--help/-h`, **NO crear ninguna `BrowserWindow`**. Ejecutar
  el motor e imprimir en `stdout`, y salir con `app.exit(0)` (código distinto
  de 0 en error).
- **Modo GUI:** sin flags CLI, crear la ventana y levantar el puente HTTP local.
- El parser CLI debe ser tolerante a `--flag=valor` y `--flag valor`.

### 2.2 Tres artefactos de compilación
- Instalador NSIS → `Tools-Download-Setup.exe` (registra `tools-download` en PATH).
- Portable → `Tools-Download-Portable.exe` (también acepta CLI).
- Directorio → `--dir` para pruebas.
- Mantén `extraResources` apuntando a `resources/bin` → `bin` dentro de
  `resources/`. En código usa:
  - Empaquetado: `path.join(process.resourcesPath, 'bin', 'yt-dlp.exe')`
  - Desarrollo: `path.join(__dirname, '..', '..', 'resources', 'bin', 'yt-dlp.exe')`
- El ejecutable instalado se llama `tools-download.exe` (`win.executableName`).
  **No lo renombres**: de eso depende el comando en PATH.

### 2.3 Autocontenido
- Prohibido requerir Python, `venv`, FFmpeg o yt-dlp instalados en el sistema.
- Todo binario externo vive en `resources/bin/` y se descarga con
  `npm run fetch:bin` (`scripts/fetch-binaries.js`, Node puro, sin dependencias).
- `resources/bin/*.exe` **no se versiona** (ver `.gitignore`).

### 2.4 Compatibilidad de códecs (anti-congelamiento)
- Prioridad de selección:
  `bestvideo[height<=Q][vcodec^=avc1]+bestaudio[acodec^=mp4a]/bestvideo[height<=Q]+bestaudio/best[height<=Q]`
- Con modo compatibilidad activo (por defecto), remultiplexar/transcodificar:
  `-c:v libx264 -preset veryfast -crf 20 -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart`
- Evita Opus/VP9 en MP4. El video debe poder adelantarse sin congelarse.
- Audio: MP3 (`-x --audio-format mp3`) y M4A (`-x --audio-format m4a`).

### 2.5 Puente local + extensión
- Servidor en `http://127.0.0.1:48921` con `Access-Control-Allow-Origin: *`,
  `Access-Control-Allow-Methods`, `Access-Control-Allow-Headers` y respuesta a
  `OPTIONS` (204).
- Escuchar **solo** en `127.0.0.1` (nunca `0.0.0.0`).
- La extensión (MV3) usa `host_permissions: ["http://127.0.0.1:48921/*"]` y no
  inyecta scripts en páginas para evitar CORS/CSP.

### 2.6 UI
- HTML5 + Tailwind CSS + JavaScript Vanilla (ES Modules) + Material Symbols
  Outlined + SweetAlert2.
- Logo `img/logo.png` con fallback SVG inline.
- Tema claro/oscuro persistente con `electron-store`.
- No usar frameworks pesados ni bundlers innecesarios.

---

## 3. Convenciones de código

- CommonJS en el proceso principal (`require`), ES Modules en el renderer.
- Node.js ≥ 18, Electron moderno, Windows 10/11 x64 como objetivo.
- 2 espacios, comillas simples en JS, punto y coma.
- **No agregar comentarios** salvo que aporten contexto no obvio (el usuario lo
  pide explícitamente para el código de negocio).
- Nombres de archivos en `camelCase` para módulos (`localBridge.js`,
  `downloader.js`) y `kebab-case` para scripts (`fetch-binaries.js`).
- Mensajes de usuario, logs y documentación **en español**.
- Manejo de errores explícito: nunca dejar promesas sin `catch`; la CLI debe
  imprimir errores legibles en `stderr` y devolver código ≠ 0.
- Seguridad: nada de `nodeIntegration: true`; usar `contextIsolation: true` y
  `preload.js` con `contextBridge`. Nunca ejecutar comandos con `shell: true`
  usando entrada del usuario: usar `spawn` con array de argumentos.
- Rutas de usuario siempre entre comillas al construir argumentos.

---

## 4. Comandos del proyecto

```bash
npm install                 # dependencias de desarrollo
npm run fetch:bin           # descarga yt-dlp/ffmpeg/ffprobe a resources/bin
npm run assets              # regenera img/logo.png, img/icon.ico, img/logo.svg
npm start                   # GUI en desarrollo
npm run build:dir           # carpeta desempaquetada en dist/win-unpacked
npm run build:portable      # Tools-Download-Portable.exe
npm run build:win           # instalador NSIS + portable
```

Validación mínima antes de cerrar una fase:

```bash
node --check <archivo>.js
node -e "JSON.parse(require('fs').readFileSync('package.json','utf8'))"
npm run fetch:bin           # debe terminar con los 3 .exe presentes
npm run build:dir           # solo cuando exista código Electron (Fase 2+)
```

---

## 5. Pitfalls conocidos (leer antes de tocar CLI/PATH)

- **Consola en Windows:** Electron es subsistema GUI. La salida estándar se
  hereda del terminal padre, pero CMD puede devolver el prompt antes de que
  termine el proceso. En PowerShell el proceso bloquea. Si se necesita bloqueo
  garantizado en CMD, documentar `start /wait tools-download ...` o crear un
  shim. No romper el modo headless por esto.
- **PATH:** el plugin NSIS `EnVar` **no** viene incluido en los recursos de
  electron-builder 25.x. El instalador usa `build/path-manager.ps1` (PowerShell
  5.1, incluido en Windows 10/11) para leer y escribir
  `HKCU\Environment\Path` preservando el tipo (`REG_SZ`/`REG_EXPAND_SZ`), y luego
  emite `SendMessage ${HWND_BROADCAST} ${WM_WININICHANGE} 0 "STR:Environment"`.
  No leer/escribir PATH con `ReadRegStr`/`WriteRegStr`: NSIS limita las cadenas a
  1024 caracteres y podria truncar el PATH del usuario.
- **Portable:** se descomprime en un directorio temporal; `process.resourcesPath`
  apunta allí y `resources/bin` sigue disponible.
- **Antivirus/SmartScreen:** los `.exe` descargados pueden requerir exclusión;
  documentarlo, no "arreglarlo" con código.
- **No** usar `app.getPath('userData')` antes de `app.whenReady()`.
- **No** abrir ventanas ni diálogos en modo CLI (ni siquiera de error): usar
  `stderr` y `process.exitCode`.

---

## 6. Checklist de cierre de fase

- [ ] La fase está implementada según `PROGRESS.md`.
- [ ] `node --check` pasa en todos los `.js` tocados.
- [ ] No se rompió CLI, GUI, portable ni instalador/PATH.
- [ ] Se actualizó `PROGRESS.md` (checkboxes + Handoff Log).
- [ ] Se actualizó `README.md` si cambió el uso visible.
- [ ] No se agregaron dependencias externas innecesarias.
- [ ] No se commitearon binarios, `node_modules` ni `dist`.
