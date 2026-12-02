/* =====================================================================
 * sw.js  –  VM-Auswertung · Datei 8 von 8
 * ---------------------------------------------------------------------
 * Offline-Cache für die App UND die vier Original-Quelldateien.
 *
 * Strategie:
 *   App-Hülle (html/css/js)  stale-while-revalidate
 *                            → startet sofort aus dem Cache, holt im
 *                              Hintergrund die neue Fassung
 *   Quelldateien (dsb/bds-*) cache-first mit Netz-Fallback
 *                            → ändern sich selten (Verbandsstände)
 *   Navigation               Netzwerk zuerst, Offline-Fallback index.html
 *   alles andere             Cache zuerst, sonst Netz
 *
 * Daten (IndexedDB/localStorage) fasst der SW NIE an – ein Cache-Update
 * löscht keine Ergebnisse.
 *
 * Versionierung: CACHE_VERSION hochzählen, wenn Dateien geändert werden.
 * Alte Caches werden beim Aktivieren entfernt.
 * ===================================================================== */
'use strict';

const CACHE_VERSION = 'v1.0.9';
const CACHE_NAME = `vm-auswertung-${CACHE_VERSION}`;

/* App-Hülle – muss vollständig vorhanden sein, sonst kein Offline-Start */
const APP_SHELL = [
  './',
  './index.html',
  './style.css',
  './disziplinen.js',
  './db.js',
  './musterdaten.js',
  './export.js',
  './app.js',
  './manifest.json',
  './icon.svg',
  './icon-maskable.svg'
];

/* Originaldateien der Verbände – bleiben unverändert im Ordner */
const QUELLDATEIEN = [
  './dsb.js',
  './bds-sp.js',
  './bds-w.js',
  './bds-sc.js'
];

/* Optional: fehlen diese, soll die Installation nicht scheitern */
const OPTIONAL = ['./icon-192.png', './icon-512.png'];

const QUELL_SET = new Set(QUELLDATEIEN.map(p => new URL(p, self.location).pathname));

/* ---------- Installation ---------- */
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);

    // Pflichtdateien: einzeln laden, damit eine fehlende Datei nicht
    // die ganze Installation kippt – Fehler wird nur protokolliert.
    const pflicht = [...APP_SHELL, ...QUELLDATEIEN];
    const ergebnisse = await Promise.allSettled(
      pflicht.map(async url => {
        const res = await fetch(url, { cache: 'no-cache' });
        if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
        await cache.put(url, res.clone());
      })
    );
    const fehlend = ergebnisse
      .map((r, i) => (r.status === 'rejected' ? pflicht[i] : null))
      .filter(Boolean);
    if (fehlend.length) console.warn('[SW] nicht gecacht:', fehlend);

    await Promise.allSettled(OPTIONAL.map(async url => {
      const res = await fetch(url);
      if (res.ok) await cache.put(url, res.clone());
    }));

    // Sofort aktivieren – Nutzer soll nicht auf einen Tab-Wechsel warten müssen
    await self.skipWaiting();
  })());
});

/* ---------- Aktivierung ---------- */
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const namen = await caches.keys();
    await Promise.all(
      namen
        .filter(n => n.startsWith('vm-auswertung-') && n !== CACHE_NAME)
        .map(n => caches.delete(n))
    );
    await self.clients.claim();
  })());
});

/* ---------- Nachrichten von der Seite ---------- */
self.addEventListener('message', event => {
  const msg = event.data || {};
  if (msg.typ === 'skipWaiting') self.skipWaiting();

  if (msg.typ === 'cacheStatus') {
    event.waitUntil((async () => {
      const cache = await caches.open(CACHE_NAME);
      const alle = [...APP_SHELL, ...QUELLDATEIEN];
      const treffer = await Promise.all(alle.map(u => cache.match(u)));
      const status = {
        version: CACHE_VERSION,
        bereit: treffer.every(Boolean),
        fehlend: alle.filter((_, i) => !treffer[i])
      };
      const clients = await self.clients.matchAll({ includeUncontrolled: true });
      clients.forEach(c => c.postMessage({ typ: 'cacheStatus', status }));
    })());
  }
});

/* ---------- Fetch ---------- */
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;   // keine Fremd-Requests

  // Navigation: Netz zuerst, offline auf die App-Hülle zurückfallen
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const frisch = await fetch(req);
        const cache = await caches.open(CACHE_NAME);
        cache.put('./index.html', frisch.clone());
        return frisch;
      } catch {
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match('./index.html')) ||
               (await cache.match('./')) ||
               new Response('Offline und kein Cache vorhanden.', {
                 status: 503, headers: { 'Content-Type': 'text/plain;charset=utf-8' }
               });
      }
    })());
    return;
  }

  // Quelldateien: cache-first (Verbandsstände ändern sich selten)
  if (QUELL_SET.has(url.pathname)) {
    event.respondWith(cacheFirst(req));
    return;
  }

  // App-Hülle und alles übrige: stale-while-revalidate
  event.respondWith(staleWhileRevalidate(req));
});

async function cacheFirst(req) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(req, { ignoreSearch: true });
  if (cached) return cached;
  try {
    const frisch = await fetch(req);
    if (frisch && frisch.ok) cache.put(req, frisch.clone());
    return frisch;
  } catch {
    return new Response('// Quelle offline nicht verfügbar', {
      status: 504, headers: { 'Content-Type': 'application/javascript;charset=utf-8' }
    });
  }
}

async function staleWhileRevalidate(req) {
  const cache = await caches.open(CACHE_NAME);
  const cached = await cache.match(req, { ignoreSearch: true });

  const netz = fetch(req).then(res => {
    if (res && res.ok && res.type === 'basic') cache.put(req, res.clone());
    return res;
  }).catch(() => null);

  if (cached) {
    // Aktualisierung läuft im Hintergrund weiter
    return cached;
  }
  const frisch = await netz;
  return frisch || new Response('Offline nicht verfügbar', {
    status: 504, headers: { 'Content-Type': 'text/plain;charset=utf-8' }
  });
}
