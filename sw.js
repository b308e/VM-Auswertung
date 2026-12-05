/* =====================================================================
 * sw.js – VM-Auswertung
 * ---------------------------------------------------------------------
 * Strategie: NETWORK-FIRST für alles.
 *   Online  -> immer die frische Datei vom Server, Cache wird nachgezogen
 *   Offline -> Cache als Rückfall
 * Kein Cache-First mehr: neue Dateien erscheinen sofort nach dem Hochladen,
 * ohne dass man den Cache löschen muss.
 *
 * CACHE_VERSION bei jedem Release erhöhen (z. B. vm-1.1.3).
 * Alte Caches werden beim Aktivieren entfernt.
 * ===================================================================== */
'use strict';

const CACHE_VERSION = 'vm-1.2.1';

const GRUNDDATEIEN = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './db.js',
  './disziplinen.js',
  './musterdaten.js',
  './wertung-export.js',
  './manifest.json',
  './icon.svg',
  './dsb.js',
  './bds-sp.js',
  './bds-w.js',
  './bds-sc.js'
];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_VERSION);
    /* Einzeln holen: eine fehlende Datei darf die Installation nicht kippen */
    await Promise.all(GRUNDDATEIEN.map(async url => {
      try {
        const res = await fetch(url, { cache: 'no-store' });
        if (res && res.ok) await cache.put(url, res.clone());
      } catch (_) { /* offline oder Datei fehlt – egal */ }
    }));
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE_VERSION).map(k => caches.delete(k)));
    await self.clients.claim();
    /* Allen offenen Tabs sagen: ich bin neu, bitte einmal neu laden */
    const clients = await self.clients.matchAll({ type: 'window' });
    clients.forEach(c => c.postMessage({ typ: 'sw-aktiv', version: CACHE_VERSION }));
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
      /* no-store umgeht den HTTP-Cache des Browsers */
      const fresh = await fetch(req, { cache: 'no-store' });
      if (fresh && fresh.ok) {
        const cache = await caches.open(CACHE_VERSION);
        cache.put(req, fresh.clone()).catch(() => {});
      }
      return fresh;
    } catch (_) {
      const cached = await caches.match(req, { ignoreSearch: true });
      if (cached) return cached;
      if (req.mode === 'navigate') {
        const shell = await caches.match('./index.html');
        if (shell) return shell;
      }
      return new Response('Offline und nicht im Cache: ' + url.pathname, {
        status: 504, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    }
  })());
});
