/* =====================================================================
 * db.js  –  VM-Auswertung · Datei 2 von 8
 * ---------------------------------------------------------------------
 * Persistenz-Schicht (IndexedDB, mit localStorage-Fallback).
 *
 * Stores:
 *   schuetzen     { id, name, nameKey, angelegt }
 *                 Index 'nameKey' (unique) → Duplikat-Schutz
 *   ergebnisse    { id, schuetzeId, schuetzeName, disziplinId, wert,
 *                   info, datum }
 *                 Index 'paar' = [schuetzeId, disziplinId]
 *   einstellungen { key, value, geaendert }   (Key-Value)
 *
 * API (alles async, window.DB):
 *   init, getAll, get, add, put, delete, clear, count, bulkAdd,
 *   getOrCreateSchuetze, importSchuetzenList, findErgebnis,
 *   getEinstellungen, setEinstellung, setEinstellungen,
 *   exportAll, importAll, resetErgebnisse, resetAlles, diagnose
 *
 * Besonderheiten:
 *   • delete() liefert den gelöschten Datensatz zurück → Undo möglich
 *   • Fallback auf localStorage, wenn IndexedDB blockiert ist
 *     (z. B. restriktiver Privatmodus) – App bleibt funktionsfähig
 *   • navigator.storage.persist() verhindert Browser-Löschdruck
 * ===================================================================== */
'use strict';

const DB = (() => {
  const DB_NAME    = 'vm-auswertung';
  const DB_VERSION = 1;
  const STORES     = ['schuetzen', 'ergebnisse', 'einstellungen'];
  const FB_PREFIX  = 'vm-fb-';

  let _db = null;
  let _mode = 'idb';            // 'idb' | 'fallback'
  let _openPromise = null;
  const _fbMem = {};            // In-Memory-Spiegel für den Fallback

  /* ---------- kleine Helfer ---------- */
  const normName = n => String(n || '').trim().replace(/\s+/g, ' ');
  const nameKey  = n => normName(n).toLocaleLowerCase('de');
  const clone    = x => (typeof structuredClone === 'function'
    ? structuredClone(x) : JSON.parse(JSON.stringify(x)));

  function reqPromise(req) {
    return new Promise((res, rej) => {
      req.onsuccess = () => res(req.result);
      req.onerror   = () => rej(req.error);
    });
  }

  function txDone(tx) {
    return new Promise((res, rej) => {
      tx.oncomplete = () => res();
      tx.onabort    = () => rej(tx.error || new Error('Transaktion abgebrochen'));
      tx.onerror    = () => rej(tx.error || new Error('Transaktionsfehler'));
    });
  }

  /* ---------- Fallback (localStorage, best-effort) ---------- */
  function useFallback(grund) {
    _mode = 'fallback';
    console.warn('[DB] localStorage-Fallback aktiv:', grund);
    return false;
  }
  function fbLoad(store) {
    if (_fbMem[store]) return _fbMem[store];
    try { _fbMem[store] = JSON.parse(localStorage.getItem(FB_PREFIX + store)) || []; }
    catch { _fbMem[store] = []; }
    return _fbMem[store];
  }
  function fbSave(store, arr) {
    _fbMem[store] = arr;
    try { localStorage.setItem(FB_PREFIX + store, JSON.stringify(arr)); } catch { /* nur RAM */ }
  }
  function fbNextId(store) {
    const k = store + '-seq';
    if (typeof _fbMem[k] !== 'number') {
      _fbMem[k] = parseInt(localStorage.getItem(FB_PREFIX + k), 10) || 0;
    }
    _fbMem[k] += 1;
    try { localStorage.setItem(FB_PREFIX + k, String(_fbMem[k])); } catch { /* nur RAM */ }
    return _fbMem[k];
  }

  /* ---------- Öffnen / Schema ---------- */
  function open() {
    if (_openPromise) return _openPromise;
    _openPromise = new Promise(resolve => {
      if (!('indexedDB' in window)) return resolve(useFallback('IndexedDB nicht verfügbar'));
      let req;
      try { req = indexedDB.open(DB_NAME, DB_VERSION); }
      catch (e) { return resolve(useFallback(e.message)); }

      req.onupgradeneeded = e => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('schuetzen')) {
          const s = db.createObjectStore('schuetzen', { keyPath: 'id', autoIncrement: true });
          s.createIndex('name',    'name',    { unique: false });
          s.createIndex('nameKey', 'nameKey', { unique: true });
        }
        if (!db.objectStoreNames.contains('ergebnisse')) {
          const r = db.createObjectStore('ergebnisse', { keyPath: 'id', autoIncrement: true });
          r.createIndex('disziplinId', 'disziplinId');
          r.createIndex('schuetzeId',  'schuetzeId');
          r.createIndex('paar',        ['schuetzeId', 'disziplinId']);
          r.createIndex('datum',       'datum');
        }
        if (!db.objectStoreNames.contains('einstellungen')) {
          db.createObjectStore('einstellungen', { keyPath: 'key' });
        }
      };
      req.onsuccess = () => {
        _db = req.result;
        _db.onversionchange = () => { _db.close(); _db = null; _openPromise = null; };
        _mode = 'idb';
        resolve(true);
      };
      req.onerror = () => resolve(useFallback(req.error?.message || 'open fehlgeschlagen'));
    });
    return _openPromise;
  }

  async function init() {
    await open();
    try { if (navigator.storage?.persist) await navigator.storage.persist(); } catch { /* egal */ }
    return diagnose();
  }

  /* ---------- Validierung an der Grenze ---------- */
  function prepare(store, value) {
    const v = { ...value };
    if (store === 'schuetzen') {
      v.name = normName(v.name);
      if (!v.name) throw new Error('Name darf nicht leer sein');
      v.nameKey = nameKey(v.name);
      if (!v.angelegt) v.angelegt = new Date().toISOString();
    }
    if (store === 'ergebnisse') {
      v.wert = Number(v.wert);
      if (!Number.isFinite(v.wert)) throw new Error('Ungültiger Ergebniswert');
      if (!v.schuetzeId || !v.disziplinId) throw new Error('Schütze und Disziplin sind Pflicht');
      if (!v.datum) v.datum = new Date().toISOString();
    }
    return v;
  }

  /* ---------- CRUD ---------- */
  async function getAll(store) {
    await open();
    if (_mode === 'fallback') return clone(fbLoad(store));
    return reqPromise(_db.transaction(store).objectStore(store).getAll());
  }

  async function get(store, key) {
    await open();
    if (_mode === 'fallback') {
      const kf = store === 'einstellungen' ? 'key' : 'id';
      const rec = fbLoad(store).find(r => r[kf] === key);
      return rec ? clone(rec) : null;
    }
    return (await reqPromise(_db.transaction(store).objectStore(store).get(key))) || null;
  }

  async function add(store, value) {
    await open();
    const v = prepare(store, value);
    if (_mode === 'fallback') {
      if (store === 'einstellungen') return put(store, v);
      const arr = fbLoad(store);
      if (store === 'schuetzen' && arr.some(r => r.nameKey === v.nameKey)) {
        throw new Error('Schütze existiert bereits: ' + v.name);
      }
      v.id = fbNextId(store);
      arr.push(v); fbSave(store, arr);
      return v.id;
    }
    const tx = _db.transaction(store, 'readwrite');
    const os = tx.objectStore(store);
    const id = await reqPromise(store === 'einstellungen' ? os.put(v) : os.add(v));
    await txDone(tx);
    return id;
  }

  async function put(store, value) {
    await open();
    const v = (store === 'einstellungen') ? { ...value } : prepare(store, value);
    if (_mode === 'fallback') {
      const arr = fbLoad(store);
      const kf = store === 'einstellungen' ? 'key' : 'id';
      const i = arr.findIndex(r => r[kf] === v[kf]);
      if (i >= 0) arr[i] = v; else arr.push(v);
      fbSave(store, arr);
      return v[kf];
    }
    const tx = _db.transaction(store, 'readwrite');
    const key = await reqPromise(tx.objectStore(store).put(v));
    await txDone(tx);
    return key;
  }

  /* Löschen MIT Rückgabe des Datensatzes → Undo per DB.put möglich */
  async function remove(store, key) {
    await open();
    if (_mode === 'fallback') {
      const arr = fbLoad(store);
      const kf = store === 'einstellungen' ? 'key' : 'id';
      const i = arr.findIndex(r => r[kf] === key);
      if (i < 0) return null;
      const rec = arr.splice(i, 1)[0];
      fbSave(store, arr);
      return rec;
    }
    const tx = _db.transaction(store, 'readwrite');
    const os = tx.objectStore(store);
    const rec = (await reqPromise(os.get(key))) || null;
    if (rec) os.delete(key);
    await txDone(tx);
    return rec;
  }

  async function clear(store) {
    await open();
    if (_mode === 'fallback') { fbSave(store, []); return; }
    const tx = _db.transaction(store, 'readwrite');
    tx.objectStore(store).clear();
    await txDone(tx);
  }

  async function count(store) {
    await open();
    if (_mode === 'fallback') return fbLoad(store).length;
    return reqPromise(_db.transaction(store).objectStore(store).count());
  }

  async function bulkAdd(store, values) {
    if (!values.length) return [];
    await open();
    if (_mode === 'fallback') {
      const ids = [];
      for (const v of values) ids.push(await add(store, v));
      return ids;
    }
    const tx = _db.transaction(store, 'readwrite');
    const os = tx.objectStore(store);
    const ids = [];
    for (const value of values) {
      const req = os.add(prepare(store, value));
      req.onsuccess = () => ids.push(req.result);
    }
    await txDone(tx);
    return ids;
  }

  /* ---------- Schützen: Dedupe & Import ---------- */
  async function getOrCreateSchuetze(name) {
    await open();
    const clean = normName(name);
    if (!clean) throw new Error('Name darf nicht leer sein');
    const key = nameKey(clean);

    if (_mode === 'fallback') {
      const found = fbLoad('schuetzen').find(r => r.nameKey === key);
      if (found) return { schuetze: clone(found), neu: false };
      const id = await add('schuetzen', { name: clean });
      return { schuetze: { id, name: clean, nameKey: key }, neu: true };
    }

    const tx = _db.transaction('schuetzen', 'readwrite');
    const os = tx.objectStore('schuetzen');
    const existing = await reqPromise(os.index('nameKey').get(key));
    if (existing) { await txDone(tx); return { schuetze: existing, neu: false }; }
    try {
      const rec = { name: clean, nameKey: key, angelegt: new Date().toISOString() };
      const id = await reqPromise(os.add(rec));
      await txDone(tx);
      return { schuetze: { ...rec, id }, neu: true };
    } catch (e) {
      // Konkurrenzzugriff (zweiter Tab): Unique-Index → nochmal lesen
      const again = await reqPromise(
        _db.transaction('schuetzen').objectStore('schuetzen').index('nameKey').get(key));
      if (again) return { schuetze: again, neu: false };
      throw e;
    }
  }

  async function importSchuetzenList(namen) {
    const gesehen = new Set();
    let neu = 0, vorhanden = 0, uebersprungen = 0;
    for (const raw of namen) {
      const clean = normName(raw);
      const k = nameKey(clean);
      if (!clean || gesehen.has(k)) { uebersprungen++; continue; }
      gesehen.add(k);
      const r = await getOrCreateSchuetze(clean);
      r.neu ? neu++ : vorhanden++;
    }
    return { neu, vorhanden, uebersprungen, gesamt: gesehen.size };
  }

  /* ---------- Ergebnisse: Doppelstart prüfen ---------- */
  async function findErgebnis(schuetzeId, disziplinId) {
    await open();
    if (_mode === 'fallback') {
      return clone(fbLoad('ergebnisse')
        .find(r => r.schuetzeId === schuetzeId && r.disziplinId === disziplinId)) || null;
    }
    const req = _db.transaction('ergebnisse').objectStore('ergebnisse')
      .index('paar').get([schuetzeId, disziplinId]);
    return (await reqPromise(req)) || null;
  }

  /* ---------- Einstellungen ---------- */
  async function getEinstellungen() {
    const rows = await getAll('einstellungen');
    const out = {};
    for (const r of rows) out[r.key] = r.value;
    return out;
  }

  async function setEinstellung(key, value) {
    return put('einstellungen', { key, value, geaendert: new Date().toISOString() });
  }

  async function setEinstellungen(obj) {
    await open();
    const zeit = new Date().toISOString();
    if (_mode === 'fallback') {
      for (const [key, value] of Object.entries(obj)) await put('einstellungen', { key, value, geaendert: zeit });
      return;
    }
    const tx = _db.transaction('einstellungen', 'readwrite');
    const os = tx.objectStore('einstellungen');
    for (const [key, value] of Object.entries(obj)) os.put({ key, value, geaendert: zeit });
    await txDone(tx);
  }

  /* ---------- Backup / Restore ---------- */
  async function exportAll() {
    const [schuetzen, ergebnisse, einstellungen] = await Promise.all([
      getAll('schuetzen'), getAll('ergebnisse'), getEinstellungen()
    ]);
    return {
      app: 'vm-auswertung', version: 1,
      exportDatum: new Date().toISOString(),
      schuetzen, ergebnisse, einstellungen
    };
  }

  async function importAll(data, { replace = true } = {}) {
    if (!data || !Array.isArray(data.schuetzen) || !Array.isArray(data.ergebnisse)) {
      throw new Error('Ungültiges Backup-Format (schuetzen/ergebnisse fehlen)');
    }
    await open();
    if (replace) { for (const s of STORES) await clear(s); }

    // Schützen deduplizieren (nameKey), IDs bleiben erhalten
    const seen = new Set(); const schuetzen = [];
    for (const s of data.schuetzen) {
      const name = normName(s.name); const k = nameKey(name);
      if (!name || seen.has(k)) continue;
      seen.add(k);
      schuetzen.push({ ...s, name, nameKey: k });
    }
    const ergebnisse = data.ergebnisse
      .map(r => ({ ...r, wert: Number(r.wert) }))
      .filter(r => Number.isFinite(r.wert) && r.schuetzeId && r.disziplinId);

    await bulkAdd('schuetzen', schuetzen);
    await bulkAdd('ergebnisse', ergebnisse);
    if (data.einstellungen && typeof data.einstellungen === 'object') {
      await setEinstellungen(data.einstellungen);
    }
    return { schuetzen: schuetzen.length, ergebnisse: ergebnisse.length };
  }

  async function resetAlles() { for (const s of STORES) await clear(s); }

  /* ---------- Diagnose ---------- */
  async function diagnose() {
    await open();
    const counts = {};
    for (const s of STORES) counts[s] = await count(s);
    let persistiert = null, quota = null;
    try {
      if (navigator.storage?.persisted) persistiert = await navigator.storage.persisted();
      if (navigator.storage?.estimate) {
        const e = await navigator.storage.estimate();
        quota = { usage: e.usage, quota: e.quota };
      }
    } catch { /* optional */ }
    return { modus: _mode, counts, persistiert, quota };
  }

  /* ---------- Öffentliche API ---------- */
  return {
    init, getAll, get, add, put,
    delete: remove,
    restore: put,                       // Undo: gelöschten Datensatz zurücklegen
    clear, count, bulkAdd,
    getOrCreateSchuetze, importSchuetzenList, findErgebnis,
    getEinstellungen, setEinstellung, setEinstellungen,
    exportAll, importAll,
    resetErgebnisse: () => clear('ergebnisse'),
    resetAlles, diagnose,
    get modus() { return _mode; }
  };
})();

window.DB = DB;