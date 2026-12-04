/* Service worker: app shell cache-first, products.json network-first, offline page fallback. */
const VERSION = 'sotf-direct-v10';
const SHELL = [
  '/app/', '/app/index.html', '/app/offline.html', '/app/manifest.webmanifest', '/app/favicon.ico',
  '/app/css/app.css', '/app/js/app.js', '/app/js/api.js', '/app/js/store.js', '/app/js/config.js',
  '/app/img/badge-clean.svg', '/app/img/badge-hero.webp', '/app/img/cookie-swirl.webp', '/app/img/pop-hand.webp', '/app/img/pops-rows.webp', '/app/img/pops-tray.webp',
  '/app/img/cookie-swirl-sm.webp', '/app/img/pop-hand-sm.webp', '/app/img/pops-rows-sm.webp', '/app/img/pops-tray-sm.webp',
  '/app/icons/icon-192.png', '/app/icons/icon-512.png', '/app/icons/maskable-512.png', '/app/icons/apple-touch-icon.png', '/app/icons/icon-32.png',
  '/app/fonts/Fraunces-SoftSemiBold.woff2', '/app/fonts/NunitoSans-Regular.woff2', '/app/fonts/NunitoSans-SemiBold.woff2', '/app/fonts/NunitoSans-Bold.woff2', '/app/fonts/NunitoSans-ExtraBold.woff2', '/app/fonts/Caveat-SemiBold.woff2',
  '/app/data/products.json'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return; // API calls (Apps Script) go straight to the network

  if (url.pathname.endsWith('/data/products.json') || url.pathname.endsWith('/js/config.js')) {   // network-first (menu + settings)
    e.respondWith(fetch(req).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); return r; })
      .catch(() => caches.match(req, { ignoreSearch: true })));
    return;
  }
  if (req.mode === 'navigate') {                                // network-first for pages, then cached shell, then offline page
    const isShell = url.pathname === '/app/' || url.pathname === '/app/index.html';
    e.respondWith(fetch(req).catch(async () => (await caches.match(req, { ignoreSearch: true })) ||
      (isShell && await caches.match('/app/index.html')) || caches.match('/app/offline.html')));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {   // cache-first for the shell, fill on demand
    if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return r;
  }).catch(() => req.destination === 'document' ? caches.match('/app/offline.html') : Response.error())));
});
