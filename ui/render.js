import { state, findD, aktiveDisziplinen, tasteFuer, modus, schnellwahlListe } from '../core/store.js';
import { $, esc, nurZiffern } from '../core/util.js';
import { eligible } from '../domain/profile.js';

let hooks = { onPick:() => {}, onEdit:() => {}, onDel:() => {} };
export function initRender(h){ hooks = h; }

export function renderHeader(){
  $('chip-schuetzen').textContent = state.daten.schuetzen.length;
  $('chip-ergebnisse').textContent = state.daten.ergebnisse.length;
  $('chip-disziplinen').textContent = aktiveDisziplinen().length;
  const bv = $('brand-verein'); if (bv) bv.textContent = state.settings.vereinsname || 'Schützenverein';
  const fehl = state.katalog.quellen.filter(q => !q.ok);
  $('warn-banner').classList.toggle('hidden', fehl.length === 0);
  $('warn-text').textContent = fehl.length ? 'Quellen fehlen: ' + fehl.map(q => q.file).join(', ') : '';
}
export function renderNames(){
  const dl = $('schuetzen-datalist');
  const offen = eligible($('disziplin-id').value, state.ui.editId ? (state.daten.ergebnisse.find(x => x.id === state.ui.editId)?.schuetzeId ?? null) : null);
  dl.innerHTML = '';
  offen.sort((a,b) => a.name.localeCompare(b.name,'de')).forEach(s => { const o = document.createElement('option'); o.value = s.name; dl.appendChild(o); });
}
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