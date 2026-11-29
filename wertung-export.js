/* =====================================================================
 * wertung-export.js – VM-Auswertung
 * Enthält WERTUNG (Ranglisten-Logik) und EXPORT (HTML/PDF/XLS/CSV/JSON)
 * ===================================================================== */
'use strict';

const WERTUNG = (() => {
  const nf2 = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const nf  = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });

  function formatWert(wert, einheit) {
    const n = Number(wert);
    if (!Number.isFinite(n)) return '–';
    return (einheit === 'punkte' || einheit === 'zeit') ? nf2.format(n) : nf.format(n);
  }

  function richtung(d, overrides = {}) {
    const o = overrides[d.id];
    return (o === 'hoch' || o === 'runter') ? o : (d.richtung || 'hoch');
  }

  function besser(a, b, r) {
    return r === 'runter' ? a < b : a > b;
  }

  function rangliste(d, ergebnisse, overrides = {}) {
    const r = richtung(d, overrides);
    const roh = ergebnisse.filter(e => e.disziplinId === d.id && Number.isFinite(Number(e.wert)));

    const beste = new Map();
    const versuche = new Map();
    for (const e of roh) {
      versuche.set(e.schuetzeId, (versuche.get(e.schuetzeId) || 0) + 1);
      const cur = beste.get(e.schuetzeId);
      if (!cur || besser(Number(e.wert), Number(cur.wert), r)) beste.set(e.schuetzeId, e);
    }

    const liste = [...beste.values()].map(e => ({
      id: e.id,
      schuetzeId: e.schuetzeId,
      name: e.schuetzeName || '(unbenannt)',
      wert: Number(e.wert),
      info: e.info || '',
      datum: e.datum || '',
      treffer: e.treffer,
      zeit: e.zeit,
      versuche: versuche.get(e.schuetzeId) || 1
    })).sort((a, b) => {
      if (a.wert !== b.wert) return r === 'runter' ? a.wert - b.wert : b.wert - a.wert;
      return a.name.localeCompare(b.name, 'de');
    });

    let prev = null;
    liste.forEach((e, i) => {
      e.platz = (prev && e.wert === prev.wert) ? prev.platz : i + 1;
      prev = e;
    });

    const counts = new Map();
    liste.forEach(e => counts.set(e.wert, (counts.get(e.wert) || 0) + 1));
    liste.forEach(e => e.gleichstand = counts.get(e.wert) > 1);

    const sieger = liste.filter(e => e.platz === 1);
    return {
      disziplin: d,
      richtung: r,
      wertungText: r === 'runter'
        ? 'Niedrigste Zeit gewinnt'
        : (d.einheit === 'punkte' ? 'Treffer − Zeit · höchste Zahl gewinnt' : 'Höchste Zahl gewinnt'),
      eintraege: liste,
      stats: {
        teilnehmer: liste.length,
        ergebnisse: roh.length,
        gleichstaende: liste.filter(e => e.gleichstand).length,
        sieger: sieger.map(e => e.name).join(', ') || '–',
        siegerWert: sieger[0] ? formatWert(sieger[0].wert, d.einheit) : '–'
      }
    };
  }

  function alleRanglisten(disziplinen, ergebnisse, overrides = {}) {
    return disziplinen.map(d => rangliste(d, ergebnisse, overrides)).filter(l => l.eintraege.length);
  }

  return { formatWert, richtung, besser, rangliste, alleRanglisten };
})();

const EXPORT = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const date = () => new Date().toISOString().slice(0, 10);

  function download(text, filename, type) {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 3000);
  }

  function buildHTML(paket, print = false) {
    const body = paket.listen.map(l => {
      const d = l.disziplin;
      const rows = l.eintraege.map(e => `
        <tr class="${e.platz <= 3 ? 'p' + e.platz : ''}">
          <td>${e.platz}</td>
          <td>${esc(e.name)}${e.gleichstand ? ' <small>(Gleichstand)</small>' : ''}</td>
          <td>${WERTUNG.formatWert(e.wert, d.einheit)} ${esc(d.einheitLabel)}</td>
          <td>${esc(e.info || '')}${e.versuche > 1 ? ' · bester von ' + e.versuche + ' Versuchen' : ''}</td>
        </tr>`).join('');
      return `<section>
        <h2>${esc(d.nr)} · ${esc(d.titel)}${d.waffe ? ' <small>– ' + esc(d.waffe) + '</small>' : ''}</h2>
        <p>${esc(l.wertungText)} · ${l.stats.teilnehmer} Teilnehmer</p>
        <table>
          <thead><tr><th>Platz</th><th>Schütze</th><th>Ergebnis</th><th>Hinweis</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </section>`;
    }).join('');

    return `<!doctype html><html lang="de"><head><meta charset="utf-8">
<title>${esc(paket.titel)}</title>
<style>
  body{font-family:Arial,sans-serif;margin:24px;color:#111}
  h1{color:#16213e;border-bottom:3px solid #e0a92e;padding-bottom:8px}
  section{margin:24px 0;break-inside:avoid}
  h2{font-size:18px;margin:0 0 4px;color:#16213e}
  p{color:#666;margin:0 0 8px}
  table{width:100%;border-collapse:collapse}
  th,td{border:1px solid #ddd;padding:7px;text-align:left}
  th{background:#16213e;color:#fff}
  .p1{background:#fdf3dd;font-weight:bold}.p2{background:#f1f2ee}.p3{background:#f7ece0}
  @media print{button{display:none}@page{size:A4;margin:12mm}}
</style></head><body>
<button onclick="window.print()">Drucken / als PDF speichern</button>
<h1>${esc(paket.titel)} – Auswertung</h1>
<p>Stand: ${new Date().toLocaleString('de-DE')}</p>
${body}
${print ? '<script>addEventListener("load",()=>setTimeout(()=>print(),300))<\/script>' : ''}
</body></html>`;
  }

  function buildCSV(paket) {
    const feld = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const rows = [['Kennziffer', 'Disziplin', 'Waffe', 'Wertung', 'Platz', 'Schütze', 'Ergebnis', 'Einheit', 'Info']];
    for (const l of paket.listen) {
      for (const e of l.eintraege) {
        rows.push([
          l.disziplin.nr, l.disziplin.titel, l.disziplin.waffe, l.wertungText,
          e.platz, e.name, String(e.wert).replace('.', ','), l.disziplin.einheitLabel, e.info
        ]);
      }
    }
    return '\uFEFF' + rows.map(r => r.map(feld).join(';')).join('\r\n');
  }

  function buildXLS(paket) {
    const cell = v => `<Cell><Data ss:Type="String">${esc(v)}</Data></Cell>`;
    const row = arr => `<Row>${arr.map(cell).join('')}</Row>`;
    const sheets = [];

    sheets.push(`<Worksheet ss:Name="Übersicht"><Table>${row(['Kennziffer', 'Disziplin', 'Sieger', 'Wert', 'Teilnehmer'])}${paket.listen.map(l => row([l.disziplin.nr, l.disziplin.titel, l.stats.sieger, l.stats.siegerWert, l.stats.teilnehmer])).join('')}</Table></Worksheet>`);

    const namen = new Set();
    for (const l of paket.listen) {
      let name = (l.disziplin.nr + ' ' + l.disziplin.titel).replace(/[\\/?*[\]:]/g, '-').slice(0, 31);
      let n = name, i = 2;
      while (namen.has(n.toLowerCase())) n = name.slice(0, 27) + ' (' + (i++) + ')';
      namen.add(n.toLowerCase());
      sheets.push(`<Worksheet ss:Name="${esc(n)}"><Table>${row(['Platz', 'Schütze', 'Ergebnis', 'Einheit', 'Info'])}${l.eintraege.map(e => row([e.platz, e.name, String(e.wert).replace('.', ','), l.disziplin.einheitLabel, e.info])).join('')}</Table></Worksheet>`);
    }

    return `<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">${sheets.join('')}</Workbook>`;
  }

  async function run(format, opts = {}) {
    const [ergebnisse, settings] = await Promise.all([DB.getAll('ergebnisse'), DB.getEinstellungen()]);
    let pool = getAlleDisziplinen();

    if (opts.scope === 'aktiv') {
      const aktiv = settings.aktiveBloecke || [];
      pool = pool.filter(d => aktiv.includes(d.blockId));
    } else if (opts.scope === 'favoriten') {
      const fav = settings.favoriten || [];
      pool = pool.filter(d => fav.includes(d.id));
    } else if (opts.scope === 'disziplin' && opts.disziplinId) {
      pool = pool.filter(d => d.id === opts.disziplinId);
    }

    const listen = WERTUNG.alleRanglisten(pool, ergebnisse, settings.wertungOverride || {});
    const paket = { titel: settings.vereinsname || 'Vereinsmeisterschaft', listen };

    if (!listen.length && format !== 'json') {
      return { ok: false, meldung: 'Keine Ergebnisse im gewählten Umfang.' };
    }

    const basis = `VM-Auswertung_${date()}`;

    if (format === 'json') {
      download(JSON.stringify(await DB.exportAll(), null, 2), basis + '.json', 'application/json');
      return { ok: true, meldung: 'JSON-Backup gespeichert.' };
    }
    if (format === 'csv') {
      download(buildCSV(paket), basis + '.csv', 'text/csv;charset=utf-8');
      return { ok: true, meldung: 'CSV für Excel gespeichert.' };
    }
    if (format === 'xls') {
      download(buildXLS(paket), basis + '.xls', 'application/vnd.ms-excel;charset=utf-8');
      return { ok: true, meldung: 'Excel-Mappe gespeichert.' };
    }
    if (format === 'html') {
      download(buildHTML(paket), basis + '.html', 'text/html;charset=utf-8');
      return { ok: true, meldung: 'HTML gespeichert.' };
    }
    if (format === 'pdf') {
      const w = window.open('', '_blank');
      if (!w) {
        download(buildHTML(paket), basis + '.html', 'text/html;charset=utf-8');
        return { ok: true, meldung: 'Popup blockiert – HTML gespeichert, öffnen und drucken.' };
      }
      w.document.write(buildHTML(paket, true));
      w.document.close();
      return { ok: true, meldung: 'Druckdialog geöffnet – als PDF speichern.' };
    }
    return { ok: false, meldung: 'Unbekanntes Format.' };
  }

  function parseBackup(text) {
    const data = JSON.parse(text);
    if (!data || !Array.isArray(data.schuetzen) || !Array.isArray(data.ergebnisse)) {
      throw new Error('Kein gültiges VM-Backup.');
    }
    return data;
  }

  return { run, parseBackup, buildHTML, buildCSV, buildXLS };
})();

window.WERTUNG = WERTUNG;
window.EXPORT = EXPORT;