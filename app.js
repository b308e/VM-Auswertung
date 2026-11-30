/* =====================================================================
 * app.js – VM-Auswertung
 * ---------------------------------------------------------------------
 * Workflow:
 *   1. Disziplin-Nummer tippen (253 findet 2.53) -> automatisch zum Namen
 *   2. Name tippen, Autovervollständigung, Tab/Enter bestätigt -> Ergebnis
 *   3. Ergebnis tippen, Tab/Enter speichert -> zurück zur Nummer
 * Tab und Enter sind gleichwertig.
 * Alle übrigen Funktionen bleiben erhalten.
 * ===================================================================== */
'use strict';

(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = s => {
    const t = String(s ?? '').trim().replace(',', '.');
    return t === '' ? NaN : Number(t);
  };
  const key = s => String(s || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('de');

  /* Nur Ziffern und Buchstaben, für Nummernvergleich */
  const nurZiffern = s => String(s || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();

  const state = {
    disziplinen: [], bloecke: [], schuetzen: [], ergebnisse: [],
    settings: {}, aktuelleDisziplin: null, editId: null, quellen: []
  };

  const defaults = () => ({
    aktiveBloecke: state.bloecke.map(b => b.id),
    favoriten: [], schnellwahl: [], wertungOverride: {},
    modus: matchMedia('(pointer: coarse)').matches ? 'touch' : 'pc',
    vereinsname: 'Vereinsmeisterschaft'
  });

  function toast(text) {
    const box = $('toast-container');
    if (!box) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = text;
    box.appendChild(el);
    setTimeout(() => el.remove(), 4500);
  }

  async function loadData() {
    state.schuetzen = await DB.getAll('schuetzen');
    state.ergebnisse = await DB.getAll('ergebnisse');
  }

  function activeDisziplinen() {
    const aktiv = state.settings.aktiveBloecke || [];
    return state.disziplinen.filter(d => aktiv.includes(d.blockId));
  }

  const findD = id => state.disziplinen.find(d => d.id === id) || null;
  const tasteFuer = id => (state.settings.schnellwahl || []).find(x => x.disziplinId === id)?.taste || '';

  async function saveSetting(k, v) {
    state.settings[k] = v;
    await DB.setEinstellung(k, v);
  }

  function applyMode(mode) {
    document.body.classList.remove('pc-mode', 'touch-mode');
    document.body.classList.add(mode + '-mode');
    const lbl = $('modus-label'); if (lbl) lbl.textContent = mode.toUpperCase();
    $('btn-pc')?.classList.toggle('active', mode === 'pc');
    $('btn-touch')?.classList.toggle('active', mode === 'touch');
    state.settings.modus = mode;
    DB.setEinstellung('modus', mode);
  }

  function renderHeader() {
    $('chip-schuetzen').textContent = state.schuetzen.length;
    $('chip-ergebnisse').textContent = state.ergebnisse.length;
    $('chip-disziplinen').textContent = activeDisziplinen().length;
    const bv = $('brand-verein');
    if (bv) bv.textContent = state.settings.vereinsname || 'Schützenverein';
    const fehlend = state.quellen.filter(q => !q.ok);
    $('warn-banner').classList.toggle('hidden', fehlend.length === 0);
    $('warn-text').textContent = fehlend.length ? 'Quellen fehlen: ' + fehlend.map(q => q.file).join(', ') : '';
  }

  function renderNames() {
    const dl = $('schuetzen-datalist');
    dl.innerHTML = '';
    [...state.schuetzen].sort((a, b) => a.name.localeCompare(b.name, 'de')).forEach(s => {
      const o = document.createElement('option');
      o.value = s.name;
      dl.appendChild(o);
    });
  }

  function badges(d) {
    const wbkKlasse = { gruen: 'wbk-gruen', gelb: 'wbk-gelb', beide: 'wbk-beide' }[d.wbk] || '';
    const teile = [`<span class="badge-item verband">${esc(d.verband)}</span>`];
    if (d.art) teile.push(`<span class="badge-item">${esc(d.art)}</span>`);
    if (d.wbkLabel) teile.push(`<span class="badge-item ${wbkKlasse}">${esc(d.wbkLabel)}</span>`);
    if (d.schuss) teile.push(`<span class="badge-item">${d.schuss} Schuss</span>`);
    return `<span class="badges">${teile.join('')}</span>`;
  }

  function renderFavoriten() {
    const box = $('favoriten-liste');
    box.innerHTML = '';
    const fav = state.settings.favoriten || [];
    if (!fav.length) {
      box.innerHTML = '<p class="hint">Keine Favoriten – in Einstellungen auswählen.</p>';
      return;
    }
    for (const id of fav) {
      const d = findD(id); if (!d) continue;
      const t = tasteFuer(id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'quick-btn' + (state.aktuelleDisziplin?.id === id ? ' active' : '');
      b.dataset.id = id;
      b.innerHTML = `${t ? '<kbd>' + esc(t) + '</kbd>' : ''}<b>${esc(d.nr)}</b>
        <span>${esc(d.titel)}</span>${d.waffe ? '<small>' + esc(d.waffe) + '</small>' : ''}`;
      b.onclick = () => { selectDisziplin(id); fokusName(); };
      box.appendChild(b);
    }
  }

  /* ---------- Nummernsuche: 253 findet 2.53 ---------- */
  function nummernTreffer(eingabe) {
    const q = nurZiffern(eingabe);
    if (!q) return [];
    const pool = activeDisziplinen();

    // 1) Exakte Kurzform (nr oder nr2 ohne Punkt/Leerzeichen)
    const exakt = pool.filter(d =>
      nurZiffern(d.nr) === q || (d.nr2 && nurZiffern(d.nr2) === q));
    if (exakt.length) return exakt;

    // 2) Präfix der Kurzform
    const praefix = pool.filter(d =>
      nurZiffern(d.nr).startsWith(q) || (d.nr2 && nurZiffern(d.nr2).startsWith(q)));
    if (praefix.length) return praefix;

    return [];
  }

  function renderDiszListe() {
    const box = $('disz-liste');
    const eingabe = $('disz-filter').value.trim();
    const filter = eingabe.toLowerCase();
    const q = nurZiffern(eingabe);

    let list;
    if (q && /^\d/.test(eingabe)) {
      // Zahleneingabe: Nummernsuche ohne Punkt
      list = nummernTreffer(eingabe);
      if (!list.length) {
        list = activeDisziplinen().filter(d => d.suchtext.includes(filter));
      }
    } else {
      list = activeDisziplinen().filter(d => !filter || d.suchtext.includes(filter));
    }

    box.innerHTML = '';
    for (const d of list.slice(0, 200)) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'disz-row' + (state.aktuelleDisziplin?.id === d.id ? ' active' : '');
      row.dataset.id = d.id;
      row.innerHTML = `<b>${esc(d.nr)}</b>
        <span>${esc(d.titel)}${d.waffe ? '<br>' + esc(d.waffe) : ''}${badges(d)}</span>`;
      row.onclick = () => { selectDisziplin(d.id); fokusName(); };
      box.appendChild(row);
    }
    if (list.length > 200) box.insertAdjacentHTML('beforeend', '<p class="hint" style="padding:8px">Filter eingrenzen…</p>');
    if (!list.length) box.innerHTML = '<p class="hint" style="padding:8px">Keine passenden Disziplinen.</p>';

    return list;
  }

  function renderLetzte() {
    const ul = $('letzte-liste');
    ul.innerHTML = '';
    const last = [...state.ergebnisse].sort((a, b) => b.id - a.id).slice(0, 8);
    if (!last.length) { ul.innerHTML = '<li class="hint">Noch keine Einträge.</li>'; return; }
    for (const e of last) {
      const d = findD(e.disziplinId);
      const li = document.createElement('li');
      li.innerHTML = `<span>${esc(e.schuetzeName)}</span>
        <b>${WERTUNG.formatWert(e.wert, d?.einheit)} ${esc(d?.nr || '')}</b>
        <button type="button" data-edit="${e.id}" title="Bearbeiten">✎</button>
        <button type="button" data-del="${e.id}" title="Löschen">🗑</button>`;
      li.querySelector('[data-edit]').onclick = () => editErgebnis(e.id);
      li.querySelector('[data-del]').onclick = () => deleteErgebnis(e.id);
      ul.appendChild(li);
    }
  }

  /* ---------- Disziplin wählen ---------- */
  function selectDisziplin(id) {
    const d = findD(id); if (!d) return;
    state.aktuelleDisziplin = d;
    $('disziplin-id').value = id;
    $('disziplin-text').textContent = d.label;
    $('disziplin-anzeige').classList.remove('incomplete');
    $('einheit-select').value = d.einheit;

    /* Speed: nur Endergebnis nötig, Zusatzfelder bleiben versteckt */
    $('speed-helfer').classList.add('hidden');
    $('ergebnis-input').readOnly = false;
    $('ergebnis-input').placeholder =
      d.einheit === 'zeit' ? 'Gesamtzeit, z. B. 84,62'
      : d.einheit === 'punkte' ? 'Punkte, z. B. 5,16'
      : d.einheit === 'treffer' ? 'Treffer, z. B. 28'
      : 'Ringe, z. B. 542';

    document.querySelectorAll('.quick-btn,.disz-row').forEach(el =>
      el.classList.toggle('active', el.dataset.id === id));
    checkValid();
  }

  function fokusName() {
    const f = $('schuetze-input');
    f.focus();
    f.select();
  }
  function fokusErgebnis() {
    const f = $('ergebnis-input');
    f.focus();
    f.select();
  }
  function fokusNummer() {
    const f = $('disz-filter');
    f.focus();
    f.select();
  }

  function checkValid() {
    const name = $('schuetze-input').value.trim();
    const wert = num($('ergebnis-input').value);
    const disz = $('disziplin-id').value;
    const missing = [];
    if (!disz) missing.push('Disziplin');
    if (!name) missing.push('Name');
    if (!Number.isFinite(wert)) missing.push('Ergebnis');

    $('btn-speichern').disabled = missing.length > 0;
    $('pflicht-hinweis').textContent = missing.length ? 'Pflicht: ' + missing.join(' + ') : 'Bereit – Tab oder Enter speichert.';
    $('pflicht-hinweis').classList.toggle('ok', missing.length === 0);
    $('disziplin-anzeige').classList.toggle('incomplete', !disz);

    const st = $('schuetze-status');
    if (!name) { st.textContent = ''; st.className = 'status'; }
    else if (state.schuetzen.some(s => s.nameKey === key(name))) { st.textContent = 'bekannter Schütze'; st.className = 'status ok'; }
    else { st.textContent = 'neu – wird beim Speichern angelegt'; st.className = 'status neu'; }

    return missing.length === 0;
  }

  /* Nach dem Speichern: alles leeren, Fokus auf Nummernfeld */
  function resetForm(voll = true) {
    state.editId = null;
    $('edit-hinweis').classList.add('hidden');
    $('btn-speichern').innerHTML = 'Speichern <kbd>Enter</kbd>';
    $('schuetze-input').value = '';
    $('ergebnis-input').value = '';
    $('info-input').value = '';
    $('treffer-input').value = '';
    $('zeit-input').value = '';
    if (voll) {
      state.aktuelleDisziplin = null;
      $('disziplin-id').value = '';
      $('disziplin-text').textContent = '– bitte wählen –';
      $('disziplin-anzeige').classList.add('incomplete');
      $('disz-filter').value = '';
      document.querySelectorAll('.quick-btn,.disz-row').forEach(el => el.classList.remove('active'));
      renderDiszListe();
    }
    checkValid();
    fokusNummer();
  }

  /* ---------- Speichern ---------- */
  async function speichern() {
    if (!checkValid()) return;

    const name = $('schuetze-input').value.trim();
    const d = state.aktuelleDisziplin;
    const wert = num($('ergebnis-input').value);
    const info = $('info-input').value.trim();

    try {
      const r = await DB.getOrCreateSchuetze(name);
      if (r.neu) state.schuetzen.push(r.schuetze);

      const rec = {
        schuetzeId: r.schuetze.id,
        schuetzeName: r.schuetze.name,
        disziplinId: d.id,
        wert, info,
        datum: new Date().toISOString()
      };

      if (state.editId) {
        rec.id = state.editId;
        await DB.put('ergebnisse', rec);
        toast('Eintrag aktualisiert.');
      } else {
        const vorhanden = await DB.findErgebnis(r.schuetze.id, d.id);
        if (vorhanden) {
          const overwrite = confirm(
            `${r.schuetze.name} hat diese Disziplin bereits.\n\nOK = überschreiben\nAbbrechen = zusätzlichen Versuch speichern`);
          if (overwrite) {
            rec.id = vorhanden.id;
            await DB.put('ergebnisse', rec);
          } else {
            await DB.add('ergebnisse', rec);
          }
        } else {
          await DB.add('ergebnisse', rec);
        }
        toast(`Gespeichert: ${r.schuetze.name} · ${d.nr} · ${WERTUNG.formatWert(wert, d.einheit)}`);
      }

      await loadData();
      renderAll();
      resetForm(true);
    } catch (e) {
      alert('Speichern fehlgeschlagen: ' + e.message);
    }
  }

  async function deleteErgebnis(id) {
    const e = state.ergebnisse.find(x => x.id === id);
    if (!e) return;
    if (!confirm(`Eintrag löschen?\n${e.schuetzeName} · ${findD(e.disziplinId)?.nr || ''}`)) return;
    await DB.delete('ergebnisse', id);
    await loadData();
    renderAll();
    toast('Eintrag gelöscht.');
  }

  function editErgebnis(id) {
    const e = state.ergebnisse.find(x => x.id === id);
    if (!e) return;
    closeModal('modal-ergebnisse');
    state.editId = id;
    $('edit-hinweis').textContent = 'Bearbeitung Eintrag #' + id + ' – Esc bricht ab';
    $('edit-hinweis').classList.remove('hidden');
    $('btn-speichern').innerHTML = 'Aktualisieren <kbd>Enter</kbd>';
    selectDisziplin(e.disziplinId);
    $('schuetze-input').value = e.schuetzeName;
    $('ergebnis-input').value = String(e.wert).replace('.', ',');
    $('info-input').value = e.info || '';
    checkValid();
    fokusErgebnis();
  }

  function fillSelects() {
    const withData = new Set(state.ergebnisse.map(e => e.disziplinId));
    const opts = state.disziplinen.filter(d => withData.has(d.id))
      .map(d => `<option value="${esc(d.id)}">${esc(d.nr)} · ${esc(d.titel)}</option>`).join('');
    $('auswertung-select').innerHTML = '<option value="">Alle mit Ergebnissen</option>' + opts;
    $('erg-filter-disziplin').innerHTML = '<option value="">Alle Disziplinen</option>' + opts;
    $('export-disziplin').innerHTML = state.disziplinen
      .map(d => `<option value="${esc(d.id)}">${esc(d.nr)} · ${esc(d.titel)}</option>`).join('');
  }

  function renderAuswertung() {
    const sel = $('auswertung-select').value;
    const scope = $('auswertung-scope').value;
    let pool = state.disziplinen;
    if (sel) pool = pool.filter(d => d.id === sel);
    else if (scope === 'aktiv') pool = activeDisziplinen();
    else if (scope === 'favoriten') pool = pool.filter(d => (state.settings.favoriten || []).includes(d.id));

    const listen = WERTUNG.alleRanglisten(pool, state.ergebnisse, state.settings.wertungOverride || {});
    const box = $('auswertung-content');
    if (!listen.length) { box.innerHTML = '<p class="hint">Keine Ergebnisse vorhanden.</p>'; return; }
    box.innerHTML = listen.map(l => {
      const d = l.disziplin;
      return `<section class="rank-card">
        <h3><span>${esc(d.nr)}</span> ${esc(d.titel)}${d.waffe ? ' <small>· ' + esc(d.waffe) + '</small>' : ''}</h3>
        <p class="hint">${esc(l.wertungText)} · ${l.stats.teilnehmer} Teilnehmer</p>
        <table>
          <thead><tr><th>Platz</th><th>Schütze</th><th>Ergebnis</th><th>Hinweis</th></tr></thead>
          <tbody>${l.eintraege.map(e => `<tr class="${e.platz <= 3 ? 'podium-' + e.platz : ''}">
            <td>${e.platz}</td>
            <td>${esc(e.name)}${e.gleichstand ? ' <small>(Gleichstand)</small>' : ''}</td>
            <td><b>${WERTUNG.formatWert(e.wert, d.einheit)}</b> ${esc(d.einheitLabel)}</td>
            <td>${esc(e.info || '')}${e.versuche > 1 ? ' · bester von ' + e.versuche : ''}</td>
          </tr>`).join('')}</tbody>
        </table>
      </section>`;
    }).join('');
  }

  function renderErgebnisse() {
    const search = $('erg-search').value.trim().toLowerCase();
    const fd = $('erg-filter-disziplin').value;
    let list = [...state.ergebnisse].sort((a, b) => b.id - a.id);
    if (fd) list = list.filter(e => e.disziplinId === fd);
    if (search) list = list.filter(e => {
      const d = findD(e.disziplinId);
      return `${e.schuetzeName} ${d?.nr} ${d?.titel} ${e.info}`.toLowerCase().includes(search);
    });

    $('erg-count').textContent = `${list.length} Einträge`;
    const tb = $('erg-tbody');
    tb.innerHTML = list.map(e => {
      const d = findD(e.disziplinId);
      return `<tr>
        <td>${esc(e.schuetzeName)}</td>
        <td><b>${esc(d?.nr || '?')}</b> ${esc(d?.titel || '')}</td>
        <td>${WERTUNG.formatWert(e.wert, d?.einheit)} ${esc(d?.einheitLabel || '')}</td>
        <td>${esc(e.info || '')}</td>
        <td><button type="button" data-edit="${e.id}">✎</button>
            <button type="button" data-del="${e.id}">🗑</button></td>
      </tr>`;
    }).join('') || '<tr><td colspan="5">Keine Einträge.</td></tr>';

    tb.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => editErgebnis(Number(b.dataset.edit)));
    tb.querySelectorAll('[data-del]').forEach(b => b.onclick = () => deleteErgebnis(Number(b.dataset.del)));
  }

  function renderSchuetzen() {
    const search = $('schuetzen-search').value.trim().toLowerCase();
    const ul = $('schuetzen-liste-admin');
    const list = [...state.schuetzen].sort((a, b) => a.name.localeCompare(b.name, 'de'))
      .filter(s => !search || s.name.toLowerCase().includes(search));

    ul.innerHTML = list.map(s => {
      const n = state.ergebnisse.filter(e => e.schuetzeId === s.id).length;
      return `<li><span>${esc(s.name)} <small>(${n} Ergebnisse)</small></span>
        <button type="button" data-del="${s.id}">🗑</button></li>`;
    }).join('') || '<li class="hint">Keine Schützen.</li>';

    ul.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      const id = Number(b.dataset.del);
      const s = state.schuetzen.find(x => x.id === id);
      const ergs = state.ergebnisse.filter(e => e.schuetzeId === id);
      if (!confirm(`${s.name} und ${ergs.length} Ergebnisse löschen?`)) return;
      for (const e of ergs) await DB.delete('ergebnisse', e.id);
      await DB.delete('schuetzen', id);
      await loadData();
      renderAll();
      renderSchuetzen();
    });
  }

  function renderSettings() {
    $('verein-name').value = state.settings.vereinsname || 'Vereinsmeisterschaft';
    renderBlocks();
    renderFavSettings();
    renderKeys();
    renderWertungSettings();
    renderDiagnose();
  }

  function renderBlocks() {
    const box = $('block-liste');
    const aktiv = new Set(state.settings.aktiveBloecke || []);
    box.innerHTML = '';
    for (const [teil, blocks] of getBloeckeNachVerband(state.disziplinen)) {
      const h = document.createElement('h3');
      h.textContent = teil;
      box.appendChild(h);
      const grid = document.createElement('div');
      grid.className = 'block-grid';
      for (const b of blocks) {
        const lab = document.createElement('label');
        lab.className = 'check-row';
        lab.innerHTML = `<input type="checkbox" ${aktiv.has(b.id) ? 'checked' : ''}>
          <span>${esc(b.label)} (${b.count})</span>`;
        lab.querySelector('input').onchange = async ev => {
          const set = new Set(state.settings.aktiveBloecke || []);
          ev.target.checked ? set.add(b.id) : set.delete(b.id);
          await saveSetting('aktiveBloecke', [...set]);
          renderAll();
          renderBlocks();
        };
        grid.appendChild(lab);
      }
      box.appendChild(grid);
    }
  }

  function renderFavSettings() {
    const filter = $('fav-filter').value.trim().toLowerCase();
    const fav = new Set(state.settings.favoriten || []);
    const box = $('fav-disz-liste');
    box.innerHTML = '';
    for (const d of state.disziplinen.filter(d => !filter || d.suchtext.includes(filter)).slice(0, 250)) {
      const lab = document.createElement('label');
      lab.className = 'check-row';
      lab.innerHTML = `<input type="checkbox" ${fav.has(d.id) ? 'checked' : ''}>
        <span><b>${esc(d.nr)}</b> ${esc(d.titel)}${d.waffe ? ' · ' + esc(d.waffe) : ''}</span>`;
      lab.querySelector('input').onchange = async ev => {
        let a = [...(state.settings.favoriten || [])];
        if (ev.target.checked) { if (!a.includes(d.id)) a.push(d.id); }
        else {
          a = a.filter(x => x !== d.id);
          await saveSetting('schnellwahl', (state.settings.schnellwahl || []).filter(s => s.disziplinId !== d.id));
        }
        await saveSetting('favoriten', a);
        renderAll();
        renderFavSettings();
        renderKeys();
      };
      box.appendChild(lab);
    }
  }

  function renderKeys() {
    const box = $('tasten-belegung');
    const fav = (state.settings.favoriten || []).map(findD).filter(Boolean);
    if (!fav.length) { box.innerHTML = '<p class="hint">Erst Favoriten auswählen.</p>'; return; }
    const keys = ['F1','F2','F3','F4','F5','F6','F7','F8','F9','F10','F11','F12',
      ...'123456789'.split(''), ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];
    box.innerHTML = '';
    for (const k of keys) {
      const current = (state.settings.schnellwahl || []).find(x => x.taste === k);
      const row = document.createElement('label');
      row.className = 'key-row';
      row.innerHTML = `<kbd>${k}</kbd><select><option value="">frei</option>${fav.map(d =>
        `<option value="${esc(d.id)}" ${current?.disziplinId === d.id ? 'selected' : ''}>${esc(d.nr)} ${esc(d.titel)}</option>`).join('')}</select>`;
      row.querySelector('select').onchange = async ev => {
        let a = (state.settings.schnellwahl || []).filter(x => x.taste !== k);
        if (ev.target.value) a.push({ taste: k, disziplinId: ev.target.value });
        await saveSetting('schnellwahl', a);
        renderAll();
      };
      box.appendChild(row);
    }
  }

  function renderWertungSettings() {
    const box = $('wertung-liste');
    const ids = new Set([...state.ergebnisse.map(e => e.disziplinId), ...(state.settings.favoriten || [])]);
    const list = state.disziplinen.filter(d => ids.has(d.id));
    box.innerHTML = list.map(d => {
      const ov = (state.settings.wertungOverride || {})[d.id] || '';
      return `<label class="key-row"><span><b>${esc(d.nr)}</b> ${esc(d.titel)}</span>
        <select data-id="${esc(d.id)}">
          <option value="">Standard (${d.richtung === 'runter' ? 'niedrigste Zeit' : 'höchste Zahl'})</option>
          <option value="hoch" ${ov === 'hoch' ? 'selected' : ''}>höchste Zahl gewinnt</option>
          <option value="runter" ${ov === 'runter' ? 'selected' : ''}>niedrigste Zahl gewinnt</option>
        </select></label>`;
    }).join('') || '<p class="hint">Noch keine relevanten Disziplinen.</p>';

    box.querySelectorAll('select').forEach(sel => sel.onchange = async () => {
      const o = { ...(state.settings.wertungOverride || {}) };
      if (sel.value) o[sel.dataset.id] = sel.value; else delete o[sel.dataset.id];
      await saveSetting('wertungOverride', o);
      renderAuswertung();
    });
  }

  async function renderDiagnose() {
    const db = await DB.diagnose();
    const sb = SB.diagnose();
    $('diagnose-box').textContent =
      'QUELLEN:\n' + state.quellen.map(q => `${q.ok ? 'OK' : 'FEHLT'} ${q.file}${q.fehler ? ' – ' + q.fehler : ''}`).join('\n') +
      '\n\nTEILE:\n' + sb.jeTeil.map(t => `${t.key}: ${t.count}`).join('\n') +
      `\nGesamt: ${sb.anzahlDisziplinen}\nFehlend: ${sb.fehlend.join(', ') || 'keine'}` +
      `\n\nDATENBANK: Version ${db.version}\nSchützen: ${db.counts.schuetzen}\nErgebnisse: ${db.counts.ergebnisse}\nEinstellungen: ${db.counts.einstellungen}`;
  }

  function renderAll() {
    renderHeader();
    renderNames();
    renderFavoriten();
    renderDiszListe();
    renderLetzte();
    fillSelects();
    checkValid();
    if (!$('modal-auswertung').classList.contains('hidden')) renderAuswertung();
    if (!$('modal-ergebnisse').classList.contains('hidden')) renderErgebnisse();
    if (!$('modal-schuetzen').classList.contains('hidden')) renderSchuetzen();
  }

  function openModal(id) {
    $(id).classList.remove('hidden');
    if (id === 'modal-einstellungen') renderSettings();
    if (id === 'modal-auswertung') renderAuswertung();
    if (id === 'modal-ergebnisse') renderErgebnisse();
    if (id === 'modal-schuetzen') renderSchuetzen();
  }
  function closeModal(id) { $(id)?.classList.add('hidden'); }

  async function csvImport() {
    const f = $('csv-import').files[0];
    if (!f) { alert('Bitte CSV-Datei wählen.'); return; }
    const text = (await f.text()).replace(/^\uFEFF/, '');
    const names = text.split(/\r?\n/)
      .map(z => z.split(';')[0].trim().replace(/^"|"$/g, ''))
      .filter(x => x && !/^name$/i.test(x));
    const r = await DB.importSchuetzenList(names);
    await loadData();
    renderAll();
    renderSchuetzen();
    $('csv-import').value = '';
    alert(`${r.neu} neu, ${r.vorhanden} vorhanden.`);
  }

  async function jsonImport() {
    const f = $('import-json-file').files[0];
    if (!f) return;
    try {
      const data = EXPORT.parseBackup(await f.text());
      if (!confirm('Backup importieren? Aktuelle Daten werden ersetzt.')) return;
      await DB.importAll(data, { replace: true });
      state.settings = { ...defaults(), ...(await DB.getEinstellungen()) };
      await loadData();
      applyMode(state.settings.modus || 'pc');
      renderAll();
      alert('Backup importiert.');
    } catch (e) {
      alert('Import fehlgeschlagen: ' + e.message);
    }
    $('import-json-file').value = '';
  }

  /* =====================================================================
   * WORKFLOW: Tab und Enter gleichwertig
   * ===================================================================== */

  /* Nummernfeld: bei eindeutigem Treffer sofort weiter */
  function nummerEingabe() {
    const eingabe = $('disz-filter').value.trim();
    renderDiszListe();

    if (!eingabe) return;

    // Nur bei reiner Zahleneingabe automatisch weiterschalten
    if (!/^[\d.\s]+$/.test(eingabe)) return;

    const treffer = nummernTreffer(eingabe);
    if (treffer.length === 1) {
      selectDisziplin(treffer[0].id);
      fokusName();
    }
  }

  /* Tab/Enter im Nummernfeld */
  function nummerWeiter() {
    const eingabe = $('disz-filter').value.trim();
    if (!eingabe) { fokusName(); return; }

    const treffer = nummernTreffer(eingabe);
    if (treffer.length === 1) {
      selectDisziplin(treffer[0].id);
      fokusName();
      return;
    }
    if (treffer.length > 1) {
      selectDisziplin(treffer[0].id);
      toast(`${treffer.length} Treffer – ${treffer[0].nr} gewählt. Pfeil runter oder Klick zum Wechseln.`);
      fokusName();
      return;
    }
    // Kein Treffer: Textsuche versuchen
    const q = eingabe.toLowerCase();
    const text = activeDisziplinen().filter(d => d.suchtext.includes(q));
    if (text.length >= 1) {
      selectDisziplin(text[0].id);
      fokusName();
      return;
    }
    toast('Keine Disziplin gefunden: ' + eingabe);
  }

  /* Tab/Enter im Namensfeld */
  function nameWeiter() {
    const f = $('schuetze-input');
    const wert = f.value.trim();
    if (!wert) { toast('Bitte Namen eingeben.'); return; }

    // Autovervollständigung: eindeutiger Präfix-Treffer wird ergänzt
    const known = state.schuetzen.filter(s => s.name.toLowerCase().startsWith(wert.toLowerCase()));
    if (known.length === 1 && known[0].name.toLowerCase() !== wert.toLowerCase()) {
      f.value = known[0].name;
    }
    checkValid();

    if (!$('disziplin-id').value) {
      toast('Bitte zuerst eine Disziplin wählen.');
      fokusNummer();
      return;
    }
    fokusErgebnis();
  }

  /* Tab/Enter im Ergebnisfeld */
  function ergebnisWeiter() {
    if (checkValid()) speichern();
    else toast('Pflichtfelder fehlen.');
  }

  function setupEvents() {
    $('btn-pc').onclick = () => applyMode('pc');
    $('btn-touch').onclick = () => applyMode('touch');
    $('btn-einstellungen').onclick = () => openModal('modal-einstellungen');
    $('btn-auswertung').onclick = () => openModal('modal-auswertung');
    $('btn-export').onclick = () => openModal('modal-export');
    $('btn-ergebnisse').onclick = () => openModal('modal-ergebnisse');
    $('btn-schuetzen').onclick = () => openModal('modal-schuetzen');
    $('btn-warn-details').onclick = () => openModal('modal-einstellungen');

    document.addEventListener('click', e => {
      const cb = e.target.closest('[data-close]');
      if (cb) { cb.closest('.modal')?.classList.add('hidden'); return; }
      if (e.target.classList?.contains('modal')) e.target.classList.add('hidden');
    });

    document.querySelectorAll('.tab').forEach(t => t.onclick = () => {
      document.querySelectorAll('.tab').forEach(x => x.classList.toggle('active', x === t));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === t.dataset.tab));
    });

    /* --- Workflow-Felder --- */
    $('disz-filter').addEventListener('input', nummerEingabe);
    $('schuetze-input').addEventListener('input', checkValid);
    $('ergebnis-input').addEventListener('input', checkValid);

    $('btn-schuetze-clear').onclick = () => { $('schuetze-input').value = ''; checkValid(); fokusName(); };
    $('btn-speichern').onclick = speichern;
    $('btn-reset').onclick = () => resetForm(true);
    $('btn-neuer-schuetze').onclick = () => {
      $('schuetze-input').value = '';
      $('ergebnis-input').value = '';
      $('info-input').value = '';
      checkValid();
      fokusName();
    };
    $('btn-letzter-loeschen').onclick = () => {
      const last = [...state.ergebnisse].sort((a, b) => b.id - a.id)[0];
      if (last) deleteErgebnis(last.id); else toast('Keine Einträge vorhanden.');
    };

    $('fav-filter').addEventListener('input', renderFavSettings);
    $('verein-name').addEventListener('change', async e => {
      await saveSetting('vereinsname', e.target.value.trim() || 'Vereinsmeisterschaft');
      renderHeader();
    });

    $('btn-alle-bloecke-an').onclick = async () => {
      await saveSetting('aktiveBloecke', state.bloecke.map(b => b.id));
      renderAll(); renderBlocks();
    };
    $('btn-alle-bloecke-aus').onclick = async () => {
      await saveSetting('aktiveBloecke', []);
      renderAll(); renderBlocks();
    };

    $('auswertung-scope').onchange = renderAuswertung;
    $('auswertung-select').onchange = renderAuswertung;
    $('erg-search').addEventListener('input', renderErgebnisse);
    $('erg-filter-disziplin').onchange = renderErgebnisse;
    $('schuetzen-search').addEventListener('input', renderSchuetzen);

    $('btn-schuetze-neu').onclick = async () => {
      const name = prompt('Name des neuen Schützen:');
      if (!name || !name.trim()) return;
      await DB.getOrCreateSchuetze(name);
      await loadData();
      renderAll(); renderSchuetzen();
    };
    $('btn-csv-import').onclick = csvImport;
    $('btn-import-json').onclick = () => $('import-json-file').click();
    $('import-json-file').onchange = jsonImport;

    $('btn-musterdaten').onclick = async () => {
      const ersetzen = $('muster-ersetzen').checked;
      if (ersetzen && !confirm('Vorhandene Ergebnisse ersetzen?')) return;
      const r = await MUSTER.laden({ ersetzen, einstellungenModus: ersetzen ? 'ersetzen' : 'fehlend' });
      state.settings = { ...defaults(), ...(await DB.getEinstellungen()) };
      await loadData();
      renderAll();
      alert(`Musterdaten geladen: ${r.ergebnisseNeu} Ergebnisse.`);
    };
    $('btn-reset-ergebnisse').onclick = async () => {
      if (!confirm('Alle Ergebnisse löschen?')) return;
      await DB.resetErgebnisse();
      await loadData(); renderAll();
    };
    $('btn-reset-alles').onclick = async () => {
      if (!confirm('Alles löschen? Schützen, Ergebnisse und Einstellungen.')) return;
      await DB.resetAlles();
      state.settings = defaults();
      await loadData(); renderAll();
    };
    $('btn-diagnose-refresh').onclick = renderDiagnose;

    $('export-scope').onchange = () =>
      $('export-disziplin').classList.toggle('hidden', $('export-scope').value !== 'disziplin');
    document.querySelectorAll('[data-format]').forEach(b => b.onclick = async () => {
      const r = await EXPORT.run(b.dataset.format, {
        scope: $('export-scope').value,
        disziplinId: $('export-disziplin').value
      });
      toast(r.meldung);
    });

    /* --- Tastatur: Tab und Enter gleichwertig --- */
    document.addEventListener('keydown', e => {
      const aktiv = document.activeElement;
      const id = aktiv?.id || '';

      /* Escape */
      if (e.key === 'Escape') {
        const m = [...document.querySelectorAll('.modal:not(.hidden)')].pop();
        if (m) m.classList.add('hidden');
        else resetForm(true);
        return;
      }

      /* Tab / Enter in den Workflow-Feldern */
      const istWeiter = (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey));
      if (istWeiter) {
        if (id === 'disz-filter') { e.preventDefault(); nummerWeiter(); return; }
        if (id === 'schuetze-input') { e.preventDefault(); nameWeiter(); return; }
        if (id === 'ergebnis-input') { e.preventDefault(); ergebnisWeiter(); return; }
        if (id === 'info-input') { e.preventDefault(); ergebnisWeiter(); return; }
      }

      /* Shift+Tab: zurück */
      if (e.key === 'Tab' && e.shiftKey) {
        if (id === 'schuetze-input') { e.preventDefault(); fokusNummer(); return; }
        if (id === 'ergebnis-input') { e.preventDefault(); fokusName(); return; }
        if (id === 'info-input') { e.preventDefault(); fokusErgebnis(); return; }
      }

      /* Pfeil runter im Nummernfeld: ersten Listentreffer wählen */
      if (e.key === 'ArrowDown' && id === 'disz-filter') {
        const erste = $('disz-liste').querySelector('.disz-row');
        if (erste) { e.preventDefault(); selectDisziplin(erste.dataset.id); fokusName(); }
        return;
      }

      /* Schnellwahltasten F1-F12, Ziffern/Buchstaben nur außerhalb von Feldern */
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const inField = aktiv && ['INPUT', 'SELECT', 'TEXTAREA'].includes(aktiv.tagName);
      const t = /^F\d{1,2}$/.test(e.key) ? e.key : (!inField && e.key.length === 1 ? e.key.toUpperCase() : null);
      const sw = t && (state.settings.schnellwahl || []).find(x => x.taste === t);
      if (sw) { e.preventDefault(); selectDisziplin(sw.disziplinId); fokusName(); }
    });
  }

  async function boot() {
    try {
      $('boot-text').textContent = 'Datenbank öffnen…';
      await DB.init();

      $('boot-text').textContent = 'Disziplinen laden…';
      state.quellen = (typeof ladeOriginalDateien === 'function') ? await ladeOriginalDateien() : [];
      state.disziplinen = getAlleDisziplinen();
      state.bloecke = getBloecke(state.disziplinen);

      let saved = await DB.getEinstellungen();
      const empty = (await DB.count('schuetzen')) === 0 && (await DB.count('ergebnisse')) === 0;
      if (empty && Object.keys(saved).length === 0 && typeof MUSTER !== 'undefined') {
        await MUSTER.laden();
        saved = await DB.getEinstellungen();
      }

      state.settings = { ...defaults(), ...saved };
      if (!Array.isArray(state.settings.aktiveBloecke)) {
        state.settings.aktiveBloecke = state.bloecke.map(b => b.id);
      }

      await loadData();
      applyMode(state.settings.modus || 'pc');
      setupEvents();
      renderAll();

      $('boot').classList.add('hidden');
      fokusNummer();
    } catch (e) {
      console.error('[BOOT]', e);
      $('boot-text').textContent = 'Start fehlgeschlagen: ' + e.message;
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.APP = { state, selectDisziplin, speichern, resetForm };
})();