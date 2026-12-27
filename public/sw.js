const CACHE_VERSION = 'verba-shell-v8';
const PACK_CACHE = 'verba-packs-v8';
const AUDIO_CACHE = 'verba-audio-cache-v1';

const APP_SHELL_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icon.svg',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/pwa-maskable-512x512.png',
  '/apple-touch-icon.png',
];

function isAuthOrRedirectUrl(rawUrl) {
  if (!rawUrl) return false;
  try {
    const u = new URL(rawUrl);
    if (u.origin !== self.location.origin && (u.hostname.endsWith('vercel.com') || u.pathname.includes('sso-api'))) {
      return true;
    }
    if (u.pathname.startsWith('/.well-known/vercel') || u.pathname.startsWith('/_vercel/')) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function isCacheableSameOriginResponse(response, request) {
  if (!response) return false;
  if (!response.ok) return false;
  if (response.redirected) return false;
  if (response.type !== 'basic') return false;
  if (isAuthOrRedirectUrl(response.url)) return false;

  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  const dest = request ? request.destination : '';

  // Empêche de mettre en cache une page HTML de connexion à la place d'un JS/CSS/manifest/image
  if (
    dest &&
    dest !== 'document' &&
    contentType.includes('text/html')
  ) {
    return false;
  }

  return true;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) =>
        Promise.allSettled(
          APP_SHELL_URLS.map(async (url) => {
            try {
              const req = new Request(url, { cache: 'reload' });
              const res = await fetch(req);
              if (isCacheableSameOriginResponse(res, req)) {
                await cache.put(url, res);
              }
            } catch {
              // Ignore les échecs individuels hors ligne lors de l'installation
            }
          })
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) =>
                key !== CACHE_VERSION &&
                key !== PACK_CACHE &&
                key !== AUDIO_CACHE
            )
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (!url.protocol.startsWith('http')) return;

  // Ignore Vite HMR, websockets, endpoints API et internes Vercel
  if (
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/api/') ||
    url.pathname.includes('__vite') ||
    isAuthOrRedirectUrl(request.url)
  ) {
    return;
  }

  // Navigation requests: network-first, mais ne met JAMAIS en cache une redirection/page de connexion (ex. Vercel SSO)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then(async (response) => {
          if (isCacheableSameOriginResponse(response, request)) {
            const copy = response.clone();
            const cache = await caches.open(CACHE_VERSION);
            await cache.put('/index.html', copy);
            return response;
          }

          // Si Vercel redirige vers un écran de connexion ou renvoie 401/403,
          // privilégie la copie locale valide de l'application si elle existe.
          const cached = await caches.match('/index.html');
          if (cached && (response.redirected || response.status === 401 || response.status === 403 || isAuthOrRedirectUrl(response.url))) {
            return cached;
          }
          return response;
        })
        .catch(() => caches.match('/index.html'))
    );
    return;
  }

  // Same-origin static assets & fonts: cache-first avec garde anti-page-de-connexion
  const isSameOrigin = url.origin === self.location.origin;
  const isFont =
    url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';

  if (isSameOrigin || isFont) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) {
          return cached;
        }
        return fetch(request)
          .then((response) => {
            if (isSameOrigin) {
              if (isCacheableSameOriginResponse(response, request)) {
                const copy = response.clone();
                caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
              }
            } else if (response && (response.ok || response.type === 'opaque')) {
              const copy = response.clone();
              caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
            }
            return response;
          })
          .catch(() => {
            if (request.destination === 'document') {
              return caches.match('/index.html');
            }
            return new Response('', { status: 503, statusText: 'Hors ligne' });
          });
      })
    );
  }
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
