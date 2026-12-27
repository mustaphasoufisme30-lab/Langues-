/**
 * Détecteurs purs de l'environnement d'installation PWA (testables avec node:test).
 */
export function detectInAppWebView(userAgent: string): boolean {
  const ua = (userAgent || '').toLowerCase();
  if (!ua) return false;
  // Android WebView standard (; wv) ou navigateurs embarqués courants
  return (
    /;\s*wv\)/.test(ua) ||
    /\bversion\/[\d.]+\s+chrome\/[\d.]+\s+mobile\b/.test(ua) ||
    /(fban|fbav|instagram|line\/|whatsapp|micromessenger|snapchat|tiktok|gsa\/)/.test(
      ua
    )
  );
}

export function detectAndroid(userAgent: string): boolean {
  return /android/i.test(userAgent || '');
}

export function detectIOS(userAgent: string): boolean {
  return /iphone|ipad|ipod/i.test(userAgent || '');
}

export function buildChromeIntentUrl(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    const scheme = u.protocol.replace(':', '');
    return `intent://${u.host}${u.pathname}${u.search}${u.hash}#Intent;scheme=${scheme};package=com.android.chrome;end`;
  } catch {
    return null;
  }
}

export function isValidWebManifestJson(data: unknown): boolean {
  if (!data || typeof data !== 'object') return false;
  const m = data as Record<string, unknown>;
  return (
    typeof m.name === 'string' &&
    m.name.trim().length > 0 &&
    typeof m.start_url === 'string' &&
    (m.display === 'standalone' ||
      m.display === 'fullscreen' ||
      m.display === 'minimal-ui') &&
    Array.isArray(m.icons) &&
    m.icons.length > 0
  );
}
