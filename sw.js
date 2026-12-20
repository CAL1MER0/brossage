// Offline support: every file of the app is cached on first visit.
// Bump the version (and APP_VERSION in js/version.js) on each release so phones fetch the new files.
const CACHE_NAME = 'brossage-0.1.0';

const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'data/sequence.json',
  'icons/icon.svg',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'js/backup.js',
  'js/journal.js',
  'js/main.js',
  'js/mouth.js',
  'js/session.js',
  'js/settings.js',
  'js/sound.js',
  'js/speech.js',
  'js/store.js',
  'js/time.js',
  'js/ui.js',
  'js/version.js',
  'js/wakelock.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => cached || fetch(request)),
  );
});
