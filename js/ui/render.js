import { state, findD, aktiveDisziplinen, tasteFuer, modus, schnellwahlListe } from '../core/store.js';
import { $, esc, nurZiffern } from '../core/util.js';
import { eligible, profilIds, hatDisziplinDaten, filterStreng } from '../domain/profile.js';

let hooks = { onPick:() => {}, onEdit:() => {}, onDel:() => {} };
let chipsVerdrahtet = false;

export function initRender(h){
  hooks = h;
  if (chipsVerdrahtet) return;
  const feld = $('schuetze-input');
  if (feld){
    feld.addEventListener('input', renderNameChips);
    feld.addEventListener('focus', renderNameChips);
    chipsVerdrahtet = true;
  }
}

export function renderHeader(){
  $('chip-schuetzen').textContent = state.daten.schuetzen.length;
  $('chip-ergebnisse').textContent = state.daten.ergebnisse.length;
  $('chip-disziplinen').textContent = aktiveDisziplinen().length;
  const bv = $('brand-verein'); if (bv) bv.textContent = state.settings.vereinsname || 'Schützenverein';
  const fehl = state.katalog.quellen.filter(q => !q.ok);
  $('warn-banner').classList.toggle('hidden', fehl.length === 0);
  $('warn-text').textContent = fehl.length ? 'Quellen fehlen: ' + fehl.map(q => q.file).join(', ') : '';
}

function eigenerId(){
  if (!state.ui.editId) return null;
  return state.daten.ergebnisse.find(x => x.id === state.ui.editId)?.schuetzeId ?? null;
}

export function renderNames(){
  const dl = $('schuetzen-datalist');
  const diszId = $('disziplin-id').value;
  const pids = profilIds(diszId);
  const liste = eligible(diszId, eigenerId());
  dl.innerHTML = '';
  liste.forEach(s => {
    const o = document.createElement('option');
    o.value = s.name;
    if (pids.has(s.id)) o.label = '★ schießt diese Disziplin';
    dl.appendChild(o);
  });
  renderNameChips();
}

/* Sichtbare, antippbare Namen – unabhängig von der Datalist des Browsers */
export function renderNameChips(){
  const feld = $('schuetze-input'), status = $('schuetze-status');
  if (!feld || !status) return;
  let box = $('name-chips');
  if (!box){
    box = document.createElement('div');
    box.id = 'name-chips';
    box.className = 'name-chips';
    status.parentNode.insertBefore(box, status);
  }
  const diszId = $('disziplin-id').value;
  const pids = profilIds(diszId);
  const q = feld.value.trim().toLowerCase();
  const alle = eligible(diszId, eigenerId());
  const gefiltert = q ? alle.filter(s => s.name.toLowerCase().includes(q)) : alle;
  const sicht = gefiltert.slice(0, 8);

  box.innerHTML = '';
  if (!alle.length){
    box.appendChild(el('p','name-chips-leer', diszId && filterStreng()
      ? 'Strenger Filter: niemand hat für diese Disziplin ein Profil. Filter in den Einstellungen lösen.'
      : 'Keine offenen Schützen – alle sind in dieser Disziplin bereits erfasst.'));
    return;
  }
  if (!sicht.length){
    box.appendChild(el('p','name-chips-leer', 'Kein Treffer für „' + esc(feld.value.trim()) + '“. Name fertig tippen – er wird neu angelegt.'));
    return;
  }

  const kopf = document.createElement('div');
  kopf.className = 'name-chips-kopf';
  const treffer = hatDisziplinDaten(diszId) && pids.size
    ? `${pids.size} mit Profil · ${alle.length} offen`
    : `${alle.length} offen`;
  kopf.innerHTML = `<span>${esc(treffer)}</span>` + (q ? `<small>${gefiltert.length} Treffer</small>` : '<small>antippen übernimmt</small>');
  box.appendChild(kopf);

  const reihe = document.createElement('div');
  reihe.className = 'name-chips-reihe';
  sicht.forEach(s => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'name-chip' + (pids.has(s.id) ? ' mit-profil' : '');
    b.innerHTML = (pids.has(s.id) ? '<i aria-hidden="true">★</i>' : '') + '<span>' + esc(s.name) + '</span>';
    b.title = pids.has(s.id) ? 'Schießt diese Disziplin nachweislich' : 'Kein Profil für diese Disziplin';
    b.addEventListener('click', () => {
      feld.value = s.name;
      feld.dispatchEvent(new Event('input', { bubbles:true }));
      feld.dispatchEvent(new Event('change', { bubbles:true }));
    });
    reihe.appendChild(b);
  });
  box.appendChild(reihe);

  if (gefiltert.length > sicht.length){
    const mehr = document.createElement('p');
    mehr.className = 'name-chips-mehr';
    mehr.textContent = `+ ${gefiltert.length - sicht.length} weitere – weiter tippen grenzt ein.`;
    box.appendChild(mehr);
  }
}

function el(t, c, h){ const n = document.createElement(t); if (c) n.className = c; if (h != null) n.innerHTML = h; return n; }

export function badges(d){
  const k = { gruen:'wbk-gruen', gelb:'wbk-gelb', beide:'wbk-beide' }[d.wbk] || '';
  const t = [`<span class="badge-item verband">${esc(d.verband)}</span>`];
  if (d.art) t.push(`<span class="badge-item">${esc(d.art)}</span>`);
  if (d.wbkLabel) t.push(`<span class="badge-item ${k}">${esc(d.wbkLabel)}</span>`);
  if (d.schuss) t.push(`<span class="badge-item">${d.schuss} Schuss</span>`);
  return `<span class="badges">${t.join('')}</span>`;
}

export function renderFavoriten(){
  const box = $('favoriten-liste'); box.innerHTML = '';
  const fav = state.settings.favoriten || [];
  if (!fav.length){ box.innerHTML = '<p class="hint">Keine Favoriten – in Einstellungen auswählen.</p>'; return; }
  fav.forEach((id, i) => {
    const d = findD(id); if (!d) return;
    const t = tasteFuer(id);
    const b = document.createElement('button'); b.type = 'button';
    b.className = 'quick-btn' + (state.eingabe.disziplin?.id === id ? ' active' : ''); b.dataset.id = id;
    const rang = modus() === 'special' ? `<kbd>${i+1}</kbd>` : (t ? `<kbd>${esc(t)}</kbd>` : '');
    b.innerHTML = `${rang}<b>${esc(d.nr)}</b><span>${esc(d.titel)}</span>${d.waffe ? '<small>' + esc(d.waffe) + '</small>' : ''}`;
    b.onclick = () => hooks.onPick(id);
    box.appendChild(b);
  });
}

export function nummernTreffer(eingabe){
  const q = nurZiffern(eingabe); if (!q) return [];
  const pool = aktiveDisziplinen();
  const exakt = pool.filter(d => nurZiffern(d.nr) === q || (d.nr2 && nurZiffern(d.nr2) === q));
  if (exakt.length) return exakt;
  return pool.filter(d => nurZiffern(d.nr).startsWith(q) || (d.nr2 && nurZiffern(d.nr2).startsWith(q)));
}
export function smartTreffer(eingabe){
  const q = nurZiffern(eingabe); if (!q) return [];
  const sw = schnellwahlListe();
  const exakt = sw.filter(d => nurZiffern(d.nr) === q || (d.nr2 && nurZiffern(d.nr2) === q));
  if (exakt.length) return exakt;
  return sw.filter(d => nurZiffern(d.nr).startsWith(q) || (d.nr2 && nurZiffern(d.nr2).startsWith(q)));
}

export function renderDiszListe(){
  const box = $('disz-liste');
  const eingabe = $('disz-filter').value.trim(), filter = eingabe.toLowerCase(), q = nurZiffern(eingabe);
  let list;
  if (q && /^\d/.test(eingabe)){
    list = modus() === 'special' ? smartTreffer(eingabe) : nummernTreffer(eingabe);
    if (!list.length) list = nummernTreffer(eingabe);
    if (!list.length) list = aktiveDisziplinen().filter(d => d.suchtext.includes(filter));
  } else list = aktiveDisziplinen().filter(d => !filter || d.suchtext.includes(filter));
  box.innerHTML = '';
  for (const d of list.slice(0, 200)){
    const row = document.createElement('button'); row.type = 'button';
    row.className = 'disz-row' + (state.eingabe.disziplin?.id === d.id ? ' active' : ''); row.dataset.id = d.id;
    row.innerHTML = `<b>${esc(d.nr)}</b><span>${esc(d.titel)}${d.waffe ? '<br>' + esc(d.waffe) : ''}${badges(d)}</span>`;
    row.onclick = () => hooks.onPick(d.id);
    box.appendChild(row);
  }
  if (list.length > 200) box.insertAdjacentHTML('beforeend', '<p class="hint" style="padding:8px">Filter eingrenzen…</p>');
  if (!list.length) box.innerHTML = '<p class="hint" style="padding:8px">Keine passenden Disziplinen.</p>';
  return list;
}

export function renderLetzte(){
  const ul = $('letzte-liste'); ul.innerHTML = '';
  const last = [...state.daten.ergebnisse].sort((a,b) => b.id - a.id).slice(0, 8);
  if (!last.length){ ul.innerHTML = '<li class="hint">Noch keine Einträge.</li>'; return; }
  for (const e of last){
    const d = findD(e.disziplinId);
    const li = document.createElement('li');
    li.innerHTML = `<span>${esc(e.schuetzeName)}</span><b>${WERTUNG.formatWert(e.wert, d?.einheit)} ${esc(d?.nr || '')}</b>
      <button type="button" data-edit="${e.id}" title="Bearbeiten">✎</button><button type="button" data-del="${e.id}" title="Löschen">🗑</button>`;
    li.querySelector('[data-edit]').onclick = () => hooks.onEdit(e.id);
    li.querySelector('[data-del]').onclick = () => hooks.onDel(e.id);
    ul.appendChild(li);
  }
}

export function fillSelects(){
  const withData = new Set(state.daten.ergebnisse.map(e => e.disziplinId));
  const opts = state.katalog.disziplinen.filter(d => withData.has(d.id)).map(d => `<option value="${esc(d.id)}">${esc(d.nr)} · ${esc(d.titel)}</option>`).join('');
  $('auswertung-select').innerHTML = '<option value="">Alle mit Ergebnissen</option>' + opts;
  $('erg-filter-disziplin').innerHTML = '<option value="">Alle Disziplinen</option>' + opts;
  $('export-disziplin').innerHTML = state.katalog.disziplinen.map(d => `<option value="${esc(d.id)}">${esc(d.nr)} · ${esc(d.titel)}</option>`).join('');
}

export function renderBase(){ renderHeader(); renderNames(); renderFavoriten(); renderDiszListe(); renderLetzte(); fillSelects(); }