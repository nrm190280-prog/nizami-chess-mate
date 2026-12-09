const CACHE_NAME = 'nizami-chess-v10';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './manifest.json',
  './config.js',
  './engine.js',
  './board_helpers.js',
  './trainer.js',
  './editor.js',
  './app.js',
  './online_chess.js',
  './tasks.json',
  './welcome.mp3',
  './correct.mp3',
  './wrong.mp3',
  './win.mp3',
  './logo.png',
  './emblem-128.png',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  event.respondWith(
    fetch(event.request)
      .then((res) => {
        if (res && res.status === 200 && event.request.url.startsWith(self.location.origin)) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request))
  );
});
