'use strict';
const CACHE_VERSION = 'vm-1.4.1';
const GRUNDDATEIEN = [
  './','./index.html','./style.css','./manifest.json','./icon.svg',
  './disziplinen.js','./db.js','./musterdaten.js','./wertung-export.js',
  './dsb.js','./bds-sp.js','./bds-w.js','./bds-sc.js',
  './js/app.js','./js/workflow.js',
  './js/core/util.js','./js/core/bus.js','./js/core/store.js',
  './js/domain/profile.js',
  './js/ui/view.js','./js/ui/render.js','./js/ui/reverse.js','./js/ui/form.js','./js/ui/modals.js','./js/ui/settings.js',
  './js/io/import-names.js','./js/io/import-profiles.js','./js/io/backup.js'
];
self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);
    await Promise.all(GRUNDDATEIEN.map(async url => {
      try { const res = await fetch(url, { cache:'no-store' }); if (res && res.ok) await cache.put(url, res.clone()); } catch {}
    }));
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE_VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
    const clients = await self.clients.matchAll({ type:'window' });
    clients.forEach(c => c.postMessage({ typ:'sw-aktiv', version:CACHE_VERSION }));
  })());
});
self.addEventListener('message', event => {
  if (event.data === 'skipWaiting' || event.data?.typ === 'skipWaiting') self.skipWaiting();
});
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    try {
      const fresh = await fetch(req, { cache:'no-store' });
      if (fresh && fresh.ok){ const cache = await caches.open(CACHE_VERSION); cache.put(req, fresh.clone()).catch(() => {}); }
      return fresh;
    } catch {
      const cached = await caches.match(req, { ignoreSearch:true });
      if (cached) return cached;
      if (req.mode === 'navigate'){ const shell = await caches.match('./index.html'); if (shell) return shell; }
      return new Response('Offline und nicht im Cache: ' + url.pathname, { status:504, headers:{ 'Content-Type':'text/plain; charset=utf-8' } });
    }
  })());
});
