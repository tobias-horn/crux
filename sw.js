// Bump VERSION on every deploy so installed apps drop the old cache.
// The service worker never touches app data (IndexedDB / localStorage).
const VERSION = 'crux-v4';
const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'js/app.js',
  'js/store.js',
  'js/grades.js',
  'js/dates.js',
  'js/chart.js',
  'js/backup.js',
  'js/form.js',
  'js/data/db.js',
  'js/data/repo.js',
  'js/data/schema.js',
  'js/pages/log.js',
  'js/pages/progress.js',
  'js/pages/edit.js',
  'vendor/framework7/framework7-bundle.min.css',
  'vendor/framework7/framework7-bundle.min.js',
  'icons/icon.svg',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
];

self.addEventListener('install', (e) => {
  // Cache files one by one so a single missing file can't break the install.
  e.waitUntil(
    caches
      .open(VERSION)
      .then((c) => Promise.allSettled(ASSETS.map((a) => c.add(new Request(a, { cache: 'reload' })))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Network first (always the latest code when online), cache as offline fallback.
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  // Revalidate with the server (cheap 304s) instead of trusting the HTTP cache.
  // A navigate-mode request can't be re-initialised, so rebuild it from its URL.
  const fresh =
    request.mode === 'navigate'
      ? new Request(request.url, { cache: 'no-cache', credentials: 'same-origin' })
      : new Request(request, { cache: 'no-cache' });
  e.respondWith(
    fetch(fresh)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(VERSION).then((c) => c.put(request, copy));
        }
        return res;
      })
      .catch(() =>
        caches
          .match(request, { ignoreSearch: true })
          .then((r) => r || (request.mode === 'navigate' ? caches.match('index.html') : Response.error())),
      ),
  );
});
