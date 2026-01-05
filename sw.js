// Quick MIDI Recorder - offline/PWA service worker (enhanced)
const CACHE_NAME = 'qmr-cache-v2';
const APP_SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

// ----- install: pre-cache app shell -----
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

// ----- activate: clean old caches -----
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith('qmr-cache-') && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

// ----- optional: allow page to force skipWaiting -----
self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

// ----- fetch strategy -----
// - Navigations (page loads): network-first with offline fallback to cached index.html
// - Others (icons/manifest等): cache-first（なければネット取得）
self.addEventListener('fetch', (event) => {
  const req = event.request;

  // 1) navigations: robust on GH Pages subpaths & offline reloads
  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          // Prefer fresh page
          const fresh = await fetch(req);
          // Update cache copy of index.html when successful navigation response
          const cache = await caches.open(CACHE_NAME);
          cache.put('./index.html', fresh.clone());
          return fresh;
        } catch {
          // Offline fallback to cached index.html (SPA-friendly)
          const cache = await caches.open(CACHE_NAME);
          const cached = await cache.match('./index.html');
          return cached || Response.error();
        }
      })()
    );
    return;
  }

  // 2) non-navigation: cache-first
  event.respondWith(
    caches.match(req).then((res) => {
      return (
        res ||
        fetch(req).then((netRes) => {
          // (optional) put a copy into cache when same-origin
          try {
            const url = new URL(req.url);
            if (url.origin === location.origin) {
              caches.open(CACHE_NAME).then((cache) => cache.put(req, netRes.clone()));
            }
          } catch {}
          return netRes;
        })
      );
    })
  );
});
