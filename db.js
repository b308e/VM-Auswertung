/* =====================================================================
 * db.js – VM-Auswertung · lokale Datenbank (IndexedDB)
 * ---------------------------------------------------------------------
 * Ersetzt die alte Fassung vollständig.
 *
 * Neu:
 *   • DB_VERSION = 10  → erzwingt Schema-Upgrade bei vorhandenen Datenbanken
 *   • ensureSchema()   → legt fehlende Stores/Indexe idempotent an
 *   • Selbstheilung    → fehlt nach dem Öffnen ein Store, wird die DB
 *                        einmalig neu aufgebaut statt abzustürzen
 *   • storeReady()     → EINE zentrale Schutzfunktion für alle Zugriffe
 *                        (ersetzt die 14 Einzel-Einschübe)
 *
 * API (window.DB, alles async):
 *   init, getAll, get, add, put, delete, restore, clear, count, bulkAdd,
 *   getOrCreateSchuetze, importSchuetzenList, findErgebnis,
 *   getEinstellungen, setEinstellung, setEinstellungen,
 *   exportAll, importAll, resetErgebnisse, resetAlles, diagnose
 * ===================================================================== */
'use strict';

const DB = (() => {

  const NAME    = 'vm-auswertung';
  const VERSION = 10;
  const STORES  = ['schuetzen', 'ergebnisse', 'einstellungen'];

  let db = null;
  let opening = null;
  let repaired = false;

  /* ---------- Helfer ---------- */
  const cleanName = s => String(s || '').trim().replace(/\s+/g, ' ');
  const nameKey   = s => cleanName(s).toLocaleLowerCase('de');

  function req(r) {
    return new Promise((resolve, reject) => {
      r.onsuccess = () => resolve(r.result);
      r.onerror   = () => reject(r.error);
    });
  }

  function done(tx) {
    return new Promise((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onerror    = () => reject(tx.error);
      tx.onabort    = () => reject(tx.error || new Error('Transaktion abgebrochen'));
    });
  }

  /* ---------- Schema idempotent anlegen ---------- */
  function ensureSchema(database, tx) {
    // SCHÜTZEN
    if (!database.objectStoreNames.contains('schuetzen')) {
      const s = database.createObjectStore('schuetzen', { keyPath: 'id', autoIncrement: true });
      s.createIndex('name', 'name', { unique: false });
      s.createIndex('nameKey', 'nameKey', { unique: true });
    } else {
      const s = tx.objectStore('schuetzen');
      if (!s.indexNames.contains('name'))    s.createIndex('name', 'name', { unique: false });
      if (!s.indexNames.contains('nameKey')) s.createIndex('nameKey', 'nameKey', { unique: true });
    }

    // ERGEBNISSE
    if (!database.objectStoreNames.contains('ergebnisse')) {
      const e = database.createObjectStore('ergebnisse', { keyPath: 'id', autoIncrement: true });
      e.createIndex('schuetzeId', 'schuetzeId', { unique: false });
      e.createIndex('disziplinId', 'disziplinId', { unique: false });
      e.createIndex('paar', ['schuetzeId', 'disziplinId'], { unique: false });
      e.createIndex('datum', 'datum', { unique: false });
    } else {
      const e = tx.objectStore('ergebnisse');
      if (!e.indexNames.contains('schuetzeId'))  e.createIndex('schuetzeId', 'schuetzeId', { unique: false });
      if (!e.indexNames.contains('disziplinId')) e.createIndex('disziplinId', 'disziplinId', { unique: false });
      if (!e.indexNames.contains('paar'))        e.createIndex('paar', ['schuetzeId', 'disziplinId'], { unique: false });
      if (!e.indexNames.contains('datum'))       e.createIndex('datum', 'datum', { unique: false });
    }

    // EINSTELLUNGEN  ← dieser Store hat bei dir gefehlt
    if (!database.objectStoreNames.contains('einstellungen')) {
      database.createObjectStore('einstellungen', { keyPath: 'key' });
    }
  }

  const schemaVollstaendig = database =>
    STORES.every(s => database.objectStoreNames.contains(s));

  async function deleteDatabase() {
    if (db) {
      try { db.close(); } catch {}
      db = null;
    }
    opening = null;
    await new Promise(resolve => {
      const r = indexedDB.deleteDatabase(NAME);
      r.onsuccess = r.onerror = r.onblocked = () => resolve();
    });
  }

  /* ---------- Öffnen ---------- */
  function open() {
    if (opening) return opening;

    opening = new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) {
        reject(new Error('IndexedDB wird von diesem Browser nicht unterstützt.'));
        return;
      }

      let r;
      try { r = indexedDB.open(NAME, VERSION); }
      catch (e) { reject(e); return; }

      r.onupgradeneeded = e => ensureSchema(e.target.result, e.target.transaction);

      r.onblocked = () => {
        console.warn('[DB] Upgrade blockiert – bitte andere App-Tabs schließen.');
      };

      r.onsuccess = () => {
        const database = r.result;

        // Selbstheilung: Schema unvollständig → einmalig neu aufbauen
        if (!schemaVollstaendig(database)) {
          database.close();
          if (repaired) {
            reject(new Error('Datenbank-Schema bleibt unvollständig. Bitte Browserdaten für diese Seite löschen.'));
            return;
          }
          repaired = true;
          console.warn('[DB] Schema unvollständig – Datenbank wird neu aufgebaut.');
          deleteDatabase()
            .then(() => open())
            .then(() => resolve(db))
            .catch(reject);
          return;
        }

        db = database;
        db.onversionchange = () => {
          try { db.close(); } catch {}
          db = null;
          opening = null;
        };
        resolve(db);
      };

      r.onerror = () => reject(r.error || new Error('Datenbank konnte nicht geöffnet werden.'));
    });

    return opening;
  }

  /* ---------- ZENTRALER SCHUTZ ----------
   * Ersetzt die vielen Einzel-Einschübe: jede CRUD-Funktion ruft
   * storeReady(store) statt open() auf.
   */
  async function storeReady(store) {
    if (!STORES.includes(store)) throw new Error('Unbekannter Store: ' + store);
    await open();
    if (!db.objectStoreNames.contains(store)) {
      await deleteDatabase();
      await open();
    }
    if (!db.objectStoreNames.contains(store)) {
      throw new Error('Object Store fehlt dauerhaft: ' + store);
    }
    return db;
  }

  async function init() {
    await open();
    try {
      if (navigator.storage && navigator.storage.persist) await navigator.storage.persist();
    } catch {}
    return diagnose();
  }

  /* ---------- Validierung ---------- */
  function prepare(store, value) {
    const v = { ...value };

    if (store === 'schuetzen') {
      v.name = cleanName(v.name);
      if (!v.name) throw new Error('Name fehlt.');
      v.nameKey = nameKey(v.name);
      if (!v.angelegt) v.angelegt = new Date().toISOString();
    }

    if (store === 'ergebnisse') {
      v.wert = Number(v.wert);
      if (!Number.isFinite(v.wert)) throw new Error('Ergebnis ist keine gültige Zahl.');
      if (!v.schuetzeId)   throw new Error('Schütze fehlt.');
      if (!v.disziplinId)  throw new Error('Disziplin fehlt.');
      if (!v.datum) v.datum = new Date().toISOString();
      if (v.info == null) v.info = '';
    }

    return v;
  }

  /* ---------- CRUD ---------- */
  async function getAll(store) {
    await storeReady(store);
    return req(db.transaction(store, 'readonly').objectStore(store).getAll());
  }

  async function get(store, key) {
    await storeReady(store);
    return (await req(db.transaction(store, 'readonly').objectStore(store).get(key))) || null;
  }

  async function add(store, value) {
    await storeReady(store);
    const v = prepare(store, value);
    const tx = db.transaction(store, 'readwrite');
    const id = await req(tx.objectStore(store).add(v));
    await done(tx);
    return id;
  }

  async function put(store, value) {
    await storeReady(store);
    const v = (store === 'einstellungen') ? { ...value } : prepare(store, value);
    const tx = db.transaction(store, 'readwrite');
    const key = await req(tx.objectStore(store).put(v));
    await done(tx);
    return key;
  }

  /* Löschen gibt den Datensatz zurück → Undo mit restore() möglich */
  async function remove(store, key) {
    await storeReady(store);
    const tx = db.transaction(store, 'readwrite');
    const os = tx.objectStore(store);
    const old = await req(os.get(key));
    if (old) os.delete(key);
    await done(tx);
    return old || null;
  }

  async function clear(store) {
    await storeReady(store);
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).clear();
    await done(tx);
  }

  async function count(store) {
    await storeReady(store);
    return req(db.transaction(store, 'readonly').objectStore(store).count());
  }

  async function bulkAdd(store, values) {
    const ids = [];
    for (const v of values) ids.push(await add(store, v));
    return ids;
  }

  /* ---------- Schützen ---------- */
  async function getOrCreateSchuetze(name) {
    const n = cleanName(name);
    const k = nameKey(n);
    if (!n) throw new Error('Name fehlt.');

    await storeReady('schuetzen');
    const tx = db.transaction('schuetzen', 'readwrite');
    const os = tx.objectStore('schuetzen');
    const found = await req(os.index('nameKey').get(k));

    if (found) {
      await done(tx);
      return { schuetze: found, neu: false };
    }

    const rec = { name: n, nameKey: k, angelegt: new Date().toISOString() };
    const id = await req(os.add(rec));
    await done(tx);
    return { schuetze: { ...rec, id }, neu: true };
  }

  async function importSchuetzenList(names) {
    let neu = 0, vorhanden = 0, uebersprungen = 0;
    const seen = new Set();

    for (const raw of names) {
      const n = cleanName(raw);
      const k = nameKey(n);
      if (!n || seen.has(k)) { uebersprungen++; continue; }
      seen.add(k);
      const r = await getOrCreateSchuetze(n);
      if (r.neu) neu++; else vorhanden++;
    }

    return { neu, vorhanden, uebersprungen, gesamt: seen.size };
  }

  /* ---------- Doppelstart prüfen ---------- */
  async function findErgebnis(schuetzeId, disziplinId) {
    const all = await getAll('ergebnisse');
    return all.find(e => e.schuetzeId === schuetzeId && e.disziplinId === disziplinId) || null;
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
    for (const [key, value] of Object.entries(obj || {})) {
      await setEinstellung(key, value);
    }
  }

  /* ---------- Backup ---------- */
  async function exportAll() {
    return {
      app: 'vm-auswertung',
      version: VERSION,
      exportDatum: new Date().toISOString(),
      schuetzen: await getAll('schuetzen'),
      ergebnisse: await getAll('ergebnisse'),
      einstellungen: await getEinstellungen()
    };
  }

  async function importAll(data, opts = {}) {
    if (!data || !Array.isArray(data.schuetzen) || !Array.isArray(data.ergebnisse)) {
      throw new Error('Ungültiges Backup: schuetzen/ergebnisse fehlen.');
    }

    if (opts.replace !== false) {
      await clear('schuetzen');
      await clear('ergebnisse');
      await clear('einstellungen');
    }

    const seen = new Set();
    const schuetzen = [];
    for (const s of data.schuetzen) {
      const n = cleanName(s.name);
      const k = nameKey(n);
      if (!n || seen.has(k)) continue;
      seen.add(k);
      schuetzen.push({ ...s, name: n, nameKey: k });
    }

    const ergebnisse = data.ergebnisse
      .map(e => ({ ...e, wert: Number(e.wert) }))
      .filter(e => Number.isFinite(e.wert) && e.schuetzeId && e.disziplinId);

    await bulkAdd('schuetzen', schuetzen);
    await bulkAdd('ergebnisse', ergebnisse);
    await setEinstellungen(data.einstellungen || {});

    return { schuetzen: schuetzen.length, ergebnisse: ergebnisse.length };
  }

  async function resetErgebnisse() { await clear('ergebnisse'); }

  async function resetAlles() {
    await clear('schuetzen');
    await clear('ergebnisse');
    await clear('einstellungen');
  }

  /* ---------- Diagnose ---------- */
  async function diagnose() {
    const counts = {};
    for (const s of STORES) counts[s] = await count(s);

    let persistiert = null;
    try {
      if (navigator.storage && navigator.storage.persisted) {
        persistiert = await navigator.storage.persisted();
      }
    } catch {}

    return { modus: 'idb', version: VERSION, counts, persistiert, repariert: repaired };
  }

  /* ---------- API ---------- */
  return {
    init,
    getAll, get, add, put,
    delete: remove,
    restore: put,
    clear, count, bulkAdd,
    getOrCreateSchuetze, importSchuetzenList, findErgebnis,
    getEinstellungen, setEinstellung, setEinstellungen,
    exportAll, importAll,
    resetErgebnisse, resetAlles,
    diagnose
  };

})();

window.DB = DB;