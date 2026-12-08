import { state, findD, aktiveDisziplinen } from '../core/store.js';
import { $, esc } from '../core/util.js';

let hooks = { onEdit:() => {} };
export function initModals(h){ hooks = h; }

export function awTab(w){
  $('aw-tab-rang').classList.toggle('an', w === 'rang');
  $('aw-tab-liste').classList.toggle('an', w === 'liste');
  $('aw-tab-rang').setAttribute('aria-selected', String(w === 'rang'));
  $('aw-tab-liste').setAttribute('aria-selected', String(w === 'liste'));
  $('aw-panel-rang').classList.toggle('hidden', w !== 'rang');
  $('aw-panel-liste').classList.toggle('hidden', w !== 'liste');
  if (w === 'liste') renderErgebnisse(); else renderAuswertung();
}
export function openModal(id){
  $(id).classList.remove('hidden');
  if (id === 'modal-auswertung'){ awTab('rang'); }
}
export function closeModal(id){ $(id)?.classList.add('hidden'); }

export function renderAuswertung(){
  const sel = $('auswertung-select').value, scope = $('auswertung-scope').value;
  let pool = state.katalog.disziplinen;
  if (sel) pool = pool.filter(d => d.id === sel);
  else if (scope === 'aktiv') pool = aktiveDisziplinen();
  else if (scope === 'favoriten') pool = pool.filter(d => (state.settings.favoriten || []).includes(d.id));
  const listen = WERTUNG.alleRanglisten(pool, state.daten.ergebnisse, state.settings.wertungOverride || {});
  const box = $('auswertung-content');
  if (!listen.length){ box.innerHTML = '<p class="hint">Keine Ergebnisse vorhanden.</p>'; return; }
  box.innerHTML = listen.map(l => {
    const d = l.disziplin;
    return `<section class="rank-card"><h3><span>${esc(d.nr)}</span> ${esc(d.titel)}${d.waffe ? ' <small>· ' + esc(d.waffe) + '</small>' : ''}</h3>
      <p class="hint">${esc(l.wertungText)} · ${l.stats.teilnehmer} Teilnehmer</p>
      <table><thead><tr><th>Platz</th><th>Schütze</th><th>Ergebnis</th><th>Hinweis</th></tr></thead>
      <tbody>${l.eintraege.map(e => `<tr class="${e.platz <= 3 ? 'podium-' + e.platz : ''}"><td>${e.platz}</td><td>${esc(e.name)}${e.gleichstand ? ' <small>(Gleichstand)</small>' : ''}</td><td><b>${WERTUNG.formatWert(e.wert, d.einheit)}</b> ${esc(d.einheitLabel)}</td><td>${esc(e.info || '')}${e.versuche > 1 ? ' · bester von ' + e.versuche : ''}</td></tr>`).join('')}</tbody></table></section>`;
  }).join('');
}
export function renderErgebnisse(){
  const search = $('erg-search').value.trim().toLowerCase(), fd = $('erg-filter-disziplin').value;
  let list = [...state.daten.ergebnisse].sort((a,b) => b.id - a.id);
  if (fd) list = list.filter(e => e.disziplinId === fd);
  if (search) list = list.filter(e => { const d = findD(e.disziplinId); return `${e.schuetzeName} ${d?.nr} ${d?.titel} ${e.info}`.toLowerCase().includes(search); });
  $('erg-count').textContent = `${list.length} Einträge`;
  const tb = $('erg-tbody');
  tb.innerHTML = list.map(e => { const d = findD(e.disziplinId);
    return `<tr><td>${esc(e.schuetzeName)}</td><td><b>${esc(d?.nr || '?')}</b> ${esc(d?.titel || '')}</td><td>${WERTUNG.formatWert(e.wert, d?.einheit)} ${esc(d?.einheitLabel || '')}</td><td>${esc(e.info || '')}</td><td><button type="button" data-edit="${e.id}">✎</button> <button type="button" data-del="${e.id}">🗑</button></td></tr>`;
  }).join('') || '<tr><td colspan="5">Keine Einträge.</td></tr>';
  tb.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => hooks.onEdit(Number(b.dataset.edit)));
  tb.querySelectorAll('[data-del]').forEach(b => b.onclick = () => hooks.onDel(Number(b.dataset.del)));
}
export function renderSchuetzen(){
  const search = $('schuetzen-search').value.trim().toLowerCase();
  const ul = $('schuetzen-liste-admin');
  const list = [...state.daten.schuetzen].sort((a,b) => a.name.localeCompare(b.name,'de')).filter(s => !search || s.name.toLowerCase().includes(search));
  ul.innerHTML = list.map(s => { const n = state.daten.ergebnisse.filter(e => e.schuetzeId === s.id).length;
    return `<li><span>${esc(s.name)} <small>(${n} Ergebnisse)</small></span><button type="button" data-del="${s.id}">🗑</button></li>`;
  }).join('') || '<li class="hint">Keine Schützen.</li>';
  ul.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
    const id = Number(b.dataset.del);
    const s = state.daten.schuetzen.find(x => x.id === id);
    const ergs = state.daten.ergebnisse.filter(e => e.schuetzeId === id);
    if (!confirm(`${s.name} und ${ergs.length} Ergebnisse löschen?`)) return;
    for (const e of ergs) await DB.delete('ergebnisse', e.id);
    await DB.delete('schuetzen', id);
    const { laden } = await import('../core/store.js');
    await laden();
    const { emit } = await import('../core/bus.js');
    emit('refresh'); emit('schuetzen');
  });
}