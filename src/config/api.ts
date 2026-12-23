const SERVER_URL_STORAGE_KEY = 'kastil_chess_server_url_v1';

/**
 * Validates an optional custom server URL for Capacitor APK builds.
 * Allows empty string '' (relative `/api/...` on Cloudflare Pages Web)
 * or valid http:// / https:// origin URLs.
 */
export function validateServerUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return 'URL server harus diawali https:// atau http://';
    }
    if (!parsed.hostname) {
      return 'Hostname URL server tidak valid.';
    }
    return null;
  } catch {
    return 'Format URL tidak valid. Contoh: https://kastil-chess.pages.dev';
  }
}

export function normalizeServerUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return '';
    }
    return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
  } catch {
    return '';
  }
}

/**
 * Reads custom API server URL from localStorage.
 * Defaults to '' so Cloudflare Pages Web hits relative `/api/...` endpoints
 * without needing any build-time environment variable (`import.meta.env`).
 */
export function getApiBaseUrl(): string {
  if (typeof window === 'undefined') return '';
  try {
    const saved = window.localStorage.getItem(SERVER_URL_STORAGE_KEY) || '';
    return normalizeServerUrl(saved);
  } catch {
    return '';
  }
}

export function setApiBaseUrl(raw: string): string {
  const normalized = normalizeServerUrl(raw);
  if (typeof window !== 'undefined') {
    try {
      if (!normalized) {
        window.localStorage.removeItem(SERVER_URL_STORAGE_KEY);
      } else {
        window.localStorage.setItem(SERVER_URL_STORAGE_KEY, normalized);
      }
    } catch {
      // Ignore storage restrictions
    }
  }
  return normalized;
}

export function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${getApiBaseUrl()}${normalizedPath}`;
}
