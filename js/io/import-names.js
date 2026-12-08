import { laden } from '../core/store.js';
import { $, toast } from '../core/util.js';
import { emit } from '../core/bus.js';

export function parseSchuetzenCsv(text){
  const roh = String(text || '').replace(/^\uFEFF/, '');
  const zeilen = roh.split(/\r\n|\r|\n/);
  const erste = zeilen.find(z => z.replace(/[;,\t ]/g, '').length > 0) || '';
  const anz = { ';':(erste.match(/;/g) || []).length, ',':(erste.match(/,/g) || []).length, '\t':(erste.match(/\t/g) || []).length };
  let delim = ';';
  if (anz[','] > anz[delim]) delim = ',';
  if (anz['\t'] > anz[delim]) delim = '\t';
  function felder(zeile){
    const out = []; let cur = '', quote = false;
    for (let i = 0; i < zeile.length; i++){
      const c = zeile[i];
      if (quote){ if (c === '"'){ if (zeile[i+1] === '"'){ cur += '"'; i++; } else quote = false; } else cur += c; }
      else if (c === '"') quote = true;
      else if (c === delim){ out.push(cur.trim()); cur = ''; }
      else cur += c;
    }
    out.push(cur.trim());
    return out.map(s => s.replace(/^"|"$/g, '').trim());
  }
  const rows = zeilen.map(felder);
  const finde = (low, ...w) => { for (const x of w){ const i = low.indexOf(x); if (i >= 0) return i; } return -1; };
  let headerIdx = -1, vorI = -1, nachI = -1, nameI = -1;
  for (let i = 0; i < Math.min(rows.length, 10); i++){
    if (!rows[i].some(Boolean)) continue;
    const low = rows[i].map(c => c.toLowerCase());
    const v = finde(low, 'vorname', 'firstname', 'first name');
    const n = finde(low, 'nachname', 'familienname', 'lastname', 'last name', 'surname');
    const nm = finde(low, 'name', 'schütze', 'schuetze', 'schützenname');
    if (v >= 0 || n >= 0 || nm >= 0){ headerIdx = i; vorI = v; nachI = n; nameI = nm; }
    break;
  }
  const daten = headerIdx >= 0 ? rows.slice(headerIdx + 1) : rows;
  const namen = [], gesehen = new Set(); let leer = 0, dup = 0;
  for (const r of daten){
    if (!r.some(Boolean)){ leer++; continue; }
    let teile = [];
    if (vorI >= 0 && r[vorI]) teile.push(r[vorI]);
    if (nachI >= 0 && r[nachI]) teile.push(r[nachI]);
    if (!teile.length && nameI >= 0 && r[nameI]) teile = [r[nameI]];
    if (!teile.length){ const nz = r.filter(Boolean); teile = (vorI < 0 && nachI < 0 && nameI < 0 && nz.length > 1) ? nz.slice(0, 2) : nz.slice(0, 1); }
    const name = teile.join(' ').replace(/\s+/g, ' ').trim();
    if (!name){ leer++; continue; }
    const k = name.toLocaleLowerCase('de');
    if (gesehen.has(k)){ dup++; continue; }
    gesehen.add(k); namen.push(name);
  }
  return { namen, leer, dup, delim, headerIdx };
}
export async function csvImport(){
  const f = $('csv-import').files[0];
  if (!f){ alert('Bitte CSV-Datei wählen.'); return; }
  const r = parseSchuetzenCsv(await f.text());
  if (!r.namen.length){ alert('Keine Namen gefunden.\n\nErwartet wird eine Kopfzeile wie „Vorname;Nachname“ und darunter je Zeile ein Name. Leere Zeilen sind erlaubt.'); $('csv-import').value = ''; return; }
  const vorschau = r.namen.slice(0, 12).join('\n') + (r.namen.length > 12 ? `\n… und ${r.namen.length - 12} weitere` : '');
  const ok = confirm(`${r.namen.length} Namen erkannt:\n\n${vorschau}\n\n${r.leer} leere Zeilen übersprungen, ${r.dup} Duplikate verworfen.\n\nOK = importieren`);
  if (!ok){ $('csv-import').value = ''; return; }
  const erg = await DB.importSchuetzenList(r.namen);
  await laden(); emit('refresh'); emit('schuetzen');
  $('csv-import').value = '';
  alert(`Import fertig: ${erg.neu} neu, ${erg.vorhanden} waren schon da.`);
}