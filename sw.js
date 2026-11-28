const CACHE_NAME = 'vm-auswertung-v1.01';
const ASSETS = [
  '/index.html',
  '/style.css',
  '/app.js',
  '/db.js',
  '/disziplinen.js',
  '/manifest.json'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(ASSETS))
  );
});

self.addEventListener('fetch', e => {
  e.respondWith(
    caches.match(e.request).then(cached => cached || fetch(e.request))
  );
});

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/sw.js');
}