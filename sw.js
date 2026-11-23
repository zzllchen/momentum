/*
 * Momentum service worker — makes the app open instantly and work offline.
 * Strategy: serve from cache first, refresh the cache in the background
 * (stale-while-revalidate). Bump VERSION whenever you ship changes.
 * On localhost it goes network-first so edits show up on a normal reload.
 */
const VERSION = 'momentum-v1';
const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/util.js',
  'js/icons.js',
  'js/parse.js',
  'js/sample.js',
  'js/store.js',
  'js/ui.js',
  'js/charts.js',
  'js/views/tasks.js',
  'js/views/overview.js',
  'js/views/goals.js',
  'js/views/revenue.js',
  'js/views/roadmap.js',
  'js/views/settings.js',
  'js/app.js',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/apple-touch-icon.png',
];
const DEV = ['localhost', '127.0.0.1', '[::1]'].includes(self.location.hostname);

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const isPage = req.mode === 'navigate';
  const key = isPage ? 'index.html' : req;

  const network = fetch(req)
    .then((res) => {
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(VERSION).then((c) => c.put(key, copy));
      }
      return res;
    })
    .catch(() => null);

  if (DEV) {
    e.respondWith(network.then((res) => res || caches.match(key)));
    return;
  }
  e.respondWith(
    caches.match(key).then((cached) => {
      if (cached) {
        e.waitUntil(network);
        return cached;
      }
      return network.then((res) => res || caches.match('index.html'));
    })
  );
});
