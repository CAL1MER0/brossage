// Offline support: every file of the app is cached on first visit.
// Bump the version (and APP_VERSION in js/version.js) on each release so phones fetch the new files.
// A test copy in a …/preview/ folder uses its own caches (same rule as js/env.js).
const NAMESPACE = /\/preview\//.test(self.location.pathname) ? 'brossage-test' : 'brossage';
const CACHE_NAME = `${NAMESPACE}-0.2.0`;
// Voice recordings: kept across versions. Their URLs carry a fingerprint (?h=…), so a changed
// recording is a new URL; the app removes the ones no longer used (voice.js keepOffline).
const AUDIO_CACHE = `${NAMESPACE}-audio`;
// Only this copy's own old versions are removed, never the other copy's caches.
const OWN_VERSION = new RegExp(`^${NAMESPACE}-\\d`);

const ASSETS = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/app.css',
  'data/script.json',
  'audio/voices.json',
  'icons/icon.svg',
  'icons/apple-touch-icon.png',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'js/backup.js',
  'js/env.js',
  'js/journal.js',
  'js/main.js',
  'js/mouth.js',
  'js/session.js',
  'js/settings.js',
  'js/sound.js',
  'js/speech.js',
  'js/store.js',
  'js/talk.js',
  'js/time.js',
  'js/ui.js',
  'js/version.js',
  'js/voice.js',
  'js/wakelock.js',
];

self.addEventListener('install', (event) => {
  // 'reload': fetch fresh copies, never a file the phone still holds from the previous version.
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS.map((url) => new Request(url, { cache: 'reload' })))),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => OWN_VERSION.test(key) && key !== CACHE_NAME).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

/** A voice recording: from the phone if it's there, else downloaded once and kept. */
async function audioFile(request) {
  const cache = await caches.open(AUDIO_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (url.pathname.includes('/audio/') && url.pathname.endsWith('.mp3')) {
    event.respondWith(audioFile(request));
    return;
  }
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => cached || fetch(request)),
  );
});
