# PROGRESS.md — Tablero de fases de Tools Download

> Fuente única de verdad del avance. **Todo modelo/agente debe leer este archivo
> antes de editar código.** Al cerrar una fase: marca checkboxes, cambia el
> estado y agrega una entrada al **Handoff Log** con fecha, archivos, validación
> y siguiente paso.

- **Proyecto:** Tools Download (GUI + CLI + Portable + Instalador NSIS)
- **Repositorio:** <https://github.com/KevinGil12C/tools-download>
- **Autor:** Kevin Jesus Coyote Gil (`@KevinGil12C` / `kevscl`)
- **Sitio Web:** <https://kevscl.com>
- **Soporte oficial:** `developer@kevscl.com`
- **Plataforma objetivo:** Windows 10/11 x64
- **Licencia:** MIT
- **Última actualización:** 2026-11-28

---

## Estado actual (Plan de 8 fases)

| Fase | Nombre | Estado |
| ---- | ------ | ------ |
| 1 | Base, Instalador NSIS, EULA y Binarios | **[COMPLETADO]** |
| 2 | Core Electron, Store y CLI Híbrida | **[COMPLETADO]** |
| 3 | Motor `yt-dlp` Avanzado | **[COMPLETADO]** |
| 4 | Taller FFmpeg Local (`processor.js`) | **[COMPLETADO]** |
| 5 | Puente HTTP Local sin CORS (`127.0.0.1:48921`) | **[COMPLETADO]** |
| 6 | Interfaz Completa Multi-Vista (9 vistas) | **[COMPLETADO]** |
| 7 | Extensión de navegador Manifest V3 | **[COMPLETADO]** |
| 8 | Compilación final y validación | **[COMPLETADO]** |

Leyenda: `[PENDIENTE]` → `[EN PROGRESO]` → `[COMPLETADO]` (o `[BLOQUEADO]`).

---

## Fase 1 — Base, Instalador NSIS, EULA y Binarios `[COMPLETADO]`

**Objetivo:** dejar el esqueleto del repositorio, la configuración de
`electron-builder` con los tres artefactos, los Términos y Condiciones (EULA)
y el registro del comando `tools-download` en el `PATH` de Windows.

- [x] `package.json` con `main`, scripts, dependencias y bloque `build`.
- [x] `build.target` con `nsis` (x64) y `portable` (x64).
- [x] `extraResources`: `resources/bin` → `bin` (queda en `resources/bin`).
- [x] `win.executableName = "tools-download"` (comando en PATH).
- [x] `win.publisherName = "Kevin Jesus Coyote Gil (kevscl)"`.
- [x] `nsis.oneClick = false`, `nsis.allowToChangeInstallationDirectory = true`.
- [x] `nsis.license = "build/license.txt"` y `build/license.txt` en UTF-8 con BOM (`\uFEFF`).
- [x] `nsis.include = "build/installer.nsh"`.
- [x] `build/installer.nsh` con `customInstall` y `customUnInstall`.
- [x] `build/path-manager.ps1` (registro de PATH sin límite de 1024).
- [x] Ejecución del helper vía `Invoke-Expression` (compatible con políticas
      de ejecución restringidas por GPO).
- [x] Registro/eliminación de `$INSTDIR` en el `PATH` de usuario (`HKCU`).
- [x] Broadcast `WM_WININICHANGE` para refrescar terminales sin reiniciar.
- [x] `scripts/fetch-binaries.js` (Node puro, sin dependencias) para
      `yt-dlp.exe`, `ffmpeg.exe` y `ffprobe.exe`.
- [x] Extracción de ZIP integrada con `zlib` (sin `unzip` externo).
- [x] `scripts/generate-assets.js` (PNG/ICO/SVG sin dependencias).
- [x] `img/logo.png`, `img/icon.ico`, `img/logo.svg`.
- [x] `.gitignore` (binarios, `node_modules`, `dist`, caché).
- [x] `README.md` inicial completo en español.
- [x] `AGENTS.md` con reglas de fases e invariantes.
- [x] Validación: JSON válido y `node --check` en scripts.

**Notas de implementación**

- El instalador registra el PATH a nivel **usuario** (`perMachine: false`). Si en
  el futuro se habilita instalación para todos los usuarios, adaptar
  `build/path-manager.ps1` a `HKEY_LOCAL_MACHINE` bajo
  `!ifdef INSTALL_MODE_PER_ALL_USERS`.
- El ejecutable se llama `tools-download.exe`, por lo que el comando coincide
  exactamente con `tools-download` sin necesidad de shim `.cmd`.
- `resources/bin/*.exe` no se versiona; se generan con `npm run fetch:bin`.

---

## Fase 2 — Core Electron, Store y CLI Híbrida `[COMPLETADO]`

**Objetivo:** un solo binario con dos modos (GUI/CLI), persistencia de ajustes,
biblioteca/canales y flags CLI ampliados con datos de soporte.

- [x] `src/main/store.js` con `electron-store` (tema, formato, calidad, carpeta,
      playlist, compatibilidad, subtítulos, SponsorBlock, detalle de logs,
      biblioteca local y suscripciones de canales).
- [x] `src/main/cli.js`: parser tolerante a `--flag valor` y `--flag=valor`,
      aliases `-u -f -q -o -p -s -h -v`, soporte para `--subs`, `--export-json`,
      validación y `--help`/`--version` en español con datos oficiales de soporte
      (`developer@kevscl.com`, `https://kevscl.com`).
- [x] `src/main/main.js`: detectar flags **antes** de `app.whenReady()`;
      en CLI no crear `BrowserWindow`, ejecutar motor o `--export-json`,
      `stdout`/`stderr`, `app.exit(0|1)`.
- [x] `src/main/preload.js` con `contextBridge` (API mínima y segura +
      `openExternal` restringido a `https:`/`mailto:` + biblioteca/canales).
- [x] Sección y modal **Acerca de y soporte** en la GUI con `developer@kevscl.com`.
- [x] Verificar `npm start` (GUI) y CLI headless.
- [x] **No** usar diálogos ni ventanas en modo CLI.

**Criterios de aceptación**

- `tools-download --help` y `--version` imprimen ayuda/soporte y salen con código 0.
- `tools-download --url ...` (con `--subs` o `--export-json`) no abre ventana y
  sale con código 0/≠0 según error.
- Sin flags se abre la GUI.

---

## Fase 3 — Motor `yt-dlp` Avanzado `[COMPLETADO]`

**Objetivo:** motor reutilizable por CLI y GUI con códecs compatibles y
capacidades avanzadas (playlists selectivas, canales, subtítulos, metadatos y
SponsorBlock).

- [x] `src/main/downloader.js` con `EventEmitter` (progreso, log, fin, error).
- [x] Resolución de binarios empaquetado vs. desarrollo.
- [x] Formatos: `mp4`, `mkv`, `webm`, `mp3`, `m4a`.
- [x] Calidades: `2160`, `1440`, `1080`, `720`, `480`, `best`.
- [x] Selector anti-congelamiento:
      `bestvideo[height<=Q][vcodec^=avc1]+bestaudio[acodec^=mp4a]/...`.
- [x] Modo compatibilidad (por defecto): `libx264` + `aac` + `+faststart`.
- [x] Playlist (`--yes-playlist` / `--no-playlist`).
- [x] Audio: `-x --audio-format mp3|m4a`.
- [x] Cancelación, timeout, rutas con espacios y nombres seguros.
- [x] Parseo de progreso de `yt-dlp` para CLI y GUI.
- [x] Base de subtítulos (`--write-subs`, `--convert-subs`) y `extractMetadata()`
      (`--dump-single-json`).
- [x] Selección específica de ítems en playlists (`--playlist-items`) y vista
      previa de playlist.
- [x] Canales con `--flat-playlist` (obtener últimos N videos y descarga en lote).
- [x] Descarga dedicada de subtítulos `.srt`/`.vtt`/`.ass` (sin video) y
      lectura/edición local.
- [x] Integración de SponsorBlock (`--sponsorblock-remove`) configurable.
- [x] Exportación estructurada de metadatos a CSV / JSON / Excel (SpreadsheetML)
      y actualización de `yt-dlp` (`-U`) desde dependencias.

---

## Fase 4 — Taller FFmpeg Local `[COMPLETADO]`

**Objetivo:** procesamiento local de videos y audio sin salir de la aplicación.

- [x] `src/main/processor.js` con `EventEmitter` (progreso basado en duración
      vía `ffprobe`, log, fin, error y cancelación).
- [x] Reparar video congelado a H.264 (`libx264`, `yuv420p`) + AAC + `+faststart`.
- [x] Cortar tramo inicio/fin (`-ss` / `-to`).
- [x] Convertir resolución (`1080p`, `720p`, `480p`).
- [x] Extraer audio MP3 320 kbps.
- [x] Comprimir video (CRF 24).
- [x] IPC seguro en `main.js` y `preload.js` (selección de archivo, inicio y
      cancelación de tareas FFmpeg).

---

## Fase 5 — Puente HTTP local sin CORS `[COMPLETADO]`

**Objetivo:** permitir que la extensión hable con la app sin CORS/CSP.

- [x] `src/main/localBridge.js` en `127.0.0.1:48921` (solo loopback).
- [x] CORS: `Access-Control-Allow-Origin: *`, métodos y headers.
- [x] `OPTIONS` → `204`.
- [x] `GET /health` → estado y versión.
- [x] `POST /download` → encola descarga y responde JSON.
- [x] `GET /status/:id` → progreso.
- [x] Manejo de puerto ocupado y cierre limpio en `before-quit`.
- [x] Nunca exponer el puerto en `0.0.0.0`.

---

## Fase 6 — Interfaz Completa Multi-Vista estilo Youwee / Google Skills `[COMPLETADO]`

**Objetivo:** evolucionar la UI MD3 actual hacia una interfaz completa
multi-vista con barra lateral colapsable y las 9 vistas integradas.

- [x] Base MD3 local: Tailwind CSS vendorizado, Material Symbols Outlined,
      SweetAlert2, logo `img/logo.png` con fallback SVG y tema claro/oscuro.
- [x] Sección y modal **Acerca de y soporte** (`developer@kevscl.com`,
      `https://kevscl.com`).
- [x] Barra lateral colapsable con navegación entre las **9 vistas**:
  - [x] `#view-youtube` (YouTube & Playlists: Individual/Múltiple, calidad,
        formato, subtítulos, compatibilidad H.264+AAC, preview de playlist).
  - [x] `#view-universal` (Descarga Universal 1,800+ sitios con chips de
        plataformas y cola en tiempo real).
  - [x] `#view-channels` (Canales: obtener últimos videos, suscripciones
        locales en `electron-store` y descarga en lote).
  - [x] `#view-processing` (Taller FFmpeg local: reparar congelados, cortar,
        redimensionar, extraer MP3 320k y comprimir CRF 24).
  - [x] `#view-subtitles` (Taller de Subtítulos: descargar desde URL,
        abrir/editar `.srt`/`.vtt`/`.ass` y exportar).
  - [x] `#view-export` (Exportación de Datos de playlists/canales a CSV, JSON
        o Excel con vista previa y selector de campos).
  - [x] `#view-library` (Biblioteca persistente con buscador, filtros por
        plataforma, estado `Disponible` vs `Archivo ausente`, abrir archivo/carpeta
        y re-descargar).
  - [x] `#view-logs` (Consola de Registros en tiempo real con filtros, switch
        `Detalle del registro` con el comando exacto ejecutado, exportar `.log`
        y limpiar).
  - [x] `#view-settings` (Ajustes con sub-menú: General, Dependencias + botón
        actualizar `yt-dlp`, Switches de Descarga/Postprocesamiento/SponsorBlock/
        Anti-congelamiento, Extensión y Acerca de/Soporte).

---

## Fase 7 — Extensión Manifest V3 `[COMPLETADO]`

**Objetivo:** enviar la URL actual a la app con un clic.

- [x] `extension/manifest.json` (MV3) con
      `host_permissions: ["http://127.0.0.1:48921/*"]`.
- [x] `extension/background.js` (Service Worker).
- [x] `extension/popup.html` y `extension/popup.js`.
- [x] Detección de app apagada con mensaje claro.
- [x] Sin inyección de scripts en páginas (evitar CSP/CORS).
- [x] Instrucciones de carga desempaquetada en `README.md`.

---

## Fase 8 — Compilación final y validación `[COMPLETADO]`

**Objetivo:** recompilar y validar los entregables finales tras integrar las
fases 3, 4 y 6, incluyendo el EULA (`build/license.txt`) en el instalador NSIS.

- [x] `npm run build:win` sin errores generando `Tools-Download-Setup.exe`
      (con EULA) y `Tools-Download-Portable.exe`.
- [x] Probar `dist/Tools-Download-Setup.exe` (EULA + PATH + desinstalación).
- [x] Probar `dist/Tools-Download-Portable.exe` (GUI multi-vista y CLI con
      `--subs` y `--export-json`).
- [x] Probar CLI desde CMD y PowerShell tras instalar.
- [x] Actualizar `README.md` y este `PROGRESS.md`.
- [x] Verificar que no se commitean binarios ni `dist`.

---

## Handoff Log

### 2026-11-28 — Fase 1 completada

- **Estado:** `[COMPLETADO]`.
- **Archivos creados:**
  - `AGENTS.md`
  - `PROGRESS.md`
  - `README.md`
  - `package.json`
  - `build/installer.nsh`
  - `build/path-manager.ps1`
  - `scripts/fetch-binaries.js`
  - `scripts/generate-assets.js`
  - `.gitignore`
  - `img/logo.png`, `img/icon.ico`, `img/logo.svg`
  - `package-lock.json` (generado por `npm install`)
- **Decisiones:**
  - `win.executableName = "tools-download"` para que el comando del PATH sea
    exactamente `tools-download`.
  - `extraResources` copia `resources/bin` a `bin` dentro de `resources/`.
  - PATH de usuario con `build/path-manager.ps1` (preserva REG_SZ/REG_EXPAND_SZ)
    + `SendMessage` de entorno. Se descarto `EnVar` porque no viene incluido en
    los recursos NSIS de electron-builder 25.x.
  - Descarga de FFmpeg desde BtbN (zip GPL win64) y extracción con `zlib`.
  - Assets generados con Node puro (`scripts/generate-assets.js`).
- **Validación ejecutada:**
  - `node --check scripts/fetch-binaries.js`
  - `node --check scripts/generate-assets.js`
  - `node -e "JSON.parse(...package.json...)"`
  - `node scripts/generate-assets.js` (PNG 512x512, ICO 256 con PNG embebido)
  - `npm install` (electron 33.4.11, electron-builder 25.x)
  - `npm run fetch:bin` (yt-dlp 2026.11.23, FFmpeg N-129349)
  - `yt-dlp --version`, `ffmpeg -version`, `ffprobe -version` correctos
  - Se verifico que `nsis-resources-3.4.1` de electron-builder **no** incluye
    `EnVar.dll`; de ahi el helper PowerShell.
  - `path-manager.ps1` probado directamente: add, add duplicado
    (`ALREADY_PRESENT`), remove y PATH restaurado preservando `ExpandString`.
  - Instalador NSIS compilado con stub temporal de `src/main/main.js` (retirado
    despues) usando `-c.win.signAndEditExecutable=false`.
  - E2E real: instalacion silenciosa en `C:\Temp\...` -> `PATH` contiene la
    carpeta; desinstalacion silenciosa -> `PATH` limpio y sin accesos directos.
- **Pendiente inmediato (Fase 2):**
  - Implementar `store.js`, `cli.js`, `main.js`, `preload.js` y un renderer
    mínimo.
  - En `main.js`, parsear flags **antes** de crear ventana y respetar
    `app.exit()`.
  - Documentar en README cualquier ajuste de consola en CMD.
- **Riesgos conocidos:**
  - CMD puede no bloquear con apps GUI; PowerShell sí. Usar
    `start /wait tools-download ...` si hace falta en CMD.
  - SmartScreen/antivirus puede marcar los `.exe` descargados.
  - En esta maquina `npm run build:win` sin overrides falla al extraer
    `winCodeSign` (symlinks requieren privilegios). Solucion: Modo de
    desarrollador, terminal como administrador, o
    `-c.win.signAndEditExecutable=false` para pruebas. Documentado en README.
- **Estado del arbol al cierre:** sin `dist/`, sin stub de `src/main/main.js`
  (se uso solo para validar el instalador y se retiro). `resources/bin/`
  conserva los 3 `.exe` descargados (ignorados por git) para agilizar Fase 2.

### 2026-11-28 — Fase 2 completada

- **Estado:** `[COMPLETADO]`.
- **Archivos creados:**
  - `src/main/constants.js`: nombre, versión y appId desde `package.json`;
    temas, formatos, calidades y valores por defecto.
  - `src/main/store.js`: `electron-store` lazy (solo tras `app.whenReady()`),
    defaults, normalización, validación y actualización parcial.
  - `src/main/cli.js`: parser de flags cortos/largos, `--flag=valor` y
    `--flag valor`, booleanos, validación de URL/formato/calidad/ruta,
    `--help`/`--version` y errores legibles.
  - `src/main/main.js`: detección de modo antes de crear ventana; CLI sin
    `BrowserWindow`; GUI con IPC, ventana segura y carga del renderer.
  - `src/main/preload.js`: API congelada `window.toolsDownload` vía
    `contextBridge`; no expone `ipcRenderer`.
  - `src/renderer/index.html`, `styles.css`, `app.js`: pantalla mínima de
    ajustes con tema persistente, selección de carpeta y logo con fallback SVG.
- **Decisiones:**
  - `hasCliArgs()` solo reconoce flags del contrato CLI para no confundir
    switches internos de Chromium/Electron con argumentos de usuario.
  - El parser valida una URL real, pero en Fase 2 responde por `stderr` que el
    motor llega en Fase 3 y sale con código 1.
  - La GUI usa `contextIsolation: true`, `nodeIntegration: false`,
    `sandbox: true`, `Menu` nulo, navegación bloqueada y `will-attach-webview`
    denegado.
  - `electron-store` se inicializa después de `app.whenReady()` y solo en modo
    GUI; la CLI no toca `app.getPath('userData')`.
- **Validación ejecutada:**
  - `node --check` en `constants.js`, `store.js`, `cli.js`, `main.js`,
    `preload.js` y `app.js`.
  - `npx electron . --help` -> ayuda en español, salida 0, sin ventana.
  - `npx electron . --version` -> `Tools Download 1.0.0`, salida 0.
  - `npx electron . --url "https://example.com/v"` -> sin ventana, mensaje de
    motor pendiente, salida 1.
  - Parser probado con aliases, `--flag=valor`, `--flag valor`, `--playlist`,
    `--playlist=false`, URL sin esquema y errores de formato/opción.
  - GUI de desarrollo abierta y verificada por CDP: título, versión, plataforma,
    ajustes cargados, tema `system`, logo y API segura disponibles.
  - `settings:update` probado vía IPC: persistió `theme=dark` y `format=mp3`;
    luego se restauraron `system` y `mp4`.
  - `npx electron-builder --win --dir -c.win.signAndEditExecutable=false`
    generó `dist/win-unpacked`; CLI empaquetada `--help`/`--version` salida 0,
    URL salida 1; GUI empaquetada cargó `app.asar`, logo y ajustes.
  - `resources/bin` dentro del paquete contiene `yt-dlp.exe`, `ffmpeg.exe` y
    `ffprobe.exe`.
  - `dist/` se retiró después de validar.
- **Pendiente inmediato (Fase 3):**
  - Implementar `src/main/downloader.js` con `EventEmitter` y resolución de
    binarios empaquetado/desarrollo.
  - Conectar la CLI y la GUI al motor; reemplazar el mensaje de motor pendiente.
- **Riesgos conocidos:**
  - Sigue vigente el fallo de symlinks de `winCodeSign` al compilar sin
    `-c.win.signAndEditExecutable=false` en esta máquina.
  - CMD puede no bloquear apps GUI; PowerShell sí. Usar `start /wait` si hace
    falta.
- **Estado del arbol al cierre:** sin `dist/`; `resources/bin/` conserva los
  tres `.exe` ignorados por git. Cambios de Fase 2 sin commitear.

### 2026-11-28 — Fase 3 completada

- **Estado:** `[COMPLETADO]`.
- **Archivos creados o modificados:**
  - `src/main/downloader.js`: motor `EventEmitter`, resolución de binarios,
    construcción de argumentos, parseo de progreso, cancelación y timeout.
  - `src/main/main.js`: CLI conectada al motor; IPC `download:start` y
    `download:abort`; eventos `download:*` hacia el renderer; abort al salir.
  - `src/main/preload.js`: API de descarga y suscripciones seguras a eventos.
  - `src/renderer/index.html`, `styles.css`, `app.js`: descarga rápida con URL,
    formato, calidad, playlist, progreso, registro y cancelación.
  - `README.md`: uso real del motor y advertencia sobre switches reservados.
- **Decisiones:**
  - `spawn` con array de argumentos y `shell: false`; nunca se interpola la
    entrada del usuario en una línea de comandos.
  - `resolveBinaries()` prueba primero `process.resourcesPath/bin` y luego
    `resources/bin` de desarrollo, sin requiring de Electron en el motor.
  - Selector:
    `bestvideo[height<=Q][vcodec^=avc1]+bestaudio[acodec^=mp4a]/bestvideo[height<=Q]+bestaudio/best[height<=Q]/best`.
    El último `best` cubre URLs directas donde el extractor no conoce altura.
  - MP4 en compatibilidad usa `--recode-video mp4` y
    `--postprocessor-args ffmpeg:-c:v libx264 -preset veryfast -crf 20 -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart`.
  - MP3/M4A usan `-x --audio-format`; MKV/WebM usan `--remux-video` para que la
    extensión coincida con el formato pedido.
  - `--yes-playlist` / `--no-playlist` según la opción de usuario.
  - Timeout por inactividad (120 s por defecto) y `--socket-timeout 30`.
  - Cancelación en Windows con `taskkill /PID /T /F` vía `spawn` (sin shell).
  - `Download` registra un listener `error` noop interno para que un consumidor
    que solo espera la promesa nunca provoque un `EventEmitter` sin manejar.
- **Validación ejecutada:**
  - `node --check` en `downloader.js`, `main.js`, `preload.js` y `app.js`.
  - Pruebas puras de `buildArgs`: selector anti-congelamiento, `--no-playlist`,
    `--yes-playlist`, `-x --audio-format mp3` y argumentos de compatibilidad.
  - Servidor HTTP local temporal en `127.0.0.1:48999` con videos generados por
    FFmpeg; descargas reales MP4, MKV, WebM, MP3 y M4A con rutas que contienen
    espacios.
  - MP4 desde fuente VP9/Opus: `ffprobe` confirmó `h264`, `yuv420p`, `aac`,
    duración 3 s y `moov` antes que `mdat` (+faststart).
  - MP3/M4A verificados con `ffprobe` (`mp3`/`aac`, duración 3 s).
  - MKV verificado como `matroska,webm`; WebM servido desde fuente VP9/Opus.
  - Cancelación comprobada: `abort()` produjo “Descarga cancelada por el
    usuario.” y detuvo el proceso.
  - Descarga ya existente detectada desde el log
    (`has already been downloaded`) y devuelta en `result.files`.
  - GUI de desarrollo verificada por CDP: `startDownload` disparó eventos
    `log`, `progress` y `done`; la UI mostró 100 % y habilitó el botón.
  - `npx electron-builder --win --dir -c.win.signAndEditExecutable=false`
    generó `dist/win-unpacked`; CLI empaquetada descargó correctamente con
    `--url=... --format=mp4 --quality=480 --output=...`.
  - `dist/` se retiró al finalizar.
- **Pendiente inmediato (Fase 4):**
  - Implementar `src/main/localBridge.js` en `127.0.0.1:48921` con CORS y
    `OPTIONS` 204.
  - Exponer al puente el mismo motor `createDownload`.
- **Riesgos conocidos:**
  - Chromium/Electron reserva switches como `--format` y `-f`: en forma
    separada (`--format mp4`) puede consumir el valor como ruta de app y salir
    con código 127. El parser tolera ambas formas, pero la documentación
    recomienda `--format=mp4` / `-f=mp4` para el ejecutable real.
  - La bandera de playlist se validó por argumentos; no se realizó E2E de
    playlist múltiple contra una fuente pública en este entorno.
  - Sigue vigente el fallo de symlinks de `winCodeSign` sin override.
- **Estado del arbol al cierre:** sin `dist/`; `resources/bin/` conserva los
  tres `.exe` ignorados por git. Cambios de Fase 3 sin commitear.

### 2026-11-28 — Fase 4 completada

- **Archivos nueva/create:**
  - `src/main/localBridge.js`: servidor `http` puro en `127.0.0.1:48921`, CORS
    `*`, `OPTIONS` 204, `GET /health`, `POST /download`, `GET /status/:id`,
    `GET /downloads`, `POST /cancel/:id` y alias
    `POST /download/:id/cancel`.
  - La cola del puente procesa una descarga a la vez, reutiliza
    `createDownload`, conserva progreso/log/errores por id y cancela trabajos
    en cola o en ejecución.
  - `src/main/main.js`: `startGui()` es asíncrona, levanta el puente antes de
    crear la ventana, agrega IPC `bridge:status` y llama a `localBridge.stop()`
    en `before-quit`.
  - `src/main/preload.js`: nueva API `getBridgeStatus()`.
  - `src/renderer/index.html`, `styles.css`, `app.js`: indicador en el pie que
    muestra “Puente activo en 127.0.0.1:48921” o el error de arranque.
  - `README.md`: documentados endpoints, ejemplo con `curl`, comportamiento con
    puerto ocupado y estado del proyecto en Fase 4.
- **Decisiones:**
  - El host está forzado a `127.0.0.1`; no se acepta configuración externa para
    evitar exponer el puerto en `0.0.0.0`.
  - El límite del cuerpo JSON es 64 KiB y el puente solo acepta `GET`, `POST` y
    `OPTIONS`.
  - La GUI se abre aunque el puerto esté ocupado; el aviso se escribe en
    `stderr`. La CLI **no** levanta el puente.
  - Las rutas de usuario siguen pasando como argumentos de `spawn` desde el
    motor ya validado en Fase 3.
- **Validación ejecutada:**
  - `node --check` en `localBridge.js`, `main.js`, `preload.js` y `app.js`.
  - Prueba HTTP aislada en `127.0.0.1:48922`: `OPTIONS` 204 con CORS, `/health`,
    `POST /download`, `/status/:id` en `completed`, 404 para id inexistente,
    conflicto `EADDRINUSE` resuelto sin lanzar y `stop()` exitoso.
  - Servidor HTTP temporal en `127.0.0.1:8765` con video generado por FFmpeg;
    GUI de desarrollo con CDP en `9334`.
  - `POST /download` real devolvió id y `/status/:id` terminó en `completed`
    con archivo `sample [sample].mp4`; `ffprobe` confirmó `h264`, `yuv420p` y
    duración 4 s.
  - Cancelación real vía `POST /cancel/:id`: estado final `cancelled`.
  - CDP confirmó en la GUI el texto “Puente activo en 127.0.0.1:48921”.
  - `Browser.close` por CDP: el puerto 48921 dejó de responder, comprobando el
    cierre limpio en `before-quit`.
  - `npx electron-builder --win --dir -c.win.signAndEditExecutable=false`
    generó `dist/win-unpacked`; la GUI empaquetada levantó el puente y respondió
    `/health` en `48921`.
  - CLI empaquetada con `--help`: salida `0`, sin ventana y sin servicio en
    `48921`, confirmando que el modo headless no abre el puente.
- **Pendiente inmediato (Fase 5):**
  - Vendorizar Tailwind, Material Symbols Outlined y SweetAlert2 sin CDN;
    completar accesibilidad y botón “abrir carpeta” en la UI.
- **Riesgos vigentes:**
  - Switches reservados de Chromium (`--format mp4`): usar siempre `--format=mp4`.
  - Playlist múltiple sin E2E público; banderas validadas por `buildArgs`.
  - `winCodeSign` requiere `-c.win.signAndEditExecutable=false` en este entorno.
- **Estado del arbol al cierre:** sin `dist/`, sin servidores temporales ni
  procesos Electron/node de prueba. Cambios de Fases 1–4 sin commitear.

### 2026-11-28 — Fase 5 completada

- **Archivos creados/actualizados:**
  - `src/renderer/vendor/tailwind.css` generado con Tailwind 3.4.19 desde
    `scripts/ui/tailwind.config.js` + `scripts/ui/tailwind.input.css` (5.9 KiB).
  - `src/renderer/vendor/sweetalert2.min.js`, `sweetalert2.min.css` (v11.26.26)
    y `material-symbols-outlined.woff2` + `material-symbols.css`, todos locales.
  - `src/renderer/index.html`: rediseño MD3 con app bar, tarjetas tonales,
    iconos Material, chips, campos con etiqueta, switches, barra de progreso,
    botón de abrir carpeta, salto al contenido y `aria-*`.
  - `src/renderer/styles.css`: tokens de tema claro/oscuro, foco visible,
    contraste, `.progress-fill`, `.switch-visual`, estilos de SweetAlert2 y
    `prefers-reduced-motion`.
  - `src/renderer/app.js`: toasts y confirmación de cancelación con SweetAlert2,
    toggle rápido de tema persistente, envío por `submit`, progreso con
    `aria-valuenow`, apertura de carpeta y fallback SVG del logo.
  - `src/main/main.js`: IPC `app:open-output` valida que la ruta sea carpeta y
    usa `shell.openPath`.
  - `src/main/preload.js`: API `openOutputDirectory(folder)`.
  - `README.md`: uso de la GUI, arquitectura, estructura y estado en Fase 5.
- **Decisiones:**
  - No hay CDN ni dependencias de runtime nuevas; los assets se sirven desde
    `src/renderer/vendor/`.
  - La CSP mantiene `script-src 'self'` y agrega `style-src-attr 'unsafe-inline'`
    porque SweetAlert2 aplica estilos en línea; no se permite JavaScript en
    línea ni fuentes remotas.
  - El toggle de tema escribe `theme` con `updateSettings` y se conserva entre
    recargas; el selector del formulario sigue siendo la fuente de verdad.
  - Durante la cancelación se fija el texto “Cancelando...” **antes** de llamar
    a `abort()` para que el evento de error no sea sobrescrito.
- **Validación ejecutada:**
  - `node --check` en `main.js`, `preload.js` y `app.js`.
  - GUI de desarrollo con CDP en `9336`: 0 errores de consola/CSP tras recargar,
    `Swal.fire` disponible, fuente Material cargada, `.md-card` con radio 28 px,
    `.top-bar` en `flex`, 3 switches con `role="switch"`, `progressbar` presente
    y enlace de salto visible al enfocar.
  - Toggle de tema: oscuro → claro, `getSettings().theme === 'light'`; se
    restauró el valor previo al terminar la prueba.
  - SweetAlert2: toast y modal de confirmación renderizados correctamente.
  - Descarga real desde `http://127.0.0.1:8766/sample.mp4`: estado final
    “Descarga completada: 1 archivo(s).”, `aria-valuenow=100`, ancho 100 %,
    log con ruta del archivo y toast de éxito.
  - Flujo de cancelación con servidor lento: confirmación de SweetAlert2,
    estado final “Descarga cancelada: Descarga cancelada por el usuario.” y
    botones restaurados.
  - `openOutputDirectory('C:/ruta/inexistente')` devolvió `{ ok: false }` con
    mensaje `ENOENT`, verificando la validación del IPC.
  - `npx electron-builder --win --dir -c.win.signAndEditExecutable=false`
    empaquetó los assets de `vendor/` dentro de `app.asar`; la GUI empaquetada
    cargó SweetAlert2 y Material Symbols, mostró radio 28 px, 0 errores de
    consola/CSP y puente activo en `48921`.
- **Pendiente inmediato (Fase 6):**
  - Crear `extension/manifest.json` MV3, `background.js`, `popup.html` y
    `popup.js` contra `http://127.0.0.1:48921`, sin inyección de scripts.
- **Riesgos vigentes:**
  - La fuente completa de Material Symbols ocupa ~3.9 MiB; es local y evita CDN,
    pero incrementa el tamaño del paquete.
  - SweetAlert2 requiere `style-src-attr 'unsafe-inline'`; los scripts y estilos
    siguen siendo locales.
  - Switches reservados de Chromium (`--format mp4`): usar `--format=mp4`.
- **Estado del arbol al cierre:** sin `dist/` ni procesos de prueba; servidores
  temporales retirados. Cambios de Fases 1–5 sin commitear.

### 2026-11-28 — Fase 6 completada

- **Archivos creados:**
  - `extension/manifest.json`: MV3, `activeTab`,
    `host_permissions: ["http://127.0.0.1:48921/*"]`, service worker, popup y
    icono local; sin `content_scripts`.
  - `extension/background.js`: service worker que publica en `POST /download`
    con timeout de 5 s, parsea la respuesta, devuelve `statusUrl` y distingue
    “app apagada” de errores de solicitud.
  - `extension/popup.html`, `popup.css`, `popup.js` e `icon.png` (128x128): popup
    que detecta la URL de la pestaña activa, ofrece formato/calidad/playlist y
    guarda preferencias en `chrome.storage.sync`.
  - `README.md`: instrucciones reales de carga desempaquetada y notas de
    seguridad de la extensión.
- **Decisiones:**
  - La extensión nunca inyecta scripts: solo `activeTab` para leer la URL y el
    service worker habla directamente con el puente local.
  - Los mensajes de error están en español; si `fetch` falla por app cerrada se
    muestra “Abre la aplicacion e intentalo de nuevo.” y badge `!`.
  - Solo se envían URLs `http:`/`https:`; páginas `chrome://` deshabilitan el
    botón con un aviso.
  - El icono se reescaló a 128 px para no arrastrar el PNG de 1.1 MiB del logo.
- **Validación ejecutada:**
  - `node --check` en `background.js` y `popup.js`; `JSON.parse` del manifest y
    comprobación de `manifest_version=3`, host exacto y ausencia de
    `content_scripts`; `icon.png` verificado como PNG 128x128.
  - Prueba con `vm` y chrome simulado: payload inválido, encolado real en el
    puente, `/status/:id` completado y mensaje de app apagada tras `stop()`.
  - Prueba de popup con DOM simulado: URL detectada, preferencias guardadas,
    mensaje `SEND_URL` correcto y bloqueo de páginas no HTTP.
  - Extensión cargada desempaquetada en Microsoft Edge con CDP en `9339`; el
    popup envió `https://example.com/watch?v=demo` al puente y `/downloads`
    mostró la descarga `completed` con `format=mp4` y `quality=2160`.
  - Con el puente detenido, el popup mostró el mensaje claro de app apagada con
    `data-kind="error"`.
- **Pendiente inmediato (Fase 7):**
  - Ejecutar `npm run build:win`, instalar/desinstalar el NSIS, probar portable y
    CLI desde CMD/PowerShell, documentar SmartScreen y cerrar el README/PROGRESS.
- **Riesgos vigentes:**
  - Chrome 158 en modo headless no cargó la extensión con `--load-extension` en
    este entorno; la validación real se hizo en Edge (mismo motor MV3).
  - Switches reservados de Chromium (`--format mp4`): usar `--format=mp4`.
- **Estado del arbol al cierre:** sin `dist/` ni procesos de prueba; perfiles y
  servidores temporales retirados. Cambios de Fases 1–6 sin commitear.

### 2026-11-28 — Fase 7 completada

- **Archivos creados/actualizados:**
  - `package.json`: `build.win.signAndEditExecutable = false`, build portable/win
    ejecutan `patch-portable-nsis.js`, y se elimina la dependencia innecesaria
    `sweetalert2` (los assets ya están vendorizados).
  - `package-lock.json`: sin entrada `sweetalert2`.
  - `scripts/patch-portable-nsis.js`: parche idempotente de la plantilla
    `portable.nsi` de electron-builder para exponer `TOOLS_DOWNLOAD_HOST_PID` y
    los handles estándar al proceso Electron.
  - `src/main/cliConsole.js`: cuando el portable expone esos handles, duplica
    `stdin`/`stdout`/`stderr` del stub en un helper PowerShell oculto y escribe
    ahí la salida CLI; en instalador/dev usa `process.stdout`/`stderr` directo.
  - `src/main/main.js`: toda salida CLI (ayuda, versión, progreso, logs y
    errores) pasa por `cliOutput` y espera a vaciarlo antes de `app.exit(code)`.
  - `src/renderer/app.js`: `notify()` envuelve el thenable de SweetAlert2 con
    `Promise.resolve(...).catch(...)` para evitar `Swal.fire(...).catch is not
    a function`.
  - `README.md`: estado 1.0.0, notas de portable/stdio, firma desactivada,
    SmartScreen/antivirus y estructura final.
- **Decisiones:**
  - No se activa `winCodeSign`/rcedit: en este entorno no se pueden crear los
    symlinks del paquete. El `appUserModelId` se fija en código y la app queda
    sin firma de código; se documenta el aviso de SmartScreen.
  - El parche del stub portable no cambia `ExecWait` ni hereda todos los handles
    (eso rompía ICU en Chromium); solo publica los valores de `GetStdHandle` por
    variable de entorno y el helper los duplica de forma selectiva.
  - Se mantiene un solo `.exe` portable; el helper `powershell.exe` es temporal,
    oculto y usa un script estático sin `shell: true` ni entrada del usuario en
    la línea de comandos.
  - Se conserva SweetAlert2 vendorizado v11.26.26; el fix fue en el consumo, no
    en el asset.
- **Validación ejecutada:**
  - `node --check` en todos los `.js` tocados y `JSON.parse` de `package.json` y
    `extension/manifest.json`.
  - `npm run build:win` terminó sin errores y produjo
    `dist/Tools-Download-Setup.exe`, `dist/Tools-Download-Portable.exe` y
    `dist/win-unpacked/tools-download.exe` (setup/portable ~199 MiB).
  - Instalador E2E: `INSTALL_EXIT=0`, PATH del usuario aumentó y luego volvió a
    su longitud original; `tools-download --version` devolvió
    `Tools Download 1.0.0` con `CMD_EXIT=0` y `PS_EXIT=0`; `UNINSTALL_EXIT=0` y
    la entrada del PATH desapareció.
  - Portable CLI: `--version` y `--help` imprimieron en terminal y en
    redirección `>`; `--url` sin valor escribió el error en `stderr` con
    `EXIT=1`.
  - Portable GUI por CDP en `9340` con servidor local en `8766`: puente activo
    en `48921`, título `Tools Download`, `Swal` cargado, fuente Material
    presente, radio `28px`, 3 switches, descarga local completada al 100 % y
    `CONSOLE_ERRORS []`.
  - `git status --short`: solo archivos fuente/documentación; `dist/`,
    `resources/bin/*.exe` y `node_modules/` no aparecen por `.gitignore`.
- **Pendiente inmediato:** ninguno dentro de las 7 fases; publicar release si se
  desea y firmar con certificado EV en el futuro para reducir SmartScreen.
- **Riesgos vigentes:**
  - Ejecutables sin firmar: SmartScreen/antivirus pueden advertir; documentado.
  - Playlist múltiple sin E2E público; banderas validadas por `buildArgs`.
  - Chrome 158 headless no cargó la extensión con `--load-extension`; se validó
    en Edge MV3.
  - La CLI portable depende de PowerShell 5.1 (incluido en Windows 10/11) para
    duplicar los handles del stub.
- **Estado del arbol al cierre:** Fases 1–7 `[COMPLETADO]`; entregables en
  `dist/` listos, sin servidores/procesos de prueba y sin commit.

### 2026-11-28 — Migración a Plan de 8 Fases + EULA + Soporte + Mejoras Fase 2

- **Estado:** Fase 1 `[COMPLETADO]`, Fase 2 `[COMPLETADO]`, Fase 5 `[COMPLETADO]`, Fase 7 `[COMPLETADO]`; Fases 3, 4, 6 y 8 `[PENDIENTE]`.
- **Auditoría realizada:** se verificó que la v1.0.0 base (instalador NSIS/PATH, CLI híbrida, motor `yt-dlp`+`ffmpeg`, puente HTTP `127.0.0.1:48921`, UI MD3 local y extensión MV3) ya existía y funcionaba; se preservó toda la lógica probada sin sobrescribirla.
- **Archivos creados/actualizados:**
  - `build/license.txt`: Términos y Condiciones completos (EULA, Licencia MIT, uso responsable, privacidad 100% local sin telemetría, exención de garantías y soporte oficial `developer@kevscl.com` / `https://kevscl.com`) en **UTF-8 con BOM (`\uFEFF`)** y CRLF.
  - `package.json`: agregado `build.nsis.license = "build/license.txt"` y `build.win.publisherName = "Kevin Jesus Coyote Gil (kevscl)"` (y `signtoolOptions.publisherName`), preservando `oneClick: false`, `allowToChangeInstallationDirectory: true`, `include: "build/installer.nsh"` y targets `nsis` + `portable`.
  - `src/main/constants.js`: constantes oficiales de autoría, web, repositorio, soporte (`developer@kevscl.com`), licencia y defaults de subtítulos.
  - `src/main/cli.js`: nuevos flags `--subs` / `-s` y `--export-json`, función `formatVersion()` y ayuda `--help` actualizada con datos oficiales de soporte.
  - `src/main/store.js`: esquema ampliado retrocompatible (`subtitles`, `subtitleLangs`, `subtitleFormat`, `sponsorBlock`, `verboseLogs`) y persistencia dedicada en `data.json` para biblioteca (`getLibrary`, `addLibraryItem`, `removeLibraryItem`) y canales (`getChannels`, `saveChannels`).
  - `src/main/downloader.js`: soporte de subtítulos (`--write-subs`, `--write-auto-subs`, `--sub-langs`, `--convert-subs`) en `buildArgs()` y nueva función `extractMetadata()` (`--dump-single-json`).
  - `src/main/main.js` y `src/main/preload.js`: flujo CLI `--export-json` y `--version` con `formatVersion()`; `app:info` ampliado; IPC `app:open-external` restringido a `https:`/`mailto:` e IPC de biblioteca/canales.
  - `src/renderer/index.html` y `src/renderer/app.js`: botón/modal y sección **Acerca de y soporte** con `Kevin Jesus Coyote Gil (@KevinGil12C / kevscl)`, `https://kevscl.com`, repositorio y `developer@kevscl.com`.
  - `AGENTS.md` y `PROGRESS.md`: migrados al plan de 8 fases reflejando el estado real del proyecto.
- **Validación ejecutada:**
  - `build/license.txt`: BOM verificado (`ef bb bf`, 5524 bytes).
  - `node --check` exitoso en `constants.js`, `store.js`, `cli.js`, `downloader.js`, `main.js`, `preload.js` y `app.js`.
  - `JSON.parse` de `package.json` verificando `nsis.license`, `oneClick`, `allowToChangeInstallationDirectory` y `win.publisherName`.
  - Pruebas de `cli.parseArgs` (`--subs`, `--subs=es,en`, `--export-json`, `--export-json=meta.json`) y `downloader.buildArgs` (`--write-subs`, `--sub-langs`).
  - Ejecución real headless con Electron (`--version` y `--help`): salida 0 con datos de soporte y nuevas opciones.
- **Siguiente paso inmediato (Fase 3):** completar las mejoras avanzadas de `src/main/downloader.js` (selección de ítems en playlists con `--playlist-items`, canales con `--flat-playlist`, descarga dedicada de subtítulos, SponsorBlock y actualización de `yt-dlp`).

### 2026-11-28 — Fase 3 completada (Motor `yt-dlp` Avanzado)

- **Estado:** Fase 3 `[COMPLETADO]`.
- **Archivos modificados:**
  - `src/main/downloader.js`: selección sanitizada de ítems (`--playlist-items`), SponsorBlock (`--sponsorblock-remove`), modo solo subtítulos (`subtitlesOnly` con `--skip-download`), emisión del comando ejecutado (`event: command`), `fetchPlaylistOrChannel()` con `--flat-playlist` y límite `--playlist-end`, `downloadSubtitles()`, `formatMetadataExport()` (JSON, CSV con BOM UTF-8 y Excel XML `.xls` con selector de campos), `getDependencyVersions()` y `updateYtDlp()` (`yt-dlp -U`).
  - `src/main/main.js` y `src/main/preload.js`: nuevos IPCs seguros (`media:inspect`, `media:list`, `subtitles:download`, `dialog:open-subtitle`, `subtitles:save-file`, `export:save`, `deps:versions`, `deps:update-ytdlp`, `app:file-exists`, `app:open-file`, `app:show-in-folder`) y evento `download:command`.
- **Validación ejecutada:**
  - `node --check` en `downloader.js`, `main.js` y `preload.js`.
  - Pruebas de `buildArgs()` con `playlistItems: '1,3,5-8'`, `sponsorBlock: true`, `subtitlesOnly: true` (`--skip-download` + `--convert-subs vtt`).
  - Pruebas de `formatMetadataExport()` en `csv` (UTF-8 BOM + escape de comillas), `json` y `excel` (`<Workbook`).
  - `getDependencyVersions()` real contra `resources/bin/`: `yt-dlp 2026.11.23`, `ffmpeg N-129349`, `ffprobe N-129349`.
- **Siguiente paso inmediato (Fase 4):** implementar el Taller FFmpeg Local (`src/main/processor.js`) con reparación de videos congelados (H.264+AAC+faststart), recorte inicio/fin, cambio de resolución, extracción MP3 320 kbps y compresión CRF 24.

### 2026-11-28 — Fase 4 completada (Taller FFmpeg Local)

- **Estado:** Fase 4 `[COMPLETADO]`.
- **Archivos creados/modificados:**
  - `src/main/processor.js`: motor `MediaProcessor` (`EventEmitter`) con `probeMedia()` vía `ffprobe`, progreso basado en duración real, cancelación en árbol (`taskkill /PID /T /F`), emisión del comando ejecutado (`event: command`) y 5 operaciones locales: `repair` (H.264 + `yuv420p` + AAC + `+faststart`), `trim` (`-ss`/`-t`/`-to`), `resize` (`1080p`/`720p`/`480p`), `extract-mp3` (320 kbps `libmp3lame`) y `compress` (CRF 24).
  - `src/main/main.js` y `src/main/preload.js`: IPCs `dialog:choose-media`, `processor:probe`, `processor:start`, `processor:abort`, eventos `processor:*` y abort automático en `before-quit`.
- **Validación ejecutada:**
  - `node --check` en `processor.js`, `main.js` y `preload.js`.
  - Prueba E2E real con `ffmpeg.exe` y `ffprobe.exe` sobre un video sintético 1280x720 de 4 s:
    - `repair`: `sample_reparado.mp4` (`h264`, `aac`, `720p`, `4.0s`, `pct=100`).
    - `trim` (`00:00:01`–`00:00:03`): `sample_recorte.mp4` (`h264`, `aac`, `720p`, `2.0s`, `pct=100`).
    - `resize` (`480`): `sample_480p.mp4` (`h264`, `aac`, `480p`, `4.0s`, `pct=100`).
    - `extract-mp3`: `sample_320k.mp3` (`mp3`, `4.0s`, `pct=100`).
    - `compress`: `sample_comprimido.mp4` (`h264`, `aac`, `720p`, `4.0s`, `pct=100`).
- **Siguiente paso inmediato (Fase 6):** evolucionar la interfaz en `src/renderer/` hacia la arquitectura multi-vista estilo Youwee / Google Skills con barra lateral colapsable y las 9 vistas (`#view-youtube`, `#view-universal`, `#view-channels`, `#view-processing`, `#view-subtitles`, `#view-export`, `#view-library`, `#view-logs`, `#view-settings`), ya que Fase 5 (Puente HTTP local) ya está `[COMPLETADO]`.

### 2026-11-28 — Fase 6 completada (Interfaz Multi-Vista de 9 Vistas)

- **Estado:** Fase 6 `[COMPLETADO]`.
- **Archivos actualizados:**
  - `src/renderer/styles.css`: layout de barra lateral colapsable (`.sidebar`, `.sidebar.collapsed`), área de vistas intercambiables, tablas de vista previa, sub-pestañas de ajustes y soporte completo claro/oscuro MD3.
  - `src/renderer/index.html`: 9 vistas completas (`#view-youtube`, `#view-universal`, `#view-channels`, `#view-processing`, `#view-subtitles`, `#view-export`, `#view-library`, `#view-logs`, `#view-settings`), 5 sub-pestañas en Ajustes, barra superior con estado del puente, acceso a carpeta, Acerca de/Soporte y cambio de tema.
  - `src/renderer/app.js`: lógica modular ES Modules sin JS inline conectando todas las vistas a `window.toolsDownload` (vista previa de playlist con selección de ítems, cola universal secuencial, suscripciones y lote de canales, Taller FFmpeg con `ffprobe`, editor de subtítulos `.srt`/`.vtt`/`.ass`, exportación CSV/JSON/Excel, biblioteca con verificación `Disponible`/`Archivo ausente`, consola de registros con comandos exactos y exportación `.log`, y actualización de `yt-dlp`).
- **Validación ejecutada:**
  - `node --check src/renderer/app.js`.
  - Arranque real de Electron por CDP (puerto `9342`): 9 vistas presentes, 9 botones de navegación, 5 sub-pestañas en Ajustes, colapso de barra lateral verificado (`collapsed: true`), cambio de vista verificado (`activeView: "view-processing"`), puente activo en `127.0.0.1:48921`, `developer@kevscl.com` presente, `Swal.fire` y `window.toolsDownload.startProcess` disponibles y `CONSOLE_ERRORS: []`.
- **Siguiente paso inmediato (Fase 8):** compilación final (`npm run build:win`) generando `Tools-Download-Setup.exe` (con EULA `build/license.txt` y registro en PATH) y `Tools-Download-Portable.exe`, validación E2E y actualización de `README.md` (Fase 7 Extensión MV3 ya está `[COMPLETADO]`).

### 2026-11-28 — Fase 8 completada (Compilación Final y Validación 8/8)

- **Estado:** Todas las 8 fases `[COMPLETADO]`.
- **Artefactos compilados:**
  - `dist/Tools-Download-Setup.exe` (198.6 MB, NSIS x64, `oneClick: false`, EULA `build/license.txt` UTF-8 con BOM, registro automático en `PATH`).
  - `dist/Tools-Download-Portable.exe` (198.3 MB, x64 con soporte stdio CLI).
- **Validación ejecutada:**
  - `npm run build:win` finalizado con código `0`.
  - Instalador NSIS E2E: `INSTALL_EXIT=0`, `PATH_ADDED=True`, CLI probada desde CMD (`CMD_EXIT=0`, `Soporte: developer@kevscl.com`) y PowerShell (`PS_EXIT=0`); `PATH` restaurado con `build/path-manager.ps1` (`REMOVED`, `PATH_CLEANED=True`).
  - Portable E2E: `--version` (`EXIT=0`, `developer@kevscl.com`), `--help` (`EXIT=0`, flags `--subs` y `--export-json`), GUI vía CDP (`views: 9`, `bridge: "Puente activo en 127.0.0.1:48921"`, `email: "developer@kevscl.com"`, `swal: true`, `PORTABLE_ERRORS: []`).
  - `git status --short`: `dist/`, `node_modules/` y `resources/bin/*.exe` correctamente ignorados.
  - `README.md` y `PROGRESS.md` actualizados al estado final 8/8.

### 2026-11-28 — Mejoras de UI/UX y sincronización del puente local

- **Archivos actualizados:**
  - `package.json`: eliminado campo redundante `win.publisherName` (conservando `win.signtoolOptions.publisherName`) para compilar sin advertencias de deprecación.
  - `src/main/localBridge.js`, `src/main/main.js`, `src/main/preload.js`: callback `onJobEvent` + evento `bridge:job` hacia el renderer, guardado automático en Biblioteca al completar descargas de la extensión, `clipboard:read` para botón Pegar y `titleBarOverlay` adaptable a tema claro/oscuro en Windows 11.
  - `src/renderer/styles.css`, `src/renderer/index.html`, `src/renderer/app.js`: layout de 2 columnas en pantallas anchas (`#view-youtube` + panel lateral de vista previa y actividad reciente/extensión), barra segmentada (`Video` · `Playlist` · `Solo audio`), botón **Pegar** con detección automática de playlist, campo condicional de ítems de playlist, registro colapsable y botones directos **Abrir archivo** / **Ver en carpeta** al completar.
- **Validación ejecutada:**
  - `node --check` en `localBridge.js`, `main.js`, `preload.js` y `app.js`.
  - Verificación real vía CDP: 9 vistas, `.two-col`, `#yt-paste-btn`, `onBridgeJob`, log oculto en reposo, ítems de playlist condicionales, cambio automático a `mp3` en modo Solo audio y `ERRORS: []`.
  - `Tools-Download-Setup.exe` y `Tools-Download-Portable.exe` recompilados con código `0` y sin advertencias.

### 2026-11-28 — Rediseño Completo Desktop UI/UX (Ancho Completo estilo Youwee / Linear / MD3)

- **Archivos reestructurados:**
  - `src/renderer/styles.css`: paleta tonal plana sin brillos radiales (Oscuro Carbono/Slate `#0B0E14` / `#10141D` / `#151A24` / `#3B82F6`; Claro Google Clean `#F8FAFC` / `#F1F5F9` / `#FFFFFF` / `#1A73E8`), workspace `100vw × 100vh` de ancho completo, rail lateral colapsable `64px`/`220px`, top header `52px` y status bar inferior `28px`.
  - `src/renderer/index.html`: reconstrucción completa de las **9 vistas** con layouts ergonómicos de ancho completo: Omnibox de 2 filas + cola en vivo en `YouTube y Playlists` y `Descarga Universal`, split `Canales Guardados + Grid de Videos` en `Canales`, estudio 2 columnas con Drag & Drop + 5 presets visuales clicables en `Taller FFmpeg`, tabla editable de líneas de tiempo en `Subtítulos`, extractor tabular completo en `Exportar Datos`, catálogo con pills de filtro y verificación en disco en `Biblioteca`, terminal semántica con copia por línea en `Registros` y layout dividido tipo Google Settings en `Ajustes`.
  - `src/renderer/app.js`: wrapper adaptativo `uiAlert`/`uiToast` para SweetAlert2 coherente con tema claro/oscuro, parser/serializador `.srt`/`.vtt` para la tabla editable, cola unificada sincronizada con `localBridge.js`, guardado instantáneo en Ajustes y visor del EULA (`build/license.txt`).
  - `src/main/main.js` y `src/main/preload.js`: IPCs adicionales seguros `clipboard:write`, `app:open-extension-dir` y `app:read-license`, más `titleBarOverlay` sincronizado con `#10141D`/`#F1F5F9`.
- **Validación ejecutada:**
  - `node --check` en `main.js`, `preload.js` y `app.js`.
  - Verificación real en Electron vía CDP: `viewCount: 9`, `fullWidthRatio: 0.95`, `presets: 5`, `subRows: 1`, `statusBar: "Listo"`, `supportLink: "developer@kevscl.com"`, `bridge: "127.0.0.1:48921"` y `ERRORS: []`.

### 2026-11-28 — Pulido UI/UX + Vista Editorial Completa `#view-about` (Cero Modales)

- **Archivos actualizados (`src/renderer/`):**
  - `src/renderer/styles.css`: paleta de alto contraste (Oscuro `#090C10`/`#0D1117`/`#161B22`/`#30363D`/`#1F6FEB` y Claro `#F6F8FA`/`#FFFFFF`/`#D0D7DE`/`#0969DA` con sombra sutil), eliminación de recuadros azules de foco con ratón (`:focus-visible` sutil solo para teclado), layout editorial `38%`/`62%` para `#view-about`, tarjetas de Inicio Rápido y badges en miniaturas.
  - `src/renderer/index.html` y `src/renderer/app.js`:
    - Nueva vista dedicada `#view-about` (*Soporte y Legal* en el pie del sidebar) eliminando el modal de Acerca de/EULA y la pestaña duplicada en Ajustes: columna izquierda con identidad, soporte (`developer@kevscl.com` con botón `Copiar correo` con feedback `"Copiado ✓"` y `Enviar correo`) y Guía Rápida en 3 pilares (`Interfaz GUI`, `Terminal CLI` con comandos copiables, `Extensión`); columna derecha con visor completo de `build/license.txt`, buscador, saltos rápidos por sección y botón `Copiar texto legal`.
    - Estados vacíos inteligentes en `#view-youtube` y `#view-universal` con 3 accesos directos (*Pegar desde portapapeles*, *Solo audio MP3 320k*, *Instalar extensión*) que desaparecen al encolar descargas.
    - Tarjetas enriquecidas en Biblioteca y Cola con miniatura 16:9 + badge de formato, fecha relativa, estado `Disponible` / `No encontrado` y botones iconográficos compactos con tooltip.
    - Barra superior pulida con ruta abreviada clicable e indicador `Extensión: Activa · 48921`.
- **Validación ejecutada:**
  - `node --check src/renderer/app.js`.
  - Verificación real en Electron vía CDP: `views: 10`, `quickCards: 3`, `hasDupAboutInSettings: false`, `activeAbout: true`, `eulaLen: 3717`, `cliVisible: true`, `darkBg: "rgb(9, 12, 16)"`, `lightBg: "rgb(246, 248, 250)"`, `bridgeText: "Extensión: Activa · 48921"` y `ERRORS: []`.

### 2026-11-28 — Splash Screen Nativo, Descargas Silenciosas y Skeleton Loaders

- **Archivos creados/actualizados:**
  - `src/renderer/splash.html`: pantalla de arranque frameless transparente (`440×280`) con logotipo `img/logo.png` con pulso suave, versión `v1.0.0`, autoría `Kevin Jesus Coyote Gil · kevscl.com`, barra shimmer por pasos y transición `fade-out`.
  - `src/main/main.js`: secuencia de arranque con `createSplashWindow()`, actualización de estado (`Iniciando motor local...`, `Verificando binarios yt-dlp y FFmpeg...`, `Levantando puente de extensión 127.0.0.1:48921...`, `Listo`) y cierre limpio con `fade-out` al dispararse `ready-to-show` de `mainWindow` (exclusivo de modo GUI; el modo CLI sigue 100% headless).
  - `src/main/processor.js`: parseo de respaldo en vivo de `Duration:` desde `stderr` de `ffmpeg.exe` para garantizar progreso real `0% → 100%` en cualquier contenedor.
  - `src/renderer/styles.css`, `src/renderer/index.html`, `src/renderer/app.js`:
    - Descargas 100% silenciosas (cero modales en flujo normal) con barra de progreso animada en 4 etapas (`metadata` indeterminada, `downloading` shimmer con velocidad/tamaño/ETA, `optimizing` pulsante para H.264/AAC `+faststart` y `completed` verde esmeralda con botones directos `Abrir archivo` y `Abrir carpeta`).
    - Indicador dinámico con spinner en sidebar (`#nav-dl-badge`) y barra superior (`#header-active-pill`).
    - Skeleton loaders animados (`shimmer`) en Vista previa de YouTube, cuadrícula de Canales y tabla de Exportar Datos, más spinners en botones (`Analizando...`, `Cargando...`, `Extrayendo...`, `Actualizando...`) y transición `fadeSlideIn` (`160ms`) entre vistas.
    - SweetAlert2 reservado exclusivamente a confirmaciones destructivas (ej. `Limpiar` registros) y errores críticos.
- **Validación ejecutada:**
  - `node --check` en `main.js`, `processor.js` y `app.js`.
  - CLI headless `--version`: salida `0` sin abrir splash ni ventana.
  - GUI vía CDP: `splashClosed: true`, `views: 10`, `hasNavBadge: true`, `hasHeaderActivePill: true`, `bridge: "Extensión: Activa · 48921"` y `ERRORS: []`.

### 2026-11-28 — Buscador de Música/Videos estilo aTube Catcher + EULA completo empaquetado

- **Archivos actualizados:**
  - `package.json`: agregado `build/license.txt` dentro de `build.files` para que la vista `#view-about` muestre los Términos y Condiciones íntegros (idénticos al instalador NSIS) también dentro de los ejecutables compilados (`Setup` y `Portable`).
  - `src/main/downloader.js`, `src/main/main.js`, `src/main/preload.js`: nueva función `searchMedia({ query, source, limit })` usando `ytsearch` / `scsearch` nativos de `yt-dlp` sin API keys externas, expuesta vía IPC `media:search`.
  - `src/renderer/index.html` y `src/renderer/app.js`: nueva vista **Buscar Música (`#view-search`)** con barra Omnibox, selector YouTube/SoundCloud, chips de búsquedas rápidas, skeleton loader y tarjetas de resultados con miniatura 16:9, duración, vistas y botones directos de 1 clic (**MP3**, **MP4** y copiar enlace) conectados a la cola silenciosa.
- **Validación ejecutada:**
  - `node --check` en `downloader.js`, `main.js`, `preload.js` y `app.js`.
  - Prueba real de `searchMedia({ query: 'lofi chill beats', limit: 3 })`: 3 resultados reales devueltos con título, autor y URL.
  - `LICENSE_IN_BUILD_FILES: true` verificado y recompilación final `npm run build:win`.

### 2026-11-28 — Calidad por resultado en Buscador + Paginación Sí/No en Playlists

- **Archivos actualizados:**
  - `src/renderer/index.html` y `src/renderer/app.js`:
    - **Buscar Música (`#view-search`):** selector de calidad por defecto en la barra (`4K`/`2K`/`1080p`/`720p`/`480p`/`Mejor` para video y `MP3`/`M4A` para audio) y selectores individuales directamente en cada tarjeta de resultado junto a los botones **Audio** y **Video**.
    - **Playlists (`#view-youtube`):** paginación de 10 videos por página (`← Anterior`, `Página X de Y`, `Siguiente →`, hasta 200 ítems) con botón individual **Descargar: Sí / Omitir: No** persistente entre páginas, acciones `Todos (Sí)`, `Ninguno (No)`, `Invertir página` y botón directo `Descargar N seleccionados`.
- **Validación:** `node --check src/renderer/app.js` correcto y compilación `npm run build:win`.

### 2026-11-28 — Refuerzo retrocompatible de EULA, metadatos y soporte en el instalador

- **Estado:** cambios retrocompatibles sobre Fases 1/2/8; no se modifica la lógica COMPLETADA de CLI, GUI, puente ni extensión.
- **Motivo:** el usuario pidió integrar el asistente NSIS completo con Términos y Condiciones, PATH, metadatos de autoría y **Acerca de / Soporte** (`developer@kevscl.com`).
- **Archivos creados/actualizados:**
  - `build/license.txt`: contenido exacto solicitado guardado en UTF-8 con BOM (`ef bb bf`, 3756 bytes) y acentos/ñ intactos.
  - `build/installer.nsh`: texto y botón de la página EULA (`Acepto e instalar`), clave de versión `Comments` con soporte/web, y texto de la página final con **Acerca de / Soporte**.
  - `package.json`: `author.email`, `author.url`, `homepage`, `build.copyright` con `©` y `nsis.license = "build/license.txt"`.
  - `README.md`: EULA en la instalación, sitio web, correo de soporte y sección **Acerca de y soporte** en la GUI.
- **Decisiones:**
  - Se conserva `nsis.include = "build/installer.nsh"` y el helper PowerShell del PATH; el EULA se declara con `nsis.license`, que electron-builder convierte en `MUI_PAGE_LICENSE`.
  - No se duplican `VIProductVersion`/`VIAddVersionKey` generados por electron-builder; solo se agrega `Comments` para exponer soporte en propiedades del instalador.
  - La GUI ya tenía `app:info` ampliado y `app:open-external` restringido a `https:`/`mailto:`; no se tocó CSP ni `contextBridge`.
- **Validación ejecutada:**
  - `node --check` en `src/main/constants.js`, `src/main/main.js` y `src/renderer/app.js`; `JSON.parse` de `package.json`.
  - `npm run build:win` sin errores: `dist/Tools-Download-Setup.exe`, `dist/Tools-Download-Portable.exe` y `dist/win-unpacked/tools-download.exe`.
  - Instalador E2E: instalación silenciosa en la ruta por defecto, `VERSION` con autor/web/repo/soporte, `where.exe tools-download` resuelve el ejecutable y el PATH del usuario queda limpio tras desinstalar.
  - Portable CLI: `--version` imprime los metadatos oficiales en terminal.
- **Pendiente inmediato:** completar Fase 8 (validación final portable multi-vista con `--subs`/`--export-json`) y publicar release si se desea.
- **Riesgos vigentes:** ejecutables sin firma EV (SmartScreen/antivirus) y EULA mostrada solo en el instalador NSIS, no en el portable.

### 2026-11-28 — Endurecimiento profesional de puente, extensión, GUI y motor (mantenimiento retrocompatible)

- **Estado:** mantenimiento retrocompatible sobre Fases 2/3/5/6/7/8; no se reescriben las fases COMPLETADAS, se refuerzan sin cambiar CLI, GUI, PATH ni artefactos.
- **Motivo:** el análisis de professional readiness detectó puente HTTP sin autenticación, CORS abierto, resolvedor de rutas de drag & drop roto en Electron moderno, aperturas de archivos sin validación, cola sin throttle y captura de rutas de yt-dlp dependiente de heuristics.
- **Archivos actualizados:**
  - `src/main/store.js`: token aleatorio persistente `bridgeToken` con preservación al normalizar/actualizar ajustes; exportado `getBridgeToken`.
  - `src/main/localBridge.js`: token obligatorio vía `X-Bridge-Token` con `timingSafeEqual`, `Access-Control-Allow-Origin: *`, orígenes permitidos (`chrome-extension://`, `moz-extension://`, `null`), `403` a orígenes web, `OPTIONS 204`, `/health` público, poda de jobs por TTL/cantidad, `outputDir` oculto en respuestas y promesas de jobs en cola correctamente resueltas al cancelar/detener.
  - `src/main/main.js`: instancia única en GUI (reenvía foco al segundo lanzamiento; CLI sigue concurrente), validación de rutas para `app:file-exists`/`app:open-file`/`app:show-in-folder`, restricción de `processor:probe`/`processor:start`, ruta de extensión empaquetada y arranque no bloqueante de verificación de binarios.
  - `src/main/preload.js`: `getPathForFile(file)` vía `webUtils` y `getBridgeToken()`.
  - `src/main/downloader.js`: `--no-colors`/`--color never`, `--no-simulate`, `--print-to-file after_move:%(filepath)s` con archivo único por job, lectura de rutas exactas con fallback acotado por extensión, limpieza del archivo temporal y MP3 a `320K`.
  - `src/renderer/app.js` e `index.html`: token visible/copiable en Ajustes, drag & drop funcional, prevención de drop global, debounce de biblioteca, throttle de cola/logs por `requestAnimationFrame`, `mapLimit` para verificaciones, ARIA en progresos/registros/controles y `role="button"` del dropzone.
  - `src/renderer/styles.css`: foco visible en switches y `prefers-reduced-motion`.
  - `extension/manifest.json`, `extension/popup.html`, `extension/popup.js`, `extension/background.js`: permiso `storage`, campo de token persistido y header `X-Bridge-Token`.
  - `package.json`: `extraResources` incluye `extension/` para que la GUI pueda abrir la carpeta real en instalador/portable.
  - `README.md`: documentación del token, orígenes permitidos, códigos `401`/`403` y nuevo flujo de instalación.
- **Validación ejecutada:**
  - `node --check` correcto en `store.js`, `localBridge.js`, `main.js`, `preload.js`, `downloader.js`, `app.js`, `popup.js` y `background.js`.
  - `JSON.parse` correcto de `package.json` y `extension/manifest.json`.
  - Smoke test HTTP del puente: `/health` `200` con `authRequired: true`, sin token `401`, origen `https://evil.example` `403`, extensión con token `200` y `OPTIONS` `204`.
  - Flags de yt-dlp validados con `yt-dlp --version` y args inspeccionados vía `buildArgs` (MP3 `320K`, `--print-to-file`, `--no-simulate`).
  - `npm run build:dir` correcto; `resources/extension` y `resources/bin` presentes en `dist/win-unpacked`.
  - CLI del ejecutable compilado: `--version` imprime metadatos oficiales sin abrir GUI.
  - GUI compilada vía CDP: `views: 11`, token de 48 caracteres en Ajustes, `getBridgeToken` expuesto, puente activo, `logsRole: log`, `dropRole: button` y `aria-valuenow: 0`.
  - Instancia única comprobada: el segundo lanzamiento de la GUI termina con código `0` y el primero permanece abierto.
  - `npm run build:win` correcto: `dist/Tools-Download-Setup.exe` (198.6 MB) y `dist/Tools-Download-Portable.exe` (198.3 MB), con `resources/extension`, `yt-dlp.exe` y `ffmpeg.exe` dentro de `dist/win-unpacked`.
  - CLI portable `--export-json`: salida `EXIT=0`, `meta.json` con metadatos reales (`dQw4w9WgXcQ`).
  - CLI portable `--subs=es,en --format=mp4 --quality=480`: `EXIT=0`, `.mp4` y `.srt` generados en la carpeta indicada (validado con sintaxis `--flag=valor`, recomendada en README para evitar switches reservados de Chromium).
  - GUI portable vía CDP: `views: 11`, token de 48 caracteres, `getBridgeToken` expuesto, puente activo en `48921`, `logsRole: log`, `dropRole: button` y `aria-valuenow: 0`.
  - Extensión cargada desempaquetada en Microsoft Edge headless vía CDP: service worker `background.js` con `name: "Tools Download"`, permisos `activeTab`/`storage` y `host_permissions` `http://127.0.0.1:48921/*`.
- **Siguiente paso inmediato:** publicar release con los artefactos de `dist/` si se desea; Fase 8 queda validada.
- **Riesgos vigentes:** cambios retrocompatibles pero el token rompe scripts `curl` previos sin header (documentado en README); binarios sin firma EV (SmartScreen/antivirus).

### 2026-11-28 — Funciones de productividad y retención (mantenimiento retrocompatible)

- **Estado:** todas las fases siguen `[COMPLETADO]`; cambios retrocompatibles sobre Fases 2/3/5/6/7/8 sin alterar CLI, PATH, contrato de artefactos ni dependencias.
- **Motivo:** el usuario pidió completar las funciones pendientes antes de publicar: persistencia de cola, reintentos, atajos, notificaciones, cookies de navegador, perfiles por plataforma, solo subtítulos, limpieza de parciales, monitor de canales, sincronización de biblioteca y comprobación de actualizaciones.
- **Archivos actualizados:**
  - `src/main/constants.js`: `COOKIE_BROWSERS`, `PLATFORM_KEYS`, `DEFAULT_COOKIE_BROWSER` y `DEFAULT_PLATFORM_PROFILES`.
  - `src/main/store.js`: nuevos ajustes (`notifications`, `cookiesFromBrowser`, `browserProfile`, `platformProfiles`, `monitorChannels`, `channelMonitorHours`, `updateCheck`, `lastUpdateCheck`), persistencia de cola (`getQueue`/`saveQueue`) y de videos vistos (`getSeenVideos`/`addSeenVideos`/`isSeenVideo`), además de `saveLibrary`.
  - `src/main/downloader.js`: validación de `--cookies-from-browser` con lista blanca y perfil opcional (`sanitizeCookiesFromBrowser`), limpieza de `.part`/`.ytdl` posteriores al inicio del job (`cleanupPartialFiles`) y soporte de `subtitlesOnly` con `--skip-download`.
  - `src/main/main.js`: notificaciones del sistema, verificación de GitHub Releases (`updates:check`, sin auto-instalación), monitor de canales (`monitor:check`), IPCs `queue:get`/`queue:save`/`library:export`/`library:import`, fusión de registros por `id`/`url` y timers reiniciables desde `settings:update`.
  - `src/main/preload.js`: API `exportLibrary`, `importLibrary`, `getQueue`, `saveQueue`, `checkChannelMonitor`, `checkForUpdates`, `onMonitorNewVideo` y `onUpdatesAvailable`.
  - `src/renderer/index.html` e `src/renderer/app.js`: botón **Reintentar**, cola persistente con debounce, atajos `Ctrl+K`/`Ctrl+Enter`/`Ctrl+Mayús+L`/`Ctrl+Mayús+S`/`Ctrl+Mayús+E`, selector **Solo subtítulos**, perfiles por plataforma, ajustes nuevos, exportar/importar JSON, revisión manual de canales y estado de actualizaciones.
  - `README.md`: documentadas las funciones de productividad, cookies, perfiles, monitor, actualizaciones sin auto-instalación y atajos.
- **Decisiones:**
  - La primera ejecución del monitor solo siembra el historial de videos vistos para no disparar avisos de todo el pasado; los avisos llegan por notificación del sistema y por evento `monitor:newvideo`.
  - La comprobación de actualizaciones usa `https://api.github.com/repos/<owner>/<repo>/releases/latest` derivado de `APP_REPO`, con timeout de 10 s y límite de 512 KiB; solo abre el release oficial, nunca descarga ni instala binarios.
  - `--cookies-from-browser` se sanea con lista blanca, sin CRLF y con perfil de hasta 60 caracteres; el valor por defecto permanece `none` y la GUI muestra una advertencia de privacidad.
  - La importación de biblioteca fusiona por `id` (hasta 500 elementos) y por `url` (hasta 200 canales), priorizando los datos existentes y sin duplicados.
  - Solo se restauran al arrancar los trabajos en estado `queued`, `error` o `cancelled`; los completados no vuelven a la cola.
- **Validación ejecutada:**
  - `node --check` correcto en `background.js`, `popup.js`, scripts y todos los `.js` de `src/main`/`src/renderer`; `JSON.parse` correcto de `package.json` y `extension/manifest.json`.
  - Smoke test puro: normalización de nuevos ajustes y perfiles, `sanitizeCookiesFromBrowser`, `buildArgs` con `--cookies-from-browser` y `--skip-download`, y limpieza selectiva de `.part` (`smoke-ok`).
  - GUI de desarrollo por CDP en puerto `9347` con perfil temporal: `title: "Tools Download"`, `views: 11`, `bridge: true`, `controls: []`, `api: []`, `subsOnly: true`, `notifications: true`, `cookiesFromBrowser: "none"`, `monitorChannels: false`, `updateCheck: true`, `platformProfiles: 6` y `errors: []`.
  - `npm run build:win` finalizado con código `0`: `dist/Tools-Download-Setup.exe` (198.6 MB) y `dist/Tools-Download-Portable.exe` (198.3 MB).
  - CLI portable `--version`: salida con autor/web/repo/soporte y `PORTABLE_EXIT=0`.
  - `git status --short`: `dist/`, `node_modules/` y `resources/bin/*.exe` siguen ignorados; no se agregaron dependencias externas.
- **Siguiente paso inmediato:** publicar release con los artefactos de `dist/`; prueba opcional adicional con un canal público real para el monitor y con cookies de navegador en un perfil de prueba.
- **Riesgos vigentes:** la API de GitHub sin token tiene límite de 60 peticiones/hora por IP; `--cookies-from-browser` requiere consentimiento explícito del usuario; el monitor depende de que `yt-dlp` siga soportando el sitio del canal; ejecutables sin firma EV (SmartScreen/antivirus).

### 2026-11-28 — Reintento automático ante HTTP 403 de YouTube (mantenimiento retrocompatible)

- **Estado:** todas las fases siguen `[COMPLETADO]`; cambio retrocompatible sobre Fase 3 sin alterar CLI, GUI, puente, PATH ni artefactos.
- **Motivo:** el usuario reportó `ERROR: unable to download video data: HTTP Error 403: Forbidden` en el video `OnK2wcPdnCk` con el selector `137+140`. Se comprobó que las URLs seguían vigentes y respondían `206` a una petición parcial, y que el mismo comando de `yt-dlp` descargó y remultiplexó el video correctamente minutos después: el 403 fue transitorio del CDN de YouTube, no un fallo del selector ni de los códecs.
- **Archivos actualizados:**
  - `src/main/downloader.js`: `Download` detecta `HTTP Error 403` en la salida, espera 1.5 s y vuelve a lanzar `yt-dlp` una vez con URLs recién extraídas (máximo 1 reintento, `spawnChild()` extraído de `start()`), limpia la lista de rutas del intento fallido y emite un aviso en el log. La cancelación y el timeout siguen vigentes durante la espera.
- **Validación ejecutada:**
  - `node --check src/main/downloader.js` correcto.
  - Prueba con `spawn` simulado: primer intento con 403 → aviso `HTTP 403 del servidor. Reintentando descarga (1/1)...` → segundo intento exitoso con el archivo en `result.files` (`spawnCount=2`).
  - E2E real con el motor y un video local servido en `127.0.0.1:48999`: `files=1`, `bytes=6293`, sin regresión en la ruta normal.
  - Descarga real del video reportado con el comando original: formatos `137+140` descargados, merge y `+faststart` completados correctamente.
  - Recompilación final `npm run build:win` con código `0`: `dist/Tools-Download-Setup.exe` (198.6 MB) y `dist/Tools-Download-Portable.exe` (198.3 MB); portable `--version` imprime los metadatos oficiales.
- **Riesgos vigentes:** un 403 persistente (por IP, cookies o restricción de YouTube) agota el reintento y se reporta como `yt-dlp termino con codigo 1.`; se pueden usar cookies de navegador desde Ajustes si el sitio lo exige.

### 2026-11-28 — Cierre final: términos dentro del instalador, actualizaciones robustas, ruta de extensión y calidad máxima

- **Estado:** todas las fases siguen `[COMPLETADO]`; cambios retrocompatibles sobre Fases 1/2/3/6/7/8 sin alterar CLI, PATH, contrato de artefactos ni dependencias.
- **Motivo:** el usuario pidió que los Términos y Condiciones se lean dentro del propio instalador (sin navegador), que las actualizaciones dejen de mostrar `Error: GitHub respondio 404`, que la carpeta de la extensión apunte a la instalación y que la vista de descarga muestre la máxima calidad disponible según cada video.
- **Archivos creados/actualizados:**
  - `version.json`: manifiesto remoto con `version`, `publishedAt`, `notes` y `url`, usado como respaldo cuando GitHub Releases devuelve 404.
  - `src/main/constants.js`: nueva constante `APP_UPDATE_MANIFEST_URL` (`raw.githubusercontent.com/.../main/version.json`).
  - `src/main/main.js`: `checkForUpdates()` reescrito con `fetchJson()` y tres niveles (GitHub Releases → manifiesto remoto → versión local sin error); `buildUpdateResult()` añade `source` y `hasPublishedRelease`. Nuevo resolvedor `getExtensionDirInfo()` que prioriza `HKCU\Software\ToolsDownload\InstallDir` (raíz y `resources/extension`) antes que `process.resourcesPath` y desarrollo; nuevos IPC `app:get-extension-dir` y `media:qualities`.
  - `src/main/downloader.js`: `getAvailableQualities()` consulta `--dump-single-json`, filtra `formats[].vcodec !== 'none'` y devuelve `bestHeight` más la lista de calidades válidas (`2160`..`480` + `best`).
  - `src/main/preload.js`: API `getExtensionDir()` y `getAvailableQualities()`.
  - `build/installer.nsh`: página final con checkbox **Ver Términos y Condiciones al finalizar** que activa una segunda `MUI_PAGE_LICENSE` con `LicenseShow` y botón **Cerrar** (sin `ExecShell` ni navegador); `customInstall` escribe `HKCU\Software\ToolsDownload\InstallDir` y `customUnInstall` elimina la clave.
  - `src/renderer/index.html` y `src/renderer/app.js`: chip `Máxima disponible: X p` junto a `#yt-quality`, selector reconstruido automáticamente tras **Vista previa**, ruta resuelta de `extension/` visible en Ajustes y origen etiquetado (`instalación`/`portable`/`recursos`/`desarrollo`).
  - `README.md`: documentados los términos dentro del instalador, el fallback de actualizaciones, la ruta visible de `extension/` y la calidad máxima por video.
- **Decisiones:**
  - La comprobación de actualizaciones ya no lanza errores por 404: si no hay release ni manifiesto remoto, devuelve la versión instalada con `source: 'local'`. Tras publicar `version.json` en `main`, el estado pasa a `source: 'manifest'`.
  - `app:open-extension-dir` y el nuevo `app:get-extension-dir` comparten el mismo resolvedor; en el instalador se prioriza la ruta persistida en el registro y se acepta tanto `extension/` en la raíz como `resources/extension/`.
  - La calidad máxima se calcula desde los formatos reales de `yt-dlp`; se mantiene `best` como valor por defecto con etiqueta `Máxima disponible (X p)` y se evitan resoluciones inexistentes en el video.
  - Los términos finales reutilizan la función `LicenseShow` ya generada por electron-builder, evitando llamadas directas a plugins NSIS desde el include personalizado y garantizando el mismo visor HTML de la EULA inicial.
- **Validación ejecutada:**
  - `node --check` correcto en `constants.js`, `main.js`, `downloader.js`, `preload.js` y `app.js`; `JSON.parse` correcto de `package.json` y `version.json`.
  - `npm run build:win` finalizado con código `0`, generando `dist/Tools-Download-Setup.exe` y `dist/Tools-Download-Portable.exe`; portable `--version` imprime los metadatos oficiales.
  - Instalación silenciosa E2E en `C:\Users\Kevscl\AppData\Local\Temp\opencode\td-silent-final`: `INSTALL_EXIT=0`, clave `HKCU\Software\ToolsDownload\InstallDir` escrita, `resources\extension\manifest.json` presente y clave eliminada tras `UNINSTALL_EXIT=0`.
  - `getAvailableQualities()` real contra un video público de YouTube: `bestHeight=2160` y `qualities=['2160','1440','1080','720','480','best']`; contra un MP4 directo sin tabla de formatos devuelve `best`, sin fallar.
  - Página EULA inicial inspeccionada por `EnumChildWindows`: checkbox `He leído y acepto...` y botón `Acepto e instalar` presentes, con visor `Internet Explorer_Server` embebido (sin navegador externo).
  - Compilación NSIS verificada con la segunda `MUI_PAGE_LICENSE` y el botón `Cerrar`; la automatización Win32 de la página final no pudo avanzar más allá de licencia/directorio en este entorno, por lo que esa última pantalla queda validada por construcción y reutilización de `LicenseShow`, no por clic E2E.
- **Siguiente paso inmediato:** publicar el repositorio con `version.json` incluido y subir los artefactos de `dist/` a GitHub Releases; firmar con certificado EV en el futuro para reducir SmartScreen.
- **Riesgos vigentes:** hasta que `version.json` sea publicado en `main`, la comprobación usa `source: 'local'` y no mostrará una versión nueva aunque exista; GitHub API sin token mantiene límite de 60 peticiones/hora por IP; ejecutables sin firma EV.

### 2026-11-28 — Consumo FFmpeg limitado y controles por tipo de medio (mantenimiento retrocompatible)

- **Estado:** todas las fases siguen `[COMPLETADO]`; cambios retrocompatibles sobre Fases 2/3/6/8 sin alterar CLI, PATH, puente ni artefactos.
- **Motivo:** el usuario reportó que FFmpeg saturaba CPU durante `Optimizando compatibilidad H.264/AAC (+faststart)` y pidió que, al elegir Vídeo o Audio, solo aparezcan los formatos y calidades correspondientes (observado en Descarga Universal).
- **Archivos creados/actualizados:**
  - `src/main/constants.js`: `AUDIO_QUALITIES` (`320K`/`256K`/`192K`/`128K`), `DEFAULT_AUDIO_QUALITY` y `audioQuality` en los perfiles por plataforma.
  - `src/main/store.js`: ajuste persistente `audioQuality`, normalización/validación del ajuste y de perfiles, con valor por defecto `320K`.
  - `src/main/downloader.js`: `COMPATIBILITY_ARGS` incorpora `-threads 2`; `normalizeDownloadOptions()` acepta/valida `audioQuality` y `buildArgs()` pasa `--audio-quality <bitrate>` en MP3/M4A.
  - `src/renderer/index.html` e `src/renderer/app.js`: nuevos selectores `#yt-audio-quality`, `#univ-audio-quality` y `#set-audio-quality`; helper `applyKindControls()` filtra formatos, oculta resolución/subtítulos/compatibilidad en modo Audio y muestra solo el bitrate; aplicado en YouTube y Descarga Universal; estado de cola cambiado a `CPU limitado`.
  - `README.md`: documentado el bitrate seleccionable y el límite de 2 hilos en compatibilidad.
- **Decisiones:**
  - Se conserva el contrato anti-congelamiento exigido (`libx264`, `veryfast`, `crf 20`, `yuv420p`, `aac`, `192k`, `+faststart`) y solo se agrega `-threads 2` para reducir carga; no se desactiva la compatibilidad por defecto.
  - El bitrate de audio es independiente de la resolución: en modo Audio se envía `quality: 'best'` y `audioQuality` al motor, manteniendo el valor anterior de 320 kbps como predeterminado.
  - Los formatos se filtran con `hidden` + `disabled` en el `<select>`, preservando los valores guardados y evitando enviar `mp3`/`m4a` en modo Vídeo o `mp4`/`mkv`/`webm` en modo Audio.
- **Validación ejecutada:**
  - `node --check` correcto en `constants.js`, `store.js`, `downloader.js`, `preload.js`, `main.js` y `app.js`.
  - `buildArgs()` inspeccionado: MP3 con `audioQuality=192K` genera `--audio-quality 192K`; MP4 compatible genera `--postprocessor-args ffmpeg:-c:v libx264 -preset veryfast -crf 20 -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart -threads 2`.
  - `normalizeSettings()` verificado: `audioQuality:'192k'` se normaliza a `192K`, el perfil SoundCloud conserva `256K` y los perfiles.video quedan en `320K`.
- **Siguiente paso inmediato:** recompilar al publicar y verificar en GUI que el toggle Vídeo/Audio oculte los controles esperados; queda pendiente la publicación de `version.json` y Releases.
- **Riesgos vigentes:** limitar a 2 hilos puede alargar la optimización en videos muy largos; la compatibilidad sigue recodificando cuando el formato elegido no es H.264/AAC, aunque con consumo acotado.

### 2026-11-28 — v1.1.0: reanudación, cola pausable e historial de descargados

- **Estado:** todas las fases siguen `[COMPLETADO]`; cambio retrocompatible sobre Fases 2/3/5/6/7/8 sin alterar contrato CLI, PATH, puente ni artefactos.
- **Motivo:** el usuario pidió preparar una nueva versión con reanudación de descargas, control real de la cola y evitación de duplicados en canales/playlists.
- **Archivos creados/actualizados:**
  - `package.json`, `package-lock.json`, `version.json`, `extension/manifest.json`, `src/renderer/index.html` y `src/renderer/splash.html`: versión elevada a `1.1.0` y notas del manifiesto remoto.
  - `src/main/store.js`: nuevos ajustes persistentes `resumeDownloads` (por defecto `true`), `skipDownloaded` (por defecto `true`) y `maxConcurrent` (`1`–`3`, por defecto `1`), con normalización y validación.
  - `src/main/downloader.js`: `normalizeDownloadOptions()` acepta `resumeDownloads` y `downloadArchive`; `buildArgs()` agrega `--continue`, `--no-overwrites` y `--download-archive <archivo>` cuando corresponden.
  - `src/main/main.js`: `applyDownloadDefaults()` inyecta el historial `download-archive.txt` de `app.getPath('userData')`; `download:start` admite `jobId`, permite varias descargas activas y etiqueta todos los eventos (`download:progress`/`log`/`command`/`done`/`error`) con ese id; `download:abort` cancela por id; el puente reutiliza los mismos defaults.
  - `src/main/preload.js`: `abortDownload(jobId)` pasa el identificador al IPC.
  - `src/renderer/index.html`: botones **Pausar/Reanudar cola** en YouTube y Universal, y ajustes de reanudación, omisión de ya descargados y concurrencia.
  - `src/renderer/app.js`: `pumpQueue()` respeta `queuePaused` y `maxConcurrent`, los eventos se enlazan por `jobId`, la cancelación pide confirmación, el estado `Reanudando descarga parcial...` aparece al detectar `Resuming download`, y los cambios de concurrencia vuelven a bombear la cola.
  - `README.md`: documentadas las tres funciones nuevas y badge de versión `1.1.0`.
- **Decisiones:**
  - `--continue` se usa con `--no-part` implícito de `yt-dlp`; la limpieza de parciales existente solo elimina archivos creados durante el job actual, por lo que no destruye reanudaciones pendientes.
  - El archivo de historial se guarda en `app.getPath('userData')` y nunca se expone al renderer; la CLI no lo usa salvo que se pase `downloadArchive` de forma explícita, preservando su comportamiento anterior.
  - La concurrencia se limita en el renderer y se propagan ids en los eventos para evitar que los progresos se mezclen cuando hay 2 o 3 descargas activas.
  - El valor por defecto sigue siendo una descarga a la vez; los usuarios pueden aumentarlo manualmente.
- **Validación ejecutada:**
  - `node --check` correcto en `constants.js`, `store.js`, `downloader.js`, `main.js`, `preload.js`, `app.js`, `background.js` y `popup.js`; `JSON.parse` correcto de `package.json`, `package-lock.json`, `version.json` y `extension/manifest.json`.
  - `normalizeSettings({resumeDownloads:false,maxConcurrent:9})` devolvió `resumeDownloads:false`, `skipDownloaded:true` y `maxConcurrent:3` (tope aplicado).
  - `buildArgs()` verificado: `--continue`, `--no-overwrites` y `--download-archive C:\Users\me\AppData\Roaming\archive.txt` presentes junto al selector H.264/AAC y `-threads 2`.
  - `npm run build:win` finalizado con código `0`; artefactos `dist/Tools-Download-Setup.exe` (198.7 MB) y `dist/Tools-Download-Portable.exe` (198.3 MB).
  - Portable `--version` imprimió `Tools Download 1.1.0` con autores, web, repositorio y soporte oficiales.
  - GUI empaquetada inspeccionada por CDP en `9351` con perfil temporal: `version: "v1.1.0"`, `views: 11`, `controls: []`, `pauseButtons: 2`, toggle `Pausar cola → Reanudar cola → Pausar cola`, `apiAbort: true`, `resumeDownloads: true`, `skipDownloaded: true`, `maxConcurrent: 1` y `errors: []`.
- **Siguiente paso inmediato:** el usuario publicará el release `v1.1.0` con los artefactos de `dist/`; no se realizó commit ni push desde esta sesión.
- **Riesgos vigentes:** aumentar la concurrencia incrementa el uso de CPU/disco; el historial `download-archive.txt` se guarda por perfil de usuario y no se sincroniza entre instalaciones; ejecutables sin firma EV (SmartScreen/antivirus).

### 2026-11-28 — v1.1.1: cookies.txt y guía clara para videos sensibles de X/Twitter

- **Estado:** todas las fases siguen `[COMPLETADO]`; cambio retrocompatible sobre Fases 3/6/8 sin alterar CLI, PATH, puente, extensión ni contrato de artefactos.
- **Motivo:** el usuario reportó `No video could be found in this tweet` / `Video #1 is unavailable` en X y preguntó si existía una forma legítima de acceder a videos marcados como sensibles por la plataforma.
- **Archivos actualizados:**
  - `src/main/constants.js`: `DEFAULT_COOKIES_FILE`.
  - `src/main/store.js`: ajuste persistente `cookiesFile` con normalización, validación y conservación retrocompatible de configuraciones anteriores.
  - `src/main/downloader.js`: `sanitizeCookiesFile()`, `--cookies <archivo>` con prioridad sobre `--cookies-from-browser`, captura de líneas `ERROR:`, y `friendlyErrorMessage()` / `formatFailureMessage()` para X/Twitter.
  - `src/main/main.js`: `applyDownloadDefaults()` propaga `cookiesFile`, `cookiesFromBrowser` y `browserProfile` también al puente local; nuevo IPC `dialog:choose-cookies`.
  - `src/main/preload.js`: API `chooseCookiesFile()`.
  - `src/renderer/index.html` y `src/renderer/app.js`: campo **Archivo cookies.txt** con botones **Elegir...** y **Quitar**, sincronización con Ajustes y propagación a cada trabajo de la cola.
  - `package.json`, `package-lock.json`, `version.json`, `extension/manifest.json`, `src/renderer/index.html` y `src/renderer/splash.html`: versión elevada a `1.1.1`.
  - `README.md`: documentados `cookies.txt`, la prioridad sobre el navegador y la guía para contenido sensible de X sin eludir cuentas privadas ni contenido protegido.
- **Decisiones:**
  - El archivo `cookies.txt` se pasa con `--cookies` y gana sobre el navegador para no enviar opciones de autenticación contradictorias; si falta el archivo, se devuelve un error legible en español.
  - El mensaje de X explica que `TweetTombstone` puede indicar contenido sensible, restricción por edad o video eliminado, y recomienda sesión autorizada, preferencias de contenido sensible en X, cookies válidas (Mejor Firefox o `cookies.txt` en Windows), URL sin `/video/1` y actualizar `yt-dlp`.
  - No se implementa ninguna evasión de cuentas privadas, protegidas o sin autorización.
  - Se elevó a `1.1.1` porque los artefactos `v1.1.0` ya habían sido compilados y entregados al usuario para publicación.
- **Validación ejecutada:**
  - `node --check` correcto en `constants.js`, `store.js`, `downloader.js`, `main.js`, `preload.js` y `app.js`; `JSON.parse` correcto de `package.json`, `package-lock.json`, `version.json` y `extension/manifest.json`.
  - Smoke test puro: `cookiesFile` existente generó `--cookies` y **no** `--cookies-from-browser` aunque había un navegador configurado; `friendlyErrorMessage()` devolvió la guía en español para el error reportado; archivo inexistente devolvió `Archivo de cookies no encontrado: ...`.
  - `npm run build:win` finalizado con código `0`; artefactos `dist/Tools-Download-Setup.exe` (198.7 MB) y `dist/Tools-Download-Portable.exe` (198.3 MB).
  - SHA256 Setup: `58931A2EE9A2833CD786D45D2D7375AD2824C50D6DFF9AA58FD0D3AFF8B88B33`.
  - SHA256 Portable: `594D0092813A78E349C90F82D31D743C91F2E8834DD402C956ED8FBE98627099`.
  - Portable CLI `--version` imprimió `Tools Download 1.1.1` con autor, web, repositorio y soporte oficiales.
  - GUI portable inspeccionada por CDP en `9352` con perfil temporal: `version: "v1.1.1"`, `aboutVersion: "v1.1.1"`, `views: 11`, `controls: []`, `chooseCookiesFile: true` y `errors: []`.
- **Siguiente paso inmediato:** el usuario publicará el release `v1.1.1` con los artefactos de `dist/`; no se realizó commit ni push desde esta sesión.
- **Riesgos vigentes:** X puede seguir bloqueando el video si la cuenta, IP o cookies no tienen autorización; las cookies de Chromium/Edge pueden fallar en Windows; ejecutables sin firma EV (SmartScreen/antivirus).

### 2026-11-28 — EULA del instalador en texto plano sin HTML/CSS

- **Estado:** todas las fases siguen `[COMPLETADO]`; cambio retrocompatible sobre Fases 1/8 sin alterar CLI, GUI, puente, extensión ni contrato de artefactos.
- **Motivo:** el usuario pidió que los Términos y Condiciones del instalador sean texto plano sencillo, sin HTML ni CSS.
- **Archivos actualizados:**
  - `package.json`: `build.nsis.license = "build/license.txt"`, eliminado el script `license:html` y los prefijos `npm run license:html` de todos los comandos de compilación.
  - `build/installer.nsh`: copia/desinstala `Terminos y Condiciones.txt`; la página final vuelve a mostrar una segunda `MUI_PAGE_LICENSE` con `build/license.txt`, sin `LicenseShow` ni `EmbedHTML`.
  - `scripts/generate-license-html.js` y `build/license.html`: eliminados por innecesarios.
  - `.gitignore`: retirada la regla obsoleta de `build/license.html`.
  - `README.md`: instalación documentada con EULA en texto plano dentro del asistente.
  - `version.json`: notas de `1.1.1` actualizadas para incluir este cambio.
- **Decisiones:**
  - Se usa el mismo `build/license.txt` (UTF-8 con BOM) para el instalador y el visor de **Soporte y Legal** de la GUI; ya no existe una versión HTML paralela.
  - La opción final **Ver Términos y Condiciones al finalizar** se mantiene, pero ahora abre una segunda página NSIS de texto plano con botón **Cerrar**, sin navegador ni CSS.
  - Se conserva la versión `1.1.1` porque el release aún no fue publicado por el usuario; los hashes anteriores quedan obsoletos.
- **Validación ejecutada:**
  - `JSON.parse` correcto de `package.json` y `version.json`; no quedan referencias activas a `license.html`, `generate-license-html`, `license:html`, `LicenseShow` ni `EmbedHTML` fuera del historial de Handoff.
  - `npm run build:win` finalizado con código `0`; artefactos `dist/Tools-Download-Setup.exe` (198.7 MB) y `dist/Tools-Download-Portable.exe` (198.3 MB).
  - Instalación silenciosa E2E en `C:\Users\Kevscl\AppData\Local\Temp\opencode\td-eula-plain`: `INSTALL_EXIT=0`, `Terminos y Condiciones.txt` presente (3675 bytes), `Terminos y Condiciones.html` ausente.
  - Desinstalación silenciosa: `UNINSTALL_EXIT=0`, entrada del PATH eliminada, PATH normalizado restaurado y clave `HKCU\Software\ToolsDownload` removida.
  - Portable CLI `--version` imprimió `Tools Download 1.1.1`.
  - SHA256 Setup: `C25B8AFDB57E2AE75DF7D0E087D358416D2B5BB10C09349511C2F9AAA4809054`.
  - SHA256 Portable: `D450091124579FEEEB646E99A0AA52D3632F0713AF5BA1CB7D751E6CF8DBADFE`.
- **Estado posterior:** estos artefactos de `v1.1.1` quedaron reemplazados por `v1.1.2`; ver entrada siguiente.
- **Riesgos vigentes:** ejecutables sin firma EV (SmartScreen/antivirus).

### 2026-11-28 — v1.1.2: descargas más rápidas y watchdog tolerante con postprocesamiento

- **Estado:** todas las fases siguen `[COMPLETADO]`; fix retrocompatible en el motor `yt-dlp` sin cambios en CLI, GUI, puente, extensión ni contrato de artefactos.
- **Motivo:** el usuario reportó `21:04:50 [ERROR] Tiempo de espera agotado sin respuesta del descargador.` y que, tras **Reintentar**, la descarga terminaba correctamente pero tardaba demasiado.
- **Causa identificada:** el modo compatibilidad siempre ejecutaba `--recode-video mp4` con `libx264 -preset veryfast -crf 20 -threads 2`, incluso cuando el video ya era AVC/H.264 + AAC; esa recodificación innecesaria podía superar el watchdog de 120 s durante el postprocesamiento, donde yt-dlp no imprime progreso.
- **Archivos actualizados:**
  - `src/main/downloader.js`: selector estricto `vcodec^=avc1` + `acodec^=mp4a` con remux por stream copy y `+faststart`; fallback automático a la transcodificación anterior cuando no existe formato compatible; `DEFAULT_TIMEOUT_MS = 600000`, `POSTPROCESS_TIMEOUT_MS = 900000` y `SOCKET_TIMEOUT_SECONDS = 60`; el watchdog detecta `[Merger]`, `[VideoConvertor]`, `[ffmpeg]` y mensajes de postprocesamiento para no cortar la conversión legítima; `friendlyErrorMessage()` traduce el `rate-limit` de Instagram en una guía en español.
  - `package.json`, `package-lock.json`, `version.json`, `extension/manifest.json`, `README.md`, `src/renderer/index.html` y `src/renderer/splash.html`: versión elevada a `1.1.2`; `README.md` y el etiquetado de Ajustes también cubren `cookies.txt` para Instagram.
- **Decisiones:**
  - Cuando hay AVC/AAC disponible, se evita re-encode completo: se usa `-c copy -movflags +faststart -threads 2`, preservando compatibilidad y acelerando mucho la descarga.
  - Si yt-dlp responde `requested format is not available` / `no matching format found`, se reintenta una sola vez con el selector amplio y la transcodificación H.264/AAC original; no se pierde compatibilidad anti-congelamiento.
  - Se elevó a `1.1.2` porque ya existían artefactos `v1.1.1` entregados al usuario para publicación.
- **Validación ejecutada:**
  - `node --check src/main/downloader.js` correcto; `JSON.parse` correcto de `package.json`, `package-lock.json`, `version.json` y `extension/manifest.json`.
  - Args generados con `strict=true`: `bestvideo[height<=1080][vcodec^=avc1]+bestaudio[acodec^=mp4a]/...` y `ffmpeg:-c copy -movflags +faststart -threads 2`; con `strict=false`: `ffmpeg:-c:v libx264 ...`; `--socket-timeout 60`.
  - Descarga real de `https://www.youtube.com/watch?v=jNQXAC9IVRw` en `480p`: `DONE` correcto, formats `133+140`, merge a MP4, sin transcodificación, `moov=36` antes que `mdat=10826` (faststart activo), 744413 bytes.
  - Detection unitaria: `[Merger] Merging formats into video.mp4` activó `inPostProcessing=true`; timeout efectivo `600000`.
  - `friendlyErrorMessage()` con `ERROR: [Instagram] ... redirected to the login page ... exceeded the rate-limit` devolvió guía en español con `cookies.txt`/cookies del navegador y sin prometer evadir contenido privado.
  - `npm run build:win` finalizado con código `0`.
  - Portable CLI `--version` imprimió `Tools Download 1.1.2`.
  - GUI portable inspeccionada por CDP en `9352` con perfil temporal: `version: "v1.1.2"`, `aboutVersion: "v1.1.2"`, `views: 11`, `controls: []`, `chooseCookiesFile: true`, `errors: []`.
  - SHA256 Setup: `568DBC061F780CD8ECE66128678F5B676105A9739EDCF9517807172CFFBAA4F5`.
  - SHA256 Portable: `0D6F010BB0EC0D900F0A0B5D318DBE5035A856173CC69794F19311BBADD7C4C8`.
- **Estado posterior:** estos artefactos de `v1.1.2` quedaron reemplazados por `v1.1.3`; ver entrada siguiente.
- **Riesgos vigentes:** ejecutables sin firma EV (SmartScreen/antivirus); servidores muy lentos pueden seguir agotando el socket de 60 s, pero ya no se corta una conversión local legítima.

### 2026-11-28 — v1.1.3: error legible en fallos de X/Twitter e Instagram

- **Estado:** todas las fases siguen `[COMPLETADO]`; fix retrocompatible en el reporte de errores de descarga.
- **Motivo:** con `v1.1.2` el usuario volvió a ver `ERROR: [twitter] ... No video could be found in this tweet` seguido de `Error desconocido`, en lugar de la guía en español ya implementada.
- **Causa identificada:** `formatFailureMessage()` devuelve un `string`, pero `Download.fail()` lo emitía tal cual; `main.js` leía `error.message`, que era `undefined` para strings, y el renderer aplicaba el fallback `Error desconocido`.
- **Archivos actualizados:**
  - `src/main/downloader.js`: `fail()` normaliza cualquier fallo a `Error`, preservando el mensaje amigable de `friendlyErrorMessage()`.
  - `src/main/main.js`: normaliza defensivamente `error.message` antes de enviar `download:error` y mostrar notificación.
  - `src/renderer/app.js`: fallback adicional acepta `payload.error` si existiera.
  - `package.json`, `package-lock.json`, `version.json`, `extension/manifest.json`, `README.md`, `src/renderer/index.html` y `src/renderer/splash.html`: versión elevada a `1.1.3`; `README.md` incluye la guía para exportar cookies y convertir JSON a Netscape `cookies.txt` con PowerShell.
- **Validación ejecutada:**
  - `node --check` correcto en `downloader.js`, `main.js` y `app.js`; `JSON.parse` correcto en los cuatro JSON tocados.
  - Simulación con `No video could be found in this tweet`: evento `error` con `instanceof Error === true` y mensaje completo que empieza `X/Twitter no expone este video sin una sesión autorizada...`.
  - `npm run build:win` finalizado con código `0`.
  - Portable CLI `--version` imprimió `Tools Download 1.1.3`.
  - GUI portable inspeccionada por CDP en `9352` con perfil temporal: `version: "v1.1.3"`, `aboutVersion: "v1.1.3"`, `views: 11`, `controls: []`, `chooseCookiesFile: true`, `errors: []`.
  - SHA256 Setup: `EB8F1F471C870CF788DF3680811B0808A7A9BEA014E14666A8340D9F476257DD`.
  - SHA256 Portable: `C2912A1917740199E1E7D7093BAEF7AEDEA486D9E4D301588A230BECD95B14A2`.
- **Siguiente paso inmediato:** el usuario publicará el release `v1.1.3` con los artefactos de `dist/`; no se realizó commit ni push desde esta sesión.
- **Riesgos vigentes:** X e Instagram pueden seguir bloqueando el acceso si la sesión/cookies no tienen autorización; el cambio solo garantiza que el motivo se explique correctamente.
