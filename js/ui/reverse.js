import { state, REV_PAGE, modus, findD, handbremseAktiv } from '../core/store.js';
import { $, esc, num, toast } from '../core/util.js';
import { kandidaten } from '../domain/profile.js';

let hooks = { onPick:() => {}, fokusErgebnis:() => {} };
export function initReverse(h){ hooks = h; }

export function renderReverse(){
  const block = $('reverse-block'), list = $('reverse-list'), more = $('reverse-more');
  if (modus() !== 'reverse'){ block.classList.add('hidden'); return; }
  const d = state.eingabe.disziplin, wert = num($('ergebnis-input').value);
  if (!d || !Number.isFinite(wert)){
    block.classList.remove('hidden');
    $('reverse-title').textContent = 'Ergebnis eingeben für Vorschläge';
    list.innerHTML = '<p class="hint">Sobald ein Ergebnis steht, erscheinen hier die wahrscheinlichen Schützen.</p>';
    more.classList.add('hidden'); state.eingabe.kandidaten = []; return;
  }
  block.classList.remove('hidden');
  $('reverse-title').textContent = `Vorschläge für ${WERTUNG.formatWert(wert, d.einheit)} · ${d.nr}`;
  const likes = kandidaten(d.id, wert, state.ui.editId ? (state.daten.ergebnisse.find(x => x.id === state.ui.editId)?.schuetzeId ?? null) : null);
  state.eingabe.kandidaten = likes;
  const sicht = likes.slice(0, state.eingabe.reversePage * REV_PAGE);
  if (!sicht.length) list.innerHTML = '<p class="hint">Keine passenden Profile – manuell eingeben.</p>';
  else {
    list.innerHTML = sicht.map(x => `<button type="button" class="rev-cand" data-id="${x.id}"><span class="rev-name">${esc(x.name)}</span><span class="rev-pct">${x.pct} %</span><span class="rev-dev">${x.dev >= 0 ? '+' : ''}${Math.round(x.dev)}</span></button>`).join('');
    list.querySelectorAll('.rev-cand').forEach(b => b.onclick = () => {
      const s = state.daten.schuetzen.find(x => x.id === Number(b.dataset.id)); if (!s) return;
      $('schuetze-input').value = s.name;
      if (handbremseAktiv()){ hooks.fokusErgebnis(); toast('Name eingesetzt – Tab oder Enter speichert.'); }
      else hooks.onPick();
    });
  }
  more.classList.toggle('hidden', likes.length <= sicht.length);
}