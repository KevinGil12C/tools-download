const api = window.toolsDownload;
const Swal = window.Swal;

const VIEW_TITLES = {
  'view-youtube': 'YouTube y Playlists',
  'view-search': 'Buscar Música y Videos',
  'view-universal': 'Descarga Universal',
  'view-channels': 'Canales',
  'view-processing': 'Taller FFmpeg',
  'view-subtitles': 'Subtítulos',
  'view-export': 'Exportar Datos',
  'view-library': 'Biblioteca',
  'view-logs': 'Registros',
  'view-settings': 'Ajustes',
  'view-about': 'Soporte y Legal'
};

const $ = (id) => document.getElementById(id);
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
const VIDEO_FORMAT_SET = new Set(['mp4', 'mkv', 'webm']);
const AUDIO_FORMAT_SET = new Set(['mp3', 'm4a']);

function applyKindControls(prefix, kind) {
  const formatSelect = $(`${prefix}-format`);
  if (!formatSelect) {
    return;
  }
  const allowed = kind === 'audio' ? AUDIO_FORMAT_SET : VIDEO_FORMAT_SET;
  Array.from(formatSelect.options).forEach((option) => {
    const enabled = allowed.has(option.value);
    option.hidden = !enabled;
    option.disabled = !enabled;
  });
  if (!allowed.has(formatSelect.value)) {
    formatSelect.value = kind === 'audio' ? 'mp3' : 'mp4';
  }

  const qualitySelect = $(`${prefix}-quality`);
  const qualityInfo = $(`${prefix}-quality-info`);
  const audioQualitySelect = $(`${prefix}-audio-quality`);
  const subsSelect = $(`${prefix}-subs-mode`);
  const compatToggle = $(`${prefix}-compat`);
  const compatLabel = compatToggle && compatToggle.closest('.pill-toggle');

  if (qualitySelect) qualitySelect.classList.toggle('hidden', kind === 'audio');
  if (qualityInfo) qualityInfo.classList.toggle('hidden', kind === 'audio');
  if (subsSelect) subsSelect.classList.toggle('hidden', kind === 'audio');
  if (compatLabel) compatLabel.classList.toggle('hidden', kind === 'audio');
  if (audioQualitySelect) {
    audioQualitySelect.classList.toggle('hidden', kind !== 'audio');
    if (kind === 'audio' && !audioQualitySelect.value) {
      audioQualitySelect.value = '320K';
    }
  }
}

function debounce(fn, wait) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let index = 0;
  const runners = Array.from(
    { length: Math.min(limit, items.length) },
    async () => {
      while (index < items.length) {
        const current = index;
        index += 1;
        results[current] = await worker(items[current], current);
      }
    }
  );
  await Promise.all(runners);
  return results;
}

let queueRenderPending = false;
function scheduleQueues() {
  if (queueRenderPending) return;
  queueRenderPending = true;
  requestAnimationFrame(() => {
    queueRenderPending = false;
    renderQueues();
    persistQueueDebounced();
  });
}

let logsRenderPending = false;
function scheduleLogs() {
  if (logsRenderPending) return;
  logsRenderPending = true;
  requestAnimationFrame(() => {
    logsRenderPending = false;
    renderLogs();
  });
}

function setProcessProgress(percent) {
  const value = Math.max(0, Math.min(100, Number(percent) || 0));
  const bar = $('proc-progress-bar');
  const wrapper = bar && bar.parentElement;
  if (wrapper && wrapper.getAttribute('role') === 'progressbar') {
    wrapper.setAttribute('aria-valuenow', String(Math.round(value)));
  }
}

const state = {
  theme: 'dark',
  settings: {},
  appInfo: null,
  ytScope: 'single',
  ytKind: 'video',
  ytPlaylistEntries: [],
  ytSelectedIndices: new Set(),
  ytPage: 1,
  univScope: 'single',
  univKind: 'video',
  queue: [],
  queuePaused: false,
  maxConcurrent: 1,
  activeQueueJobs: new Set(),
  channels: [],
  channelEntries: [],
  currentChannel: null,
  procInputPath: '',
  procOp: 'repair',
  procRunning: false,
  procLastOutput: '',
  subRows: [
    { start: '00:00:01,000', end: '00:00:04,000', text: 'Ejemplo de subtítulo...' }
  ],
  subFilePath: '',
  exportEntries: [],
  exportTitle: 'exportacion',
  library: [],
  libFilter: 'all',
  logs: [],
  logFilter: 'all',
  licenseText: ''
};

const persistQueueDebounced = debounce(() => {
  if (!api || typeof api.saveQueue !== 'function') return;
  api.saveQueue(state.queue).catch(() => {});
}, 250);

function resolvedTheme() {
  return state.theme === 'system'
    ? systemDark.matches ? 'dark' : 'light'
    : state.theme;
}

function swalColors() {
  const dark = resolvedTheme() === 'dark';
  return {
    background: dark ? '#161B22' : '#FFFFFF',
    color: dark ? '#F0F6FC' : '#1F2328',
    confirmButtonColor: dark ? '#1F6FEB' : '#0969DA',
    cancelButtonColor: dark ? '#30363D' : '#D0D7DE'
  };
}

function uiAlert(options) {
  if (!Swal || typeof Swal.fire !== 'function') {
    return Promise.resolve({ isConfirmed: false });
  }
  const opts = typeof options === 'string' ? { title: options } : options || {};
  return Promise.resolve(Swal.fire({ ...swalColors(), ...opts })).catch(() => ({
    isConfirmed: false
  }));
}

function uiToast(title, icon = 'success') {
  if (!Swal || typeof Swal.fire !== 'function') {
    return Promise.resolve();
  }
  return Promise.resolve(
    Swal.fire({
      ...swalColors(),
      toast: true,
      position: 'bottom-end',
      timer: 2400,
      timerProgressBar: true,
      showConfirmButton: false,
      icon,
      title
    })
  ).catch(() => {});
}

function applyTheme(theme) {
  state.theme = theme;
  const resolved = resolvedTheme();
  document.documentElement.dataset.theme = resolved;
  const btn = $('theme-toggle');
  const icon = btn.querySelector('.material-symbols-outlined');
  const label = $('theme-toggle-label');
  icon.textContent = resolved === 'dark' ? 'light_mode' : 'dark_mode';
  label.textContent = resolved === 'dark' ? 'Modo Claro' : 'Modo Oscuro';
  if (api && typeof api.setTitlebarTheme === 'function') {
    api.setTitlebarTheme(resolved).catch(() => {});
  }
}

systemDark.addEventListener('change', () => {
  if (state.theme === 'system') applyTheme('system');
});

function formatDuration(sec) {
  const total = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const p = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${p(m)}:${p(s)}` : `${m}:${p(s)}`;
}

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n <= 0) return '-';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let val = n;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx += 1;
  }
  return `${val.toFixed(1)} ${units[idx]}`;
}

function parseSizeToBytes(sizeStr) {
  const match = String(sizeStr || '').trim().match(/^([\d.]+)\s*([A-Za-z]+)$/);
  if (!match) return 0;
  const val = Number(match[1]);
  if (!Number.isFinite(val)) return 0;
  const unit = match[2].toLowerCase();
  if (unit === 'b') return val;
  if (unit === 'kb' || unit === 'kib') return val * 1024;
  if (unit === 'mb' || unit === 'mib') return val * 1024 * 1024;
  if (unit === 'gb' || unit === 'gib') return val * 1024 * 1024 * 1024;
  return 0;
}

function detectPlatform(url) {
  const u = String(url || '').toLowerCase();
  if (u.includes('youtube.com') || u.includes('youtu.be')) return 'youtube';
  if (u.includes('tiktok.com')) return 'tiktok';
  if (u.includes('instagram.com')) return 'instagram';
  if (u.includes('soundcloud.com')) return 'soundcloud';
  if (u.includes('facebook.com') || u.includes('fb.watch')) return 'facebook';
  return 'other';
}

function applyPlatformProfile(platform) {
  const key = String(platform || 'other').toLowerCase();
  const profiles = state.settings.platformProfiles || {};
  const profile = profiles[key];
  if (!profile || !$('univ-format') || !$('univ-quality')) {
    return false;
  }
  $('univ-format').value = profile.format || 'mp4';
  $('univ-quality').value = profile.quality || '1080';
  $('univ-audio-quality').value = profile.audioQuality || '320K';
  $('univ-compat').checked = profile.compatibility !== false;
  $('univ-subs-mode').value = profile.subs ? 'auto' : 'none';
  state.univKind = AUDIO_FORMAT_SET.has($('univ-format').value) ? 'audio' : 'video';
  document.querySelectorAll('[data-univ-kind]').forEach((button) => {
    button.classList.toggle('active', button.dataset.univKind === state.univKind);
  });
  applyKindControls('univ', state.univKind);
  return true;
}

function saveCurrentPlatformProfile() {
  const key = $('set-profile-platform').value;
  const profiles = { ...(state.settings.platformProfiles || {}) };
  profiles[key] = {
    format: $('set-format').value,
    quality: $('set-quality').value,
    audioQuality: state.settings.audioQuality || '320K',
    compatibility: $('set-compat').checked,
    subs: $('set-subs').checked,
    subLangs: $('set-sub-langs').value.trim() || 'es,en'
  };
  saveSettingPatch({ platformProfiles: profiles });
}

function shortenPath(full) {
  if (!full) return '';
  return full.length > 38 ? `...${full.slice(-35)}` : full;
}

function formatRelativeDate(iso) {
  if (!iso) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return 'hace un momento';
  if (diffSec < 3600) return `hace ${Math.floor(diffSec / 60)} min`;
  if (diffSec < 86400) return `hace ${Math.floor(diffSec / 3600)} h`;
  const days = Math.floor(diffSec / 86400);
  return days === 1 ? 'ayer' : `hace ${days} días`;
}

function updateStatusBar() {
  const active = state.queue.filter((j) => j.status === 'downloading').length;
  const queued = state.queue.filter((j) => j.status === 'queued').length;
  const totalInFlight = active + queued;

  if ($('nav-dl-badge')) {
    $('nav-dl-badge').classList.toggle('hidden', totalInFlight === 0);
    $('nav-dl-count').textContent = String(totalInFlight);
  }
  if ($('header-active-pill')) {
    $('header-active-pill').classList.toggle('hidden', totalInFlight === 0);
    $('header-active-text').textContent = `${totalInFlight} en curso`;
  }

  if (state.queuePaused && queued > 0) {
    $('sb-state').textContent = `Cola en pausa (${queued} esperando)`;
  } else if (active > 0) {
    $('sb-state').textContent = `Descargando (${active} activa${queued ? `, ${queued} en cola` : ''})`;
  } else if (state.procRunning) {
    $('sb-state').textContent = 'Procesando en Taller FFmpeg...';
  } else {
    $('sb-state').textContent = 'Listo';
  }
  const dir = state.settings.outputDir || '';
  $('sb-path').textContent = shortenPath(dir);
  $('header-folder-text').textContent = shortenPath(dir) || 'Descargas';
  $('header-folder-pill').title = `${dir || 'Descargas'} (clic para cambiar)`;
}

function setView(viewId) {
  document.querySelectorAll('.view').forEach((v) => {
    v.classList.toggle('active', v.id === viewId);
  });
  document.querySelectorAll('.nav-btn[data-view]').forEach((b) => {
    const active = b.dataset.view === viewId;
    b.classList.toggle('active', active);
    if (active) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  $('view-title').textContent = VIEW_TITLES[viewId] || 'Tools Download';
  if (viewId === 'view-library') renderLibrary();
  if (viewId === 'view-settings') loadDependencies();
  if (viewId === 'view-about') loadLicenseView();
}

function pushLog(level, message) {
  const time = new Date().toLocaleTimeString('es-MX', { hour12: false });
  state.logs.push({ time, level: level || 'info', message: String(message || '') });
  if (state.logs.length > 500) state.logs.shift();
  scheduleLogs();
}

function renderLogs() {
  const list = $('logs-list');
  const showCmd = $('logs-verbose').checked;
  const filtered = state.logs.filter((entry) => {
    if (entry.level === 'command' && !showCmd && state.logFilter !== 'command') return false;
    if (state.logFilter === 'all') return true;
    return entry.level === state.logFilter;
  });

  list.textContent = '';
  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.style.border = 'none';
    empty.textContent = 'Sin entradas en el registro.';
    list.append(empty);
    return;
  }

  filtered.forEach((entry) => {
    const row = document.createElement('div');
    row.className = `log-row ${entry.level}`;
    const t = document.createElement('span');
    t.className = 'log-time';
    t.textContent = entry.time;
    const tag = document.createElement('span');
    tag.className = 'log-tag';
    tag.textContent = `[${entry.level.toUpperCase()}]`;
    const msg = document.createElement('span');
    msg.className = 'log-msg';
    msg.textContent = entry.message;
    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'icon-btn';
    copyBtn.title = 'Copiar';
    copyBtn.setAttribute('aria-label', 'Copiar entrada del registro');
    copyBtn.innerHTML = '<span class="material-symbols-outlined" style="font-size:15px;" aria-hidden="true">content_copy</span>';
    copyBtn.addEventListener('click', () => {
      api.writeClipboard(entry.message);
      uiToast('Copiado al portapapeles.');
    });
    row.append(t, tag, msg, copyBtn);
    list.append(row);
  });
  list.scrollTop = list.scrollHeight;
}

function createQuickStartGrid(targetView) {
  const grid = document.createElement('div');
  grid.className = 'quick-start-grid';

  const shortcuts = [
    {
      icon: 'content_paste_go',
      title: 'Pegar desde portapapeles',
      desc: 'Detecta automáticamente si el enlace es video o playlist.',
      action: async () => {
        const text = (await api.readClipboard()).trim();
        if (!text) return uiToast('Portapapeles vacío.', 'warning');
        if (targetView === 'universal') {
          $('univ-url').value = text;
          $('univ-url').focus();
        } else {
          $('yt-url').value = text;
          if (/[?&]list=|\/playlist/i.test(text)) setYtScope('multi');
          $('yt-url').focus();
        }
        uiToast('Enlace pegado.');
      }
    },
    {
      icon: 'music_note',
      title: 'Descargar solo audio MP3 320k',
      desc: 'Cambia al instante a modo Audio en formato MP3.',
      action: () => {
        if (targetView === 'universal') {
          $('univ-format').value = 'mp3';
          $('univ-url').focus();
        } else {
          setYtKind('audio');
          $('yt-format').value = 'mp3';
          $('yt-url').focus();
        }
        uiToast('Modo Audio MP3 listo.');
      }
    },
    {
      icon: 'extension',
      title: 'Instalar extensión de navegador',
      desc: 'Envía videos con 1 clic sin bloqueos CORS.',
      action: () => {
        setView('view-settings');
        const extTab = document.querySelector('[data-stab="stab-ext"]');
        if (extTab) extTab.click();
      }
    }
  ];

  shortcuts.forEach((s) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'quick-card';
    const iconBox = document.createElement('span');
    iconBox.className = 'quick-card-icon';
    iconBox.innerHTML = `<span class="material-symbols-outlined">${s.icon}</span>`;
    const copy = document.createElement('div');
    const h = document.createElement('h4');
    h.textContent = s.title;
    const p = document.createElement('p');
    p.textContent = s.desc;
    copy.append(h, p);
    card.append(iconBox, copy);
    card.addEventListener('click', s.action);
    grid.append(card);
  });

  return grid;
}

/* Unified Queue Rendering (YouTube + Universal + Bridge) */
function renderQueues() {
  $('yt-queue-count').textContent = String(state.queue.length);
  document.querySelectorAll('[data-queue-pause]').forEach((btn) => {
    btn.textContent = state.queuePaused ? 'Reanudar cola' : 'Pausar cola';
    btn.classList.toggle('active', state.queuePaused);
  });
  renderQueueInto($('yt-queue-list'), state.queue, 'youtube');
  renderQueueInto($('univ-queue-list'), state.queue, 'universal');
  updateStatusBar();
  persistQueueDebounced();
}

function renderQueueInto(container, items, targetView) {
  container.textContent = '';
  if (items.length === 0) {
    container.append(createQuickStartGrid(targetView));
    return;
  }

  items.forEach((job) => {
    const card = document.createElement('div');
    card.className = 'queue-card';

    const thumb = document.createElement('div');
    thumb.className = 'thumb-sm';
    if (job.thumbnail && /^https?:\/\//i.test(job.thumbnail)) {
      const img = document.createElement('img');
      img.src = job.thumbnail;
      img.alt = job.title || job.url;
      thumb.append(img);
    } else {
      thumb.innerHTML = `<span class="material-symbols-outlined" aria-hidden="true">${job.source === 'extension' ? 'extension' : 'movie'}</span>`;
    }
    const tb = document.createElement('span');
    tb.className = 'thumb-badge';
    tb.textContent = (job.format || 'mp4').toUpperCase();
    thumb.append(tb);

    const main = document.createElement('div');
    main.className = 'card-main';
    const title = document.createElement('p');
    title.className = 'card-title';
    title.textContent = job.title || job.url;

    const meta = document.createElement('div');
    meta.className = 'card-meta';
    const fmtBadge = document.createElement('span');
    fmtBadge.className = 'chip';
    fmtBadge.textContent = `${(job.format || 'mp4').toUpperCase()} · ${job.quality === 'best' ? 'MAX' : `${job.quality}p`}`;
    meta.append(fmtBadge);

    const statusBadge = document.createElement('span');
    statusBadge.className = `chip ${
      job.status === 'completed'
        ? 'ok'
        : job.status === 'error'
          ? 'err'
          : job.stage === 'optimizing'
            ? 'warn'
            : ''
    }`;
    if (job.status === 'queued') {
      statusBadge.textContent = 'En cola';
    } else if (job.status === 'downloading') {
      if (job.stage === 'metadata') {
        statusBadge.textContent = 'Obteniendo metadatos...';
      } else if (job.stage === 'resuming') {
        statusBadge.textContent = 'Reanudando descarga parcial...';
      } else if (job.stage === 'optimizing') {
        statusBadge.textContent = 'Optimizando compatibilidad H.264/AAC (CPU limitado)...';
      } else {
        statusBadge.textContent = `Descargando ${(job.percent || 0).toFixed(1)}%`;
      }
    } else if (job.status === 'completed') {
      statusBadge.innerHTML = '<span class="material-symbols-outlined" style="font-size:14px;" aria-hidden="true">check_circle</span> Completado';
    } else if (job.status === 'cancelled') {
      statusBadge.textContent = 'Cancelado';
    } else {
      statusBadge.textContent = 'Error';
    }
    meta.append(statusBadge);

    if (job.size) {
      const sz = document.createElement('span');
      sz.textContent = job.size;
      meta.append(sz);
    }
    if (job.speed) {
      const sp = document.createElement('span');
      sp.textContent = job.speed;
      meta.append(sp);
    }
    if (job.eta) {
      const eta = document.createElement('span');
      eta.textContent = `ETA ${job.eta}`;
      meta.append(eta);
    }
    if (job.error) {
      const err = document.createElement('span');
      err.style.color = 'var(--danger)';
      err.textContent = job.error;
      meta.append(err);
    }

    const bar = document.createElement('div');
    bar.className = 'progress-bar';
    const fill = document.createElement('div');
    fill.className = 'progress-bar-fill';
    if (job.status === 'downloading') {
      if (job.stage === 'metadata') {
        fill.classList.add('indeterminate');
      } else if (job.stage === 'optimizing') {
        fill.classList.add('optimizing');
      } else {
        fill.classList.add('shimmer');
        fill.style.width = `${Math.max(2, Math.min(100, job.percent || 0))}%`;
      }
    } else if (job.status === 'completed') {
      fill.classList.add('done');
      fill.style.width = '100%';
    } else {
      fill.style.width = `${Math.max(0, Math.min(100, job.percent || 0))}%`;
    }
    bar.append(fill);
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuemax', '100');
    bar.setAttribute(
      'aria-label',
      `Progreso de ${job.title || job.url || 'descarga'}`
    );
    if (job.status === 'completed') {
      bar.setAttribute('aria-valuenow', '100');
    } else if (
      job.status === 'downloading' &&
      job.stage !== 'metadata' &&
      job.stage !== 'optimizing'
    ) {
      bar.setAttribute('aria-valuenow', String(Math.round(job.percent || 0)));
    } else {
      bar.setAttribute('aria-valuetext', statusBadge.textContent || 'En proceso');
    }

    main.append(title, meta, bar);

    const actions = document.createElement('div');
    actions.className = 'row';
    actions.style.gap = '6px';
    if (job.status === 'downloading' && job.source !== 'extension') {
      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'btn sm danger';
      cancelBtn.textContent = 'Cancelar';
      cancelBtn.addEventListener('click', async () => {
        const res = await uiAlert({
          title: 'Cancelar descarga',
          text: `¿Cancelar "${job.title || job.url || 'descarga'}"?`,
          icon: 'warning',
          showCancelButton: true,
          confirmButtonText: 'Cancelar descarga',
          cancelButtonText: 'Mantener'
        });
        if (!res.isConfirmed) return;
        try {
          await api.abortDownload(job.id);
        } catch (error) {
          uiAlert({ icon: 'error', title: 'No se pudo cancelar', text: error.message });
        }
      });
      actions.append(cancelBtn);
    }
    if ((job.status === 'error' || job.status === 'cancelled') && job.options) {
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'btn sm primary';
      retryBtn.textContent = 'Reintentar';
      retryBtn.addEventListener('click', () => retryJob(job));
      actions.append(retryBtn);
    }
    if (job.status === 'completed' && job.files && job.files.length > 0) {
      const openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'btn sm';
      openBtn.textContent = 'Abrir archivo';
      openBtn.addEventListener('click', () => api.openFile(job.files[0]));
      const folderBtn = document.createElement('button');
      folderBtn.type = 'button';
      folderBtn.className = 'btn sm';
      folderBtn.textContent = 'Abrir carpeta';
      folderBtn.addEventListener('click', () => api.showInFolder(job.files[0]));
      actions.append(openBtn, folderBtn);
    }

    card.append(thumb, main, actions);
    container.append(card);
  });
}

function buildJobOptions(options) {
  const sponsorBlock =
    options.sponsorBlock === undefined
      ? Boolean(state.settings.sponsorBlock)
      : Boolean(options.sponsorBlock);
  return {
    url: options.url,
    title: options.title || options.url,
    thumbnail: options.thumbnail || '',
    format: options.format || state.settings.format || 'mp4',
    quality: options.quality || state.settings.quality || '1080',
    playlist: Boolean(options.playlist || options.playlistItems),
    playlistItems: options.playlistItems || '',
    subs: Boolean(options.subs || options.subtitlesOnly),
    subtitlesOnly: Boolean(options.subtitlesOnly),
    subLangs: options.subLangs || state.settings.subtitleLangs || 'es,en',
    subtitleFormat: options.subtitleFormat || state.settings.subtitleFormat || 'srt',
    compatibility: options.compatibility !== false,
    resumeDownloads: state.settings.resumeDownloads !== false,
    sponsorBlock,
    cookiesFromBrowser:
      options.cookiesFromBrowser || state.settings.cookiesFromBrowser || 'none',
    browserProfile: options.browserProfile || state.settings.browserProfile || '',
    cookiesFile: options.cookiesFile || state.settings.cookiesFile || '',
    verboseLogs: Boolean($('logs-verbose') && $('logs-verbose').checked),
    outputDir: state.settings.outputDir
  };
}

function enqueueJob(options) {
  const downloadOptions = buildJobOptions(options);
  const job = {
    ...downloadOptions,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    source: 'app',
    status: 'queued',
    stage: 'metadata',
    percent: 0,
    size: '',
    accumulatedBytes: 0,
    currentStreamBytes: 0,
    speed: '',
    eta: '',
    files: [],
    error: '',
    options: downloadOptions
  };
  state.queue.unshift(job);
  renderQueues();
  pumpQueue();
}

function retryJob(job) {
  if (!job || state.activeQueueJobs.has(job.id)) {
    return;
  }
  job.options = { ...(job.options || buildJobOptions(job)), url: job.url };
  job.status = 'queued';
  job.stage = 'metadata';
  job.percent = 0;
  job.size = '';
  job.speed = '';
  job.eta = '';
  job.error = '';
  job.files = [];
  renderQueues();
  pumpQueue();
}

function pumpQueue() {
  if (state.queuePaused) {
    renderQueues();
    return;
  }
  const limit = Math.max(1, Number(state.maxConcurrent) || 1);
  while (state.activeQueueJobs.size < limit) {
    const next = [...state.queue]
      .reverse()
      .find((j) => j.status === 'queued' && j.source === 'app');
    if (!next) break;

    next.status = 'downloading';
    next.stage = 'metadata';
    state.activeQueueJobs.add(next.id);
    const options = {
      ...(next.options && next.options.url ? next.options : buildJobOptions(next)),
      jobId: next.id
    };
    next.options = options;
    Promise.resolve(api.startDownload(options))
      .catch((error) => {
        next.status = 'error';
        next.error = error.message;
        state.activeQueueJobs.delete(next.id);
        renderQueues();
        pumpQueue();
      });
  }
  renderQueues();
}

function toggleQueuePaused() {
  state.queuePaused = !state.queuePaused;
  if (!state.queuePaused) pumpQueue();
  renderQueues();
  uiToast(state.queuePaused ? 'Cola pausada.' : 'Cola reanudada.', 'info');
}

function jobFromDownloadEvent(payload) {
  const jobId = payload && payload.jobId;
  return (
    state.queue.find((j) => j.id === jobId) ||
    (!jobId
      ? state.queue.find((j) => state.activeQueueJobs.has(j.id))
      : null)
  );
}

/* YouTube View */
function setYtScope(scope) {
  state.ytScope = scope;
  document.querySelectorAll('[data-yt-scope]').forEach((b) => {
    b.classList.toggle('active', b.dataset.ytScope === scope);
  });
  $('yt-items').classList.toggle('hidden', scope !== 'multi');
}

function setYtKind(kind) {
  state.ytKind = kind;
  document.querySelectorAll('[data-yt-kind]').forEach((b) => {
    b.classList.toggle('active', b.dataset.ytKind === kind);
  });
  applyKindControls('yt', kind);
}

function setBtnLoading(btn, loading, loadingLabel, idleHtml) {
  if (!btn) return;
  if (loading) {
    btn.dataset.idleHtml = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="material-symbols-outlined spin" style="font-size:17px;">progress_activity</span><span>${loadingLabel}</span>`;
  } else {
    btn.disabled = false;
    btn.innerHTML = idleHtml || btn.dataset.idleHtml || btn.innerHTML;
  }
}

const YT_PAGE_SIZE = 10;

function syncSelectedYtItems() {
  const sorted = [...state.ytSelectedIndices].sort((a, b) => a - b);
  $('yt-items').value = sorted.join(',');
  const total = state.ytPlaylistEntries.length;
  $('yt-sel-summary').textContent = `${sorted.length} de ${total} seleccionados`;
  $('yt-sel-summary').className = `chip ${sorted.length > 0 ? 'ok' : 'warn'}`;
  $('yt-download-selected').disabled = sorted.length === 0;
  $('yt-download-selected').textContent = `Descargar ${sorted.length} seleccionados`;
}

function renderYtPlaylistPage() {
  const entries = state.ytPlaylistEntries;
  const totalPages = Math.max(1, Math.ceil(entries.length / YT_PAGE_SIZE));
  state.ytPage = Math.max(1, Math.min(totalPages, state.ytPage));
  const start = (state.ytPage - 1) * YT_PAGE_SIZE;
  const slice = entries.slice(start, start + YT_PAGE_SIZE);

  const list = $('yt-preview-list');
  list.textContent = '';

  slice.forEach((entry) => {
    const selected = state.ytSelectedIndices.has(entry.index);
    const row = document.createElement('div');
    row.className = 'queue-card';
    row.style.padding = '8px 12px';

    const thumb = document.createElement('div');
    thumb.className = 'thumb-sm';
    thumb.style.width = '72px';
    thumb.style.height = '40px';
    thumb.style.flexBasis = '72px';
    if (entry.thumbnail && /^https?:\/\//i.test(entry.thumbnail)) {
      const img = document.createElement('img');
      img.src = entry.thumbnail;
      img.alt = entry.title;
      thumb.append(img);
    } else {
      thumb.innerHTML = '<span class="material-symbols-outlined" style="font-size:18px;">smart_display</span>';
    }

    const main = document.createElement('div');
    main.className = 'card-main';
    const t = document.createElement('p');
    t.className = 'card-title';
    t.textContent = `${entry.index}. ${entry.title}`;
    const m = document.createElement('div');
    m.className = 'card-meta';
    m.textContent = `${entry.uploader || ''} · ${formatDuration(entry.duration)}`;
    main.append(t, m);

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = `btn sm ${selected ? 'primary' : ''}`;
    toggleBtn.textContent = selected ? 'Descargar: Sí' : 'Omitir: No';
    toggleBtn.addEventListener('click', () => {
      if (state.ytSelectedIndices.has(entry.index)) {
        state.ytSelectedIndices.delete(entry.index);
      } else {
        state.ytSelectedIndices.add(entry.index);
      }
      renderYtPlaylistPage();
      syncSelectedYtItems();
    });

    row.append(thumb, main, toggleBtn);
    list.append(row);
  });

  const pag = $('yt-pagination');
  pag.classList.toggle('hidden', totalPages <= 1);
  $('yt-page-info').textContent = `Página ${state.ytPage} de ${totalPages} (${entries.length} videos)`;
  $('yt-page-prev').disabled = state.ytPage <= 1;
  $('yt-page-next').disabled = state.ytPage >= totalPages;
  syncSelectedYtItems();
}

function applyAvailableQualities(info) {
  const select = $('yt-quality');
  if (!select || !info || !info.ok) {
    return;
  }
  const bestHeight = Number(info.bestHeight) || 0;
  const labels = {
    2160: '4K (2160p)',
    1440: '2K (1440p)',
    1080: '1080p Full HD',
    720: '720p HD',
    480: '480p'
  };
  const values = Array.isArray(info.qualities) && info.qualities.length ? info.qualities : ['best'];
  select.textContent = '';
  values.forEach((value) => {
    const option = document.createElement('option');
    option.value = String(value);
    option.textContent =
      value === 'best'
        ? bestHeight
          ? `Máxima disponible (${bestHeight}p)`
          : 'Mejor disponible'
        : labels[value] || `${value}p`;
    select.append(option);
  });
  select.value = 'best';
  select.dataset.maxHeight = String(bestHeight);
  if ($('yt-quality-info')) {
    $('yt-quality-info').textContent = bestHeight
      ? `Máxima disponible: ${bestHeight}p`
      : 'Máxima disponible: —';
  }
}

async function inspectYoutubeUrl() {
  const url = $('yt-url').value.trim();
  if (!url) {
    uiToast('Pega una URL primero.', 'warning');
    return;
  }
  const btn = $('yt-preview-btn');
  setBtnLoading(btn, true, 'Analizando...');

  $('yt-preview-panel').classList.remove('hidden');
  $('yt-preview-actions').classList.add('hidden');
  $('yt-pagination').classList.add('hidden');
  $('yt-preview-thumb').innerHTML = '<div class="skeleton skel-thumb" style="height:90px;"></div>';
  $('yt-preview-title').innerHTML = '<div class="skeleton skel-line" style="width:68%;height:15px;"></div>';
  $('yt-preview-meta').innerHTML = '<div class="skeleton skel-line short" style="margin-top:6px;"></div>';
  $('yt-preview-list').innerHTML = [1, 2, 3]
    .map(() => '<div class="queue-card" style="padding:10px;"><div class="skeleton skel-line"></div></div>')
    .join('');

  try {
    const data = await api.listMedia({ url, limit: 200 });
    const first = data.entries[0] || {};
    const thumbBox = $('yt-preview-thumb');
    thumbBox.textContent = '';
    if (first.thumbnail && /^https?:\/\//i.test(first.thumbnail)) {
      const img = document.createElement('img');
      img.src = first.thumbnail;
      img.alt = data.title;
      thumbBox.append(img);
    } else {
      thumbBox.innerHTML = '<span class="material-symbols-outlined">smart_display</span>';
    }
    $('yt-preview-title').textContent = data.title || first.title || url;
    $('yt-preview-meta').textContent =
      data.count > 1
        ? `Playlist · ${data.count} elementos · ${data.uploader || ''}`
        : `${first.uploader || data.uploader || ''} · ${formatDuration(first.duration)}`;

    if (data.entries.length > 1) {
      setYtScope('multi');
      state.ytPlaylistEntries = data.entries;
      state.ytSelectedIndices = new Set(data.entries.map((e) => e.index));
      state.ytPage = 1;
      $('yt-preview-actions').classList.remove('hidden');
      renderYtPlaylistPage();
    } else {
      state.ytPlaylistEntries = [];
      state.ytSelectedIndices = new Set();
      $('yt-preview-list').textContent = '';
      $('yt-preview-actions').classList.add('hidden');
      $('yt-pagination').classList.add('hidden');
    }
    $('yt-preview-panel').classList.remove('hidden');
    $('yt-preview-panel').dataset.lastTitle = data.title || first.title || '';
    $('yt-preview-panel').dataset.lastThumb = first.thumbnail || '';

    try {
      const qualityUrl = data.entries.length > 1 && first.url ? first.url : url;
      const qualityInfo = await api.getAvailableQualities({ url: qualityUrl });
      applyAvailableQualities(qualityInfo);
    } catch (qualityError) {
      pushLog('warning', `No se pudo detectar la calidad maxima: ${qualityError.message}`);
    }
  } catch (error) {
    $('yt-preview-panel').classList.add('hidden');
    uiAlert({ icon: 'error', title: 'No se pudo analizar', text: error.message });
  } finally {
    setBtnLoading(btn, false);
  }
}

/* Channels View */
function renderSavedChannels() {
  const list = $('ch-saved-list');
  list.textContent = '';
  if (state.channels.length === 0) {
    const empty = document.createElement('span');
    empty.style.color = 'var(--muted)';
    empty.textContent = 'Sin canales guardados.';
    list.append(empty);
    return;
  }
  state.channels.forEach((ch) => {
    const row = document.createElement('div');
    row.className = 'queue-card';
    row.style.padding = '8px 10px';
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.style.cssText = 'flex:1;min-width:0;text-align:left;background:none;border:none;color:var(--text);font:inherit;font-weight:600;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
    btn.textContent = ch.title || ch.url;
    btn.addEventListener('click', () => {
      $('ch-url').value = ch.url;
      fetchChannel();
    });
    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'icon-btn';
    del.title = 'Eliminar';
    del.innerHTML = '<span class="material-symbols-outlined" style="font-size:16px;">delete</span>';
    del.addEventListener('click', async () => {
      state.channels = state.channels.filter((c) => c.url !== ch.url);
      await api.saveChannels(state.channels);
      renderSavedChannels();
    });
    row.append(btn, del);
    list.append(row);
  });
}

function updateChannelBatchCount() {
  const count = $('ch-videos-grid').querySelectorAll('input[type="checkbox"]:checked').length;
  $('ch-batch-btn').textContent = `Descargar ${count} seleccionados`;
  $('ch-batch-btn').disabled = count === 0;
}

async function fetchChannel() {
  const url = $('ch-url').value.trim();
  if (!url) {
    uiToast('Ingresa la URL de un canal.', 'warning');
    return;
  }
  const btn = $('ch-fetch-btn');
  setBtnLoading(btn, true, 'Cargando...');
  $('ch-status').textContent = 'Consultando canal con --flat-playlist...';
  $('ch-videos-grid').innerHTML = [1, 2, 3, 4, 5, 6]
    .map(
      () => `
      <div class="video-tile" style="pointer-events:none;">
        <div class="skeleton skel-thumb"></div>
        <div class="video-tile-body" style="flex-direction:column;gap:6px;">
          <div class="skeleton skel-line"></div>
          <div class="skeleton skel-line short"></div>
        </div>
      </div>`
    )
    .join('');
  try {
    const data = await api.listMedia({ url, limit: Number($('ch-limit').value) || 25 });
    state.currentChannel = { title: data.title || data.uploader || url, url };
    state.channelEntries = data.entries;
    const grid = $('ch-videos-grid');
    grid.textContent = '';
    data.entries.forEach((entry) => {
      const tile = document.createElement('label');
      tile.className = 'video-tile';
      const thumb = document.createElement('div');
      thumb.className = 'video-tile-thumb';
      if (entry.thumbnail && /^https?:\/\//i.test(entry.thumbnail)) {
        const img = document.createElement('img');
        img.src = entry.thumbnail;
        img.alt = entry.title;
        thumb.append(img);
      } else {
        thumb.innerHTML = '<span class="material-symbols-outlined">smart_display</span>';
      }
      const body = document.createElement('div');
      body.className = 'video-tile-body';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.value = entry.url;
      cb.checked = true;
      cb.addEventListener('change', updateChannelBatchCount);
      const text = document.createElement('div');
      text.style.minWidth = '0';
      const t = document.createElement('p');
      t.className = 'card-title';
      t.style.whiteSpace = 'normal';
      t.textContent = entry.title;
      const d = document.createElement('span');
      d.style.cssText = 'font-size:11.5px;color:var(--muted);';
      d.textContent = formatDuration(entry.duration);
      text.append(t, d);
      body.append(cb, text);
      tile.append(thumb, body);
      grid.append(tile);
    });
    $('ch-status').textContent = `${data.title}: ${data.count} videos cargados.`;
    updateChannelBatchCount();
  } catch (error) {
    $('ch-videos-grid').textContent = '';
    $('ch-status').textContent = `Error: ${error.message}`;
    uiAlert({ icon: 'error', title: 'Error al consultar canal', text: error.message });
  } finally {
    setBtnLoading(btn, false);
  }
}

/* Taller FFmpeg */
async function loadMediaForProcessor(filePath) {
  if (!filePath) return;
  state.procInputPath = filePath;
  const grid = $('proc-tech-grid');
  grid.textContent = 'Analizando con ffprobe...';
  try {
    const info = await api.probeMedia(filePath);
    grid.textContent = '';
    const badges = [
      ['Archivo', filePath.split(/[\\/]/).pop()],
      ['Resolución', info.width && info.height ? `${info.width}×${info.height}` : 'Solo audio'],
      ['Códec Video', info.videoCodec || '-'],
      ['Códec Audio', info.audioCodec || '-'],
      ['Duración', formatDuration(info.duration)],
      ['Peso', formatBytes(info.size)]
    ];
    badges.forEach(([k, v]) => {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = `${k}: ${v}`;
      grid.append(chip);
    });
  } catch (error) {
    grid.textContent = `Archivo seleccionado (${filePath.split(/[\\/]/).pop()}) · ${error.message}`;
  }
}

/* Subtitles Table Editor */
function parseSrtOrVtt(text) {
  const cleaned = String(text || '').replace(/^\uFEFF/, '').replace(/^WEBVTT[^\n]*\n+/i, '').trim();
  if (!cleaned) return [];
  const blocks = cleaned.split(/\r?\n\r?\n+/);
  const rows = [];
  for (const block of blocks) {
    const lines = block.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const timeIdx = lines.findIndex((l) => l.includes('-->'));
    if (timeIdx === -1) continue;
    const [start, end] = lines[timeIdx].split('-->').map((s) => s.trim().split(' ')[0]);
    const content = lines.slice(timeIdx + 1).join(' ');
    rows.push({ start, end, text: content });
  }
  return rows;
}

function serializeSubtitles(rows, format) {
  const isVtt = format === 'vtt';
  const norm = (t) => (isVtt ? String(t || '00:00:00.000').replace(',', '.') : String(t || '00:00:00,000').replace('.', ','));
  const body = rows
    .map((r, i) => `${i + 1}\r\n${norm(r.start)} --> ${norm(r.end)}\r\n${r.text || ''}`)
    .join('\r\n\r\n');
  return isVtt ? `WEBVTT\r\n\r\n${body}\r\n` : `${body}\r\n`;
}

function renderSubtitleTable() {
  const tbody = $('sub-table-body');
  tbody.textContent = '';
  state.subRows.forEach((row, idx) => {
    const tr = document.createElement('tr');
    const tdIdx = document.createElement('td');
    tdIdx.textContent = String(idx + 1);
    const tdStart = document.createElement('td');
    const inStart = document.createElement('input');
    inStart.value = row.start;
    inStart.addEventListener('input', () => { row.start = inStart.value; });
    tdStart.append(inStart);

    const tdEnd = document.createElement('td');
    const inEnd = document.createElement('input');
    inEnd.value = row.end;
    inEnd.addEventListener('input', () => { row.end = inEnd.value; });
    tdEnd.append(inEnd);

    const tdText = document.createElement('td');
    const inText = document.createElement('input');
    inText.value = row.text;
    inText.addEventListener('input', () => { row.text = inText.value; });
    tdText.append(inText);

    const tdDel = document.createElement('td');
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'icon-btn';
    delBtn.innerHTML = '<span class="material-symbols-outlined" style="font-size:16px;">delete</span>';
    delBtn.addEventListener('click', () => {
      state.subRows.splice(idx, 1);
      renderSubtitleTable();
    });
    tdDel.append(delBtn);

    tr.append(tdIdx, tdStart, tdEnd, tdText, tdDel);
    tbody.append(tr);
  });
}

/* Library */
async function renderLibrary() {
  const query = $('lib-search').value.trim().toLowerCase();
  const list = $('lib-list');
  const filtered = state.library.filter((item) => {
    if (state.libFilter !== 'all' && item.platform !== state.libFilter) return false;
    if (!query) return true;
    return (
      String(item.title || '').toLowerCase().includes(query) ||
      String(item.url || '').toLowerCase().includes(query) ||
      String(item.filePath || '').toLowerCase().includes(query)
    );
  });

  list.textContent = '';
  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'No hay elementos en la biblioteca que coincidan.';
    list.append(empty);
    return;
  }

  const existence = new Map();
  await mapLimit(filtered, 6, async (item) => {
    existence.set(item.id, await api.fileExists(item.filePath));
  });

  for (const item of filtered) {
    const exists = existence.get(item.id);
    const card = document.createElement('div');
    card.className = 'queue-card';

    const thumb = document.createElement('div');
    thumb.className = 'thumb-sm';
    if (item.thumbnail && /^https?:\/\//i.test(item.thumbnail)) {
      const img = document.createElement('img');
      img.src = item.thumbnail;
      img.alt = item.title;
      thumb.append(img);
    } else {
      thumb.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">video_file</span>';
    }
    const tb = document.createElement('span');
    tb.className = 'thumb-badge';
    tb.textContent = (item.format || 'mp4').toUpperCase();
    thumb.append(tb);

    const main = document.createElement('div');
    main.className = 'card-main';
    const title = document.createElement('p');
    title.className = 'card-title';
    title.textContent = item.title;
    const meta = document.createElement('div');
    meta.className = 'card-meta';
    const badge = document.createElement('span');
    badge.className = `chip ${exists ? 'ok' : 'warn'}`;
    badge.textContent = exists ? 'Disponible' : 'No encontrado';
    meta.append(badge);
    if (item.size) {
      const sz = document.createElement('span');
      sz.textContent = formatBytes(item.size);
      meta.append(sz);
    }
    if (item.createdAt) {
      const rel = document.createElement('span');
      rel.textContent = formatRelativeDate(item.createdAt);
      meta.append(rel);
    }
    const pathSpan = document.createElement('span');
    pathSpan.textContent = shortenPath(item.filePath);
    pathSpan.title = item.filePath;
    meta.append(pathSpan);
    main.append(title, meta);

    const actions = document.createElement('div');
    actions.className = 'row';
    actions.style.gap = '4px';
    if (exists) {
      const play = document.createElement('button');
      play.type = 'button';
      play.className = 'icon-btn';
      play.title = 'Reproducir';
      play.setAttribute('aria-label', 'Reproducir archivo');
      play.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">play_arrow</span>';
      play.addEventListener('click', () => api.openFile(item.filePath));

      const folder = document.createElement('button');
      folder.type = 'button';
      folder.className = 'icon-btn';
      folder.title = 'Abrir carpeta';
      folder.setAttribute('aria-label', 'Abrir carpeta contenedora');
      folder.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">folder_open</span>';
      folder.addEventListener('click', () => api.showInFolder(item.filePath));
      actions.append(play, folder);
    }
    if (item.url) {
      const redl = document.createElement('button');
      redl.type = 'button';
      redl.className = 'icon-btn';
      redl.title = 'Re-descargar';
      redl.setAttribute('aria-label', 'Re-descargar elemento');
      redl.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">refresh</span>';
      redl.addEventListener('click', () => {
        $('yt-url').value = item.url;
        setView('view-youtube');
      });
      actions.append(redl);
    }
    const rm = document.createElement('button');
    rm.type = 'button';
    rm.className = 'icon-btn';
    rm.title = 'Eliminar de biblioteca';
    rm.setAttribute('aria-label', 'Eliminar de la biblioteca');
    rm.style.color = 'var(--danger)';
    rm.innerHTML = '<span class="material-symbols-outlined" aria-hidden="true">delete</span>';
    rm.addEventListener('click', async () => {
      state.library = await api.removeLibraryItem(item.id);
      renderLibrary();
    });
    actions.append(rm);
    card.append(thumb, main, actions);
    list.append(card);
  }
}

const renderLibraryDebounced = debounce(renderLibrary, 180);

async function loadDependencies() {
  try {
    const deps = await api.getDependencyVersions();
    $('dep-ytdlp').textContent = `Versión ${deps.ytDlp} · ${deps.binDir}`;
    $('dep-ffmpeg').textContent = deps.ffmpeg;
    $('dep-ffprobe').textContent = deps.ffprobe;
  } catch (error) {
    $('dep-ytdlp').textContent = error.message;
  }
}

async function saveSettingPatch(patch) {
  try {
    const updated = await api.updateSettings(patch);
    state.settings = updated;
    syncSettingsUi(updated);
    if ('maxConcurrent' in patch) pumpQueue();
    uiToast('Ajuste guardado.');
  } catch (error) {
    uiAlert({ icon: 'error', title: 'Error al guardar', text: error.message });
  }
}

function syncSettingsUi(s) {
  state.settings = { ...s };
  state.maxConcurrent = Math.min(3, Math.max(1, Number(s.maxConcurrent) || 1));
  $('set-theme').value = s.theme;
  $('set-outputDir').value = s.outputDir;
  $('set-format').value = s.format;
  $('set-quality').value = s.quality;
  $('set-compat').checked = Boolean(s.compatibility);
  $('set-subs').checked = Boolean(s.subtitles);
  $('set-sub-langs').value = s.subtitleLangs || 'es,en';
  $('set-sponsorblock').checked = Boolean(s.sponsorBlock);
  $('set-playlist').checked = Boolean(s.playlist);
  $('set-resume').checked = s.resumeDownloads !== false;
  $('set-skip-downloaded').checked = s.skipDownloaded !== false;
  $('set-max-concurrent').value = String(state.maxConcurrent);
  $('logs-verbose').checked = Boolean(s.verboseLogs);
  $('set-notifications').checked = Boolean(s.notifications);
  $('set-cookies-browser').value = s.cookiesFromBrowser || 'none';
  $('set-cookies-profile').value = s.browserProfile || '';
  $('set-cookies-file').value = s.cookiesFile || '';
  $('set-monitor-channels').checked = Boolean(s.monitorChannels);
  $('set-monitor-hours').value = String(s.channelMonitorHours || 6);
  $('set-update-check').checked = Boolean(s.updateCheck);
  if (s.lastUpdateCheck) {
    $('updates-status').textContent = `Última comprobación: ${formatRelativeDate(s.lastUpdateCheck)}.`;
  }

  const audioQuality = s.audioQuality || '320K';
  $('yt-format').value = s.format;
  $('yt-quality').value = s.quality;
  $('yt-audio-quality').value = audioQuality;
  $('set-audio-quality').value = audioQuality;
  $('yt-compat').checked = Boolean(s.compatibility);
  $('univ-format').value = s.format;
  $('univ-quality').value = s.quality;
  $('univ-audio-quality').value = audioQuality;
  $('univ-compat').checked = Boolean(s.compatibility);
  applyKindControls('yt', AUDIO_FORMAT_SET.has($('yt-format').value) ? 'audio' : 'video');
  applyKindControls('univ', AUDIO_FORMAT_SET.has($('univ-format').value) ? 'audio' : 'video');
  applyTheme(s.theme);
  updateStatusBar();
}

async function loadLicenseView() {
  if (!state.licenseText) {
    try {
      const res = await api.readLicense();
      state.licenseText = (res && res.content) || '';
    } catch {
      state.licenseText = 'No se pudo cargar build/license.txt.';
    }
  }
  renderEulaText();
}

function parseEulaDocument(rawText) {
  const clean = String(rawText || '')
    .replace(/^\uFEFF/, '')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$2');
  const lines = clean.split(/\r?\n/);

  const sections = [];
  let current = null;
  let footerNote = '';

  const flushParagraph = (target, buf) => {
    const joined = buf.join(' ').replace(/\s+/g, ' ').trim();
    if (joined) target.blocks.push({ type: 'p', text: joined });
    buf.length = 0;
  };

  let pBuf = [];
  let currentBullet = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || /^[=\-]{6,}$/.test(line)) {
      if (current) {
        if (currentBullet) {
          current.blocks.push({ type: 'li', text: currentBullet });
          currentBullet = null;
        }
        flushParagraph(current, pBuf);
      }
      continue;
    }

    const secMatch = line.match(/^(\d+)\.\s+(.+)$/);
    if (secMatch) {
      if (current) {
        if (currentBullet) {
          current.blocks.push({ type: 'li', text: currentBullet });
          currentBullet = null;
        }
        flushParagraph(current, pBuf);
      }
      current = { num: secMatch[1], title: secMatch[2], blocks: [] };
      sections.push(current);
      continue;
    }

    if (!current) continue;

    if (/^Al hacer clic en/i.test(line)) {
      if (currentBullet) {
        current.blocks.push({ type: 'li', text: currentBullet });
        currentBullet = null;
      }
      flushParagraph(current, pBuf);
      footerNote = line;
      continue;
    }
    if (footerNote) {
      footerNote = `${footerNote} ${line}`;
      continue;
    }

    if (line.startsWith('- ')) {
      flushParagraph(current, pBuf);
      if (currentBullet) {
        current.blocks.push({ type: 'li', text: currentBullet });
      }
      currentBullet = line.slice(2).trim();
    } else if (currentBullet !== null) {
      currentBullet = `${currentBullet} ${line}`;
    } else {
      pBuf.push(line);
    }
  }

  if (current) {
    if (currentBullet) current.blocks.push({ type: 'li', text: currentBullet });
    flushParagraph(current, pBuf);
  }

  return { sections, footerNote };
}

function renderEulaText() {
  const reader = $('eula-content');
  const query = ($('eula-search').value || '').trim().toLowerCase();
  const { sections, footerNote } = parseEulaDocument(state.licenseText);

  reader.textContent = '';

  const banner = document.createElement('div');
  banner.className = 'eula-banner';
  banner.innerHTML = `
    <h3>Términos y Condiciones de Uso y Acuerdo de Licencia</h3>
    <p>Tools Download (GUI + CLI + Extensión de Navegador) · Copyright © 2026 Kevin Jesus Coyote Gil</p>
    <div class="row" style="gap:6px;margin-top:2px;">
      <span class="chip ok">Licencia MIT</span>
      <span class="chip">100% Local · Cero Telemetría</span>
      <span class="chip">developer@kevscl.com</span>
    </div>
  `;
  if (!query) reader.append(banner);

  const matched = sections.filter((sec) => {
    if (!query) return true;
    const hay = `${sec.num}. ${sec.title} ${sec.blocks.map((b) => b.text).join(' ')}`.toLowerCase();
    return hay.includes(query);
  });

  if (matched.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = `Sin coincidencias para "${query}".`;
    reader.append(empty);
    return;
  }

  matched.forEach((sec) => {
    const card = document.createElement('article');
    card.className = `eula-section${sec.num === '4' ? ' legal-callout' : ''}`;
    card.id = `eula-sec-${sec.num}`;

    const head = document.createElement('div');
    head.className = 'eula-section-head';
    const num = document.createElement('span');
    num.className = 'eula-num';
    num.textContent = sec.num.padStart(2, '0');
    const h4 = document.createElement('h4');
    h4.textContent = sec.title;
    head.append(num, h4);
    card.append(head);

    let ul = null;
    sec.blocks.forEach((block) => {
      if (block.type === 'li') {
        if (!ul) {
          ul = document.createElement('ul');
          card.append(ul);
        }
        const li = document.createElement('li');
        li.textContent = block.text;
        ul.append(li);
      } else {
        ul = null;
        const p = document.createElement('p');
        p.textContent = block.text;
        card.append(p);
      }
    });

    reader.append(card);
  });

  if (footerNote && !query) {
    const note = document.createElement('div');
    note.className = 'eula-footer-note';
    note.textContent = footerNote;
    reader.append(note);
  }
}

/* Wire Events */
$('rail-toggle').addEventListener('click', () => {
  const collapsed = $('rail').classList.toggle('collapsed');
  $('rail-toggle').querySelector('.material-symbols-outlined').textContent = collapsed ? 'menu' : 'menu_open';
});

document.querySelectorAll('.nav-btn[data-view]').forEach((b) => {
  b.addEventListener('click', () => setView(b.dataset.view));
});

$('theme-toggle').addEventListener('click', () => {
  const next = resolvedTheme() === 'dark' ? 'light' : 'dark';
  saveSettingPatch({ theme: next });
});

$('header-folder-pill').addEventListener('click', async () => {
  const picked = await api.chooseOutputDirectory();
  if (picked) saveSettingPatch({ outputDir: picked });
});

$('header-active-pill').addEventListener('click', () => {
  setView('view-youtube');
  $('yt-queue-list').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});

document.querySelectorAll('[data-external]').forEach((el) => {
  el.addEventListener('click', () => api.openExternal(el.dataset.external));
});

/* YouTube events */
document.querySelectorAll('[data-yt-scope]').forEach((b) => {
  b.addEventListener('click', () => setYtScope(b.dataset.ytScope));
});
document.querySelectorAll('[data-yt-kind]').forEach((b) => {
  b.addEventListener('click', () => setYtKind(b.dataset.ytKind));
});
$('yt-paste-btn').addEventListener('click', async () => {
  const text = (await api.readClipboard()).trim();
  if (!text) return uiToast('Portapapeles vacío.', 'warning');
  $('yt-url').value = text;
  if (/[?&]list=|\/playlist/i.test(text)) setYtScope('multi');
  uiToast('Enlace pegado.');
});
$('yt-preview-btn').addEventListener('click', inspectYoutubeUrl);
$('yt-sel-all').addEventListener('click', () => {
  state.ytSelectedIndices = new Set(state.ytPlaylistEntries.map((e) => e.index));
  renderYtPlaylistPage();
});
$('yt-sel-none').addEventListener('click', () => {
  state.ytSelectedIndices = new Set();
  renderYtPlaylistPage();
});
$('yt-sel-page').addEventListener('click', () => {
  const start = (state.ytPage - 1) * YT_PAGE_SIZE;
  const slice = state.ytPlaylistEntries.slice(start, start + YT_PAGE_SIZE);
  slice.forEach((e) => {
    if (state.ytSelectedIndices.has(e.index)) state.ytSelectedIndices.delete(e.index);
    else state.ytSelectedIndices.add(e.index);
  });
  renderYtPlaylistPage();
});
$('yt-page-prev').addEventListener('click', () => {
  if (state.ytPage > 1) {
    state.ytPage -= 1;
    renderYtPlaylistPage();
  }
});
$('yt-page-next').addEventListener('click', () => {
  const totalPages = Math.max(1, Math.ceil(state.ytPlaylistEntries.length / YT_PAGE_SIZE));
  if (state.ytPage < totalPages) {
    state.ytPage += 1;
    renderYtPlaylistPage();
  }
});
$('yt-download-selected').addEventListener('click', () => {
  if (state.ytSelectedIndices.size === 0) return uiToast('Selecciona al menos un video.', 'warning');
  $('yt-form').requestSubmit();
});
$('yt-preview-close').addEventListener('click', () => $('yt-preview-panel').classList.add('hidden'));
$('yt-clear-done').addEventListener('click', () => {
  state.queue = state.queue.filter((j) => j.status === 'queued' || j.status === 'downloading');
  renderQueues();
});
document.querySelectorAll('[data-queue-pause]').forEach((btn) => {
  btn.addEventListener('click', toggleQueuePaused);
});
$('yt-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const url = $('yt-url').value.trim();
  if (!url) return uiToast('Pega una URL antes de descargar.', 'warning');
  const subsMode = $('yt-subs-mode').value;
  enqueueJob({
    url,
    title: $('yt-preview-panel').dataset.lastTitle || url,
    thumbnail: $('yt-preview-panel').dataset.lastThumb || '',
    format: $('yt-format').value,
    quality: state.ytKind === 'audio' ? 'best' : $('yt-quality').value,
    audioQuality: $('yt-audio-quality').value,
    playlist: state.ytScope === 'multi',
    playlistItems: state.ytScope === 'multi' ? $('yt-items').value.trim() : '',
    subs: subsMode !== 'none',
    subtitlesOnly: subsMode === 'only',
    subtitleFormat: state.settings.subtitleFormat || 'srt',
    subLangs: subsMode === 'es' ? 'es' : state.settings.subtitleLangs || 'es,en',
    compatibility: $('yt-compat').checked
  });
  $('yt-url').value = '';
  uiToast('Agregado a la cola.');
});

async function runMediaSearch() {
  const query = $('search-query').value.trim();
  if (!query) {
    uiToast('Escribe una canción o artista para buscar.', 'warning');
    $('search-query').focus();
    return;
  }
  const btn = $('search-btn');
  const container = $('search-results');
  setBtnLoading(btn, true, 'Buscando...');
  $('search-count').textContent = 'Buscando...';
  container.innerHTML = [1, 2, 3, 4, 5]
    .map(
      () => `
      <div class="queue-card">
        <div class="skeleton" style="width:96px;height:54px;flex:0 0 96px;border-radius:7px;"></div>
        <div class="card-main" style="gap:8px;">
          <div class="skeleton skel-line" style="width:65%;"></div>
          <div class="skeleton skel-line short"></div>
        </div>
      </div>`
    )
    .join('');

  try {
    const data = await api.searchMedia({
      query,
      source: $('search-source').value,
      limit: Number($('search-limit').value) || 15
    });
    $('search-count').textContent = `${data.count} resultado(s)`;
    container.textContent = '';

    if (!data.entries || data.entries.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = `No se encontraron resultados para "${query}".`;
      container.append(empty);
      return;
    }

    data.entries.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'queue-card';

      const thumb = document.createElement('div');
      thumb.className = 'thumb-sm';
      if (item.thumbnail && /^https?:\/\//i.test(item.thumbnail)) {
        const img = document.createElement('img');
        img.src = item.thumbnail;
        img.alt = item.title;
        thumb.append(img);
      } else {
        thumb.innerHTML = '<span class="material-symbols-outlined">music_note</span>';
      }
      if (item.duration) {
        const durBadge = document.createElement('span');
        durBadge.className = 'thumb-badge';
        durBadge.textContent = formatDuration(item.duration);
        thumb.append(durBadge);
      }

      const main = document.createElement('div');
      main.className = 'card-main';
      const title = document.createElement('p');
      title.className = 'card-title';
      title.textContent = item.title;
      const meta = document.createElement('div');
      meta.className = 'card-meta';
      const author = document.createElement('span');
      author.textContent = item.uploader || (data.source === 'soundcloud' ? 'SoundCloud' : 'YouTube');
      meta.append(author);
      if (item.viewCount) {
        const views = document.createElement('span');
        views.textContent = `${Number(item.viewCount).toLocaleString('es-MX')} vistas`;
        meta.append(views);
      }
      main.append(title, meta);

      const actions = document.createElement('div');
      actions.className = 'row';
      actions.style.gap = '6px';
      actions.style.flexWrap = 'nowrap';

      const audioSelect = document.createElement('select');
      audioSelect.className = 'select';
      audioSelect.style.height = '30px';
      audioSelect.style.fontSize = '11.5px';
      audioSelect.dataset.searchAudioSel = '1';
      audioSelect.innerHTML = '<option value="mp3">MP3</option><option value="m4a">M4A</option>';
      audioSelect.value = $('search-audio-format').value || 'mp3';

      const audioBtn = document.createElement('button');
      audioBtn.type = 'button';
      audioBtn.className = 'btn primary sm';
      audioBtn.title = 'Descargar solo audio';
      audioBtn.innerHTML = '<span class="material-symbols-outlined" style="font-size:15px;">music_note</span><span>Audio</span>';
      audioBtn.addEventListener('click', () => {
        const fmt = audioSelect.value;
        enqueueJob({
          url: item.url,
          title: item.title,
          thumbnail: item.thumbnail,
          format: fmt,
          quality: 'best',
          compatibility: false
        });
        audioBtn.innerHTML = '<span class="material-symbols-outlined" style="font-size:15px;">check</span><span>En cola</span>';
        audioBtn.disabled = true;
        uiToast(`"${item.title.slice(0, 34)}" agregado (${fmt.toUpperCase()}).`);
      });

      const videoQualSelect = document.createElement('select');
      videoQualSelect.className = 'select';
      videoQualSelect.style.height = '30px';
      videoQualSelect.style.fontSize = '11.5px';
      videoQualSelect.dataset.searchVideoSel = '1';
      videoQualSelect.innerHTML = [
        '<option value="2160">4K</option>',
        '<option value="1440">2K</option>',
        '<option value="1080">1080p</option>',
        '<option value="720">720p</option>',
        '<option value="480">480p</option>',
        '<option value="best">Mejor</option>'
      ].join('');
      videoQualSelect.value = $('search-video-quality').value || '1080';

      const videoBtn = document.createElement('button');
      videoBtn.type = 'button';
      videoBtn.className = 'btn sm';
      videoBtn.title = 'Descargar video MP4 compatible (H.264 + AAC)';
      videoBtn.innerHTML = '<span class="material-symbols-outlined" style="font-size:15px;">download</span><span>Video</span>';
      videoBtn.addEventListener('click', () => {
        const qual = videoQualSelect.value;
        enqueueJob({
          url: item.url,
          title: item.title,
          thumbnail: item.thumbnail,
          format: 'mp4',
          quality: qual,
          compatibility: true
        });
        videoBtn.innerHTML = '<span class="material-symbols-outlined" style="font-size:15px;">check</span><span>En cola</span>';
        videoBtn.disabled = true;
        uiToast(`"${item.title.slice(0, 34)}" agregado (MP4 ${qual === 'best' ? 'Mejor' : `${qual}p`}).`);
      });

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'icon-btn';
      copyBtn.title = 'Copiar enlace';
      copyBtn.innerHTML = '<span class="material-symbols-outlined" style="font-size:17px;">link</span>';
      copyBtn.addEventListener('click', () => {
        api.writeClipboard(item.url);
        uiToast('Enlace copiado.');
      });

      actions.append(audioSelect, audioBtn, videoQualSelect, videoBtn, copyBtn);
      card.append(thumb, main, actions);
      container.append(card);
    });
  } catch (error) {
    $('search-count').textContent = 'Error';
    container.textContent = '';
    uiAlert({ icon: 'error', title: 'Error al buscar', text: error.message });
  } finally {
    setBtnLoading(btn, false);
  }
}

$('search-form').addEventListener('submit', (e) => {
  e.preventDefault();
  runMediaSearch();
});

$('search-video-quality').addEventListener('change', () => {
  const val = $('search-video-quality').value;
  document.querySelectorAll('[data-search-video-sel]').forEach((s) => { s.value = val; });
});

$('search-audio-format').addEventListener('change', () => {
  const val = $('search-audio-format').value;
  document.querySelectorAll('[data-search-audio-sel]').forEach((s) => { s.value = val; });
});

document.querySelectorAll('[data-quick-search]').forEach((chip) => {
  chip.addEventListener('click', () => {
    $('search-query').value = chip.dataset.quickSearch;
    runMediaSearch();
  });
});

/* Universal events */
document.querySelectorAll('[data-univ-scope]').forEach((b) => {
  b.addEventListener('click', () => {
    state.univScope = b.dataset.univScope;
    document.querySelectorAll('[data-univ-scope]').forEach((x) => x.classList.toggle('active', x === b));
    $('univ-single-box').classList.toggle('hidden', state.univScope === 'multi');
    $('univ-urls-multi').classList.toggle('hidden', state.univScope !== 'multi');
  });
});
document.querySelectorAll('[data-univ-kind]').forEach((b) => {
  b.addEventListener('click', () => {
    state.univKind = b.dataset.univKind;
    document.querySelectorAll('[data-univ-kind]').forEach((x) => x.classList.toggle('active', x === b));
    applyKindControls('univ', state.univKind);
  });
});
$('univ-paste-btn').addEventListener('click', async () => {
  const text = (await api.readClipboard()).trim();
  if (!text) return;
  $('univ-url').value = text;
  if ($('univ-profile').value === 'auto') {
    applyPlatformProfile(detectPlatform(text));
  }
});
$('univ-profile').addEventListener('change', () => {
  const choice = $('univ-profile').value;
  if (choice !== 'auto') {
    applyPlatformProfile(choice);
  }
});
document.querySelectorAll('[data-platform-hint]').forEach((chip) => {
  chip.addEventListener('click', () => {
    $('univ-url').placeholder = `Pega un enlace de ${chip.textContent} (${chip.dataset.platformHint}...)`;
    if ($('univ-profile').value === 'auto') {
      applyPlatformProfile(detectPlatform(chip.dataset.platformHint));
    }
    $('univ-url').focus();
  });
});
$('univ-add-btn').addEventListener('click', () => {
  const raw = state.univScope === 'multi' ? $('univ-urls-multi').value : $('univ-url').value;
  const urls = raw.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  if (urls.length === 0) return uiToast('Ingresa al menos una URL.', 'warning');
  const subsMode = $('univ-subs-mode').value;
  urls.forEach((url) => enqueueJob({
    url,
    format: $('univ-format').value,
    quality: state.univKind === 'audio' ? 'best' : $('univ-quality').value,
    audioQuality: $('univ-audio-quality').value,
    compatibility: $('univ-compat').checked,
    subs: subsMode !== 'none',
    subtitlesOnly: subsMode === 'only',
    subtitleFormat: state.settings.subtitleFormat || 'srt',
    subLangs: state.settings.subtitleLangs || 'es,en'
  }));
  $('univ-url').value = '';
  $('univ-urls-multi').value = '';
  uiToast(`${urls.length} enlace(s) añadidos a la cola.`);
});

/* Channels events */
$('ch-fetch-btn').addEventListener('click', fetchChannel);
$('ch-save-btn').addEventListener('click', async () => {
  const url = $('ch-url').value.trim();
  if (!url) return uiToast('Ingresa la URL del canal.', 'warning');
  const title = (state.currentChannel && state.currentChannel.url === url && state.currentChannel.title) || url;
  if (!state.channels.some((c) => c.url === url)) {
    state.channels = [{ title, url }, ...state.channels];
    await api.saveChannels(state.channels);
    renderSavedChannels();
    uiToast('Canal guardado.');
  }
});
$('ch-sel-all').addEventListener('click', () => {
  $('ch-videos-grid').querySelectorAll('input[type="checkbox"]').forEach((c) => { c.checked = true; });
  updateChannelBatchCount();
});
$('ch-batch-btn').addEventListener('click', () => {
  const urls = [...$('ch-videos-grid').querySelectorAll('input[type="checkbox"]:checked')].map((c) => c.value);
  if (!urls.length) return;
  urls.forEach((url) => enqueueJob({ url }));
  setView('view-youtube');
  uiToast(`${urls.length} videos enviados a la cola.`);
});

/* FFmpeg Workshop events */
const dropzone = $('proc-dropzone');
dropzone.addEventListener('click', async () => {
  const picked = await api.chooseMediaFile();
  if (picked) loadMediaForProcessor(picked);
});
dropzone.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropzone.classList.add('dragover');
});
dropzone.addEventListener('dragenter', (e) => {
  e.preventDefault();
  dropzone.classList.add('dragover');
});
dropzone.addEventListener('dragleave', () => dropzone.classList.remove('dragover'));
dropzone.addEventListener('drop', (e) => {
  e.preventDefault();
  dropzone.classList.remove('dragover');
  const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
  const filePath = file ? api.getPathForFile(file) : '';
  if (filePath) {
    loadMediaForProcessor(filePath);
  } else {
    uiToast('No se pudo obtener la ruta del archivo.', 'warning');
  }
});
dropzone.addEventListener('keydown', (e) => {
  if (e.target !== dropzone) return;
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    dropzone.click();
  }
});
['dragover', 'drop'].forEach((eventName) => {
  window.addEventListener(eventName, (e) => e.preventDefault());
});
document.querySelectorAll('.preset-card[data-op]').forEach((card) => {
  card.addEventListener('click', () => {
    state.procOp = card.dataset.op;
    document.querySelectorAll('.preset-card[data-op]').forEach((c) => c.classList.toggle('active', c === card));
    $('proc-trim-fields').classList.toggle('hidden', state.procOp !== 'trim');
    $('proc-resize-fields').classList.toggle('hidden', state.procOp !== 'resize');
  });
});
$('proc-start-btn').addEventListener('click', async () => {
  if (!state.procInputPath) return uiToast('Selecciona o arrastra un archivo primero.', 'warning');
  state.procRunning = true;
  $('proc-start-btn').disabled = true;
  $('proc-cancel-btn').disabled = false;
  $('proc-result-actions').classList.add('hidden');
  $('proc-progress-bar').className = 'progress-bar-fill shimmer';
  $('proc-progress-bar').style.width = '2%';
  setProcessProgress(2);
  $('proc-percent').textContent = '0%';
  $('proc-status').textContent = 'Procesando con FFmpeg...';
  updateStatusBar();
  try {
    await api.startProcess({
      inputPath: state.procInputPath,
      operation: state.procOp,
      resolution: $('proc-resolution').value,
      startTime: $('proc-start').value.trim(),
      endTime: $('proc-end').value.trim(),
      outputDir: state.settings.outputDir,
      verboseLogs: $('logs-verbose').checked
    });
  } catch (error) {
    state.procRunning = false;
    $('proc-start-btn').disabled = false;
    $('proc-cancel-btn').disabled = true;
    $('proc-status').textContent = error.message;
    uiAlert({ icon: 'error', title: 'Error FFmpeg', text: error.message });
  }
});
$('proc-cancel-btn').addEventListener('click', () => api.abortProcess());
$('proc-open-file').addEventListener('click', () => state.procLastOutput && api.openFile(state.procLastOutput));
$('proc-open-folder').addEventListener('click', () => state.procLastOutput && api.showInFolder(state.procLastOutput));

/* Subtitles events */
$('sub-download-url-btn').addEventListener('click', async () => {
  const res = await uiAlert({
    title: 'Descargar subtítulos desde URL',
    input: 'url',
    inputPlaceholder: 'https://www.youtube.com/watch?v=...',
    showCancelButton: true,
    confirmButtonText: 'Descargar .SRT',
    cancelButtonText: 'Cancelar'
  });
  if (!res.isConfirmed || !res.value) return;
  $('sub-status').textContent = 'Descargando subtítulos...';
  try {
    const out = await api.downloadSubtitles({
      url: res.value,
      subLangs: state.settings.subtitleLangs || 'es,en',
      subtitleFormat: 'srt',
      outputDir: state.settings.outputDir
    });
    $('sub-status').textContent = `Descargados (${(out.files || []).length} archivo(s)) en ${state.settings.outputDir}.`;
    uiToast('Subtítulos descargados.');
  } catch (error) {
    uiAlert({ icon: 'error', title: 'Error', text: error.message });
  }
});
$('sub-open-btn').addEventListener('click', async () => {
  const res = await api.openSubtitleFile();
  if (!res) return;
  state.subFilePath = res.filePath;
  $('sub-file-label').textContent = res.filePath.split(/[\\/]/).pop();
  const parsed = parseSrtOrVtt(res.content);
  state.subRows = parsed.length ? parsed : [{ start: '00:00:00,000', end: '00:00:03,000', text: res.content }];
  renderSubtitleTable();
});
$('sub-new-btn').addEventListener('click', () => {
  state.subFilePath = '';
  $('sub-file-label').textContent = 'Nuevo subtítulo';
  state.subRows = [{ start: '00:00:01,000', end: '00:00:04,000', text: '' }];
  renderSubtitleTable();
});
$('sub-add-row').addEventListener('click', () => {
  state.subRows.push({ start: '00:00:00,000', end: '00:00:03,000', text: '' });
  renderSubtitleTable();
});
$('sub-export-srt').addEventListener('click', async () => {
  const res = await api.saveSubtitleFile({ content: serializeSubtitles(state.subRows, 'srt'), saveAs: true });
  if (res && res.ok) uiToast('Exportado como .SRT.');
});
$('sub-export-vtt').addEventListener('click', async () => {
  const res = await api.saveSubtitleFile({ content: serializeSubtitles(state.subRows, 'vtt'), saveAs: true });
  if (res && res.ok) uiToast('Exportado como .VTT.');
});

/* Export Data events */
$('exp-fetch-btn').addEventListener('click', async () => {
  const url = $('exp-url').value.trim();
  if (!url) return uiToast('Ingresa una URL.', 'warning');
  const btn = $('exp-fetch-btn');
  setBtnLoading(btn, true, 'Extrayendo...');
  $('exp-table-body').innerHTML = [1, 2, 3, 4, 5]
    .map(
      () => `<tr><td><div class="skeleton skel-line"></div></td><td><div class="skeleton skel-line"></div></td><td><div class="skeleton skel-line"></div></td><td><div class="skeleton skel-line"></div></td><td><div class="skeleton skel-line"></div></td><td><div class="skeleton skel-line"></div></td><td><div class="skeleton skel-line"></div></td></tr>`
    )
    .join('');
  try {
    const data = await api.listMedia({ url, limit: 100 });
    state.exportEntries = data.entries;
    state.exportTitle = data.title || 'exportacion';
    $('exp-count').textContent = `${data.count} filas`;
    const tbody = $('exp-table-body');
    tbody.textContent = '';
    data.entries.forEach((e) => {
      const tr = document.createElement('tr');
      [e.index, e.title, e.uploader || '-', formatDuration(e.duration), e.viewCount || '-', e.uploadDate || '-', e.url].forEach((val, i) => {
        const td = document.createElement('td');
        td.textContent = String(val);
        if (i === 6) {
          td.style.cursor = 'pointer';
          td.title = 'Clic para copiar URL';
          td.addEventListener('click', () => {
            api.writeClipboard(e.url);
            uiToast('URL copiada.');
          });
        }
        tr.append(td);
      });
      tbody.append(tr);
    });
    $('exp-save-btn').disabled = data.entries.length === 0;
  } catch (error) {
    $('exp-table-body').textContent = '';
    uiAlert({ icon: 'error', title: 'Error al extraer datos', text: error.message });
  } finally {
    setBtnLoading(btn, false);
  }
});
$('exp-save-btn').addEventListener('click', async () => {
  const fields = [...$('exp-fields').querySelectorAll('input:checked')].map((c) => c.value);
  const res = await api.saveMetadataExport({
    entries: state.exportEntries,
    format: $('exp-format').value,
    fields,
    suggestedName: state.exportTitle
  });
  if (res && res.ok) uiToast('Archivo exportado.');
});

/* Library events */
$('lib-search').addEventListener('input', renderLibraryDebounced);
$('lib-verify-btn').addEventListener('click', () => { renderLibrary(); uiToast('Verificación completada.'); });
$('lib-export-btn').addEventListener('click', async () => {
  const res = await api.exportLibrary();
  if (res && res.ok) uiToast('Biblioteca exportada.');
});
$('lib-import-btn').addEventListener('click', async () => {
  const res = await api.importLibrary();
  if (!res || !res.ok) return;
  state.library = await api.getLibrary();
  state.channels = await api.getChannels();
  renderSavedChannels();
  renderLibrary();
  uiToast(`Biblioteca sincronizada: ${res.libraryCount} elementos, ${res.channelCount} canales.`);
});
document.querySelectorAll('[data-lib-filter]').forEach((b) => {
  b.addEventListener('click', () => {
    state.libFilter = b.dataset.libFilter;
    document.querySelectorAll('[data-lib-filter]').forEach((x) => x.classList.toggle('active', x === b));
    renderLibrary();
  });
});

/* Logs events */
document.querySelectorAll('[data-log-filter]').forEach((b) => {
  b.addEventListener('click', () => {
    state.logFilter = b.dataset.logFilter;
    document.querySelectorAll('[data-log-filter]').forEach((x) => x.classList.toggle('active', x === b));
    renderLogs();
  });
});
$('logs-verbose').addEventListener('change', () => {
  renderLogs();
  saveSettingPatch({ verboseLogs: $('logs-verbose').checked });
});
$('logs-clear-btn').addEventListener('click', async () => {
  if (state.logs.length === 0) return;
  const res = await uiAlert({
    title: '¿Borrar registros?',
    text: 'Se limpiará toda la consola de auditoría actual.',
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: 'Sí, borrar',
    cancelButtonText: 'Cancelar'
  });
  if (res.isConfirmed) {
    state.logs = [];
    renderLogs();
  }
});
$('logs-export-btn').addEventListener('click', () => {
  const text = state.logs.map((e) => `[${e.time}] [${e.level.toUpperCase()}] ${e.message}`).join('\n');
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `tools-download-${Date.now()}.log`;
  a.click();
  URL.revokeObjectURL(url);
});

/* Settings events */
document.querySelectorAll('[data-stab]').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('[data-stab]').forEach((x) => x.classList.toggle('active', x === b));
    document.querySelectorAll('.settings-pane').forEach((p) => p.classList.toggle('active', p.id === b.dataset.stab));
  });
});
$('set-theme').addEventListener('change', () => saveSettingPatch({ theme: $('set-theme').value }));
$('set-format').addEventListener('change', () => saveSettingPatch({ format: $('set-format').value }));
$('set-quality').addEventListener('change', () => saveSettingPatch({ quality: $('set-quality').value }));
$('set-audio-quality').addEventListener('change', () => saveSettingPatch({ audioQuality: $('set-audio-quality').value }));
$('yt-audio-quality').addEventListener('change', () => saveSettingPatch({ audioQuality: $('yt-audio-quality').value }));
$('univ-audio-quality').addEventListener('change', () => saveSettingPatch({ audioQuality: $('univ-audio-quality').value }));
$('set-compat').addEventListener('change', () => saveSettingPatch({ compatibility: $('set-compat').checked }));
$('set-subs').addEventListener('change', () => saveSettingPatch({ subtitles: $('set-subs').checked }));
$('set-sub-langs').addEventListener('change', () => saveSettingPatch({ subtitleLangs: $('set-sub-langs').value.trim() || 'es,en' }));
$('set-sponsorblock').addEventListener('change', () => saveSettingPatch({ sponsorBlock: $('set-sponsorblock').checked }));
$('set-playlist').addEventListener('change', () => saveSettingPatch({ playlist: $('set-playlist').checked }));
$('set-resume').addEventListener('change', () => saveSettingPatch({ resumeDownloads: $('set-resume').checked }));
$('set-skip-downloaded').addEventListener('change', () => saveSettingPatch({ skipDownloaded: $('set-skip-downloaded').checked }));
$('set-max-concurrent').addEventListener('change', () => saveSettingPatch({ maxConcurrent: Number($('set-max-concurrent').value) }));
$('set-notifications').addEventListener('change', () => saveSettingPatch({ notifications: $('set-notifications').checked }));
$('set-cookies-browser').addEventListener('change', () => saveSettingPatch({ cookiesFromBrowser: $('set-cookies-browser').value }));
$('set-cookies-profile').addEventListener('change', () => saveSettingPatch({ browserProfile: $('set-cookies-profile').value.trim() }));
$('set-cookies-file-btn').addEventListener('click', async () => {
  try {
    const picked = await api.chooseCookiesFile();
    if (picked) {
      await saveSettingPatch({ cookiesFile: picked });
    }
  } catch (error) {
    uiAlert({ icon: 'error', title: 'No se pudo elegir el archivo', text: error.message });
  }
});
$('set-cookies-file-clear').addEventListener('click', () => saveSettingPatch({ cookiesFile: '' }));
$('set-profile-save').addEventListener('click', saveCurrentPlatformProfile);
$('set-monitor-channels').addEventListener('change', () => saveSettingPatch({ monitorChannels: $('set-monitor-channels').checked }));
$('set-monitor-hours').addEventListener('change', () => saveSettingPatch({ channelMonitorHours: Number($('set-monitor-hours').value) }));
$('set-update-check').addEventListener('change', () => saveSettingPatch({ updateCheck: $('set-update-check').checked }));
$('updates-check-btn').addEventListener('click', async () => {
  const btn = $('updates-check-btn');
  setBtnLoading(btn, true, 'Buscando...');
  try {
    const result = await api.checkForUpdates();
    const sourceLabels = {
      github: 'Releases de GitHub',
      manifest: 'manifiesto remoto',
      local: 'versión instalada'
    };
    const source = sourceLabels[result.source] || 'versión instalada';
    const text = result.updateAvailable
      ? `Versión ${result.latestVersion} disponible (actual ${result.currentVersion}; ${source}).`
      : `No hay actualizaciones. Versión actual ${result.currentVersion} (${source}).`;
    $('updates-status').textContent = text;
    pushLog(result.updateAvailable ? 'success' : 'info', text);
    if (result.updateAvailable) {
      const res = await uiAlert({
        title: 'Actualización disponible',
        text: `${result.latestVersion}. ¿Abrir la página de descarga?`,
        showCancelButton: true,
        confirmButtonText: 'Abrir Releases',
        cancelButtonText: 'Ahora no'
      });
      if (res.isConfirmed) await api.openExternal(result.url);
    }
  } catch (error) {
    $('updates-status').textContent = `No se pudo comprobar: ${error.message}`;
    pushLog('error', `Actualizaciones: ${error.message}`);
  } finally {
    setBtnLoading(btn, false);
  }
});
$('ch-monitor-check-btn').addEventListener('click', async () => {
  const btn = $('ch-monitor-check-btn');
  setBtnLoading(btn, true, 'Buscando...');
  try {
    await api.checkChannelMonitor();
    uiToast('Revisión de canales completada.');
  } catch (error) {
    uiAlert({ icon: 'error', title: 'Monitor de canales', text: error.message });
  } finally {
    setBtnLoading(btn, false);
  }
});
$('set-choose-dir').addEventListener('click', async () => {
  const picked = await api.chooseOutputDirectory();
  if (picked) saveSettingPatch({ outputDir: picked });
});
$('set-open-dir').addEventListener('click', () => api.openOutputDirectory(state.settings.outputDir));
$('deps-update-btn').addEventListener('click', async () => {
  const btn = $('deps-update-btn');
  setBtnLoading(btn, true, 'Actualizando...');
  try {
    const res = await api.updateYtDlp();
    pushLog(res.ok ? 'success' : 'error', `yt-dlp -U: ${res.output}`);
    uiToast(res.ok ? `yt-dlp actualizado (${res.version}).` : 'Error al actualizar.', res.ok ? 'success' : 'error');
    await loadDependencies();
  } finally {
    setBtnLoading(btn, false);
  }
});
$('ext-copy-token-btn').addEventListener('click', async () => {
  const token = $('ext-token') ? $('ext-token').value : '';
  if (!token) return uiToast('Token no disponible.', 'warning');
  await api.writeClipboard(token);
  uiToast('Token copiado al portapapeles.');
});
$('ext-open-dir-btn').addEventListener('click', async () => {
  const res = await api.openExtensionDir();
  if (!res || !res.ok) uiAlert({ icon: 'warning', title: 'Carpeta extension/', text: (res && res.error) || 'No disponible.' });
});
$('about-open-ext-btn').addEventListener('click', async () => {
  const res = await api.openExtensionDir();
  if (!res || !res.ok) uiAlert({ icon: 'warning', title: 'Carpeta extension/', text: (res && res.error) || 'No disponible.' });
});
$('about-copy-email').addEventListener('click', () => {
  const email = (state.appInfo && state.appInfo.supportEmail) || 'developer@kevscl.com';
  api.writeClipboard(email);
  const label = $('about-copy-email').querySelector('span:last-child');
  if (label) {
    label.textContent = 'Copiado ✓';
    setTimeout(() => { label.textContent = 'Copiar correo'; }, 2000);
  }
  uiToast('Correo de soporte copiado.');
});
$('about-copy-legal').addEventListener('click', () => {
  if (!state.licenseText) return;
  api.writeClipboard(state.licenseText);
  const label = $('about-copy-legal').querySelector('span:last-child');
  if (label) {
    label.textContent = 'Copiado ✓';
    setTimeout(() => { label.textContent = 'Copiar texto legal'; }, 2000);
  }
  uiToast('Texto legal copiado.');
});
document.querySelectorAll('[data-guide-tab]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('[data-guide-tab]').forEach((b) => b.classList.toggle('active', b === btn));
    document.querySelectorAll('.guide-pane').forEach((p) => p.classList.toggle('hidden', p.id !== btn.dataset.guideTab));
  });
});
document.querySelectorAll('[data-copy-text]').forEach((btn) => {
  btn.addEventListener('click', () => {
    api.writeClipboard(btn.dataset.copyText);
    uiToast('Comando copiado.');
  });
});
$('eula-search').addEventListener('input', renderEulaText);
document.querySelectorAll('[data-eula-jump]').forEach((btn) => {
  btn.addEventListener('click', () => {
    $('eula-search').value = '';
    renderEulaText();
    const target = $(`eula-sec-${btn.dataset.eulaJump}`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
});

function focusPrimaryInput() {
  const active = document.querySelector('.view.active');
  const map = {
    'view-search': 'search-query',
    'view-universal': 'univ-url',
    'view-channels': 'ch-url',
    'view-export': 'exp-url',
    'view-youtube': 'yt-url'
  };
  const targetId = map[active && active.id] || 'yt-url';
  const input = $(targetId);
  if (input) {
    input.focus();
    if (typeof input.select === 'function') input.select();
  }
}

function submitActiveView() {
  const active = document.querySelector('.view.active');
  if (!active) return;
  if (active.id === 'view-youtube') $('yt-form').requestSubmit();
  else if (active.id === 'view-universal') $('univ-add-btn').click();
  else if (active.id === 'view-search') runMediaSearch();
  else if (active.id === 'view-channels') fetchChannel();
  else if (active.id === 'view-export') $('exp-fetch-btn').click();
}

document.addEventListener('keydown', (event) => {
  if (!event.ctrlKey && !event.metaKey) return;
  const key = event.key.toLowerCase();
  if (event.shiftKey && key === 'l') {
    event.preventDefault();
    setView('view-library');
  } else if (event.shiftKey && key === 's') {
    event.preventDefault();
    setView('view-settings');
  } else if (event.shiftKey && key === 'e') {
    event.preventDefault();
    setView('view-logs');
  } else if (key === 'k') {
    event.preventDefault();
    focusPrimaryInput();
  } else if (event.key === 'Enter') {
    event.preventDefault();
    submitActiveView();
  }
});

/* IPC Subscriptions & Init */
async function init() {
  renderSubtitleTable();
  renderQueues();
  renderLogs();
  if (!api) return;

  api.onDownloadProgress((p) => {
    const job = jobFromDownloadEvent(p);
    if (job) {
      job.stage = p.percent >= 100 ? 'optimizing' : job.stage === 'resuming' && p.percent === 0 ? 'resuming' : 'downloading';
      job.percent = p.percent;
      const bytes = parseSizeToBytes(p.size);
      if (bytes > 0) {
        job.currentStreamBytes = bytes;
        job.size = formatBytes((job.accumulatedBytes || 0) + bytes);
      } else if (p.size) {
        job.size = p.size;
      }
      job.speed = p.speed || '';
      job.eta = p.eta || '';
      renderQueues();
    }
  });
  api.onDownloadCommand((entry) => entry && entry.command && pushLog('command', entry.command));
  api.onDownloadLog((entry) => {
    const msg = (entry && entry.message) || '';
    pushLog((entry && entry.level) || 'info', msg);
    const job = jobFromDownloadEvent(entry);
    if (job) {
      if (/^\[download\]\s+Destination:/i.test(msg) && job.currentStreamBytes > 0) {
        job.accumulatedBytes = (job.accumulatedBytes || 0) + job.currentStreamBytes;
        job.currentStreamBytes = 0;
      }
      if (/resum(?:ing|e) download/i.test(msg)) {
        job.stage = 'resuming';
        renderQueues();
      }
      if (/^\[(?:Merger|VideoConvertor|ExtractAudio|ffmpeg)\]/i.test(msg)) {
        job.stage = 'optimizing';
        renderQueues();
      }
    }
  });
  api.onDownloadDone(async (result) => {
    const job = jobFromDownloadEvent(result);
    const jobId = (result && result.jobId) || (job && job.id);
    const files = Array.isArray(result.files) ? result.files : [];
    const totalBytes = Number(result.totalBytes) || 0;
    if (job) {
      job.status = 'completed';
      job.percent = 100;
      job.files = files;
      if (totalBytes > 0) {
        job.size = formatBytes(totalBytes);
      }
      for (const filePath of files) {
        state.library = await api.addLibraryItem({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          title: filePath.split(/[\\/]/).pop() || filePath,
          filePath,
          url: job.url,
          thumbnail: job.thumbnail || '',
          size: totalBytes,
          platform: detectPlatform(job.url),
          format: job.format,
          createdAt: new Date().toISOString()
        });
      }
    }
    pushLog('success', `Descarga completada (${files.length} archivo(s)).`);
    if (jobId) state.activeQueueJobs.delete(jobId);
    renderQueues();
    pumpQueue();
  });
  api.onDownloadError((payload) => {
    const msg = (payload && (payload.message || payload.error)) || 'Error desconocido';
    const job = jobFromDownloadEvent(payload);
    const jobId = (payload && payload.jobId) || (job && job.id);
    if (job) {
      job.status = /cancel/i.test(msg) ? 'cancelled' : 'error';
      job.error = msg;
    }
    pushLog('error', msg);
    if (jobId) state.activeQueueJobs.delete(jobId);
    renderQueues();
    pumpQueue();
  });

  api.onProcessProgress((p) => {
    $('proc-progress-bar').style.width = `${p.percent.toFixed(1)}%`;
    setProcessProgress(p.percent);
    $('proc-percent').textContent = `${p.percent.toFixed(1)}%`;
    $('proc-status').textContent = `Procesando ${p.percent.toFixed(1)}%${p.speed ? ` · ${p.speed}` : ''}`;
  });
  api.onProcessCommand((entry) => entry && entry.command && pushLog('command', entry.command));
  api.onProcessLog((entry) => pushLog((entry && entry.level) || 'info', (entry && entry.message) || ''));
  api.onProcessDone((res) => {
    state.procRunning = false;
    state.procLastOutput = res.outputFile;
    $('proc-start-btn').disabled = false;
    $('proc-cancel-btn').disabled = true;
    $('proc-progress-bar').className = 'progress-bar-fill done';
    $('proc-progress-bar').style.width = '100%';
    setProcessProgress(100);
    $('proc-percent').textContent = '100%';
    $('proc-status').textContent = `Completado: ${res.outputFile}`;
    $('proc-result-actions').classList.remove('hidden');
    pushLog('success', `FFmpeg completado: ${res.outputFile}`);
    updateStatusBar();
    uiToast('Procesamiento completado.');
  });
  api.onProcessError((payload) => {
    state.procRunning = false;
    $('proc-start-btn').disabled = false;
    $('proc-cancel-btn').disabled = true;
    $('proc-progress-bar').className = 'progress-bar-fill';
    setProcessProgress(0);
    $('proc-status').textContent = (payload && payload.message) || 'Error FFmpeg';
    pushLog('error', $('proc-status').textContent);
    updateStatusBar();
  });

  if (typeof api.onBridgeJob === 'function') {
    api.onBridgeJob(async ({ event, job }) => {
      if (!job || !job.id) return;
      let existing = state.queue.find((q) => q.id === job.id);
      if (!existing) {
        existing = {
          id: job.id,
          url: job.url,
          title: job.url,
          thumbnail: '',
          format: (job.options && job.options.format) || 'mp4',
          quality: (job.options && job.options.quality) || '1080',
          source: 'extension',
          status: job.status,
          percent: 0,
          files: [],
          error: ''
        };
        state.queue.unshift(existing);
      }
      existing.status = job.status;
      existing.percent = (job.progress && job.progress.percent) || (job.status === 'completed' ? 100 : 0);
      existing.speed = (job.progress && job.progress.speed) || '';
      existing.eta = (job.progress && job.progress.eta) || '';
      existing.files = job.files || [];
      existing.error = job.error || '';
      if (event === 'done') state.library = await api.getLibrary();
      scheduleQueues();
    });
  }

  if (typeof api.onMonitorNewVideo === 'function') {
    api.onMonitorNewVideo((group) => {
      if (!group) return;
      const names = (group.entries || []).map((entry) => entry.title).filter(Boolean);
      const text = `${group.channel}: ${names.slice(0, 3).join(', ')}`;
      pushLog('success', `Nuevos videos: ${text}`);
      uiToast('Hay videos nuevos en tus canales.', 'info');
    });
  }
  if (typeof api.onUpdatesAvailable === 'function') {
    api.onUpdatesAvailable((result) => {
      if (!result) return;
      $('updates-status').textContent = `Versión ${result.latestVersion} disponible.`;
      pushLog('success', `Actualización disponible: ${result.latestVersion}`);
      uiToast('Hay una actualización disponible.', 'info');
    });
  }

  try {
    const [info, settings, bridge, library, channels, token, storedQueue, extensionDir] =
      await Promise.all([
        api.getAppInfo(),
        api.getSettings(),
        api.getBridgeStatus(),
        api.getLibrary(),
        api.getChannels(),
        api.getBridgeToken(),
        api.getQueue(),
        api.getExtensionDir()
      ]);
    state.appInfo = info;
    state.library = Array.isArray(library) ? library : [];
    state.channels = Array.isArray(channels) ? channels : [];
    if (Array.isArray(storedQueue)) {
      state.queue = storedQueue
        .filter((job) => ['queued', 'error', 'cancelled'].includes(job.status))
        .map((job) => ({ ...job, options: job.options || buildJobOptions(job) }));
    }
    $('sb-version').textContent = `v${info.version}`;
    $('about-version').textContent = `v${info.version}`;
    if (info.author) $('about-author').textContent = info.author;

    const ok = Boolean(bridge && bridge.ok && bridge.running);
    $('bridge-dot').className = `dot ${ok ? 'ok' : 'err'}`;
    $('bridge-text').textContent = ok
      ? `Extensión: Activa · ${bridge.port}`
      : 'Extensión: Inactiva';
    $('ext-status-copy').textContent = ok
      ? `Activo en http://${bridge.host}:${bridge.port} (solo loopback, token obligatorio).`
      : `Inactivo${bridge && bridge.error ? `: ${bridge.error}` : ''}`;
    if ($('ext-token')) {
      $('ext-token').value = token || '';
    }
    if ($('ext-path')) {
      const sourceLabel =
        extensionDir && extensionDir.source === 'installed'
          ? 'instalación'
          : extensionDir && extensionDir.source === 'portable'
            ? 'portable'
            : extensionDir && extensionDir.source === 'resources'
              ? 'recursos'
              : 'desarrollo';
      $('ext-path').textContent = extensionDir && extensionDir.ok
        ? `Ruta de extension/ (${sourceLabel}): ${extensionDir.path}`
        : 'Ruta de extension/: no encontrada.';
    }

    syncSettingsUi(settings);
    if ($('univ-profile') && $('univ-profile').value !== 'auto') {
      applyPlatformProfile($('univ-profile').value);
    }
    loadDependencies();
    renderSavedChannels();
    renderQueues();
    pumpQueue();
    pushLog('info', `Tools Download v${info.version} iniciado.`);
  } catch (error) {
    pushLog('error', `Error al inicializar: ${error.message}`);
  }
}

init();
