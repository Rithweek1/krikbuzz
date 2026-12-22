const trimSlash = (url) => (url || '').trim().replace(/\/+$/, '');
const ensureApiBase = (url) => {
  const clean = trimSlash(url);
  if (!clean) return '';
  return clean.endsWith('/api') ? clean : `${clean}/api`;
};

const rawApi = ensureApiBase(import.meta.env.VITE_API_URL);
const rawWs = trimSlash(import.meta.env.VITE_WS_URL);

export const API_URL =
  rawApi || (import.meta.env.DEV ? 'http://localhost:5000/api' : '');

const deriveWsFromApi = (apiUrl) => {
  if (!apiUrl) return '';
  try {
    const parsed = new URL(apiUrl);
    const protocol = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${parsed.host}`;
  } catch {
    return '';
  }
};

const normalizeWs = (wsUrl) => {
  if (!wsUrl) return '';
  if (typeof window !== 'undefined' && window.location.protocol === 'https:' && wsUrl.startsWith('ws://')) {
    return `wss://${wsUrl.slice(5)}`;
  }
  return wsUrl;
};

export const WS_BASE =
  normalizeWs(rawWs) ||
  deriveWsFromApi(API_URL) ||
  (import.meta.env.DEV ? 'ws://localhost:5000' : '');
