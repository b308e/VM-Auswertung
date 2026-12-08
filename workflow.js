import { state, modus, MAX_STELLEN, autoSaveAktiv, handbremseAktiv, bekannterName, schnellwahlListe, laden, aktiveDisziplinen } from './core/store.js';
import { $, num, nurZiffern, toast } from './core/util.js';
import { emit } from './core/bus.js';
import { nummernTreffer, smartTreffer, renderDiszListe } from './ui/render.js';
import { selectDisziplin, weiterNachDisziplin, fokusName, fokusErgebnis, fokusNummer, checkValid, naechsterDurchgang, resetForm } from './ui/form.js';
import { renderReverse } from './ui/reverse.js';

export async function speichern(){
  clearTimeout(state.eingabe.autoTimer);
  if (!checkValid()) return;
  const name = $('schuetze-input').value.trim(), d = state.eingabe.disziplin;
  const wert = num($('ergebnis-input').value), info = $('info-input').value.trim();
  try {
    const r = await DB.getOrCreateSchuetze(name);
    if (r.neu) state.daten.schuetzen.push(r.schuetze);
    const rec = { schuetzeId:r.schuetze.id, schuetzeName:r.schuetze.name, disziplinId:d.id, wert, info, datum:new Date().toISOString() };
    if (state.ui.editId){ rec.id = state.ui.editId; await DB.put('ergebnisse', rec); toast('Eintrag aktualisiert.'); }
    else {
      const vor = await DB.findErgebnis(r.schuetze.id, d.id);
      if (vor){
        const over = confirm(`Doppelstart: ${r.schuetze.name} hat in ${d.nr} bereits ${WERTUNG.formatWert(vor.wert, d.einheit)} ${d.einheitLabel}.\n\nOK = überschreiben\nAbbrechen = zusätzlichen Versuch speichern`);
        if (over){ rec.id = vor.id; await DB.put('ergebnisse', rec); } else await DB.add('ergebnisse', rec);
      } else await DB.add('ergebnisse', rec);
      toast(`Gespeichert: ${r.schuetze.name} · ${d.nr} · ${WERTUNG.formatWert(wert, d.einheit)}`);
    }
    await laden(); emit('refresh'); naechsterDurchgang();
  } catch (e){ alert('Speichern fehlgeschlagen: ' + e.message); }
}
export async function deleteErgebnis(id){
  const e = state.daten.ergebnisse.find(x => x.id === id); if (!e) return;
  const d = state.katalog.disziplinen.find(x => x.id === e.disziplinId);
  if (!confirm(`Eintrag löschen?\n${e.schuetzeName} · ${d?.nr || ''}`)) return;
  await DB.delete('ergebnisse', id);
  await laden(); emit('refresh'); toast('Eintrag gelöscht.');
}
export function nummerEingabe(){
  const feld = $('disz-filter'), eingabe = feld.value.trim();
  renderDiszListe();
  if (!eingabe || !/^[\d.\s]+$/.test(eingabe)) return;
  const bremse = handbremseAktiv();
  if (modus() === 'special'){
    const sw = smartTreffer(eingabe);
    const kand = sw.length ? sw[0] : (nummernTreffer(eingabe)[0] || null);
    if (kand) selectDisziplin(kand.id);
    const voll = sw.length === 1 && nurZiffern(sw[0].nr) === nurZiffern(eingabe);
    if (voll && !bremse){ feld.value = ''; renderDiszListe(); weiterNachDisziplin(); }
    return;
  }
  const treffer = nummernTreffer(eingabe);
  if (treffer.length === 1){
    selectDisziplin(treffer[0].id);
    if (!bremse){ feld.value = ''; renderDiszListe(); weiterNachDisziplin(); }
  }
}
export function nummerWeiter(){
  const feld = $('disz-filter'), eingabe = feld.value.trim();
  if (!eingabe){
    if (state.eingabe.disziplin){ weiterNachDisziplin(); return; }
    if (modus() === 'special'){ const sw = schnellwahlListe(); if (sw.length){ selectDisziplin(sw[0].id); feld.value = ''; renderDiszListe(); weiterNachDisziplin(); return; } }
    toast('Bitte eine Disziplin wählen.'); return;
  }
  if (modus() === 'special' && state.eingabe.disziplin){ feld.value = ''; renderDiszListe(); weiterNachDisziplin(); return; }
  const treffer = nummernTreffer(eingabe);
  if (treffer.length >= 1){
    selectDisziplin(treffer[0].id);
    if (treffer.length > 1) toast(`${treffer.length} Treffer – ${treffer[0].nr} gewählt.`);
    feld.value = ''; renderDiszListe(); weiterNachDisziplin(); return;
  }
  const text = aktiveDisziplinen().filter(d => d.suchtext.includes(eingabe.toLowerCase()));
  if (text.length){ selectDisziplin(text[0].id); feld.value = ''; renderDiszListe(); weiterNachDisziplin(); return; }
  toast('Keine Disziplin gefunden: ' + eingabe);
}
export function nameEingabe(){
  checkValid();
  const wert = $('schuetze-input').value.trim();
  if (!wert || !$('disziplin-id').value) return;
  if (bekannterName(wert) && !handbremseAktiv()) fokusErgebnis();
}
export function nameWeiter(){
  const f = $('schuetze-input'), wert = f.value.trim();
  if (!wert){ toast('Bitte Namen eingeben.'); return; }
  const known = state.daten.schuetzen.filter(s => s.name.toLowerCase().startsWith(wert.toLowerCase()));
  if (known.length === 1 && known[0].name.toLowerCase() !== wert.toLowerCase()) f.value = known[0].name;
  checkValid();
  if (!$('disziplin-id').value){ toast('Bitte zuerst eine Disziplin wählen.'); fokusNummer(); return; }
  fokusErgebnis();
}
export function ergebnisEingabe(){
  checkValid(); renderReverse();
  clearTimeout(state.eingabe.autoTimer);
  if (modus() === 'reverse' || handbremseAktiv() || !autoSaveAktiv() || state.ui.editId) return;
  const d = state.eingabe.disziplin; if (!d) return;
  const max = MAX_STELLEN[d.einheit]; if (!max) return;
  const roh = $('ergebnis-input').value.trim();
  if (!/^\d+$/.test(roh) || roh.length < max || !$('schuetze-input').value.trim()) return;
  state.eingabe.autoTimer = setTimeout(() => { if (checkValid()) speichern(); }, 420);
}
export function ergebnisWeiter(){
  clearTimeout(state.eingabe.autoTimer);
  if (modus() === 'reverse' && !$('schuetze-input').value.trim()){ fokusName(); return; }
  if (checkValid()) speichern(); else toast('Pflichtfelder fehlen.');
}
export function zurueckErfassen(){
  document.querySelectorAll('.modal:not(.hidden)').forEach(m => m.classList.add('hidden'));
  const z = $('swipe-zone'); if (z){ z.classList.add('blitz'); setTimeout(() => z.classList.remove('blitz'), 320); }
  if (modus() === 'reverse') fokusErgebnis(); else fokusNummer();
}