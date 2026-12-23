/**
 * Hybrid API base URL configuration:
 * - Web (Cloudflare Pages): leave VITE_API_BASE_URL empty so requests hit `/api/...`
 * - Mobile APK (Capacitor): set VITE_API_BASE_URL="https://your-app.pages.dev"
 */
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export function buildApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}
