/* =====================================================================
 * app.js – VM-Auswertung
 * ---------------------------------------------------------------------
 * Ansichten: ein Taster schaltet PC -> Touch -> Handy.
 * Eingabemodi: Standard · F.L.I.N.K · S.P.E.C.I.A.L · S.M.A.R.T
 *
 * HANDBREMSE: ein Schalter bei der Moduswahl (standardmäßig aus).
 * An  = jeder Schritt braucht Tab oder Enter, nichts wird von allein
 *       übernommen – die Vorauswahl des Modus bleibt aber voll aktiv.
 * Aus = bisheriges Verhalten mit automatischen Sprüngen.
 * Für Standard ohne Wirkung, dort wird ohnehin alles bestätigt.
 * ===================================================================== */
'use strict';

(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? '').replace(/[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = s => { const t = String(s ?? '').trim().replace(',', '.'); return t === '' ? NaN : Number(t); };
  const key = s => String(s || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('de');
  const nurZiffern = s => String(s || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();

  const MODI = ['standard', 'superfast', 'special', 'reverse'];
  const MODUS_NAME = { standard: 'Standard', superfast: 'F.L.I.N.K', special: 'S.P.E.C.I.A.L', reverse: 'S.M.A.R.T' };
  const ANSICHTEN = ['pc', 'touch', 'mobile'];
  const ANSICHT_TEXT = { pc: 'PC', touch: 'Touch', mobile: 'Handy' };
  const MAX_STELLEN = { ringe: 3, treffer: 2 };
  const REV_PAGE = 6;

  const autoAnsicht = () => {
    if (window.innerWidth <= 700) return 'mobile';
    return matchMedia('(pointer: coarse)').matches ? 'touch' : 'pc';
  };

  const state = {
    disziplinen: [], bloecke: [], schuetzen: [], ergebnisse: [],
    settings: {}, aktuelleDisziplin: null, editId: null, quellen: [],
    autoTimer: null, reversePage: 1, reverseKandidaten: []
  };

  const modus = () => { const m = state.settings.eingabemodus; return MODI.includes(m) ? m : 'standard'; };
  const autoSaveAktiv = () => state.settings.autoSave !== false;
  const filterAktiv = () => state.settings.filterDisziplin !== false;
  const profileMap = () => state.settings.profile || {};

  /* Handbremse: gilt für alle Modi außer Standard */
  const handbremseAn = () => state.settings.handbremse === true;
  const handbremseAktiv = () => handbremseAn() && modus() !== 'standard';

  const defaults = () => ({
    aktiveBloecke: state.bloecke.map(b => b.id),
    favoriten: [], schnellwahl: [], wertungOverride: {},
    eingabemodus: 'standard', autoSave: true, filterDisziplin: true,
    handbremse: false,
    profile: {}, modus: autoAnsicht(), vereinsname: 'Vereinsmeisterschaft'
  });

  function toast(text) {
    const box = $('toast-container'); if (!box) return;
    const el = document.createElement('div');
    el.className = 'toast'; el.textContent = text;
    box.appendChild(el); setTimeout(() => el.remove(), 4500);
  }

  /* ---------- Optik für Schalter und Hinweis (nur diese Datei nötig) ---------- */
  function injectHandbremseStyles() {
    if (document.getElementById('hb-styles')) return;
    const s = document.createElement('style');
    s.id = 'hb-styles';
    s.textContent = `
.hb-panel{margin-top:12px;padding:12px;border:1px solid var(--linie);border-left:4px solid var(--gold);border-radius:var(--radius-klein);background:var(--flaeche-2)}
.hb-row{display:flex;align-items:center;gap:12px;cursor:pointer}
.hb-row.disabled{opacity:.55;cursor:not-allowed}
.hb-text{flex:1 1 auto;min-width:0}
.hb-text b{display:block;font-size:13.5px;color:var(--text)}
.hb-text small{display:block;margin-top:3px;font-size:12px;line-height:1.4;color:var(--text-3)}
.hb-input{position:absolute;opacity:0;width:0;height:0;pointer-events:none}
.hb-track{flex:0 0 auto;width:52px;height:30px;border-radius:999px;background:var(--feld-bg);border:1px solid var(--feld-linie);position:relative;transition:background .18s,border-color .18s}
.hb-knob{position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:var(--text-3);transition:transform .18s,background .18s}
.hb-input:checked + .hb-track{background:var(--gold);border-color:var(--gold)}
.hb-input:checked + .hb-track .hb-knob{transform:translateX(22px);background:#14171a}
.hb-input:focus-visible + .hb-track{outline:2px solid var(--gold);outline-offset:2px}
.hb-state{margin-top:9px;font-size:11.5px;color:var(--text-3)}
.hb-state.an{color:var(--gold);font-weight:700}
.hb-badge{display:flex;align-items:center;gap:8px;padding:7px 11px;border:1px solid var(--linie);border-left:4px solid var(--gold);border-radius:var(--radius-klein);background:var(--flaeche-2);color:var(--gold);font-size:12px;font-weight:700}
body.mobile-mode .hb-badge{font-size:11.5px;padding:6px 9px}
body.touch-mode .hb-track{width:60px;height:34px}
body.touch-mode .hb-knob{width:26px;height:26px}
body.touch-mode .hb-input:checked + .hb-track .hb-knob{transform:translateX(26px)}
`;
    document.head.appendChild(s);
  }

  function handbremseBadge() {
    let b = $('hb-badge');
    const pflicht = $('pflicht-hinweis');
    if (!pflicht) return;
    if (!b) {
      b = document.createElement('div');
      b.id = 'hb-badge';
      b.className = 'hb-badge hidden';
      pflicht.parentNode.insertBefore(b, pflicht);
    }
    const an = handbremseAktiv();
    b.classList.toggle('hidden', !an);
    if (an) b.textContent = 'Handbremse aktiv · Tab oder Enter bestätigt jeden Schritt';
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
  const schnellwahlListe = () => (state.settings.favoriten || []).map(findD).filter(Boolean);
  const bekannterName = wert => state.schuetzen.find(s => s.nameKey === key(wert)) || null;

  function gestarteteIds(disziplinId) {
    if (!disziplinId) return new Set();
    return new Set(state.ergebnisse.filter(e => e.disziplinId === disziplinId).map(e => e.schuetzeId));
  }
  function vorhandenFuer(schuetzeId, disziplinId) {
    if (!schuetzeId || !disziplinId) return null;
    return state.ergebnisse.find(e => e.schuetzeId === schuetzeId && e.disziplinId === disziplinId) || null;
  }

  async function saveSetting(k, v) { state.settings[k] = v; await DB.setEinstellung(k, v); }

  /* ---------- Profile ---------- */
  function profilFuer(schuetzeId, disziplinId) {
    const gespeichert = profileMap()[schuetzeId + '|' + disziplinId];
    if (gespeichert) return gespeichert;
    const werte = state.ergebnisse
      .filter(e => e.schuetzeId === schuetzeId && e.disziplinId === disziplinId)
      .map(e => Number(e.wert)).filter(Number.isFinite);
    if (!werte.length) return null;
    const mittel = werte.reduce((a, b) => a + b, 0) / werte.length;
    const varianz = werte.length > 1
      ? werte.reduce((a, b) => a + (b - mittel) ** 2, 0) / (werte.length - 1) : 64;
    return { mittel, sigma: Math.max(3, Math.sqrt(varianz)), n: werte.length };
  }

  function hatDisziplinDaten(disziplinId) {
    if (!disziplinId) return false;
    const pm = profileMap();
    if (Object.keys(pm).some(k => k.endsWith('|' + disziplinId))) return true;
    return state.ergebnisse.some(e => e.disziplinId === disziplinId);
  }

  function eligibleSchuetzen(disziplinId) {
    const weg = gestarteteIds(disziplinId);
    let eigenerId = null;
    if (state.editId) {
      const e = state.ergebnisse.find(x => x.id === state.editId);
      if (e) eigenerId = e.schuetzeId;
    }
    let liste = state.schuetzen.filter(s => !weg.has(s.id) || s.id === eigenerId);
    if (filterAktiv() && hatDisziplinDaten(disziplinId)) {
      liste = liste.filter(s => profilFuer(s.id, disziplinId));
    }
    return liste;
  }

  /* ---------- Ansicht ---------- */
  function applyMode(mode) {
    const m = ANSICHTEN.includes(mode) ? mode : 'pc';
    document.body.classList.remove('pc-mode', 'touch-mode', 'mobile-mode');
    document.body.classList.add(m + '-mode');
    const btn = $('btn-ansicht');
    if (btn) {
      btn.textContent = ANSICHT_TEXT[m];
      const next = ANSICHTEN[(ANSICHTEN.indexOf(m) + 1) % ANSICHTEN.length];
      btn.title = 'Ansicht: ' + ANSICHT_TEXT[m] + ' – klicken für ' + ANSICHT_TEXT[next];
    }
    state.settings.modus = m;
    DB.setEinstellung('modus', m);
  }
  function ansichtWeiterschalten() {
    const jetzt = state.settings.modus || 'pc';
    const next = ANSICHTEN[(ANSICHTEN.indexOf(jetzt) + 1) % ANSICHTEN.length];
    applyMode(next); toast('Ansicht: ' + ANSICHT_TEXT[next]);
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
    const diszId = $('disziplin-id').value;
    const offen = eligibleSchuetzen(diszId);
    dl.innerHTML = '';
    offen.sort((a, b) => a.name.localeCompare(b.name, 'de')).forEach(s => {
      const o = document.createElement('option'); o.value = s.name; dl.appendChild(o);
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
    const box = $('favoriten-liste'); box.innerHTML = '';
    const fav = state.settings.favoriten || [];
    if (!fav.length) { box.innerHTML = '<p class="hint">Keine Favoriten – in Einstellungen auswählen.</p>'; return; }
    fav.forEach((id, i) => {
      const d = findD(id); if (!d) return;
      const t = tasteFuer(id);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'quick-btn' + (state.aktuelleDisziplin?.id === id ? ' active' : '');
      b.dataset.id = id;
      const rang = (modus() === 'special') ? `<kbd>${i + 1}</kbd>` : (t ? `<kbd>${esc(t)}</kbd>` : '');
      b.innerHTML = `${rang}<b>${esc(d.nr)}</b><span>${esc(d.titel)}</span>${d.waffe ? '<small>' + esc(d.waffe) + '</small>' : ''}`;
      b.onclick = () => { selectDisziplin(id); weiterNachDisziplin(); };
      box.appendChild(b);
    });
  }

  function nummernTreffer(eingabe) {
    const q = nurZiffern(eingabe); if (!q) return [];
    const pool = activeDisziplinen();
    const exakt = pool.filter(d => nurZiffern(d.nr) === q || (d.nr2 && nurZiffern(d.nr2) === q));
    if (exakt.length) return exakt;
    return pool.filter(d => nurZiffern(d.nr).startsWith(q) || (d.nr2 && nurZiffern(d.nr2).startsWith(q)));
  }
  function smartTreffer(eingabe) {
    const q = nurZiffern(eingabe); if (!q) return [];
    const sw = schnellwahlListe();
    const exakt = sw.filter(d => nurZiffern(d.nr) === q || (d.nr2 && nurZiffern(d.nr2) === q));
    if (exakt.length) return exakt;
    return sw.filter(d => nurZiffern(d.nr).startsWith(q) || (d.nr2 && nurZiffern(d.nr2).startsWith(q)));
  }

  function renderDiszListe() {
    const box = $('disz-liste');
    const eingabe = $('disz-filter').value.trim();
    const filter = eingabe.toLowerCase();
    const q = nurZiffern(eingabe);
    let list;
    if (q && /^\d/.test(eingabe)) {
      list = (modus() === 'special') ? smartTreffer(eingabe) : nummernTreffer(eingabe);
      if (!list.length) list = nummernTreffer(eingabe);
      if (!list.length) list = activeDisziplinen().filter(d => d.suchtext.includes(filter));
    } else {
      list = activeDisziplinen().filter(d => !filter || d.suchtext.includes(filter));
    }
    box.innerHTML = '';
    for (const d of list.slice(0, 200)) {
      const row = document.createElement('button');
      row.type = 'button';
      row.className = 'disz-row' + (state.aktuelleDisziplin?.id === d.id ? ' active' : '');
      row.dataset.id = d.id;
      row.innerHTML = `<b>${esc(d.nr)}</b><span>${esc(d.titel)}${d.waffe ? '<br>' + esc(d.waffe) : ''}${badges(d)}</span>`;
      row.onclick = () => { selectDisziplin(d.id); weiterNachDisziplin(); };
      box.appendChild(row);
    }
    if (list.length > 200) box.insertAdjacentHTML('beforeend', '<p class="hint" style="padding:8px">Filter eingrenzen…</p>');
    if (!list.length) box.innerHTML = '<p class="hint" style="padding:8px">Keine passenden Disziplinen.</p>';
    return list;
  }

  function renderLetzte() {
    const ul = $('letzte-liste'); ul.innerHTML = '';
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

  function selectDisziplin(id) {
    const d = findD(id); if (!d) return;
    state.aktuelleDisziplin = d;
    $('disziplin-id').value = id;
    $('disziplin-text').textContent = d.label;
    $('disziplin-anzeige').classList.remove('incomplete');
    $('einheit-select').value = d.einheit;
    $('speed-helfer').classList.add('hidden');
    const feld = $('ergebnis-input');
    feld.readOnly = false;
    const ganz = Object.prototype.hasOwnProperty.call(MAX_STELLEN, d.einheit);
    feld.inputMode = ganz ? 'numeric' : 'decimal';
    feld.placeholder = d.einheit === 'zeit' ? 'Gesamtzeit, z. B. 84,62'
      : d.einheit === 'punkte' ? 'Punkte, z. B. 5,16'
      : d.einheit === 'treffer' ? 'Treffer, z. B. 28' : 'Ringe, z. B. 542';
    document.querySelectorAll('.quick-btn,.disz-row').forEach(el => el.classList.toggle('active', el.dataset.id === id));
    state.reversePage = 1;
    renderNames(); renderReverse(); checkValid();
  }

  function weiterNachDisziplin() {
    if (modus() === 'reverse') fokusErgebnis(); else fokusName();
  }

  function fokusName() { const f = $('schuetze-input'); f.focus(); f.select(); }
  function fokusErgebnis() { const f = $('ergebnis-input'); f.focus(); f.select(); }
  function fokusNummer() { const f = $('disz-filter'); f.focus(); f.select(); }

  function checkValid() {
    const name = $('schuetze-input').value.trim();
    const wert = num($('ergebnis-input').value);
    const diszId = $('disziplin-id').value;
    const missing = [];
    if (!diszId) missing.push('Disziplin');
    if (!name) missing.push('Name');
    if (!Number.isFinite(wert)) missing.push('Ergebnis');
    $('btn-speichern').disabled = missing.length > 0;
    $('pflicht-hinweis').textContent = missing.length ? 'Pflicht: ' + missing.join(' + ') : 'Bereit – Tab oder Enter speichert.';
    $('pflicht-hinweis').classList.toggle('ok', missing.length === 0);
    $('disziplin-anzeige').classList.toggle('incomplete', !diszId);
    const st = $('schuetze-status');
    if (!name) { st.textContent = ''; st.className = 'status'; }
    else {
      const s = bekannterName(name);
      const d = findD(diszId);
      const vor = s ? vorhandenFuer(s.id, diszId) : null;
      if (vor && !state.editId) {
        st.textContent = `Doppelstart – bereits ${WERTUNG.formatWert(vor.wert, d?.einheit)} ${d?.einheitLabel || ''}`;
        st.className = 'status doppelt';
      } else if (s) { st.textContent = 'im System'; st.className = 'status ok'; }
      else { st.textContent = 'nicht im System – wird angelegt'; st.className = 'status neu'; }
    }
    handbremseBadge();
    return missing.length === 0;
  }

  /* ---------- S.M.A.R.T Rückwärtsliste ---------- */
  function renderReverse() {
    const block = $('reverse-block');
    const list = $('reverse-list');
    const more = $('reverse-more');
    if (modus() !== 'reverse') { block.classList.add('hidden'); return; }
    const d = state.aktuelleDisziplin;
    const wert = num($('ergebnis-input').value);
    if (!d || !Number.isFinite(wert)) {
      block.classList.remove('hidden');
      $('reverse-title').textContent = 'Ergebnis eingeben für Vorschläge';
      list.innerHTML = '<p class="hint">Sobald ein Ergebnis steht, erscheinen hier die wahrscheinlichen Schützen.</p>';
      more.classList.add('hidden');
      state.reverseKandidaten = [];
      return;
    }
    block.classList.remove('hidden');
    $('reverse-title').textContent = `Vorschläge für ${WERTUNG.formatWert(wert, d.einheit)} · ${d.nr}`;

    const pool = eligibleSchuetzen(d.id)
      .map(s => ({ s, p: profilFuer(s.id, d.id) }))
      .filter(x => x.p);
    const likes = pool.map(x => {
      const sigma = Math.max(3, Number(x.p.sigma) || 8);
      const z = (wert - x.p.mittel) / sigma;
      return { ...x, like: Math.exp(-0.5 * z * z), dev: wert - x.p.mittel };
    });
    const sum = likes.reduce((a, b) => a + b.like, 0) || 1;
    likes.forEach(x => x.pct = Math.max(1, Math.round(100 * x.like / sum)));
    likes.sort((a, b) => b.like - a.like || a.s.name.localeCompare(b.s.name, 'de'));
    state.reverseKandidaten = likes;

    const sicht = likes.slice(0, state.reversePage * REV_PAGE);
    if (!sicht.length) {
      list.innerHTML = '<p class="hint">Keine passenden Profile – manuell eingeben.</p>';
    } else {
      list.innerHTML = sicht.map(x => `
        <button type="button" class="rev-cand" data-id="${x.s.id}">
          <span class="rev-name">${esc(x.s.name)}</span>
          <span class="rev-pct">${x.pct} %</span>
          <span class="rev-dev">${x.dev >= 0 ? '+' : ''}${Math.round(x.dev)}</span>
        </button>`).join('');
      list.querySelectorAll('.rev-cand').forEach(b => b.onclick = () => {
        const s = state.schuetzen.find(x => x.id === Number(b.dataset.id));
        if (!s) return;
        $('schuetze-input').value = s.name;
        checkValid();
        /* Handbremse: nur einsetzen, gespeichert wird erst mit Tab/Enter */
        if (handbremseAktiv()) { fokusErgebnis(); toast('Name eingesetzt – Tab oder Enter speichert.'); }
        else speichern();
      });
    }
    more.classList.toggle('hidden', likes.length <= sicht.length);
  }

  /* ---------- Durchgang / Reset ---------- */
  function naechsterDurchgang() {
    clearTimeout(state.autoTimer);
    state.editId = null;
    $('edit-hinweis').classList.add('hidden');
    $('btn-speichern').innerHTML = 'Speichern <kbd>Enter</kbd>';
    $('schuetze-input').value = '';
    $('ergebnis-input').value = '';
    $('info-input').value = '';
    $('treffer-input').value = '';
    $('zeit-input').value = '';
    const ib = $('info-block'); if (ib) ib.open = false;
    state.reversePage = 1;

    const m = modus();

    if (m === 'reverse' && state.aktuelleDisziplin) {
      renderDiszListe(); renderNames(); renderReverse(); checkValid(); fokusErgebnis(); return;
    }
    if (m === 'superfast' && state.aktuelleDisziplin) {
      const d = state.aktuelleDisziplin;
      $('disz-filter').value = d.nr.replace(/[.\s]/g, '');
      renderDiszListe(); renderNames(); renderReverse(); checkValid(); fokusNummer(); return;
    }
    if (m === 'special') {
      const sw = schnellwahlListe();
      $('disz-filter').value = '';
      if (sw.length) { selectDisziplin(sw[0].id); $('disz-filter').value = sw[0].nr.replace(/[.\s]/g, ''); }
      else {
        state.aktuelleDisziplin = null;
        $('disziplin-id').value = '';
        $('disziplin-text').textContent = '– bitte wählen –';
        $('disziplin-anzeige').classList.add('incomplete');
      }
      renderDiszListe(); renderNames(); renderReverse(); checkValid(); fokusNummer(); return;
    }
    state.aktuelleDisziplin = null;
    $('disziplin-id').value = '';
    $('disziplin-text').textContent = '– bitte wählen –';
    $('disziplin-anzeige').classList.add('incomplete');
    $('disz-filter').value = '';
    document.querySelectorAll('.quick-btn,.disz-row').forEach(el => el.classList.remove('active'));
    renderDiszListe(); renderNames(); renderReverse(); checkValid(); fokusNummer();
  }

  function resetForm() {
    clearTimeout(state.autoTimer);
    state.editId = null;
    $('edit-hinweis').classList.add('hidden');
    $('btn-speichern').innerHTML = 'Speichern <kbd>Enter</kbd>';
    $('schuetze-input').value = '';
    $('ergebnis-input').value = '';
    $('info-input').value = '';
    const ib = $('info-block'); if (ib) ib.open = false;
    state.aktuelleDisziplin = null;
    $('disziplin-id').value = '';
    $('disziplin-text').textContent = '– bitte wählen –';
    $('disziplin-anzeige').classList.add('incomplete');
    $('disz-filter').value = '';
    state.reversePage = 1;
    document.querySelectorAll('.quick-btn,.disz-row').forEach(el => el.classList.remove('active'));
    renderDiszListe(); renderNames(); renderReverse(); checkValid(); fokusNummer();
  }

  async function speichern() {
    clearTimeout(state.autoTimer);
    if (!checkValid()) return;
    const name = $('schuetze-input').value.trim();
    const d = state.aktuelleDisziplin;
    const wert = num($('ergebnis-input').value);
    const info = $('info-input').value.trim();
    try {
      const r = await DB.getOrCreateSchuetze(name);
      if (r.neu) state.schuetzen.push(r.schuetze);
      const rec = {
        schuetzeId: r.schuetze.id, schuetzeName: r.schuetze.name,
        disziplinId: d.id, wert, info, datum: new Date().toISOString()
      };
      if (state.editId) {
        rec.id = state.editId;
        await DB.put('ergebnisse', rec);
        toast('Eintrag aktualisiert.');
      } else {
        const vorhanden = await DB.findErgebnis(r.schuetze.id, d.id);
        if (vorhanden) {
          const overwrite = confirm(`Doppelstart: ${r.schuetze.name} hat in ${d.nr} bereits ${WERTUNG.formatWert(vorhanden.wert, d.einheit)} ${d.einheitLabel}.\n\nOK = überschreiben\nAbbrechen = zusätzlichen Versuch speichern`);
          if (overwrite) { rec.id = vorhanden.id; await DB.put('ergebnisse', rec); }
          else await DB.add('ergebnisse', rec);
        } else await DB.add('ergebnisse', rec);
        toast(`Gespeichert: ${r.schuetze.name} · ${d.nr} · ${WERTUNG.formatWert(wert, d.einheit)}`);
      }
      await loadData(); renderAll(); naechsterDurchgang();
    } catch (e) { alert('Speichern fehlgeschlagen: ' + e.message); }
  }

  async function deleteErgebnis(id) {
    const e = state.ergebnisse.find(x => x.id === id);
    if (!e) return;
    if (!confirm(`Eintrag löschen?\n${e.schuetzeName} · ${findD(e.disziplinId)?.nr || ''}`)) return;
    await DB.delete('ergebnisse', id);
    await loadData(); renderAll(); toast('Eintrag gelöscht.');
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
    if (e.info) { const ib = $('info-block'); if (ib) ib.open = true; }
    renderNames(); checkValid(); fokusErgebnis();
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
        <table><thead><tr><th>Platz</th><th>Schütze</th><th>Ergebnis</th><th>Hinweis</th></tr></thead>
        <tbody>${l.eintraege.map(e => `<tr class="${e.platz <= 3 ? 'podium-' + e.platz : ''}">
          <td>${e.platz}</td><td>${esc(e.name)}${e.gleichstand ? ' <small>(Gleichstand)</small>' : ''}</td>
          <td><b>${WERTUNG.formatWert(e.wert, d.einheit)}</b> ${esc(d.einheitLabel)}</td>
          <td>${esc(e.info || '')}${e.versuche > 1 ? ' · bester von ' + e.versuche : ''}</td></tr>`).join('')}</tbody></table>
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
      return `<tr><td>${esc(e.schuetzeName)}</td><td><b>${esc(d?.nr || '?')}</b> ${esc(d?.titel || '')}</td>
        <td>${WERTUNG.formatWert(e.wert, d?.einheit)} ${esc(d?.einheitLabel || '')}</td><td>${esc(e.info || '')}</td>
        <td><button type="button" data-edit="${e.id}">✎</button> <button type="button" data-del="${e.id}">🗑</button></td></tr>`;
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
      await loadData(); renderAll(); renderSchuetzen();
    });
  }

  /* ---------- Profile ---------- */
  async function profileBerechnen() {
    const map = {};
    const gruppen = new Map();
    for (const e of state.ergebnisse) {
      const k = e.schuetzeId + '|' + e.disziplinId;
      if (!gruppen.has(k)) gruppen.set(k, []);
      gruppen.get(k).push(e);
    }
    for (const [k, arr] of gruppen) {
      const werte = arr.map(e => Number(e.wert)).filter(Number.isFinite);
      if (!werte.length) continue;
      const mittel = werte.reduce((a, b) => a + b, 0) / werte.length;
      const varianz = werte.length > 1 ? werte.reduce((a, b) => a + (b - mittel) ** 2, 0) / (werte.length - 1) : 64;
      const jahre = arr.map(e => new Date(e.datum).getFullYear()).filter(Number.isFinite);
      map[k] = {
        name: arr[0].schuetzeName, mittel: Math.round(mittel * 10) / 10,
        sigma: Math.max(3, Math.round(Math.sqrt(varianz) * 10) / 10),
        n: werte.length, letzte: jahre.length ? Math.max(...jahre) : null
      };
    }
    await saveSetting('profile', map);
    toast(Object.keys(map).length + ' Profile berechnet.');
    renderEingabemodus(); renderNames(); renderReverse();
  }

  async function profileImport() {
    const f = $('profile-csv').files[0];
    if (!f) { alert('Bitte CSV-Datei wählen.'); return; }
    const text = (await f.text()).replace(/^\uFEFF/, '');
    const map = { ...profileMap() };
    let neu = 0, uebersprungen = 0;
    for (const zeile of text.split(/\r?\n/)) {
      const z = zeile.trim();
      if (!z || /^name\s*;/i.test(z)) continue;
      const teile = z.split(';').map(s => s.trim().replace(/^"|"$/g, ''));
      const [name, nr, schnitt, streuung, anzahl, jahr] = teile;
      if (!name || !nr || schnitt === undefined) { uebersprungen++; continue; }
      const mittel = num(schnitt);
      if (!Number.isFinite(mittel)) { uebersprungen++; continue; }
      const d = state.disziplinen.find(x => nurZiffern(x.nr) === nurZiffern(nr) || (x.nr2 && nurZiffern(x.nr2) === nurZiffern(nr)));
      if (!d) { uebersprungen++; continue; }
      const r = await DB.getOrCreateSchuetze(name);
      if (r.neu) state.schuetzen.push(r.schuetze);
      map[r.schuetze.id + '|' + d.id] = {
        name: r.schuetze.name, mittel,
        sigma: Math.max(3, num(streuung) || 8),
        n: num(anzahl) || 1, letzte: num(jahr) || null
      };
      neu++;
    }
    await saveSetting('profile', map);
    await loadData();
    $('profile-csv').value = '';
    toast(`${neu} Profile importiert, ${uebersprungen} übersprungen.`);
    renderAll(); renderEingabemodus();
  }

  /* ---------- Einstellungen: Moduswahl + Handbremse ---------- */
  function renderEingabemodus() {
    const box = $('eingabemodus-liste');
    if (!box) return;
    const aktuell = modus();
    const hatDaten = state.ergebnisse.length > 0 || Object.keys(profileMap()).length > 0;
    const texte = [
      { id: 'standard', name: 'Standard', text: 'Nummer tippen, dann Name, dann Ergebnis. Nach dem Speichern wird alles geleert.' },
      { id: 'superfast', name: 'F.L.I.N.K', text: 'Fokus · Loop · Impuls · Nummer · Klick. Die Disziplin bleibt markiert stehen; Enter/Tab bestätigt, eine Ziffer überschreibt. Bekannter Name springt sofort ins Ergebnisfeld.' },
      { id: 'special', name: 'S.P.E.C.I.A.L', text: 'Schnellwahl · Präfix · Enter · Check · Intelligent · Auto · Loop. Position 1 der Schnellwahl ist vorausgewählt; Präfix gegen die Reihenfolge (1 → Pos 1, 12 → Pos 2).' },
      { id: 'reverse', name: 'S.M.A.R.T', text: 'Schnitt · Match · Abgleich · Ranking · Trefferliste. Disziplin + Ergebnis eingeben, die App schlägt Namen nach Wahrscheinlichkeit vor (erste 6, dann weitere 5). Antippen bestätigt; manuell jederzeit möglich. Benötigt Profile oder Historie.', disabled: !hatDaten }
    ];

    const radios = texte.map(t => `
      <label class="check-row${t.disabled ? ' disabled' : ''}">
        <input type="radio" name="eingabemodus" value="${t.id}" ${aktuell === t.id ? 'checked' : ''} ${t.disabled ? 'disabled' : ''}>
        <span><b>${esc(t.name)}</b>${t.disabled ? ' <small>(keine Daten)</small>' : ''}<br><small>${esc(t.text)}</small></span>
      </label>`).join('');

    const ohneWirkung = aktuell === 'standard';
    const an = handbremseAn();
    const zustand = ohneWirkung
      ? 'Standard bestätigt bereits jeden Schritt – der Schalter hat hier keine Wirkung.'
      : (an ? 'Aktiv – nichts wird automatisch übernommen, jeder Schritt braucht Tab oder Enter.'
            : 'Aus – die App springt automatisch weiter, sobald etwas eindeutig ist.');

    const handbremse = `
      <div class="hb-panel">
        <label class="hb-row${ohneWirkung ? ' disabled' : ''}">
          <span class="hb-text">
            <b>Handbremse</b>
            <small>Für alle, die lieber selbst bestätigen: Die Vorauswahl des Modus bleibt voll aktiv, es wird nur nichts von allein übernommen. Jeder Schritt braucht Tab oder Enter – auch das Speichern.</small>
          </span>
          <input type="checkbox" id="handbremse" class="hb-input" ${an ? 'checked' : ''} ${ohneWirkung ? 'disabled' : ''}>
          <span class="hb-track"><span class="hb-knob"></span></span>
        </label>
        <p class="hb-state${an && !ohneWirkung ? ' an' : ''}">${esc(zustand)}</p>
      </div>`;

    box.innerHTML = radios + handbremse;

    box.querySelectorAll('input[name="eingabemodus"]').forEach(r => r.onchange = async ev => {
      if (!ev.target.checked) return;
      await saveSetting('eingabemodus', ev.target.value);
      toast('Eingabemodus: ' + MODUS_NAME[ev.target.value]);
      renderFavoriten(); renderEingabemodus(); naechsterDurchgang();
    });

    const hb = box.querySelector('#handbremse');
    if (hb) hb.onchange = async ev => {
      await saveSetting('handbremse', ev.target.checked);
      toast(ev.target.checked ? 'Handbremse aktiv – jeder Schritt braucht Tab oder Enter' : 'Handbremse gelöst');
      renderEingabemodus(); handbremseBadge();
    };

    const as = $('auto-save');
    if (as) { as.checked = autoSaveAktiv(); as.onchange = async ev => { await saveSetting('autoSave', ev.target.checked); toast(ev.target.checked ? 'Auto-Speichern an' : 'Auto-Speichern aus'); }; }
    const fd = $('filter-disziplin');
    if (fd) { fd.checked = filterAktiv(); fd.onchange = async ev => { await saveSetting('filterDisziplin', ev.target.checked); renderNames(); toast(ev.target.checked ? 'Disziplin-Filter an' : 'Disziplin-Filter aus'); }; }
    const pc = $('profile-count');
    if (pc) pc.textContent = `Aktuell ${Object.keys(profileMap()).length} Profile hinterlegt.`;
  }

  function renderSettings() {
    $('verein-name').value = state.settings.vereinsname || 'Vereinsmeisterschaft';
    renderEingabemodus(); renderBlocks(); renderFavSettings(); renderKeys(); renderWertungSettings(); renderDiagnose();
  }

  function renderBlocks() {
    const box = $('block-liste');
    const aktiv = new Set(state.settings.aktiveBloecke || []);
    box.innerHTML = '';
    for (const [teil, blocks] of getBloeckeNachVerband(state.disziplinen)) {
      const h = document.createElement('h3'); h.textContent = teil; box.appendChild(h);
      const grid = document.createElement('div'); grid.className = 'block-grid';
      for (const b of blocks) {
        const lab = document.createElement('label'); lab.className = 'check-row';
        lab.innerHTML = `<input type="checkbox" ${aktiv.has(b.id) ? 'checked' : ''}><span>${esc(b.label)} (${b.count})</span>`;
        lab.querySelector('input').onchange = async ev => {
          const set = new Set(state.settings.aktiveBloecke || []);
          ev.target.checked ? set.add(b.id) : set.delete(b.id);
          await saveSetting('aktiveBloecke', [...set]);
          renderAll(); renderBlocks();
        };
        grid.appendChild(lab);
      }
      box.appendChild(grid);
    }
  }

  function renderFavSettings() {
    const filter = $('fav-filter').value.trim().toLowerCase();
    const fav = new Set(state.settings.favoriten || []);
    const box = $('fav-disz-liste'); box.innerHTML = '';
    for (const d of state.disziplinen.filter(d => !filter || d.suchtext.includes(filter)).slice(0, 250)) {
      const lab = document.createElement('label'); lab.className = 'check-row';
      lab.innerHTML = `<input type="checkbox" ${fav.has(d.id) ? 'checked' : ''}><span><b>${esc(d.nr)}</b> ${esc(d.titel)}${d.waffe ? ' · ' + esc(d.waffe) : ''}</span>`;
      lab.querySelector('input').onchange = async ev => {
        let a = [...(state.settings.favoriten || [])];
        if (ev.target.checked) { if (!a.includes(d.id)) a.push(d.id); }
        else { a = a.filter(x => x !== d.id); await saveSetting('schnellwahl', (state.settings.schnellwahl || []).filter(s => s.disziplinId !== d.id)); }
        await saveSetting('favoriten', a);
        renderAll(); renderFavSettings(); renderKeys();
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
      const row = document.createElement('label'); row.className = 'key-row';
      row.innerHTML = `<kbd>${k}</kbd><select><option value="">frei</option>${fav.map(d =>
        `<option value="${esc(d.id)}" ${current?.disziplinId === d.id ? 'selected' : ''}>${esc(d.nr)} ${esc(d.titel)}</option>`).join('')}</select>`;
      row.querySelector('select').onchange = async ev => {
        let a = (state.settings.schnellwahl || []).filter(x => x.taste !== k);
        if (ev.target.value) a.push({ taste: k, disziplinId: ev.target.value });
        await saveSetting('schnellwahl', a); renderAll();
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
      await saveSetting('wertungOverride', o); renderAuswertung();
    });
  }

  async function renderDiagnose() {
    const db = await DB.diagnose();
    const sb = SB.diagnose();
    $('diagnose-box').textContent =
      'ANSICHT: ' + (state.settings.modus || 'pc') + ' · MODUS: ' + modus() +
      ' · HANDBREMSE: ' + (handbremseAktiv() ? 'aktiv' : (handbremseAn() ? 'an (ohne Wirkung)' : 'aus')) +
      ' · AUTO: ' + (autoSaveAktiv() ? 'an' : 'aus') + ' · FILTER: ' + (filterAktiv() ? 'an' : 'aus') +
      ' · PROFILE: ' + Object.keys(profileMap()).length +
      '\n\nQUELLEN:\n' + state.quellen.map(q => `${q.ok ? 'OK' : 'FEHLT'} ${q.file}${q.fehler ? ' – ' + q.fehler : ''}`).join('\n') +
      '\n\nTEILE:\n' + sb.jeTeil.map(t => `${t.key}: ${t.count}`).join('\n') +
      `\nGesamt: ${sb.anzahlDisziplinen}\nFehlend: ${sb.fehlend.join(', ') || 'keine'}` +
      `\n\nDATENBANK: Version ${db.version}\nSchützen: ${db.counts.schuetzen}\nErgebnisse: ${db.counts.ergebnisse}\nEinstellungen: ${db.counts.einstellungen}`;
  }

  function renderAll() {
    renderHeader(); renderNames(); renderFavoriten(); renderDiszListe();
    renderLetzte(); fillSelects(); renderReverse(); checkValid();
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

    /* ---------- Schützen-CSV: Vorname;Nachname, leere Zeilen egal ---------- */
  function parseSchuetzenCsv(text) {
    const roh = String(text || '').replace(/^\uFEFF/, '');
    const zeilen = roh.split(/\r\n|\r|\n/);

    /* Trennzeichen aus der ersten nichtleeren Zeile raten */
    const erste = zeilen.find(z => z.replace(/[;,\t ]/g, '').length > 0) || '';
    const anz = { ';': (erste.match(/;/g) || []).length,
                  ',': (erste.match(/,/g) || []).length,
                  '\t': (erste.match(/\t/g) || []).length };
    let delim = ';';
    if (anz[','] > anz[delim]) delim = ',';
    if (anz['\t'] > anz[delim]) delim = '\t';

    /* CSV-Zeile zerlegen, Anführungszeichen berücksichtigen */
    function felder(zeile) {
      const out = []; let cur = ''; let quote = false;
      for (let i = 0; i < zeile.length; i++) {
        const c = zeile[i];
        if (quote) {
          if (c === '"') { if (zeile[i + 1] === '"') { cur += '"'; i++; } else quote = false; }
          else cur += c;
        } else if (c === '"') quote = true;
        else if (c === delim) { out.push(cur.trim()); cur = ''; }
        else cur += c;
      }
      out.push(cur.trim());
      return out.map(s => s.replace(/^"|"$/g, '').trim());
    }

    const rows = zeilen.map(felder);
    const finde = (low, ...worte) => { for (const w of worte) { const i = low.indexOf(w); if (i >= 0) return i; } return -1; };

    /* Kopfzeile nur in der ersten nichtleeren Zeile suchen */
    let headerIdx = -1, vorI = -1, nachI = -1, nameI = -1;
    for (let i = 0; i < Math.min(rows.length, 10); i++) {
      if (!rows[i].some(Boolean)) continue;
      const low = rows[i].map(c => c.toLowerCase());
      const v = finde(low, 'vorname', 'firstname', 'first name');
      const n = finde(low, 'nachname', 'familienname', 'lastname', 'last name', 'surname');
      const nm = finde(low, 'name', 'schütze', 'schuetze', 'schützenname');
      if (v >= 0 || n >= 0 || nm >= 0) { headerIdx = i; vorI = v; nachI = n; nameI = nm; }
      break;
    }

    const daten = headerIdx >= 0 ? rows.slice(headerIdx + 1) : rows;
    const namen = []; const gesehen = new Set();
    let leer = 0, dup = 0;

    for (const r of daten) {
      if (!r.some(Boolean)) { leer++; continue; }
      let teile = [];
      if (vorI >= 0 && r[vorI]) teile.push(r[vorI]);
      if (nachI >= 0 && r[nachI]) teile.push(r[nachI]);
      if (!teile.length && nameI >= 0 && r[nameI]) teile = [r[nameI]];
      if (!teile.length) {
        const nz = r.filter(Boolean);
        teile = (vorI < 0 && nachI < 0 && nameI < 0 && nz.length > 1) ? nz.slice(0, 2) : nz.slice(0, 1);
      }
      const name = teile.join(' ').replace(/\s+/g, ' ').trim();
      if (!name) { leer++; continue; }
      const k = name.toLocaleLowerCase('de');
      if (gesehen.has(k)) { dup++; continue; }
      gesehen.add(k);
      namen.push(name);
    }
    return { namen, leer, dup, delim, headerIdx };
  }

  async function csvImport() {
    const f = $('csv-import').files[0];
    if (!f) { alert('Bitte CSV-Datei wählen.'); return; }
    const text = await f.text();
    const r = parseSchuetzenCsv(text);

    if (!r.namen.length) {
      alert('Keine Namen gefunden.\n\nErwartet wird eine Kopfzeile wie „Vorname;Nachname“ und darunter je Zeile ein Name. Leere Zeilen sind erlaubt.');
      $('csv-import').value = '';
      return;
    }

    const vorschau = r.namen.slice(0, 12).join('\n') + (r.namen.length > 12 ? `\n… und ${r.namen.length - 12} weitere` : '');
    const ok = confirm(
      `${r.namen.length} Namen erkannt:\n\n${vorschau}\n\n` +
      `${r.leer} leere Zeilen übersprungen, ${r.dup} Duplikate in der Datei verworfen.\n\nOK = importieren`);
    if (!ok) { $('csv-import').value = ''; return; }

    const erg = await DB.importSchuetzenList(r.namen);
    await loadData(); renderAll(); renderSchuetzen();
    $('csv-import').value = '';
    alert(`Import fertig: ${erg.neu} neu, ${erg.vorhanden} waren schon da.`);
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
      applyMode(state.settings.modus || autoAnsicht());
      renderAll(); alert('Backup importiert.');
    } catch (e) { alert('Import fehlgeschlagen: ' + e.message); }
    $('import-json-file').value = '';
  }

  /* ---------- Workflow ---------- */
  function nummerEingabe() {
    const feld = $('disz-filter');
    const eingabe = feld.value.trim();
    renderDiszListe();
    if (!eingabe) return;
    if (!/^[\d.\s]+$/.test(eingabe)) return;
    const bremse = handbremseAktiv();

    if (modus() === 'special') {
      const sw = smartTreffer(eingabe);
      const kandidat = sw.length ? sw[0] : (nummernTreffer(eingabe)[0] || null);
      if (kandidat) selectDisziplin(kandidat.id);
      const voll = sw.length === 1 && nurZiffern(sw[0].nr) === nurZiffern(eingabe);
      if (voll && !bremse) { feld.value = ''; renderDiszListe(); weiterNachDisziplin(); }
      return;
    }
    const treffer = nummernTreffer(eingabe);
    if (treffer.length === 1) {
      selectDisziplin(treffer[0].id);
      if (!bremse) { feld.value = ''; renderDiszListe(); weiterNachDisziplin(); }
    }
  }

  function nummerWeiter() {
    const feld = $('disz-filter');
    const eingabe = feld.value.trim();
    if (!eingabe) {
      if (state.aktuelleDisziplin) { weiterNachDisziplin(); return; }
      if (modus() === 'special') {
        const sw = schnellwahlListe();
        if (sw.length) { selectDisziplin(sw[0].id); feld.value = ''; renderDiszListe(); weiterNachDisziplin(); return; }
      }
      toast('Bitte eine Disziplin wählen.'); return;
    }
    if (modus() === 'special' && state.aktuelleDisziplin) { feld.value = ''; renderDiszListe(); weiterNachDisziplin(); return; }
    const treffer = nummernTreffer(eingabe);
    if (treffer.length >= 1) {
      selectDisziplin(treffer[0].id);
      if (treffer.length > 1) toast(`${treffer.length} Treffer – ${treffer[0].nr} gewählt.`);
      feld.value = ''; renderDiszListe(); weiterNachDisziplin(); return;
    }
    const q = eingabe.toLowerCase();
    const text = activeDisziplinen().filter(d => d.suchtext.includes(q));
    if (text.length) { selectDisziplin(text[0].id); feld.value = ''; renderDiszListe(); weiterNachDisziplin(); return; }
    toast('Keine Disziplin gefunden: ' + eingabe);
  }

  function nameEingabe() {
    checkValid();
    const wert = $('schuetze-input').value.trim();
    if (!wert) return;
    if (!$('disziplin-id').value) return;
    if (bekannterName(wert) && !handbremseAktiv()) fokusErgebnis();
  }

  function nameWeiter() {
    const f = $('schuetze-input');
    const wert = f.value.trim();
    if (!wert) { toast('Bitte Namen eingeben.'); return; }
    const known = state.schuetzen.filter(s => s.name.toLowerCase().startsWith(wert.toLowerCase()));
    if (known.length === 1 && known[0].name.toLowerCase() !== wert.toLowerCase()) f.value = known[0].name;
    checkValid();
    if (!$('disziplin-id').value) { toast('Bitte zuerst eine Disziplin wählen.'); fokusNummer(); return; }
    fokusErgebnis();
  }

  function ergebnisEingabe() {
    checkValid();
    renderReverse();
    clearTimeout(state.autoTimer);
    if (modus() === 'reverse') return;
    if (handbremseAktiv()) return;
    if (!autoSaveAktiv()) return;
    if (state.editId) return;
    const d = state.aktuelleDisziplin; if (!d) return;
    const max = MAX_STELLEN[d.einheit]; if (!max) return;
    const roh = $('ergebnis-input').value.trim();
    if (!/^\d+$/.test(roh)) return;
    if (roh.length < max) return;
    if (!$('schuetze-input').value.trim()) return;
    state.autoTimer = setTimeout(() => { if (checkValid()) speichern(); }, 420);
  }

  function ergebnisWeiter() {
    clearTimeout(state.autoTimer);
    if (modus() === 'reverse' && !$('schuetze-input').value.trim()) { fokusName(); return; }
    if (checkValid()) speichern(); else toast('Pflichtfelder fehlen.');
  }

  function setupEvents() {
    $('btn-ansicht').onclick = ansichtWeiterschalten;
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

    $('disz-filter').addEventListener('input', nummerEingabe);
    $('schuetze-input').addEventListener('input', nameEingabe);
    $('schuetze-input').addEventListener('change', nameEingabe);
    $('ergebnis-input').addEventListener('input', ergebnisEingabe);

    $('reverse-more').onclick = () => { state.reversePage++; renderReverse(); };
    $('reverse-manual').onclick = () => fokusName();

    $('btn-schuetze-clear').onclick = () => { $('schuetze-input').value = ''; checkValid(); fokusName(); };
    $('btn-speichern').onclick = speichern;
    $('btn-reset').onclick = resetForm;
    $('btn-neuer-schuetze').onclick = () => {
      $('schuetze-input').value = ''; $('ergebnis-input').value = ''; $('info-input').value = '';
      const ib = $('info-block'); if (ib) ib.open = false;
      state.reversePage = 1; checkValid(); renderReverse(); fokusName();
    };
    $('btn-letzter-loeschen').onclick = () => {
      const last = [...state.ergebnisse].sort((a, b) => b.id - a.id)[0];
      if (last) deleteErgebnis(last.id); else toast('Keine Einträge vorhanden.');
    };

    $('fav-filter').addEventListener('input', renderFavSettings);
    $('verein-name').addEventListener('change', async e => {
      await saveSetting('vereinsname', e.target.value.trim() || 'Vereinsmeisterschaft'); renderHeader();
    });

    $('btn-alle-bloecke-an').onclick = async () => { await saveSetting('aktiveBloecke', state.bloecke.map(b => b.id)); renderAll(); renderBlocks(); };
    $('btn-alle-bloecke-aus').onclick = async () => { await saveSetting('aktiveBloecke', []); renderAll(); renderBlocks(); };

    $('btn-profile-compute').onclick = profileBerechnen;
    $('btn-profile-import').onclick = profileImport;

    $('auswertung-scope').onchange = renderAuswertung;
    $('auswertung-select').onchange = renderAuswertung;
    $('erg-search').addEventListener('input', renderErgebnisse);
    $('erg-filter-disziplin').onchange = renderErgebnisse;
    $('schuetzen-search').addEventListener('input', renderSchuetzen);

    $('btn-schuetze-neu').onclick = async () => {
      const name = prompt('Name des neuen Schützen:');
      if (!name || !name.trim()) return;
      await DB.getOrCreateSchuetze(name);
      await loadData(); renderAll(); renderSchuetzen();
    };
    $('btn-csv-import').onclick = csvImport;
    $('btn-import-json').onclick = () => $('import-json-file').click();
    $('import-json-file').onchange = jsonImport;

    $('btn-musterdaten').onclick = async () => {
      const ersetzen = $('muster-ersetzen').checked;
      if (ersetzen && !confirm('Vorhandene Ergebnisse ersetzen?')) return;
      const r = await MUSTER.laden({ ersetzen, einstellungenModus: ersetzen ? 'ersetzen' : 'fehlend' });
      state.settings = { ...defaults(), ...(await DB.getEinstellungen()) };
      await loadData(); renderAll();
      alert(`Musterdaten geladen: ${r.ergebnisseNeu} Ergebnisse.`);
    };
    $('btn-reset-ergebnisse').onclick = async () => { if (!confirm('Alle Ergebnisse löschen?')) return; await DB.resetErgebnisse(); await loadData(); renderAll(); };
    $('btn-reset-alles').onclick = async () => {
      if (!confirm('Alles löschen? Schützen, Ergebnisse und Einstellungen.')) return;
      await DB.resetAlles(); state.settings = defaults(); await loadData(); renderAll();
    };
    $('btn-diagnose-refresh').onclick = renderDiagnose;

    $('export-scope').onchange = () => $('export-disziplin').classList.toggle('hidden', $('export-scope').value !== 'disziplin');
    document.querySelectorAll('[data-format]').forEach(b => b.onclick = async () => {
      const r = await EXPORT.run(b.dataset.format, { scope: $('export-scope').value, disziplinId: $('export-disziplin').value });
      toast(r.meldung);
    });

    document.addEventListener('keydown', e => {
      const aktiv = document.activeElement;
      const id = aktiv?.id || '';
      if (e.key === 'Escape') {
        const m = [...document.querySelectorAll('.modal:not(.hidden)')].pop();
        if (m) m.classList.add('hidden'); else resetForm();
        return;
      }
      const istEnter = e.key === 'Enter' || e.keyCode === 13;
      const istWeiter = istEnter || (e.key === 'Tab' && !e.shiftKey);
      if (istWeiter) {
        if (id === 'disz-filter') { e.preventDefault(); nummerWeiter(); return; }
        if (id === 'schuetze-input') { e.preventDefault(); nameWeiter(); return; }
        if (id === 'ergebnis-input') { e.preventDefault(); ergebnisWeiter(); return; }
        if (id === 'info-input') { e.preventDefault(); ergebnisWeiter(); return; }
      }
      if (e.key === 'Tab' && e.shiftKey) {
        if (id === 'schuetze-input') { e.preventDefault(); fokusNummer(); return; }
        if (id === 'ergebnis-input') { e.preventDefault(); fokusName(); return; }
        if (id === 'info-input') { e.preventDefault(); fokusErgebnis(); return; }
      }
      if (e.key === 'ArrowDown' && id === 'disz-filter') {
        const erste = $('disz-liste').querySelector('.disz-row');
        if (erste) { e.preventDefault(); selectDisziplin(erste.dataset.id); $('disz-filter').value = ''; renderDiszListe(); weiterNachDisziplin(); }
        return;
      }
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const inField = aktiv && ['INPUT', 'SELECT', 'TEXTAREA'].includes(aktiv.tagName);
      const t = /^F\d{1,2}$/.test(e.key) ? e.key : (!inField && e.key.length === 1 ? e.key.toUpperCase() : null);
      const sw = t && (state.settings.schnellwahl || []).find(x => x.taste === t);
      if (sw) { e.preventDefault(); selectDisziplin(sw.disziplinId); weiterNachDisziplin(); }
    });
  }

  async function boot() {
    try {
      injectHandbremseStyles();
      $('boot-text').textContent = 'Datenbank öffnen…';
      await DB.init();
      $('boot-text').textContent = 'Disziplinen laden…';
      state.quellen = (typeof ladeOriginalDateien === 'function') ? await ladeOriginalDateien() : [];
      state.disziplinen = getAlleDisziplinen();
      state.bloecke = getBloecke(state.disziplinen);
      let saved = await DB.getEinstellungen();
      const empty = (await DB.count('schuetzen')) === 0 && (await DB.count('ergebnisse')) === 0;
      if (empty && Object.keys(saved).length === 0 && typeof MUSTER !== 'undefined') {
        await MUSTER.laden(); saved = await DB.getEinstellungen();
      }
      state.settings = { ...defaults(), ...saved };
      if (state.settings.eingabemodus === 'smart') state.settings.eingabemodus = 'special';
      /* Alte Einzel-Optionen übernehmen, falls schon gesetzt */
      if (typeof state.settings.handbremse !== 'boolean') {
        state.settings.handbremse = ['confirm_superfast', 'confirm_special', 'confirm_reverse']
          .some(k => state.settings[k] === true);
      }
      if (!Array.isArray(state.settings.aktiveBloecke)) state.settings.aktiveBloecke = state.bloecke.map(b => b.id);
      await loadData();
      applyMode(state.settings.modus || autoAnsicht());
      setupEvents();
      renderAll();
      $('boot').classList.add('hidden');
      naechsterDurchgang();
    } catch (e) {
      console.error('[BOOT]', e);
      $('boot-text').textContent = 'Start fehlgeschlagen: ' + e.message;
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  window.APP = { state, selectDisziplin, speichern, resetForm, modus, applyMode, handbremseAktiv };
})();
