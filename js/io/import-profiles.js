import { state, setzen, profileMap, laden } from '../core/store.js';
import { $, num, nurZiffern, toast } from '../core/util.js';
import { emit } from '../core/bus.js';

export async function profileImport(){
  const f = $('profile-csv').files[0];
  if (!f){ alert('Bitte CSV-Datei wählen.'); return; }
  const text = (await f.text()).replace(/^\uFEFF/, '');
  const zeilen = text.split(/\r\n|\r|\n/);
  const erste = zeilen.find(z => z.replace(/[;,\t ]/g, '').length > 0) || '';
  const kopf = erste.toLowerCase();
  const namensliste = (kopf.includes('vorname') && kopf.includes('nachname')) || (!kopf.includes('schnitt') && !kopf.includes('nummer') && !/\d/.test(erste));
  if (namensliste){
    $('profile-csv').value = '';
    alert('Das ist eine Namensliste, keine Profil-Datei.\n\nNamenslisten gehören nach: Schützen → „Namensliste importieren“.\n\nHier werden Schnittwerte erwartet: Name;Nummer;Schnitt;Streuung;Anzahl;Jahr');
    return;
  }
  const map = { ...profileMap() }; let neu = 0, unbrauchbar = 0, leer = 0;
  for (const zeile of zeilen){
    const z = zeile.trim();
    if (!z){ leer++; continue; }
    const teile = z.split(';').map(s => s.trim().replace(/^"|"$/g, ''));
    if (!teile.some(Boolean)){ leer++; continue; }
    if (/^name\s*;/i.test(z)) continue;
    const [name, nr, schnitt, streuung, anzahl, jahr] = teile;
    if (!name || !nr || schnitt === undefined){ unbrauchbar++; continue; }
    const mittel = num(schnitt);
    if (!Number.isFinite(mittel)){ unbrauchbar++; continue; }
    const d = state.katalog.disziplinen.find(x => nurZiffern(x.nr) === nurZiffern(nr) || (x.nr2 && nurZiffern(x.nr2) === nurZiffern(nr)));
    if (!d){ unbrauchbar++; continue; }
    const r = await DB.getOrCreateSchuetze(name);
    if (r.neu) state.daten.schuetzen.push(r.schuetze);
    map[r.schuetze.id + '|' + d.id] = { name:r.schuetze.name, mittel, sigma:Math.max(3, num(streuung) || 8), n:num(anzahl) || 1, letzte:num(jahr) || null };
    neu++;
  }
  $('profile-csv').value = '';
  if (!neu){ alert(`Keine Profile importiert.\n\n${unbrauchbar} Zeilen ohne gültigen Schnitt, ${leer} Leerzeilen.\n\nErwartet je Zeile: Name;Nummer;Schnitt\nBeispiel: Max Muster;2.53;341`); return; }
  await setzen('profile', map);
  await laden();
  toast(`${neu} Profile importiert, ${unbrauchbar} Zeilen ohne Schnitt übersprungen.`);
  emit('refresh');
}