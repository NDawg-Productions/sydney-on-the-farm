/* Sydney's Kitchen service worker: keeps the app itself available offline. Order data is never cached here
 * (requests to the order system always go to the network); the app keeps its own last snapshot on the device. */
const CACHE = 'kitchen-v4';     // personal codes + books + fees (live is kitchen-v2; v4 was never shipped)
const SHELL = ['./', 'index.html', 'css/manage.css', 'css/books.css', 'js/books.js', 'js/books-desk.js', 'js/app.js', 'js/api.js', 'js/ops.js', 'js/config.js', 'js/icons.js', 'js/platform.js', 'js/batches.js', 'manifest.webmanifest',
  'icons/badge.svg', 'icons/icon-192.png', 'icons/apple-touch-icon.png', 'fonts/Fraunces-SoftSemiBold.woff2', 'fonts/NunitoSans-Regular.woff2', 'fonts/NunitoSans-Bold.woff2', 'fonts/NunitoSans-ExtraBold.woff2', 'fonts/Caveat-SemiBold.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || !u.pathname.startsWith(new URL('./', self.location).pathname)) return;   // order system: network only
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
