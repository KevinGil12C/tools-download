'use strict';

const BRIDGE_URL = 'http://127.0.0.1:48921';
const REQUEST_TIMEOUT_MS = 5000;

function appOfflineMessage() {
  return 'No se pudo conectar con Tools Download. Abre la aplicacion e intentalo de nuevo.';
}

function showBadge(ok) {
  if (!chrome.action || typeof chrome.action.setBadgeText !== 'function') {
    return;
  }
  chrome.action.setBadgeText({ text: ok ? 'OK' : '!' });
  setTimeout(() => {
    chrome.action.setBadgeText({ text: '' });
  }, 1800);
}

async function sendDownload(payload) {
  const url = typeof payload.url === 'string' ? payload.url.trim() : '';
  if (!url) {
    return { ok: false, error: 'La pestaña no tiene una URL valida.' };
  }

  const prefs = await chrome.storage.sync.get({ token: '' });
  const token = typeof prefs.token === 'string' ? prefs.token.trim() : '';
  if (!token) {
    return {
      ok: false,
      error:
        'Falta el token del puente. Copialo desde Ajustes > Extensión Navegador.'
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch(`${BRIDGE_URL}/download`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Bridge-Token': token
      },
      body: JSON.stringify({
        url,
        format: payload.format || 'mp4',
        quality: payload.quality || '1080',
        playlist: Boolean(payload.playlist),
        compatibility: payload.compatibility !== false
      }),
      signal: controller.signal
    });

    let data = null;
    try {
      data = await response.json();
    } catch (_error) {
      data = null;
    }

    if (!response.ok || !data || !data.ok) {
      return {
        ok: false,
        error: (data && data.error) || 'Tools Download rechazo la solicitud.'
      };
    }

    return {
      ok: true,
      id: data.id,
      statusUrl: `${BRIDGE_URL}${data.statusUrl || `/status/${data.id}`}`
    };
  } catch (error) {
    const offline =
      error.name === 'AbortError' ||
      error.name === 'TypeError' ||
      error.name === 'FetchError';
    return {
      ok: false,
      error: offline
        ? appOfflineMessage()
        : `No se pudo enviar la descarga: ${error.message}`
    };
  } finally {
    clearTimeout(timer);
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== 'SEND_URL') {
    return false;
  }

  sendDownload(message.payload || {})
    .then((result) => {
      showBadge(result.ok);
      sendResponse(result);
    })
    .catch((error) => {
      sendResponse({ ok: false, error: error.message });
    });

  return true;
});
