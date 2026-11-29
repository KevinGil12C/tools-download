<div align="center">

<img src="./img/logo.png" alt="Tools Download" width="96" height="96" />

# Tools Download

**Suite multimedia de escritorio híbrida (GUI + CLI) para Windows 10/11 x64**  
*Descarga multiplataforma (+1,800 sitios), buscador de música/videos sin API keys, Taller FFmpeg local, CLI en `PATH` y extensión Manifest V3 sin CORS — 100 % local y autocontenido.*

[![Versión](https://img.shields.io/badge/versi%C3%B3n-1.1.3-1F6FEB?style=flat-square)](https://github.com/KevinGil12C/tools-download/releases)
[![Plataforma](https://img.shields.io/badge/Windows-10%20%2F%2011%20x64-0078D6?style=flat-square&logo=windows)](https://github.com/KevinGil12C/tools-download)
[![Licencia](https://img.shields.io/badge/licencia-MIT-2EA043?style=flat-square)](./build/license.txt)
[![Privacidad](https://img.shields.io/badge/privacidad-100%25%20local%20%C2%B7%200%20telemetr%C3%ADa-8957E5?style=flat-square)](#seguridad-y-privacidad)
[![Autor](https://img.shields.io/badge/autor-kevscl.com-0D1117?style=flat-square)](https://kevscl.com)

[Descargar](https://github.com/KevinGil12C/tools-download/releases) · [Interfaz GUI](#interfaz-gráfica-11-vistas) · [Terminal CLI](#uso-por-terminal-cli) · [Extensión MV3](#extensión-de-navegador-manifest-v3) · [Compilar](#compilar-desde-el-código-fuente) · [Soporte](#autor-soporte-y-licencia)

</div>

---

## ¿Por qué Tools Download?

**Tools Download** combina en **un solo ejecutable autocontenido** las capacidades de `yt-dlp`, `FFmpeg` y `FFprobe` sin exigir Python, entornos virtuales ni dependencias instaladas en el sistema:

- **100 % autocontenido:** viaja con `yt-dlp.exe`, `ffmpeg.exe` y `ffprobe.exe` integrados.
- **Anti-congelamiento por defecto:** prioriza H.264 (`avc1`) + AAC (`mp4a`) y aplica `-movflags +faststart` para evitar videos congelados o sin audio al adelantar en reproductores de Windows.
- **Dos formatos de distribución:** instalador profesional NSIS (`Tools-Download-Setup.exe`) con EULA y registro automático en el `PATH`, o ejecutable **Portable** (`Tools-Download-Portable.exe`) sin instalación.
- **Un solo binario, dos modos:** abre la interfaz gráfica de escritorio (con Splash Screen nativo) si se ejecuta normalmente, o actúa como herramienta **CLI headless** (sin ventanas) cuando recibe flags desde CMD o PowerShell.
- **Privacidad absoluta:** cero telemetría, cero cuentas, cero API keys externas.

---

## Índice

1. [Instalación](#instalación)
2. [Interfaz Gráfica (11 vistas)](#interfaz-gráfica-11-vistas)
3. [Uso por Terminal (CLI)](#uso-por-terminal-cli)
4. [Puente HTTP Local y Extensión MV3](#extensión-de-navegador-manifest-v3)
5. [Arquitectura](#arquitectura)
6. [Compilar desde el código fuente](#compilar-desde-el-código-fuente)
7. [Estructura del proyecto](#estructura-del-proyecto)
8. [Solución de problemas](#solución-de-problemas)
9. [Seguridad y privacidad](#seguridad-y-privacidad)
10. [Autor, soporte y licencia](#autor-soporte-y-licencia)

---

## Instalación

### Requisitos
- **Windows 10 / 11 (x64)**.
- No requiere Python, FFmpeg, yt-dlp ni Node.js para el usuario final.

### Opción A — Instalador NSIS (recomendada)
1. Descarga **`Tools-Download-Setup.exe`** desde [Releases](https://github.com/KevinGil12C/tools-download/releases).
2. Acepta los **Términos y Condiciones (EULA)** y elige la carpeta de instalación. El EULA se muestra como **texto plano sin HTML ni CSS**. Si dejas marcada la opción final **Ver Términos y Condiciones al finalizar**, el mismo texto se abre otra vez dentro del instalador, sin navegador.
3. El instalador registra automáticamente el comando `tools-download` en el **`PATH` del usuario** (`HKCU\Environment\Path`) sin truncar entradas largas y refresca el entorno sin reiniciar Windows.

Comprueba en una terminal nueva (CMD o PowerShell):

```bat
tools-download --version
```

### Opción B — Ejecutable Portable
1. Descarga **`Tools-Download-Portable.exe`**.
2. Ejecútalo con doble clic para abrir la **GUI** o desde terminal para usarlo en modo **CLI**, sin instalación ni permisos de administrador:

```bat
.\Tools-Download-Portable.exe --url="https://youtu.be/..." --format=mp4 --quality=1080
```

### Desinstalación
Desde **Configuración → Aplicaciones → Tools Download → Desinstalar**. El desinstalador elimina limpiamente la entrada del `PATH` creada durante la instalación.

---

## Interfaz Gráfica (11 vistas)

La interfaz de escritorio cuenta con **Splash Screen nativo**, barra de título integrada de Windows 11, **rail lateral colapsable**, temas **Oscuro (Carbono/Slate)** y **Claro (Google Clean)** persistentes, skeleton loaders y **descargas silenciosas por etapas** (*Obteniendo metadatos* → *Descargando* → *Optimizando H.264/AAC* → *Completado*).

| Sección | Vista | Capacidades principales |
| ------- | ----- | ----------------------- |
| **Descargas** | **YouTube y Playlists** | Barra Omnibox (`Individual` / `Múltiple`), pegado en 1 clic, vista previa paginada de playlists (10 por página, hasta 200 ítems) con botón **Sí / No** por video, subtítulos (incluido **Solo subtítulos**), compatibilidad H.264 + AAC, **reintento** de fallidos/cancelados y cola en vivo persistente con peso real acumulado. |
| **Descargas** | **Buscar Música** | Buscador estilo *aTube Catcher* en **YouTube** y **SoundCloud** sin API keys, con selector de calidad de **Audio (`MP3`/`M4A`)** y **Video (`4K`..`480p`)** en cada resultado y descarga en 1 clic. |
| **Descargas** | **Descarga Universal** | Soporte para **+1,800 plataformas** (TikTok, Instagram, X/Twitter, Facebook, Twitch, Vimeo, SoundCloud, Reddit, etc.) en modo individual o múltiple en lote, con **perfiles por plataforma** y cookies de navegador opcionales. |
| **Descargas** | **Canales** | Consulta últimos videos con `--flat-playlist`, guarda suscripciones locales en `electron-store`, envía videos seleccionados en lote a la cola y detecta novedades con un **monitor automático** configurable. |
| **Herramientas** | **Taller FFmpeg** | Estudio local con *Drag & Drop*, análisis técnico vía `ffprobe` y 5 presets: reparar video congelado (`H.264 + AAC + faststart`), recortar tramo inicio/fin, cambiar resolución (`1080p`/`720p`/`480p`), extraer **MP3 320 kbps** y comprimir (`CRF 24`). |
| **Herramientas** | **Subtítulos** | Descarga dedicada de subtítulos desde URL y editor real en tabla de líneas de tiempo (`.srt`, `.vtt`, `.ass`) con exportación directa a `.SRT` y `.VTT`. |
| **Herramientas** | **Exportar Datos** | Vista previa tabular de playlists o canales con selector de campos y exportación a **CSV UTF-8**, **JSON** o **Excel (`.xls`)**. |
| **Gestión** | **Biblioteca** | Catálogo persistente con miniaturas, búsqueda instantánea, filtros por plataforma, verificación real en disco (`Disponible` vs `No encontrado`), reproducir, abrir carpeta, re-descargar y **sincronización JSON** (exportar/importar). |
| **Gestión** | **Registros** | Consola monoespaciada con filtros por nivel, switch para mostrar el comando exacto ejecutado (`yt-dlp`/`ffmpeg`), botón copiar por entrada y exportación `.log`. |
| **Gestión** | **Ajustes** | Diseño dividido con General (notificaciones, cookies, perfiles, monitor y actualizaciones), Descarga y Códecs (SponsorBlock, subtítulos, anti-congelamiento), Dependencias (versiones + botón **Actualizar `yt-dlp`**) y Extensión Navegador. |
| **Legal** | **Soporte y Legal** | Vista editorial completa (sin modales) con identidad oficial, Guía Rápida en 3 pilares (GUI, CLI con comandos copiables, Extensión), soporte `developer@kevscl.com` y visor buscable del EULA completo. |

### Funciones de productividad

- **Cola persistente:** los trabajos en espera, con error o cancelados se guardan localmente y se restauran al abrir la app. Los fallidos y cancelados muestran el botón **Reintentar**.
- **Reanudación de parciales:** los archivos `.part` interrumpidos se continúan con `--continue` en lugar de descargarse desde cero; se puede desactivar en **Ajustes > Descarga y Códecs**.
- **Cola pausable y simultánea:** botón **Pausar/Reanudar cola** y selector de **1 a 3 descargas simultáneas**. Cancelar una descarga pide confirmación y aborta solo ese trabajo.
- **Historial de ya descargados:** con **Omitir videos ya descargados** se mantiene `download-archive.txt` en los datos de la app, ideal para canales y playlists repetidos.
- **Solo subtítulos:** el selector de subtítulos de YouTube y Descarga Universal incluye `Solo subtítulos (.srt)`, que omite el video con `--skip-download`.
- **Perfiles por plataforma:** guarda una combinación de formato, calidad, calidad de audio, compatibilidad e idiomas de subtítulos por plataforma (YouTube, TikTok, Instagram, SoundCloud, Facebook y Otras) y aplícala automáticamente al pegar un enlace.
- **Controles por tipo de medio:** al elegir **Vídeo** solo se muestran formatos de video y resolución; al elegir **Audio** solo se muestran `MP3`/`M4A` y el selector de bitrate (`320`/`256`/`192`/`128 kbps`). Aplica en **YouTube y Playlists** y en **Descarga Universal**.
- **Compatibilidad con menor CPU:** la optimización H.264/AAC mantiene `libx264 -preset veryfast -crf 20` pero limita FFmpeg a **2 hilos** para no saturar todos los núcleos; el estado de la cola muestra `CPU limitado`.
- **Cookies de navegador:** en **Ajustes > General** puedes elegir `none`, `chrome`, `edge`, `firefox`, `brave`, `opera`, `vivaldi`, `chromium`, `safari` o `librewolf` y un perfil opcional. Se pasa a `yt-dlp` como `--cookies-from-browser`; **actívalo solo si aceptas que la herramienta lea las cookies de ese navegador**. El valor por defecto es `none`.
- **Archivo cookies.txt:** en **Ajustes > General** puedes elegir un archivo Netscape `cookies.txt`. Se pasa como `--cookies` y **tiene prioridad sobre el navegador**. Es la opción recomendada para X/Twitter e Instagram cuando el navegador es Chromium/Edge en Windows.
- **Videos sensibles de X/Twitter:** si `yt-dlp` responde `No video could be found in this tweet` o `Video #1 is unavailable`, la app muestra una guía en español. X devuelve un `TweetTombstone` para tweets con contenido sensible o restringido por edad; abre el enlace con una cuenta autorizada, habilita la visualización de contenido sensible en X, usa cookies válidas (`cookies.txt` o Firefox) y comprueba que el video sea público y que la URL no lleve `/video/1`. Esto **no elude** cuentas privadas ni contenido protegido sin autorización.
- **Reels de Instagram con límite de acceso:** si aparece `redirected to the login page` o `exceeded the rate-limit`, la app explica que se requiere una sesión autorizada. Configura `cookies.txt` o cookies del navegador de una cuenta que pueda ver el reel y verifica que sea público. Esto **no elude** cuentas privadas ni contenido protegido sin autorización.
#### Cómo crear un `cookies.txt` para X/Twitter e Instagram

Usa solo una cuenta propia con acceso al contenido público que quieres descargar.

1. Inicia sesión en `x.com` o `instagram.com`.
2. Exporta las cookies de ese dominio desde una extensión tipo **Export Cookies** o **Get cookies.txt LOCALLY**.
3. Si la extensión permite elegir formato, selecciona **Netscape / cookies.txt** y guarda, por ejemplo, `x-cookies.txt`.
4. Si solo genera JSON, guarda ese JSON como `x-cookies.json` y conviértelo en PowerShell desde la misma carpeta:

```powershell
node -e "const fs=require('fs');const a=JSON.parse(fs.readFileSync('x-cookies.json','utf8'));const l=a.map(c=>[c.domain,c.domain.startsWith('.')?'TRUE':'FALSE',c.path||'/',c.secure?'TRUE':'FALSE',Math.floor(c.expires>0?c.expires:0),c.name,String(c.value).replace(/\t/g,' ')].join('\t'));fs.writeFileSync('x-cookies.txt','# Netscape HTTP Cookie File\n\n'+l.join('\n')+'\n');"
```

El archivo resultante debe empezar con `# Netscape HTTP Cookie File`. Después ve a **Ajustes > General > Archivo cookies.txt > Elegir...**, selecciona `x-cookies.txt` y vuelve a descargar. En **Registros > Comandos** debe aparecer `--cookies "C:\...\x-cookies.txt"`.

Para quitarlo, pulsa **Quitar** en esa misma fila. Si la sesión caduca, vuelve a exportar el archivo. No compartas el `cookies.txt`: contiene credenciales de tu cuenta.

- **Monitor de canales:** activa el switch **Monitor de canales** en Ajustes y elige el intervalo (1, 3, 6, 12 o 24 h). La primera ejecución solo registra los videos conocidos para no avisar de todo el historial; después emite notificaciones del sistema y avisos en la GUI cuando aparecen videos nuevos.
- **Notificaciones:** avisos del sistema al completar o fallar descargas, al terminar o fallar el Taller FFmpeg, cuando hay videos nuevos y cuando se publica una versión nueva.
- **Biblioteca portátil:** **Exportar JSON** y **Importar JSON** en la vista Biblioteca sincronizan catálogo, canales y preferencias de formato/perfiles. La importación fusiona por `id` (elementos) y `url` (canales), sin duplicados.
- **Actualizaciones:** **Buscar actualizaciones** consulta GitHub Releases y, si aún no hay release publicado (404), usa el manifiesto remoto `version.json`; si tampoco está disponible, reporta la versión instalada sin lanzar errores. Muestra la última versión y abre la página oficial si decides actualizar. La comprobación automática está activa por defecto, pero **nunca instala nada por sí sola**.
- **Máxima calidad por video:** al pulsar **Vista previa** en YouTube, la app consulta los formatos reales del video y ajusta el selector a `Máxima disponible (X p)`, sin ofrecer resoluciones que el video no tiene.
- **Limpieza de parciales:** al fallar o cancelar una descarga se eliminan los archivos `.part` / `.ytdl` generados por ese intento, sin tocar descargas anteriores.

#### Atajos de teclado

| Atajo | Acción |
| ----- | ------ |
| `Ctrl+K` | Enfocar la barra principal de la vista activa. |
| `Ctrl+Enter` | Enviar el formulario o acción principal de la vista activa. |
| `Ctrl+Shift+L` | Abrir Biblioteca. |
| `Ctrl+Shift+S` | Abrir Ajustes. |
| `Ctrl+Shift+E` | Abrir Registros. |

---

## Uso por Terminal (CLI)

El mismo ejecutable opera en modo **CLI headless** sin abrir Splash ni ventanas.

> **Recomendación en Windows:** usa el formato `--flag=valor` (por ejemplo `--format=mp4`) para evitar que Chromium/Electron interprete switches reservados antes de pasarlos a la app.

### Opciones disponibles

| Opción | Alias | Valores | Descripción |
| ------ | ----- | ------- | ----------- |
| `--url` | `-u` | URL | Enlace del video, playlist o canal *(obligatorio)*. |
| `--format` | `-f` | `mp4`, `mkv`, `webm`, `mp3`, `m4a` | Formato de salida *(por defecto: `mp4`)*. |
| `--quality` | `-q` | `2160`, `1440`, `1080`, `720`, `480`, `best` | Resolución máxima *(por defecto: `1080`)*. |
| `--output` | `-o` | Ruta | Carpeta de destino *(por defecto: `Descargas`)*. |
| `--playlist` | `-p` | `true`, `false` | Descarga la playlist completa. |
| `--subs` | `-s` | `[idiomas]` | Descarga subtítulos `.srt` *(por defecto: `es,en`)*. |
| `--export-json` | — | `[archivo.json]` | Exporta metadatos en JSON a `stdout` o a un archivo. |
| `--help` | `-h` | — | Muestra la ayuda y datos de soporte. |
| `--version` | `-v` | — | Muestra la versión, autoría y soporte oficial. |

### Ejemplos rápidos

```bat
:: Video MP4 1080p compatible (H.264 + AAC + faststart)
tools-download -u="https://www.youtube.com/watch?v=dQw4w9WgXcQ" -f=mp4 -q=1080

:: Audio MP3 en carpeta específica
tools-download --url="https://youtu.be/dQw4w9WgXcQ" --format=mp3 --output="C:\Musica"

:: Playlist completa en 720p con subtítulos en español e inglés
tools-download -u="https://www.youtube.com/playlist?list=..." -p -q=720 --subs=es,en

:: Exportar metadatos a archivo JSON
tools-download --url="https://www.youtube.com/watch?v=dQw4w9WgXcQ" --export-json="metadatos.json"
```

| Código de salida | Significado |
| ---------------- | ----------- |
| `0` | Comando o descarga completada correctamente. |
| `1` | Error de argumentos o de ejecución (detalle en `stderr`). |

> **Nota para CMD:** en PowerShell el comando espera a terminar; en CMD clásico usa `start /wait tools-download ...` si necesitas bloquear el prompt en un script `.bat`.

---

## Extensión de Navegador (Manifest V3)

Con la GUI abierta, **Tools Download** expone un puente HTTP local exclusivamente en **`http://127.0.0.1:48921`** (solo *loopback*, nunca `0.0.0.0`) con respuesta `OPTIONS 204`, `Access-Control-Allow-Origin: *` y autenticación obligatoria mediante token; los orígenes de páginas web se rechazan con `403` y solo se aceptan orígenes de extensión (`chrome-extension://`, `moz-extension://` y `null`). Las descargas enviadas desde la extensión aparecen **en tiempo real en la cola de la app** y se guardan automáticamente en la **Biblioteca**.

### Instalación desempaquetada (Chrome / Edge / Brave)
1. Abre `chrome://extensions` o `edge://extensions` y activa el **Modo de desarrollador**.
2. Pulsa **Cargar descomprimida** y selecciona la carpeta [`extension/`](./extension).
3. En la app ve a **Ajustes > Extensión Navegador**, pulsa **Copiar token** y pégalo en el popup de la extensión. En ese mismo panel se muestra la **ruta resuelta de `extension/`** y su origen (`instalación`, `portable`, `recursos` o `desarrollo`); **Abrir carpeta `extension/`** usa siempre esa ruta, priorizando la carpeta de la instalación cuando existe.
4. Con Tools Download abierto, haz clic en el icono de la extensión en cualquier página de video y pulsa **Descargar con la app**.

> El token se genera de forma aleatoria la primera vez y se guarda en la configuración local. Solo se envía en el encabezado `X-Bridge-Token`; las peticiones sin token reciben `401` y los orígenes web reciben `403`. `/health` es público para detectar si la app está abierta.

### Endpoints del puente local (`127.0.0.1:48921`)

| Método | Endpoint | Función |
| ------ | -------- | ------- |
| `GET` | `/health` | Estado del puente, nombre, versión y si requiere token (público). |
| `POST` | `/download` | Encola una descarga JSON (`url`, `format`, `quality`, `playlist`, `compatibility`). |
| `GET` | `/status/:id` | Progreso, estado, archivos generados y últimas líneas de log. |
| `GET` | `/downloads` | Lista de descargas gestionadas por el puente. |
| `POST` | `/cancel/:id` | Cancela una descarga en cola o en curso. |

Todos los endpoints excepto `/health` requieren el encabezado `X-Bridge-Token` con el token mostrado en **Ajustes > Extensión Navegador**.

---

## Arquitectura

```mermaid
flowchart LR
    A["tools-download.exe<br/>(Setup o Portable)"] --> B{"¿Flags CLI?"}
    B -- "Sí" --> C["Modo CLI Headless<br/>src/main/cli.js"]
    B -- "No" --> D["Splash Screen<br/>splash.html"]
    D --> E["GUI Multi-Vista (11 vistas)<br/>src/renderer/"]
    D --> F["Puente Local HTTP<br/>127.0.0.1:48921"]
    G["Extensión MV3<br/>extension/"] --> F
    C --> H["Motor yt-dlp<br/>src/main/downloader.js"]
    E --> H
    F --> H
    E --> I["Taller FFmpeg Local<br/>src/main/processor.js"]
    H --> J["resources/bin/<br/>yt-dlp · ffmpeg · ffprobe"]
    I --> J
```

### Compatibilidad anti-congelamiento
Para videos `mp4`, el motor selecciona:

```text
bestvideo[height<=Q][vcodec^=avc1]+bestaudio[acodec^=mp4a]/bestvideo[height<=Q]+bestaudio/best[height<=Q]/best
```

Y con el modo compatibilidad activo (por defecto) recodifica con:

```text
-c:v libx264 -preset veryfast -crf 20 -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart
```

---

## Compilar desde el código fuente

Requiere **Node.js ≥ 18** y **npm**.

```bash
# 1. Clonar el repositorio
git clone https://github.com/KevinGil12C/tools-download.git
cd tools-download

# 2. Instalar dependencias
npm install

# 3. Descargar binarios locales (yt-dlp, ffmpeg y ffprobe en resources/bin/)
npm run fetch:bin

# 4. Ejecutar en desarrollo
npm start
```

### Scripts de empaquetado

```bash
npm run build:dir        # Carpeta desempaquetada en dist/win-unpacked
npm run build:portable   # Genera dist/Tools-Download-Portable.exe
npm run build:installer  # Genera dist/Tools-Download-Setup.exe
npm run build:win        # Genera Instalador NSIS + Portable
```

> Los scripts de compilación ejecutan automáticamente `fetch:bin` y `scripts/patch-portable-nsis.js` (que expone los handles estándar para que la CLI portable imprima correctamente en CMD/PowerShell).

---

## Estructura del proyecto

```text
tools-download/
├─ README.md                    Documentación principal
├─ AGENTS.md                    Reglas de arquitectura y convenciones
├─ PROGRESS.md                  Tablero de fases y Handoff Log
├─ package.json                 Scripts y configuración electron-builder
├─ build/
│  ├─ license.txt               EULA y Términos y Condiciones (UTF-8 con BOM)
│  ├─ installer.nsh             Registro/limpieza de PATH + WM_WININICHANGE
│  └─ path-manager.ps1          Gestión segura de HKCU\Environment\Path
├─ scripts/
│  ├─ fetch-binaries.js         Descarga yt-dlp, ffmpeg y ffprobe (Node puro)
│  ├─ generate-assets.js        Generación de PNG/ICO/SVG sin dependencias
│  └─ patch-portable-nsis.js    Soporte stdio para CLI en ejecutable portable
├─ img/                         Logotipo e icono (logo.png, logo.svg, icon.ico)
├─ resources/bin/               (Ignorado por git) yt-dlp.exe, ffmpeg.exe, ffprobe.exe
├─ src/
│  ├─ main/
│  │  ├─ main.js                Entrada principal (CLI headless vs GUI + Splash)
│  │  ├─ constants.js           Metadatos de app, soporte y valores por defecto
│  │  ├─ cli.js                 Parser CLI tolerante (--flag=valor / --flag valor)
│  │  ├─ cliConsole.js          Salida estándar CLI en modo portable
│  │  ├─ store.js               Persistencia electron-store (ajustes, biblioteca, canales, cola y vistos)
│  │  ├─ downloader.js          Motor yt-dlp, búsqueda ytsearch/scsearch y exportación
│  │  ├─ processor.js           Taller FFmpeg local con progreso real
│  │  ├─ localBridge.js         Servidor HTTP local con token y CORS (127.0.0.1:48921)
│  │  └─ preload.js             Puente contextBridge seguro (window.toolsDownload)
│  └─ renderer/
│     ├─ splash.html            Splash Screen nativo de arranque
│     ├─ index.html             Interfaz de escritorio de 11 vistas
│     ├─ styles.css             Temas Oscuro (Carbono/Slate) y Claro (Google Clean)
│     ├─ app.js                 Lógica modular ES Modules
│     └─ vendor/                Material Symbols Outlined y SweetAlert2 locales
└─ extension/                   Extensión Chrome/Edge Manifest V3 sin content_scripts
```

---

## Solución de problemas

- **`tools-download` no se reconoce en terminal:** cierra y vuelve a abrir CMD/PowerShell tras instalar para que cargue el `PATH` actualizado.
- **Aviso de Windows SmartScreen / antivirus:** los ejecutables de código abierto no están firmados con un certificado EV comercial. Pulsa **Más información → Ejecutar de todas formas** o añade una exclusión en tu antivirus.
- **Video congelado o sin audio al adelantar:** mantén activo **Anti-congelamiento H.264 + AAC** o repara cualquier video local existente desde la vista **Taller FFmpeg**.
- **La extensión muestra "app apagada":** abre Tools Download y verifica en la esquina superior derecha que aparezca **Extensión: Activa · 48921**.
- **Sitios con DRM o privados:** `yt-dlp` no descarga contenido protegido por DRM; utiliza únicamente contenido permitido por cada plataforma.

---

## Seguridad y privacidad

- **Ejecución 100 % local y cero telemetría:** no se envían métricas, historiales ni datos personales a servidores externos.
- **Aislamiento de procesos:** `contextIsolation: true`, `nodeIntegration: false`, `sandbox: true` y CSP estricta sin CDNs ni scripts inline en la interfaz principal.
- **Sin inyección de shell:** todos los subprocesos (`yt-dlp`, `ffmpeg`, `ffprobe`, `taskkill`) se invocan con `spawn(..., { shell: false })` y arrays de argumentos.
- **Puente loopback aislado:** el servidor local escucha exclusivamente en `127.0.0.1:48921` y la extensión no inyecta `content_scripts` en ninguna página web.

---

## Autor, soporte y licencia

- **Desarrollador y Titular:** Kevin Jesus Coyote Gil ([@KevinGil12C](https://github.com/KevinGil12C) / `kevscl`)
- **Sitio Web Oficial:** <https://kevscl.com>
- **Repositorio:** <https://github.com/KevinGil12C/tools-download>
- **Soporte Técnico Oficial:** `developer@kevscl.com`
- **Licencia:** [MIT License](./build/license.txt)

> Este software es una herramienta técnica de interoperabilidad multimedia. El usuario es el único responsable de respetar los derechos de autor y los términos de servicio de cada plataforma.
