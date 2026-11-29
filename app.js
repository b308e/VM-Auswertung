/* =====================================================================
 * app.js  –  VM-Auswertung · Datei 5 von 8
 * ---------------------------------------------------------------------
 * Lädt die 4 Original-Quellen (dsb.js, bds-sp.js, bds-w.js, bds-sc.js)
 * selbst – per fetch + automatischer Reparatur des bekannten Zoll-Fehlers
 * in bds-sp.js (bds-1205). Die Dateien bleiben unverändert im Ordner.
 * index.html bindet sie daher NICHT per <script> ein (Reihenfolge dort:
 * disziplinen.js, db.js, musterdaten.js, export.js, app.js).
 *
 * Layout: links Schnellwahl (Favoriten + aktive Blöcke + letzte Einträge),
 * rechts oben Name/Ergebnis, rechts unten Speichern + Funktionstasten.
 * Pflichtfelder: Name + Ergebnis + Disziplin – sonst kein Speichern.
 * ===================================================================== */
'use strict';

(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const parseZahl = s => {
    const t = String(s ?? '').trim().replace(',', '.');
    if (!t) return NaN;
    return Number(t);
  };
  const r2 = n => Math.round(n * 100) / 100;
  const nameKey = n => String(n || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('de');

  const QUELLEN = [
    { datei: 'dsb.js',    key: 'DSB'    },
    { datei: 'bds-sp.js', key: 'BDS-SP' },
    { datei: 'bds-w.js',  key: 'BDS-W'  },
    { datei: 'bds-sc.js', key: 'BDS-SC' }
  ];
  const SPEED_BLOECKE = ['BDS-14', 'BDS-43', 'BDS-46'];
  const TASTEN = ['F1','F2','F3','F4','F5','F6','F7','F8','F9','F10','F11','F12',
    ...'123456789'.split(''), ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];

  const DEFAULTS = {
    aktiveBloecke: null, favoriten: [], schnellwahl: [],
    wertungOverride: {}, modus: null, vereinsname: 'Vereinsmeisterschaft', sound: true
  };

  const state = {
    disziplinen: [], bloecke: [], schuetzen: [], ergebnisse: [],
    einstellungen: { ...DEFAULTS },
    aktuelleDisziplin: null, editId: null,
    quellenBericht: [], demoHinweis: null,
    duplikatResolver: null
  };
  const cfg = () => state.einstellungen;

  /* ================= Sound (kurze, leise Rückmeldungen) ================= */
  const SOUND = (() => {
    let ctx = null, an = true;
    function ton(freq, dauer, typ = 'sine', delay = 0, gain = 0.045) {
      const t0 = ctx.currentTime + delay;
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = typ; o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dauer);
      o.connect(g).connect(ctx.destination);
      o.start(t0); o.stop(t0 + dauer + 0.02);
    }
    return {
      setAn(v) { an = !!v; },
      get an() { return an; },
      spiel(art) {
        if (!an) return;
        try {
          ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
          if (ctx.state === 'suspended') ctx.resume();
          if (art === 'save')   { ton(880, 0.09); ton(1318, 0.11, 'sine', 0.07); }
          if (art === 'select') { ton(660, 0.045, 'triangle', 0, 0.03); }
          if (art === 'delete') { ton(220, 0.12, 'sawtooth', 0, 0.03); }
          if (art === 'error')  { ton(150, 0.16, 'square', 0, 0.035); }
        } catch { /* Audio optional */ }
      }
    };
  })();

  /* ================= Quellen-Loader mit Reparatur ================= */
  function repariereQuelle(text) {
    let anzahl = 0;
    // Bekannt: "Revolver unter 4 " "  → unescapte Zoll-Angabe (bds-1205)
    const out = text.replace(/(\d) " ",/g, (_, z) => { anzahl++; return z + '\\" ",'; });
    return { text: out, anzahl };
  }

  function ladePerScriptTag(datei) {
    return new Promise(resolve => {
      let fehler = null;
      const onErr = ev => {
        if (ev.filename && ev.filename.endsWith(datei)) fehler = ev.message || 'Syntaxfehler';
      };
      window.addEventListener('error', onErr);
      const s = document.createElement('script');
      s.src = datei;
      const fertig = r => { window.removeEventListener('error', onErr); resolve(r); };
      s.onload  = () => fertig(fehler ? { ok: false, fehler } : { ok: true });
      s.onerror = () => fertig({ ok: false, fehler: 'Datei nicht gefunden/ladbar' });
      document.head.appendChild(s);
    });
  }

  async function ladeQuellen() {
    const bericht = [];
    const schonDa = new Set(SB.teile.map(t => t.key));
    for (const q of QUELLEN) {
      if (schonDa.has(q.key)) { bericht.push({ ...q, ok: true, via: 'bereits geladen' }); continue; }
      try {
        const res = await fetch(q.datei, { cache: 'no-cache' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const roh = await res.text();
        if (!roh.includes('SB.teile.add')) throw new Error('Unerwarteter Dateiinhalt');
        const rep = repariereQuelle(roh);
        try { new Function(rep.text); }           // Syntaxprüfung vor Ausführung
        catch (e) { throw new Error('Syntaxfehler: ' + e.message); }
        (0, eval)(rep.text);
        bericht.push({ ...q, ok: true, via: 'fetch', repariert: rep.anzahl });
      } catch (e) {
        if (/Syntaxfehler/.test(e.message)) {
          bericht.push({ ...q, ok: false, fehler: e.message,
            hinweis: 'Bitte die eine Zeile bei bds-1205 korrigieren: "Revolver unter 4\\" ".' });
        } else {
          // file:// oder fetch blockiert → klassisches Script-Tag
          const r = await ladePerScriptTag(q.datei);
          bericht.push({ ...q, ...r, via: 'script-tag',
            hinweis: r.ok ? '' :
              'Tipp: App über lokalen Server öffnen (z. B. "python -m http.server"), ' +
              'dann repariert die App den bekannten Fehler in bds-sp.js automatisch.' });
        }
      }
    }
    return bericht;
  }
  const fehlendeQuellen = () => state.quellenBericht.filter(b => !b.ok);

  /* ================= Daten ================= */
  async function ladeDaten() {
    [state.schuetzen, state.ergebnisse] = await Promise.all([
      DB.getAll('schuetzen'), DB.getAll('ergebnisse')
    ]);
  }
  const aktiveDisziplinen = () => {
    const aktiv = cfg().aktiveBloecke || [];
    return state.disziplinen.filter(d => aktiv.includes(d.blockId));
  };
  const findDisziplin = id => state.disziplinen.find(d => d.id === id) || null;
  const tasteFuer = id => (cfg().schnellwahl.find(s => s.disziplinId === id) || {}).taste || '';

  async function persist(key, value) {
    cfg()[key] = value;
    await DB.setEinstellung(key, value);
  }

  /* ================= Toasts + Undo ================= */
  function toast(text, typ = 'ok', dauer = 3200, undoFn = null) {
    const box = $('toast-container');
    const el = document.createElement('div');
    el.className = 'toast toast-' + typ;
    el.innerHTML = `<span>${esc(text)}</span>`;
    if (undoFn) {
      const b = document.createElement('button');
      b.className = 'toast-undo'; b.textContent = '↩ Rückgängig';
      b.onclick = async () => { el.remove(); await undoFn(); };
      el.appendChild(b);
      dauer = Math.max(dauer, 6000);
    }
    box.appendChild(el);
    requestAnimationFrame(() => el.classList.add('show'));
    setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, dauer);
  }

  /* ================= Modus / Sound / Kopf ================= */
  function applyModus(modus, speichernIt = true) {
    document.body.classList.remove('pc-mode', 'touch-mode');
    document.body.classList.add(modus + '-mode');
    $('modus-label').textContent = modus === 'touch' ? 'TOUCH' : 'PC';
    $('btn-pc').classList.toggle('active', modus === 'pc');
    $('btn-touch').classList.toggle('active', modus === 'touch');
    cfg().modus = modus;
    if (speichernIt) DB.setEinstellung('modus', modus);
  }
  function applySound(an) {
    SOUND.setAn(an);
    $('btn-sound').textContent = an ? '🔊' : '🔇';
    $('btn-sound').title = an ? 'Ton an – klicken zum Stummschalten' : 'Ton aus – klicken zum Einschalten';
    cfg().sound = an;
  }
  function renderChips() {
    $('chip-schuetzen').textContent = state.schuetzen.length;
    $('chip-ergebnisse').textContent = state.ergebnisse.length;
    $('chip-disziplinen').textContent = aktiveDisziplinen().length;
  }
  function zeigeWarnung() {
    const f = fehlendeQuellen();
    $('warn-banner').classList.toggle('hidden', f.length === 0);
    if (f.length) $('warn-text').textContent =
      `⚠️ ${f.length} Quelldatei(en) nicht geladen (${f.map(x => x.datei).join(', ')}) – Details: ⚙️ Einstellungen → Diagnose.`;
  }

  /* ================= Schnellwahl links ================= */
  function renderFavoriten() {
    const box = $('favoriten-liste');
    box.innerHTML = '';
    if (!cfg().favoriten.length) {
      box.innerHTML = '<p class="hint">Noch keine Favoriten – in ⚙️ Einstellungen auswählen.</p>';
      return;
    }
    for (const id of cfg().favoriten) {
      const d = findDisziplin(id); if (!d) continue;
      const t = tasteFuer(id);
      const b = document.createElement('button');
      b.className = 'schnellwahl-btn' + (state.aktuelleDisziplin?.id === id ? ' active' : '');
      b.dataset.id = id; if (t) b.dataset.taste = t;
      b.innerHTML = `${t ? `<kbd>${esc(t)}</kbd>` : ''}<span class="sw-nr">${esc(d.nr)}</span>
        <span class="sw-titel">${esc(d.titel)}</span>
        ${d.waffe ? `<span class="sw-waffe">${esc(d.waffe)}</span>` : ''}`;
      b.onclick = () => { waehleDisziplin(id); SOUND.spiel('select'); };
      box.appendChild(b);
    }
  }

  function renderDiszListe() {
    const box = $('disz-liste');
    const filter = $('disz-filter').value.trim().toLowerCase();
    box.innerHTML = '';
    const liste = aktiveDisziplinen().filter(d => !filter || d.suchtext.includes(filter));
    const favs = new Set(cfg().favoriten);
    for (const d of liste.slice(0, 150)) {
      const div = document.createElement('div');
      div.className = 'disz-item' + (state.aktuelleDisziplin?.id === d.id ? ' active' : '');
      div.dataset.id = d.id;
      const t = tasteFuer(d.id);
      div.innerHTML = `<span class="di-nr">${esc(d.nr)}</span>
        <span class="di-titel">${esc(d.titel)}${d.waffe ? ` <em>· ${esc(d.waffe)}</em>` : ''}</span>
        <span class="di-meta">${favs.has(d.id) ? '⭐' : ''}${t ? `<kbd>${esc(t)}</kbd>` : ''}</span>`;
      div.onclick = () => { waehleDisziplin(d.id); SOUND.spiel('select'); };
      box.appendChild(div);
    }
    if (liste.length > 150) {
      const p = document.createElement('p');
      p.className = 'hint'; p.style.padding = '0.5rem';
      p.textContent = `… ${liste.length - 150} weitere – Filter eingrenzen.`;
      box.appendChild(p);
    }
    if (!liste.length) box.innerHTML = '<p class="hint" style="padding:.5rem">Keine Disziplinen aktiv. Blöcke in ⚙️ Einstellungen einschalten.</p>';
  }

  function renderLetzte() {
    const ul = $('letzte-liste');
    ul.innerHTML = '';
    const letzte = [...state.ergebnisse].sort((a, b) => b.id - a.id).slice(0, 8);
    if (!letzte.length) { ul.innerHTML = '<li class="hint">Noch keine Einträge.</li>'; return; }
    for (const e of letzte) {
      const d = findDisziplin(e.disziplinId);
      const li = document.createElement('li');
      li.innerHTML = `<span class="letzte-name">${esc(e.schuetzeName)}</span>
        <span class="letzte-wert"><b>${WERTUNG.formatWert(e.wert, d?.einheit)}</b> ${esc(d?.nr || '?')}</span>
        <span class="letzte-akt">
          <button class="mini-btn" title="Bearbeiten" data-edit="${e.id}">✎</button>
          <button class="mini-btn mini-danger" title="Löschen" data-del="${e.id}">🗑</button>
        </span>`;
      li.querySelector('[data-edit]').onclick = () => ladeZumBearbeiten(e.id);
      li.querySelector('[data-del]').onclick = () => loescheErgebnis(e.id);
      ul.appendChild(li);
    }
  }

  function renderSchuetzenDatalist() {
    const dl = $('schuetzen-datalist');
    dl.innerHTML = '';
    [...state.schuetzen].sort((a, b) => a.name.localeCompare(b.name, 'de'))
      .forEach(s => { const o = document.createElement('option'); o.value = s.name; dl.appendChild(o); });
  }

  /* ================= Disziplin wählen / Pflichtfelder ================= */
  function waehleDisziplin(id, opts = {}) {
    const d = findDisziplin(id); if (!d) return;
    state.aktuelleDisziplin = d;
    $('disziplin-id').value = id;
    $('disziplin-text').textContent = `${d.nr} · ${d.titel}${d.waffe ? ' – ' + d.waffe : ''}`;
    $('disziplin-anzeige').classList.remove('incomplete');
    $('einheit-select').value = d.einheit;

    const speed = d.einheit === 'punkte' && SPEED_BLOECKE.includes(d.blockId);
    $('speed-helfer').classList.toggle('hidden', !speed);
    const erg = $('ergebnis-input');
    erg.readOnly = speed;
    erg.placeholder = d.einheit === 'zeit' ? 'Gesamtzeit in Sekunden, z. B. 84,62'
      : d.einheit === 'treffer' ? 'z. B. 28' : d.einheit === 'punkte' ? 'z. B. 5,16' : 'z. B. 542';
    if (d.einheit === 'punkte') erg.removeAttribute('min'); else erg.min = '0';
    if (d.maxWert != null) erg.max = String(d.maxWert); else erg.removeAttribute('max');
    if (speed) berechneSpeed();

    document.querySelectorAll('.disz-item, .schnellwahl-btn').forEach(el =>
      el.classList.toggle('active', el.dataset.id === id));
    checkValid();
    if (opts.fokus !== false) fokusEingabe();
  }

  function berechneSpeed() {
    const t = parseZahl($('treffer-input').value);
    const z = parseZahl($('zeit-input').value);
    if (Number.isFinite(t) && Number.isFinite(z)) {
      const wert = r2(t - z);
      $('ergebnis-input').value = String(wert).replace('.', ',');
      $('speed-preview').textContent = `= ${WERTUNG.formatWert(wert, 'punkte')} Punkte`;
      $('info-input').value = `${t} Treffer · ${z.toFixed(2).replace('.', ',')} s`;
    } else {
      $('ergebnis-input').value = '';
      $('speed-preview').textContent = 'Treffer und Zeit eingeben – Wert wird berechnet';
    }
    checkValid();
  }

  function fokusEingabe() {
    if (!$('schuetze-input').value.trim()) { $('schuetze-input').focus(); return; }
    const speed = !$('speed-helfer').classList.contains('hidden');
    (speed ? $('treffer-input') : $('ergebnis-input')).focus();
  }

  function checkValid() {
    const name = $('schuetze-input').value.trim();
    const wert = parseZahl($('ergebnis-input').value);
    const disz = $('disziplin-id').value;
    const d = findDisziplin(disz);
    const fehlend = [];
    if (!disz) fehlend.push('Disziplin');
    if (!name) fehlend.push('Name');
    if (!Number.isFinite(wert)) fehlend.push('Ergebnis');

    /* Höchstlimit der Disziplin prüfen (aus Schusszahl abgeleitet) */
    let bereichsFehler = '';
    if (Number.isFinite(wert) && d) {
      if (d.maxWert != null && wert > d.maxWert) {
        bereichsFehler = `Ergebnis zu hoch – max. ${WERTUNG.formatWert(d.maxWert, d.einheit)}` +
          (d.einheit === 'ringe' && d.schuss ? ` (${d.schuss} Schuss × 10 Ringe)` : '');
      } else if (wert < 0) {
        bereichsFehler = 'Ergebnis darf nicht negativ sein.';
      }
    }

    const ok = fehlend.length === 0 && !bereichsFehler;
    $('btn-speichern').disabled = !ok;
    $('pflicht-hinweis').textContent = ok
      ? (state.editId ? 'Bearbeitung aktiv – Speichern aktualisiert den Eintrag.' : 'Bereit – Enter speichert.')
      : bereichsFehler ? '⚠️ ' + bereichsFehler
      : 'Pflicht: ' + fehlend.join(' + ');
    $('pflicht-hinweis').classList.toggle('ok', ok);
    $('disziplin-anzeige').classList.toggle('incomplete', !disz);

    const st = $('schuetze-status');
    if (!name) { st.textContent = ''; st.className = 'status'; }
    else if (state.schuetzen.some(s => s.nameKey === nameKey(name))) {
      st.textContent = '✔ bekannter Schütze'; st.className = 'status ok';
    } else { st.textContent = '✚ neu – wird beim Speichern angelegt'; st.className = 'status neu'; }
    return ok;
  }

  function resetForm() {
    state.editId = null;
    $('edit-hinweis').classList.add('hidden');
    $('btn-speichern').innerHTML = '💾 Speichern <kbd>Enter</kbd>';
    $('schuetze-input').value = '';
    $('ergebnis-input').value = '';
    $('info-input').value = '';
    $('treffer-input').value = ''; $('zeit-input').value = '';
    $('speed-preview').textContent = '';
    checkValid();
    $('schuetze-input').focus();
  }

  function ladeZumBearbeiten(id) {
    const e = state.ergebnisse.find(x => x.id === id); if (!e) return;
    toggleModal('modal-ergebnisse', false);
    state.editId = id;
    $('edit-hinweis').textContent = `✎ Bearbeitung: Eintrag #${id} – Esc bricht ab`;
    $('edit-hinweis').classList.remove('hidden');
    $('btn-speichern').innerHTML = '💾 Aktualisieren <kbd>Enter</kbd>';
    waehleDisziplin(e.disziplinId, { fokus: false });
    $('schuetze-input').value = e.schuetzeName;
    if (e.treffer != null) $('treffer-input').value = e.treffer;
    if (e.zeit != null) $('zeit-input').value = String(e.zeit).replace('.', ',');
    $('ergebnis-input').value = String(e.wert).replace('.', ',');
    $('info-input').value = e.info || '';
    checkValid();
    $('ergebnis-input').focus();
  }

  /* ================= Speichern / Duplikat / Löschen ================= */
  function frageDuplikat(text) {
    $('duplikat-text').textContent = text;
    toggleModal('modal-duplikat', true);
    return new Promise(res => { state.duplikatResolver = res; });
  }
  function duplikatAntwort(wahl) {
    toggleModal('modal-duplikat', false);
    const r = state.duplikatResolver; state.duplikatResolver = null;
    if (r) r(wahl);
  }

  async function speichern() {
    if (!checkValid()) { SOUND.spiel('error'); return; }
    const name = $('schuetze-input').value.trim();
    const d = state.aktuelleDisziplin;
    const wert = parseZahl($('ergebnis-input').value);
    const info = $('info-input').value.trim();
    const t = parseZahl($('treffer-input').value);
    const z = parseZahl($('zeit-input').value);
    const speedAktiv = !$('speed-helfer').classList.contains('hidden');

    try {
      const { schuetze, neu } = await DB.getOrCreateSchuetze(name);
      if (neu) { state.schuetzen.push(schuetze); renderSchuetzenDatalist(); }

      const daten = {
        schuetzeId: schuetze.id, schuetzeName: schuetze.name,
        disziplinId: d.id, wert, info, datum: new Date().toISOString(),
        ...(speedAktiv && Number.isFinite(t) ? { treffer: t } : {}),
        ...(speedAktiv && Number.isFinite(z) ? { zeit: z } : {})
      };

      if (state.editId) {
        const alt = state.ergebnisse.find(x => x.id === state.editId);
        const rec = { ...alt, ...daten, id: state.editId };
        await DB.put('ergebnisse', rec);
        state.ergebnisse = state.ergebnisse.map(x => x.id === rec.id ? rec : x);
        toast(`Aktualisiert: ${schuetze.name} · ${d.nr} · ${WERTUNG.formatWert(wert, d.einheit)}`, 'ok', 3200,
          async () => { await DB.put('ergebnisse', alt); state.ergebnisse = state.ergebnisse.map(x => x.id === alt.id ? alt : x); renderNachDaten(); });
      } else {
        const vorhanden = await DB.findErgebnis(schuetze.id, d.id);
        if (vorhanden) {
          const wahl = await frageDuplikat(
            `${schuetze.name} hat in ${d.nr} bereits ${WERTUNG.formatWert(vorhanden.wert, d.einheit)} ${d.einheitLabel}. ` +
            `Überschreiben oder als zusätzlichen Versuch speichern (bester zählt)?`);
          if (wahl === 'abbrechen') return;
          if (wahl === 'ueberschreiben') {
            const rec = { ...vorhanden, ...daten, id: vorhanden.id };
            await DB.put('ergebnisse', rec);
            state.ergebnisse = state.ergebnisse.map(x => x.id === rec.id ? rec : x);
            toast('Ergebnis überschrieben.', 'ok', 3200,
              async () => { await DB.put('ergebnisse', vorhanden); state.ergebnisse = state.ergebnisse.map(x => x.id === vorhanden.id ? vorhanden : x); renderNachDaten(); });
          } else {
            const id = await DB.add('ergebnisse', daten);
            state.ergebnisse.push({ ...daten, id });
            toast('Zusätzlicher Versuch gespeichert – bester zählt.', 'ok', 3200,
              async () => { await DB.delete('ergebnisse', id); state.ergebnisse = state.ergebnisse.filter(x => x.id !== id); renderNachDaten(); });
          }
        } else {
          const id = await DB.add('ergebnisse', daten);
          state.ergebnisse.push({ ...daten, id });
          toast(`Gespeichert: ${schuetze.name} · ${d.nr} · ${WERTUNG.formatWert(wert, d.einheit)} ${d.einheitLabel}`, 'ok', 2600,
            async () => { await DB.delete('ergebnisse', id); state.ergebnisse = state.ergebnisse.filter(x => x.id !== id); renderNachDaten(); });
        }
      }
      SOUND.spiel('save');
      renderNachDaten();
      resetForm();                       // Disziplin bleibt – nächster Schütze
    } catch (e) {
      SOUND.spiel('error');
      toast('Fehler: ' + e.message, 'fehler', 5000);
    }
  }

  async function loescheErgebnis(id) {
    const rec = await DB.delete('ergebnisse', id);
    if (!rec) return;
    state.ergebnisse = state.ergebnisse.filter(x => x.id !== id);
    SOUND.spiel('delete');
    renderNachDaten();
    toast(`Gelöscht: ${rec.schuetzeName} · ${findDisziplin(rec.disziplinId)?.nr || ''}`, 'warn', 6000,
      async () => { await DB.put('ergebnisse', rec); state.ergebnisse.push(rec); renderNachDaten(); });
  }

  function renderNachDaten() {
    renderChips(); renderLetzte();
    if (!$('modal-auswertung').classList.contains('hidden')) renderAuswertung();
    if (!$('modal-ergebnisse').classList.contains('hidden')) renderErgebnisse();
  }

  /* ================= Einstellungen ================= */
  function renderBlockListe() {
    const box = $('block-liste');
    box.innerHTML = '';
    const aktiv = new Set(cfg().aktiveBloecke || []);
    const gruppen = getBloeckeNachVerband(state.disziplinen);
    for (const [teilKey, bloecke] of gruppen) {
      const kopf = document.createElement('div');
      kopf.className = 'block-gruppe-kopf';
      const alleAn = bloecke.every(b => aktiv.has(b.id));
      kopf.innerHTML = `<b>${esc(teilKey)}</b>
        <button class="mini-btn" data-gruppe="${esc(teilKey)}">${alleAn ? 'alle aus' : 'alle an'}</button>`;
      kopf.querySelector('button').onclick = async () => {
        const ids = bloecke.map(b => b.id);
        const cur = new Set(cfg().aktiveBloecke || []);
        if (alleAn) ids.forEach(i => cur.delete(i)); else ids.forEach(i => cur.add(i));
        await persist('aktiveBloecke', [...cur]);
        renderBlockListe(); renderDiszListe(); renderChips();
      };
      box.appendChild(kopf);
      const grid = document.createElement('div');
      grid.className = 'block-grid';
      for (const b of bloecke) {
        const label = document.createElement('label');
        label.className = 'block-item';
        label.innerHTML = `<input type="checkbox" ${aktiv.has(b.id) ? 'checked' : ''}>
          <span><b>${esc(b.label.split(' – ')[0])}</b> ${esc(b.label.split(' – ')[1] || '')} <em>(${b.count})</em></span>`;
        label.querySelector('input').onchange = async ev => {
          const cur = new Set(cfg().aktiveBloecke || []);
          ev.target.checked ? cur.add(b.id) : cur.delete(b.id);
          await persist('aktiveBloecke', [...cur]);
          renderDiszListe(); renderChips(); renderBlockListe();
        };
        grid.appendChild(label);
      }
      box.appendChild(grid);
    }
  }

  function renderFavReihenfolge() {
    const box = $('fav-reihenfolge');
    box.innerHTML = '';
    if (!cfg().favoriten.length) { box.innerHTML = '<p class="hint">Keine Favoriten gewählt.</p>'; return; }
    cfg().favoriten.forEach((id, i) => {
      const d = findDisziplin(id); if (!d) return;
      const chip = document.createElement('span');
      chip.className = 'fav-chip';
      chip.innerHTML = `<b>${esc(d.nr)}</b> ${esc(d.titel)}
        <button class="mini-btn" title="nach oben" ${i === 0 ? 'disabled' : ''}>▲</button>
        <button class="mini-btn" title="nach unten" ${i === cfg().favoriten.length - 1 ? 'disabled' : ''}>▼</button>
        <button class="mini-btn mini-danger" title="entfernen">✕</button>`;
      const [hoch, runter, weg] = chip.querySelectorAll('button');
      hoch.onclick = async () => { const a = cfg().favoriten; [a[i - 1], a[i]] = [a[i], a[i - 1]]; await persist('favoriten', a); renderFavAlles(); };
      runter.onclick = async () => { const a = cfg().favoriten; [a[i + 1], a[i]] = [a[i], a[i + 1]]; await persist('favoriten', a); renderFavAlles(); };
      weg.onclick = async () => {
        await persist('favoriten', cfg().favoriten.filter(x => x !== id));
        await persist('schnellwahl', cfg().schnellwahl.filter(s => s.disziplinId !== id));
        renderFavAlles();
      };
      box.appendChild(chip);
    });
  }

  function renderFavListe() {
    const box = $('fav-disz-liste');
    const filter = $('fav-filter').value.trim().toLowerCase();
    box.innerHTML = '';
    const favs = new Set(cfg().favoriten);
    const liste = state.disziplinen.filter(d => !filter || d.suchtext.includes(filter));
    for (const d of liste.slice(0, 200)) {
      const label = document.createElement('label');
      label.className = 'block-item fav-item';
      label.innerHTML = `<input type="checkbox" ${favs.has(d.id) ? 'checked' : ''}>
        <span><b>${esc(d.nr)}</b> ${esc(d.titel)}${d.waffe ? ` <em>· ${esc(d.waffe)}</em>` : ''}</span>`;
      label.querySelector('input').onchange = async ev => {
        let a = [...cfg().favoriten];
        if (ev.target.checked) { if (!a.includes(d.id)) a.push(d.id); }
        else {
          a = a.filter(x => x !== d.id);
          await persist('schnellwahl', cfg().schnellwahl.filter(s => s.disziplinId !== d.id));
        }
        await persist('favoriten', a);
        renderFavAlles();
      };
      box.appendChild(label);
    }
    if (liste.length > 200) box.insertAdjacentHTML('beforeend', '<p class="hint">… Filter eingrenzen.</p>');
  }

  function renderFavAlles() {
    renderFavoriten(); renderFavReihenfolge(); renderFavListe();
    renderTastenBelegung(); renderDiszListe();
  }

  function renderTastenBelegung() {
    const box = $('tasten-belegung');
    box.innerHTML = '';
    if (!cfg().favoriten.length) {
      box.innerHTML = '<p class="hint">Erst Favoriten wählen – dann lassen sich Tasten belegen.</p>';
      return;
    }
    const optionen = cfg().favoriten.map(id => findDisziplin(id)).filter(Boolean);
    for (const t of TASTEN) {
      const belegt = cfg().schnellwahl.find(s => s.taste === t);
      const row = document.createElement('div');
      row.className = 'taste-zeile';
      row.innerHTML = `<kbd>${esc(t)}</kbd><select>
        <option value="">— frei —</option>
        ${optionen.map(d => `<option value="${esc(d.id)}" ${belegt?.disziplinId === d.id ? 'selected' : ''}>${esc(d.nr)} ${esc(d.titel)}</option>`).join('')}
      </select>`;
      row.querySelector('select').onchange = async ev => {
        let a = cfg().schnellwahl.filter(s => s.taste !== t);
        if (ev.target.value) a.push({ taste: t, disziplinId: ev.target.value });
        await persist('schnellwahl', a);
        renderFavoriten(); renderDiszListe();
      };
      box.appendChild(row);
    }
  }

  function renderWertungListe() {
    const box = $('wertung-liste');
    const filter = $('wertung-filter').value.trim().toLowerCase();
    box.innerHTML = '';
    const mitDaten = new Set(state.ergebnisse.map(e => e.disziplinId));
    const relevant = state.disziplinen.filter(d =>
      (mitDaten.has(d.id) || cfg().favoriten.includes(d.id)) &&
      (!filter || d.suchtext.includes(filter)));
    if (!relevant.length) { box.innerHTML = '<p class="hint">Keine passenden Disziplinen.</p>'; return; }
    for (const d of relevant) {
      const ov = cfg().wertungOverride[d.id] || '';
      const row = document.createElement('div');
      row.className = 'taste-zeile';
      row.innerHTML = `<span class="wertung-name"><b>${esc(d.nr)}</b> ${esc(d.titel)}</span>
        <select>
          <option value="" ${!ov ? 'selected' : ''}>Standard (${d.richtung === 'runter' ? 'niedrigste Zeit' : 'höchste Zahl'})</option>
          <option value="hoch" ${ov === 'hoch' ? 'selected' : ''}>Höchste Zahl gewinnt</option>
          <option value="runter" ${ov === 'runter' ? 'selected' : ''}>Niedrigste Zahl gewinnt</option>
        </select>`;
      row.querySelector('select').onchange = async ev => {
        const o = { ...cfg().wertungOverride };
        if (ev.target.value) o[d.id] = ev.target.value; else delete o[d.id];
        await persist('wertungOverride', o);
        if (!$('modal-auswertung').classList.contains('hidden')) renderAuswertung();
        toast('Wertungsrichtung aktualisiert.', 'ok', 1800);
      };
      box.appendChild(row);
    }
  }

  async function renderDiagnose() {
    const db = await DB.diagnose();
    const sd = SB.diagnose();
    const zeilen = ['QUELLEN:'];
    for (const b of state.quellenBericht) {
      zeilen.push(`${b.ok ? '✔' : '✖'} ${b.datei} (${b.via || '?'})${b.repariert ? ` – ${b.repariert} Reparatur(en)` : ''}${b.fehler ? ' – ' + b.fehler : ''}`);
      if (b.hinweis) zeilen.push('   ↳ ' + b.hinweis);
    }
    zeilen.push('', 'GELADENE TEILE:');
    sd.jeTeil.forEach(t => zeilen.push(`  ${t.key}: ${t.count} Disziplinen (Stand ${t.stand || '–'})`));
    zeilen.push(`  Gesamt: ${sd.anzahlDisziplinen} Disziplinen · fehlend: ${sd.fehlend.join(', ') || 'keine'}`);
    zeilen.push('', `DATENBANK: Modus ${db.modus}${db.persistiert ? ' · persistiert ✔' : ''}`);
    zeilen.push(`  Schützen: ${db.counts.schuetzen} · Ergebnisse: ${db.counts.ergebnisse}`);
    $('diagnose-box').textContent = zeilen.join('\n');
  }

  /* ================= Auswertung ================= */
  function auswertungPool() {
    const scope = $('auswertung-scope').value;
    const einzeln = $('auswertung-select').value;
    if (einzeln) return state.disziplinen.filter(d => d.id === einzeln);
    if (scope === 'aktiv') return aktiveDisziplinen();
    if (scope === 'favoriten') return state.disziplinen.filter(d => cfg().favoriten.includes(d.id));
    return state.disziplinen;
  }

  function renderAuswertung() {
    const box = $('auswertung-content');
    const listen = WERTUNG.alleRanglisten(auswertungPool(), state.ergebnisse, cfg().wertungOverride);
    if (!listen.length) {
      box.innerHTML = '<p class="hint">Keine Ergebnisse im gewählten Umfang. Erst erfassen oder Beispieldaten laden (⚙️ Einstellungen → Daten).</p>';
      return;
    }
    box.innerHTML = listen.map(l => {
      const d = l.disziplin;
      const rows = l.eintraege.map(e => {
        const medal = e.platz === 1 ? '🥇' : e.platz === 2 ? '🥈' : e.platz === 3 ? '🥉' : e.platz;
        return `<tr class="${e.platz <= 3 ? 'podium-' + e.platz : ''}">
          <td class="platz">${medal}</td>
          <td>${esc(e.name)}${e.gleichstand ? ' <span class="tie-badge">Gleichstand</span>' : ''}</td>
          <td class="wert"><b>${WERTUNG.formatWert(e.wert, d.einheit)}</b> <small>${esc(d.einheitLabel)}</small></td>
          <td class="meta">${e.versuche > 1 ? e.versuche + ' Versuche · bester zählt' : ''}${e.info ? ' ' + esc(e.info) : ''}</td>
        </tr>`;
      }).join('');
      return `<section class="rangliste">
        <h3><span class="nr-badge">${esc(d.nr)}</span> ${esc(d.titel)}
          ${d.waffe ? `<small>· ${esc(d.waffe)}</small>` : ''}
          <span class="richtung-badge">${esc(l.wertungText)}</span></h3>
        <table><thead><tr><th>Platz</th><th>Schütze</th><th>Ergebnis</th><th>Hinweis</th></tr></thead>
        <tbody>${rows}</tbody></table>
        <p class="hint">${l.stats.teilnehmer} Teilnehmer · ${l.stats.ergebnisse} Ergebnisse</p>
      </section>`;
    }).join('');
  }

  /* ================= Ergebnisse-Tabelle ================= */
  function renderErgebnisse() {
    const search = $('erg-search').value.trim().toLowerCase();
    const fd = $('erg-filter-disziplin').value;
    const sort = $('erg-sort').value;

    let list = [...state.ergebnisse];
    if (fd) list = list.filter(e => e.disziplinId === fd);
    if (search) list = list.filter(e => {
      const d = findDisziplin(e.disziplinId);
      return `${e.schuetzeName} ${d?.nr || ''} ${d?.titel || ''} ${e.info || ''}`
        .toLowerCase().includes(search);
    });

    const sortierer = {
      'datum-neu': (a, b) => String(b.datum || '').localeCompare(String(a.datum || '')) || b.id - a.id,
      'datum-alt': (a, b) => String(a.datum || '').localeCompare(String(b.datum || '')) || a.id - b.id,
      'name':      (a, b) => a.schuetzeName.localeCompare(b.schuetzeName, 'de'),
      'disziplin': (a, b) => {
        const da = findDisziplin(a.disziplinId), db = findDisziplin(b.disziplinId);
        return String(da?.nr || '').localeCompare(String(db?.nr || ''), 'de', { numeric: true });
      },
      'wert-ab':   (a, b) => b.wert - a.wert,
      'wert-auf':  (a, b) => a.wert - b.wert
    };
    list.sort(sortierer[sort] || sortierer['datum-neu']);

    $('erg-count').textContent = `${list.length} Einträge`;
    $('erg-tbody').innerHTML = list.map(e => {
      const d = findDisziplin(e.disziplinId);
      const datum = e.datum ? new Date(e.datum).toLocaleString('de-DE') : '';
      return `<tr>
        <td><input type="checkbox" data-id="${e.id}"></td>
        <td>${esc(e.schuetzeName)}</td>
        <td><b>${esc(d?.nr || '?')}</b> ${esc(d?.titel || '')}</td>
        <td>${WERTUNG.formatWert(e.wert, d?.einheit)} ${esc(d?.einheitLabel || '')}</td>
        <td>${esc(e.info || '')}</td>
        <td>${esc(datum)}</td>
        <td><button type="button" data-edit="${e.id}">✎</button> <button type="button" data-del="${e.id}">🗑</button></td>
      </tr>`;
    }).join('') || '<tr><td colspan="7">Keine Einträge.</td></tr>';

    // Handler nach JEDEM Render neu setzen
    $('erg-tbody').querySelectorAll('[data-edit]').forEach(b =>
      b.onclick = () => ladeZumBearbeiten(Number(b.dataset.edit)));
    $('erg-tbody').querySelectorAll('[data-del]').forEach(b =>
      b.onclick = () => loescheErgebnis(Number(b.dataset.del)));

    const alle = $('erg-alle');
    if (alle) alle.checked = false;
  }

  async function bulkLoeschen() {
    const ids = [...$('erg-tbody').querySelectorAll('input[data-id]:checked')].map(i => Number(i.dataset.id));
    if (!ids.length) { toast('Nichts ausgewählt.', 'warn'); return; }
    if (!confirm(`${ids.length} Einträge wirklich löschen?`)) return;
    const recs = [];
    for (const id of ids) { const r = await DB.delete('ergebnisse', id); if (r) recs.push(r); }
    state.ergebnisse = state.ergebnisse.filter(e => !ids.includes(e.id));
    SOUND.spiel('delete');
    renderNachDaten();
    toast(`${recs.length} Einträge gelöscht.`, 'warn', 7000,
      async () => { for (const r of recs) { await DB.put('ergebnisse', r); state.ergebnisse.push(r); } renderNachDaten(); });
  }

  /* ================= Schützen-Verwaltung ================= */
  function renderSchuetzenListe() {
    const suche = $('schuetzen-search').value.trim().toLowerCase();
    const ul = $('schuetzen-liste-admin');
    ul.innerHTML = '';
    const liste = [...state.schuetzen].sort((a, b) => a.name.localeCompare(b.name, 'de'))
      .filter(s => !suche || s.name.toLowerCase().includes(suche));
    for (const s of liste) {
      const n = state.ergebnisse.filter(e => e.schuetzeId === s.id).length;
      const li = document.createElement('li');
      li.innerHTML = `<span>${esc(s.name)} <em class="hint">(${n} Ergebnisse)</em></span>
        <button class="mini-btn mini-danger" title="Schütze löschen">🗑</button>`;
      li.querySelector('button').onclick = async () => {
        if (!confirm(`„${s.name}“ und ${n} zugehörige Ergebnisse löschen?`)) return;
        const ergs = state.ergebnisse.filter(e => e.schuetzeId === s.id);
        for (const e of ergs) await DB.delete('ergebnisse', e.id);
        const rec = await DB.delete('schuetzen', s.id);
        state.ergebnisse = state.ergebnisse.filter(e => e.schuetzeId !== s.id);
        state.schuetzen = state.schuetzen.filter(x => x.id !== s.id);
        renderSchuetzenListe(); renderSchuetzenDatalist(); renderNachDaten();
        toast(`„${s.name}“ gelöscht.`, 'warn', 7000, async () => {
          if (rec) { await DB.put('schuetzen', rec); state.schuetzen.push(rec); }
          for (const e of ergs) { await DB.put('ergebnisse', e); state.ergebnisse.push(e); }
          renderSchuetzenListe(); renderSchuetzenDatalist(); renderNachDaten();
        });
      };
      ul.appendChild(li);
    }
    if (!liste.length) ul.innerHTML = '<li class="hint">Keine Schützen gefunden.</li>';
  }

  async function csvImport() {
    const f = $('csv-import').files[0];
    if (!f) { toast('Bitte CSV-Datei wählen.', 'warn'); return; }
    const text = (await f.text()).replace(/^\uFEFF/, '');
    const namen = text.split(/\r?\n/).map(z => {
      let s = z.split(';')[0].trim();
      if (s.startsWith('"') && s.endsWith('"')) s = s.slice(1, -1).replace(/""/g, '"');
      return s.trim();
    }).filter(s => s && !/^(name|schütze|schuetze)$/i.test(s));
    const r = await DB.importSchuetzenList(namen);
    await ladeDaten();
    renderSchuetzenListe(); renderSchuetzenDatalist(); renderChips();
    $('csv-import').value = '';
    toast(`Import: ${r.neu} neu, ${r.vorhanden} vorhanden, ${r.uebersprungen} übersprungen.`, 'ok', 4500);
  }

  async function jsonImport() {
    const f = $('import-json-file').files[0];
    if (!f) return;
    try {
      const data = EXPORT.parseBackup(await f.text());
      if (!confirm(`Backup vom ${data.exportDatum ? new Date(data.exportDatum).toLocaleString('de-DE') : '?'} einspielen?\n${data.schuetzen.length} Schützen, ${data.ergebnisse.length} Ergebnisse.\nAktuelle Daten werden ERSETZT.`)) return;
      await DB.importAll(data, { replace: true });
      const neu = await DB.getEinstellungen();
      state.einstellungen = { ...DEFAULTS, ...neu };
      if (!Array.isArray(neu.aktiveBloecke)) state.einstellungen.aktiveBloecke = state.bloecke.map(b => b.id);
      await ladeDaten();
      applyModus(cfg().modus || 'pc', false); applySound(cfg().sound !== false);
      renderAlles();
      toast('Backup eingespielt.', 'ok');
    } catch (e) { toast('Import fehlgeschlagen: ' + e.message, 'fehler', 6000); }
    $('import-json-file').value = '';
  }

  /* ================= Export ================= */
  function exportOpts() {
    const scope = $('export-scope').value;
    const opts = { titel: cfg().vereinsname || 'Vereinsmeisterschaft' };
    if (scope === 'aktiv') opts.scope = 'aktiv';
    if (scope === 'favoriten') opts.scope = 'favoriten';
    if (scope === 'disziplin') opts.disziplinId = $('export-disziplin').value;
    return opts;
  }
  async function exportiere(format) {
    const r = await EXPORT.run(format, exportOpts());
    toast(r.meldung, r.ok ? 'ok' : 'warn', 4500);
    if (r.ok) SOUND.spiel('save');
  }

  /* ================= Modals / Tastatur ================= */
  function toggleModal(id, show) {
    $(id).classList.toggle('hidden', !show);
    if (show) {
      if (id === 'modal-einstellungen') { renderBlockListe(); renderFavAlles(); renderWertungListe(); renderDiagnose(); $('verein-name').value = cfg().vereinsname || ''; }
      if (id === 'modal-auswertung') renderAuswertung();
      if (id === 'modal-ergebnisse') renderErgebnisse();
      if (id === 'modal-schuetzen') renderSchuetzenListe();
    }
  }
  function offenesModal() {
    return [...document.querySelectorAll('.modal:not(.hidden)')].pop() || null;
  }
  function schliesseModal(id) {
    // Duplikat-Dialog hängt an einem Promise → muss sauber "abbrechen" auflösen
    if (id === 'modal-duplikat') { duplikatAntwort('abbrechen'); return; }
    toggleModal(id, false);
  }

  function setupKeyboard() {
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') {
        const m = offenesModal();
        if (m) { if (m.id === 'modal-duplikat') duplikatAntwort('abbrechen'); else toggleModal(m.id, false); return; }
        if (state.editId) { resetForm(); toast('Bearbeitung abgebrochen.', 'warn', 1800); return; }
        resetForm(); return;
      }
      const aktiv = document.activeElement;
      const imFeld = aktiv && ['INPUT', 'SELECT', 'TEXTAREA'].includes(aktiv.tagName);
      if (e.key === 'Enter') {
        if (aktiv?.id === 'schuetze-input') { e.preventDefault(); fokusEingabe(); return; }
        if (['ergebnis-input', 'treffer-input', 'zeit-input', 'info-input'].includes(aktiv?.id)) {
          e.preventDefault();
          if (checkValid()) speichern(); else SOUND.spiel('error');
          return;
        }
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      let taste = null;
      if (/^F\d{1,2}$/.test(e.key)) taste = e.key;                 // F-Tasten immer
      else if (!imFeld && e.key.length === 1) taste = e.key.toUpperCase();
      if (!taste) return;
      const sw = cfg().schnellwahl.find(s => s.taste === taste);
      if (sw) {
        e.preventDefault();
        waehleDisziplin(sw.disziplinId);
        SOUND.spiel('select');
        const btn = $('favoriten-liste').querySelector(`[data-taste="${taste}"]`);
        if (btn) { btn.classList.add('flash'); setTimeout(() => btn.classList.remove('flash'), 250); }
      }
    });
  }

  /* ================= Events ================= */
  function verdrahteEvents() {
    $('btn-pc').onclick = () => applyModus('pc');
    $('btn-touch').onclick = () => applyModus('touch');
    $('btn-sound').onclick = async () => { applySound(!SOUND.an); await DB.setEinstellung('sound', SOUND.an); if (SOUND.an) SOUND.spiel('select'); };

    $('btn-einstellungen').onclick = () => toggleModal('modal-einstellungen', true);
    $('btn-auswertung').onclick = () => toggleModal('modal-auswertung', true);
    $('btn-export').onclick = () => toggleModal('modal-export', true);
    $('btn-ergebnisse').onclick = () => toggleModal('modal-ergebnisse', true);
    $('btn-schuetzen').onclick = () => toggleModal('modal-schuetzen', true);
    $('btn-warn-details').onclick = () => toggleModal('modal-einstellungen', true);

    document.querySelectorAll('.tab').forEach(t => t.onclick = () => {
      document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x === t));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === t.dataset.tab));
    });

    $('schuetze-input').addEventListener('input', checkValid);
    $('ergebnis-input').addEventListener('input', checkValid);
    $('treffer-input').addEventListener('input', berechneSpeed);
    $('zeit-input').addEventListener('input', berechneSpeed);
    $('btn-schuetze-clear').onclick = () => { $('schuetze-input').value = ''; checkValid(); $('schuetze-input').focus(); };
    $('btn-speichern').onclick = speichern;
    $('btn-reset').onclick = resetForm;
    $('btn-neuer-schuetze').onclick = () => { $('schuetze-input').value = ''; $('ergebnis-input').value = ''; $('info-input').value = ''; checkValid(); $('schuetze-input').focus(); };
    $('btn-letzter-loeschen').onclick = () => {
      if (!state.ergebnisse.length) { toast('Keine Einträge vorhanden.', 'warn'); return; }
      const letzter = [...state.ergebnisse].sort((a, b) => b.id - a.id)[0];
      loescheErgebnis(letzter.id);
    };

    $('disz-filter').addEventListener('input', renderDiszListe);
    $('fav-filter').addEventListener('input', renderFavListe);
    $('wertung-filter').addEventListener('input', renderWertungListe);
    $('verein-name').addEventListener('change', async e => { await persist('vereinsname', e.target.value.trim() || 'Vereinsmeisterschaft'); toast('Titel gespeichert.', 'ok', 1500); });

    $('btn-alle-bloecke-an').onclick = async () => { await persist('aktiveBloecke', state.bloecke.map(b => b.id)); renderBlockListe(); renderDiszListe(); renderChips(); };
    $('btn-alle-bloecke-aus').onclick = async () => { await persist('aktiveBloecke', []); renderBlockListe(); renderDiszListe(); renderChips(); };

    $('auswertung-scope').onchange = () => { $('auswertung-select').value = ''; renderAuswertung(); };
    $('auswertung-select').onchange = renderAuswertung;

    $('export-scope').onchange = () => $('export-disziplin').classList.toggle('hidden', $('export-scope').value !== 'disziplin');
    $('export-formate').innerHTML = EXPORT.FORMATE.map(f =>
      `<button class="btn-export" data-format="${f.id}"><span class="ex-icon">${f.icon}</span><span><b>${esc(f.label)}</b><small>${esc(f.hinweis)}</small></span></button>`).join('');
    $('export-formate').querySelectorAll('[data-format]').forEach(b => b.onclick = () => exportiere(b.dataset.format));

    $('erg-search').addEventListener('input', renderErgebnisse);
    $('erg-filter-disziplin').onchange = renderErgebnisse;
    $('erg-sort').onchange = renderErgebnisse;
    $('erg-alle').onchange = e => $('erg-tbody').querySelectorAll('input[data-id]').forEach(i => i.checked = e.target.checked);
    $('btn-erg-bulk-delete').onclick = bulkLoeschen;

    $('schuetzen-search').addEventListener('input', renderSchuetzenListe);
    $('btn-schuetze-neu').onclick = async () => {
      const name = prompt('Name des neuen Schützen:');
      if (!name || !name.trim()) return;
      const r = await DB.getOrCreateSchuetze(name);
      if (r.neu) { state.schuetzen.push(r.schuetze); renderSchuetzenListe(); renderSchuetzenDatalist(); renderChips(); toast(`„${r.schuetze.name}“ angelegt.`, 'ok'); }
      else toast('Schütze existiert bereits.', 'warn');
    };
    $('btn-csv-import').onclick = csvImport;
    $('btn-import-json').onclick = () => $('import-json-file').click();
    $('import-json-file').onchange = jsonImport;

    $('btn-musterdaten').onclick = async () => {
      const ersetzen = $('muster-ersetzen').checked;
      if (ersetzen && !confirm('Alle vorhandenen Ergebnisse durch die Beispieldaten ersetzen?')) return;
      const r = await MUSTER.laden({ ersetzen, einstellungenModus: ersetzen ? 'ersetzen' : 'fehlend' });
      const neu = await DB.getEinstellungen();
      state.einstellungen = { ...DEFAULTS, ...neu };
      await ladeDaten(); renderAlles();
      toast(`Beispieldaten: ${r.ergebnisseNeu} Ergebnisse, ${r.schuetzenNeu} neue Schützen.` +
        (r.fehlendeDisziplinen.length ? ` Übersprungen (fehlende Quelle): ${r.fehlendeDisziplinen.join(', ')}` : ''), 'ok', 5000);
    };
    $('btn-reset-ergebnisse').onclick = async () => {
      if (!state.ergebnisse.length) { toast('Keine Ergebnisse vorhanden.', 'warn'); return; }
      if (!confirm(`Alle ${state.ergebnisse.length} Ergebnisse löschen? Schützen bleiben erhalten.`)) return;
      const recs = [...state.ergebnisse];
      await DB.resetErgebnisse();
      state.ergebnisse = [];
      renderNachDaten();
      toast('Alle Ergebnisse gelöscht.', 'warn', 8000,
        async () => { for (const r of recs) { await DB.put('ergebnisse', r); } state.ergebnisse = recs; renderNachDaten(); });
    };
    $('btn-reset-alles').onclick = async () => {
      if (!confirm('WIRKLICH alles löschen? Schützen, Ergebnisse und Einstellungen werden zurückgesetzt.')) return;
      await DB.resetAlles();
      state.einstellungen = { ...DEFAULTS, aktiveBloecke: state.bloecke.map(b => b.id) };
      await ladeDaten(); renderAlles();
      toast('Zurückgesetzt. Beispieldaten über „Musterdaten laden“ verfügbar.', 'warn', 5000);
    };
    $('btn-diagnose-refresh').onclick = renderDiagnose;

    $('btn-dup-ueberschreiben').onclick = () => duplikatAntwort('ueberschreiben');
    $('btn-dup-versuch').onclick = () => duplikatAntwort('versuch');
    $('btn-dup-abbrechen').onclick = () => duplikatAntwort('abbrechen');

    // Schließen: ✕-Button und Klick auf den dunklen Hintergrund
    document.querySelectorAll('.modal').forEach(m => {
      m.addEventListener('click', e => {
        if (e.target.closest('[data-close]')) { schliesseModal(m.id); return; }
        if (e.target === m) schliesseModal(m.id);
      });
    });
  }

  /* ================= Selects füllen / Gesamt-Render ================= */
  function fuelleSelects() {
    const mitDaten = new Set(state.ergebnisse.map(e => e.disziplinId));
    const opts = state.disziplinen.filter(d => mitDaten.has(d.id))
      .map(d => `<option value="${esc(d.id)}">${esc(d.nr)} · ${esc(d.titel)}</option>`).join('');
    $('auswertung-select').innerHTML = '<option value="">— einzelne Disziplin wählen —</option>' + opts;
    $('erg-filter-disziplin').innerHTML = '<option value="">Alle Disziplinen</option>' + opts;
    $('export-disziplin').innerHTML = state.disziplinen
      .map(d => `<option value="${esc(d.id)}">${esc(d.nr)} · ${esc(d.titel)}${d.waffe ? ' – ' + esc(d.waffe) : ''}</option>`).join('');
  }

  function renderAlles() {
    renderChips(); renderFavoriten(); renderDiszListe(); renderLetzte();
    renderSchuetzenDatalist(); fuelleSelects(); zeigeWarnung();
    if (state.aktuelleDisziplin) waehleDisziplin(state.aktuelleDisziplin.id, { fokus: false });
    checkValid();
  }

  /* ================= Boot ================= */
  const bootText = t => { const el = $('boot-text'); if (el) el.textContent = t; };
  const bootAus = () => { const el = $('boot'); if (el) el.classList.add('hidden'); };

  async function boot() {
    try {
      bootText('Datenbank öffnen…');
      await DB.init();
      bootText('Disziplinen-Quellen laden…');
      state.quellenBericht = await ladeQuellen();
      state.disziplinen = getAlleDisziplinen();
      state.bloecke = getBloecke(state.disziplinen);

      bootText('Einstellungen laden…');
      let gespeicherte = await DB.getEinstellungen();
      const leer = (await DB.count('schuetzen')) === 0 && (await DB.count('ergebnisse')) === 0;
      if (leer && Object.keys(gespeicherte).length === 0 && typeof MUSTER !== 'undefined') {
        bootText('Beispiel-VM wird angelegt…');
        state.demoHinweis = await MUSTER.laden();
        gespeicherte = await DB.getEinstellungen();
      }
      state.einstellungen = { ...DEFAULTS, ...gespeicherte };
      if (!Array.isArray(gespeicherte.aktiveBloecke)) {
        state.einstellungen.aktiveBloecke = state.bloecke.map(b => b.id);
      }
      await ladeDaten();

      const autoModus = (matchMedia('(pointer: coarse)').matches && 'ontouchstart' in window) ? 'touch' : 'pc';
      applyModus(cfg().modus || autoModus, false);
      applySound(cfg().sound !== false);

      renderAlles();
      verdrahteEvents();
      setupKeyboard();

      if (cfg().favoriten.length) waehleDisziplin(cfg().favoriten[0], { fokus: false });
      bootAus();
      $('schuetze-input').focus();

      if (state.demoHinweis) {
        toast(`Beispiel-VM geladen: ${state.demoHinweis.schuetzenNeu} Schützen, ${state.demoHinweis.ergebnisseNeu} Ergebnisse. Zurücksetzen: ⚙️ Einstellungen → Daten.`, 'info', 7000);
      }
      if (fehlendeQuellen().length) SOUND.spiel('error');
    } catch (e) {
      bootText('Start fehlgeschlagen: ' + e.message);
      console.error(e);
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.APP = { state, SOUND, waehleDisziplin, speichern, resetForm, ladeQuellen };
})();
