const CACHE_NAME = 'myalltools-core-v4';
const PRECACHE_URLS = [
  '/',
  '/manifest.webmanifest',
  '/assets/aistudio/354e1a20-f73e-11f1-9b8f-9df2fb38d813_1dc74947.png',
];

const ASSET_EXT_RE = /\.(?:js|mjs|css|wasm|bcmap|pfb|png|jpg|jpeg|webp|svg|ico|json|webmanifest)$/i;

function isCacheableResponse(reqUrl, res) {
  if (!res || res.status !== 200 || res.type !== 'basic') return false;
  const ct = res.headers.get('content-type') || '';
  if (ASSET_EXT_RE.test(reqUrl.pathname) && ct.includes('text/html')) {
    return false;
  }
  return true;
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (
    req.mode === 'navigate' ||
    url.pathname.startsWith('/assets/') ||
    url.pathname.startsWith('/wasm/') ||
    url.pathname.startsWith('/pdfjs/')
  ) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (isCacheableResponse(url, res)) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || (req.mode === 'navigate' ? caches.match('/') : undefined)))
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (isCacheableResponse(url, res)) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
        }
        return res;
      });
    })
  );
});
