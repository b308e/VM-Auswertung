import { state, findD, modus, MAX_STELLEN, bekannterName, handbremseAktiv, schnellwahlListe } from '../core/store.js';
import { $, num } from '../core/util.js';
import { renderNames, renderDiszListe } from './render.js';
import { renderReverse } from './reverse.js';
import { closeModal } from './modals.js';

export function selectDisziplin(id){
  const d = findD(id); if (!d) return;
  state.eingabe.disziplin = d;
  $('disziplin-id').value = id;
  $('disziplin-text').textContent = d.label;
  $('disziplin-anzeige').classList.remove('incomplete');
  $('einheit-select').value = d.einheit;
  $('speed-helfer').classList.add('hidden');
  const f = $('ergebnis-input'); f.readOnly = false;
  f.inputMode = Object.prototype.hasOwnProperty.call(MAX_STELLEN, d.einheit) ? 'numeric' : 'decimal';
  f.placeholder = d.einheit === 'zeit' ? 'Gesamtzeit, z. B. 84,62'
    : d.einheit === 'punkte' ? 'Punkte, z. B. 5,16'
    : d.einheit === 'treffer' ? 'Treffer, z. B. 28' : 'Ringe, z. B. 542';
  document.querySelectorAll('.quick-btn,.disz-row').forEach(el => el.classList.toggle('active', el.dataset.id === id));
  state.eingabe.reversePage = 1;
  renderNames(); renderReverse(); checkValid();
}

export function weiterNachDisziplin(){ if (modus() === 'reverse') fokusErgebnis(); else fokusName(); }
export function fokusName(){ const f = $('schuetze-input'); f.focus(); f.select(); }
export function fokusErgebnis(){ const f = $('ergebnis-input'); f.focus(); f.select(); }
export function fokusNummer(){ const f = $('disz-filter'); f.focus(); f.select(); }

export function handbremseBadge(){
  let b = $('hb-badge'); const p = $('pflicht-hinweis'); if (!p) return;
  if (!b){ b = document.createElement('div'); b.id = 'hb-badge'; b.className = 'hb-badge hidden'; p.parentNode.insertBefore(b, p); }
  const an = handbremseAktiv();
  b.classList.toggle('hidden', !an);
  if (an) b.textContent = 'Handbremse aktiv · Tab oder Enter bestätigt jeden Schritt';
}

export function checkValid(){
  const name = $('schuetze-input').value.trim(), wert = num($('ergebnis-input').value), diszId = $('disziplin-id').value;
  const missing = [];
  if (!diszId) missing.push('Disziplin');
  if (!name) missing.push('Name');
  if (!Number.isFinite(wert)) missing.push('Ergebnis');
  $('btn-speichern').disabled = missing.length > 0;
  $('pflicht-hinweis').textContent = missing.length ? 'Pflicht: ' + missing.join(' + ') : 'Bereit – Tab oder Enter speichert.';
  $('pflicht-hinweis').classList.toggle('ok', missing.length === 0);
  $('disziplin-anzeige').classList.toggle('incomplete', !diszId);
  const st = $('schuetze-status');
  if (!name){ st.textContent = ''; st.className = 'status'; }
  else {
    const s = bekannterName(name), d = findD(diszId);
    const vor = s ? state.daten.ergebnisse.find(e => e.schuetzeId === s.id && e.disziplinId === diszId) : null;
    if (vor && !state.ui.editId){ st.textContent = `Doppelstart – bereits ${WERTUNG.formatWert(vor.wert, d?.einheit)} ${d?.einheitLabel || ''}`; st.className = 'status doppelt'; }
    else if (s){ st.textContent = 'im System'; st.className = 'status ok'; }
    else { st.textContent = 'nicht im System – wird angelegt'; st.className = 'status neu'; }
  }
  handbremseBadge();
  return missing.length === 0;
}

function felderLeeren(){
  $('schuetze-input').value = ''; $('ergebnis-input').value = ''; $('info-input').value = '';
  $('treffer-input').value = ''; $('zeit-input').value = '';
  const ib = $('info-block'); if (ib) ib.open = false;
  state.eingabe.reversePage = 1;
}

export function naechsterDurchgang(){
  clearTimeout(state.eingabe.autoTimer);
  state.ui.editId = null;
  $('edit-hinweis').classList.add('hidden');
  $('btn-speichern').innerHTML = 'Speichern <kbd>Enter</kbd>';
  felderLeeren();

  const m = modus();

  if (m === 'reverse' && state.eingabe.disziplin){
    renderDiszListe(); renderNames(); renderReverse(); checkValid(); fokusErgebnis(); return;
  }
  if (m === 'superfast' && state.eingabe.disziplin){
    $('disz-filter').value = state.eingabe.disziplin.nr.replace(/[.\s]/g, '');
    renderDiszListe(); renderNames(); renderReverse(); checkValid(); fokusNummer(); return;
  }
  if (m === 'special'){
    const sw = schnellwahlListe();
    $('disz-filter').value = '';
    if (sw.length){
      selectDisziplin(sw[0].id);
      $('disz-filter').value = sw[0].nr.replace(/[.\s]/g, '');
    } else {
      state.eingabe.disziplin = null;
      $('disziplin-id').value = '';
      $('disziplin-text').textContent = '– bitte wählen –';
      $('disziplin-anzeige').classList.add('incomplete');
    }
    renderDiszListe(); renderNames(); renderReverse(); checkValid(); fokusNummer(); return;
  }

  state.eingabe.disziplin = null;
  $('disziplin-id').value = '';
  $('disziplin-text').textContent = '– bitte wählen –';
  $('disziplin-anzeige').classList.add('incomplete');
  $('disz-filter').value = '';
  document.querySelectorAll('.quick-btn,.disz-row').forEach(el => el.classList.remove('active'));
  renderDiszListe(); renderNames(); renderReverse(); checkValid(); fokusNummer();
}

export function resetForm(){
  clearTimeout(state.eingabe.autoTimer);
  state.ui.editId = null;
  $('edit-hinweis').classList.add('hidden');
  $('btn-speichern').innerHTML = 'Speichern <kbd>Enter</kbd>';
  felderLeeren();
  state.eingabe.disziplin = null;
  $('disziplin-id').value = '';
  $('disziplin-text').textContent = '– bitte wählen –';
  $('disziplin-anzeige').classList.add('incomplete');
  $('disz-filter').value = '';
  document.querySelectorAll('.quick-btn,.disz-row').forEach(el => el.classList.remove('active'));
  renderDiszListe(); renderNames(); renderReverse(); checkValid(); fokusNummer();
}

export function editErgebnis(id){
  const e = state.daten.ergebnisse.find(x => x.id === id); if (!e) return;
  closeModal('modal-auswertung');
  state.ui.editId = id;
  $('edit-hinweis').textContent = 'Bearbeitung Eintrag #' + id + ' – Esc bricht ab';
  $('edit-hinweis').classList.remove('hidden');
  $('btn-speichern').innerHTML = 'Aktualisieren <kbd>Enter</kbd>';
  selectDisziplin(e.disziplinId);
  $('schuetze-input').value = e.schuetzeName;
  $('ergebnis-input').value = String(e.wert).replace('.', ',');
  $('info-input').value = e.info || '';
  if (e.info){ const ib = $('info-block'); if (ib) ib.open = true; }
  renderNames(); checkValid(); fokusErgebnis();
}