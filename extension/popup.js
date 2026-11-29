'use strict';

const elements = {
  pageUrl: document.getElementById('page-url'),
  token: document.getElementById('token'),
  format: document.getElementById('format'),
  quality: document.getElementById('quality'),
  playlist: document.getElementById('playlist'),
  send: document.getElementById('send'),
  status: document.getElementById('status')
};

function setStatus(message, kind = '') {
  elements.status.textContent = message;
  if (kind) {
    elements.status.dataset.kind = kind;
  } else {
    delete elements.status.dataset.kind;
  }
}

function isDownloadable(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch (_error) {
    return false;
  }
}

function currentOptions() {
  return {
    url: elements.pageUrl.value.trim(),
    format: elements.format.value,
    quality: elements.quality.value,
    playlist: elements.playlist.checked
  };
}

async function savePreferences() {
  const { format, quality, playlist } = currentOptions();
  await chrome.storage.sync.set({
    format,
    quality,
    playlist,
    token: elements.token.value.trim()
  });
}

async function init() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const url = tab && tab.url;
    if (isDownloadable(url)) {
      elements.pageUrl.value = url;
    } else {
      setStatus('Esta pagina no se puede descargar. Abre un sitio web.', 'error');
      elements.send.disabled = true;
    }

    const prefs = await chrome.storage.sync.get({
      format: 'mp4',
      quality: '1080',
      playlist: false,
      token: ''
    });
    elements.token.value = prefs.token || '';
    elements.format.value = prefs.format;
    elements.quality.value = prefs.quality;
    elements.playlist.checked = Boolean(prefs.playlist);
    if (!elements.token.value) {
      setStatus(
        'Pega el token desde Ajustes > Extensión Navegador en la app.',
        'error'
      );
    }
  } catch (error) {
    setStatus(`No se pudo leer la pagina actual: ${error.message}`, 'error');
    elements.send.disabled = true;
  }
}

[elements.token, elements.format, elements.quality, elements.playlist].forEach(
  (control) => {
    control.addEventListener('change', () => {
      savePreferences().catch(() => {});
    });
  }
);

elements.send.addEventListener('click', async () => {
  const options = currentOptions();
  if (!isDownloadable(options.url)) {
    setStatus('Pega o abre una URL valida antes de enviar.', 'error');
    return;
  }
  if (!elements.token.value.trim()) {
    setStatus(
      'Falta el token. Cópialo desde Ajustes > Extensión Navegador.',
      'error'
    );
    return;
  }

  elements.send.disabled = true;
  setStatus('Enviando a Tools Download...');
  try {
    const response = await chrome.runtime.sendMessage({
      type: 'SEND_URL',
      payload: options
    });
    if (!response || !response.ok) {
      throw new Error(
        (response && response.error) ||
          'Tools Download no pudo encolar la descarga.'
      );
    }
    setStatus('Descarga encolada. Revisa la aplicacion.', 'success');
  } catch (error) {
    setStatus(error.message, 'error');
  } finally {
    elements.send.disabled = false;
  }
});

init();
