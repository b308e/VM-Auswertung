/* =====================================================================
 * export.js  –  VM-Auswertung · Datei 4 von 8
 * ---------------------------------------------------------------------
 * Enthält zwei Module:
 *
 *   WERTUNG  – die Auswertungs-Logik (auch von app.js genutzt)
 *              · Richtung: 'hoch'  = höchste Zahl gewinnt (Ringe, Treffer, Speed)
 *                          'runter'= niedrigste Zeit gewinnt (Steel Challenge, SC 4.01)
 *              · Überschreibbar pro Disziplin über einstellungen.wertungOverride
 *              · Gleichstand → gleiche Platzierung (1, 2, 2, 4), alphabetische
 *                Reihenfolge innerhalb des Gleichstands
 *              · Mehrfachversuche: bester Versuch je Schütze zählt
 *
 *   EXPORT   – Ausgabe in fünf Formaten
 *              html  eigenständige, druckfertige Ergebnisliste
 *              pdf   Druckdialog des HTML-Dokuments („Als PDF speichern“)
 *              xls   Excel-Mappe (SpreadsheetML): Übersicht + je Disziplin ein
 *                    Blatt + Rohdaten – für manuelle Nachbearbeitung
 *              csv   eine Tabelle, Semikolon + BOM + Dezimalkomma (Excel de-DE)
 *              json  vollständiges Backup (wieder importierbar)
 *
 * Benötigt: disziplinen.js, db.js. Keine externen Bibliotheken.
 * ===================================================================== */
'use strict';

/* =====================================================================
 * WERTUNG – Ranglisten-Engine
 * ===================================================================== */
const WERTUNG = (() => {

  const nfGanz = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 2 });
  const nfZwei = new Intl.NumberFormat('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const EINHEITEN = { ringe: 'Ringe', treffer: 'Treffer', punkte: 'Punkte', zeit: 'Sekunden' };

  function einheitLabel(einheit) {
    return EINHEITEN[einheit] || einheit || 'Wert';
  }

  /* Wertungsrichtung: Override > Disziplin-Default > 'hoch' */
  function richtung(disziplin, overrides = {}) {
    const o = overrides[disziplin.id];
    return (o === 'hoch' || o === 'runter') ? o : (disziplin.richtung || 'hoch');
  }

  function besser(a, b, r) {
    return r === 'runter' ? a < b : a > b;
  }

  function formatWert(wert, einheit) {
    const n = Number(wert);
    if (!Number.isFinite(n)) return '–';
    return (einheit === 'punkte' || einheit === 'zeit') ? nfZwei.format(n) : nfGanz.format(n);
  }

  function wertungText(disziplin, r) {
    if (r === 'runter') return 'Niedrigste Zeit gewinnt';
    if (disziplin.einheit === 'punkte') return 'Treffer − Zeit · höchste Zahl gewinnt';
    return 'Höchste Zahl gewinnt';
  }

  /* Rangliste einer Disziplin.
   * Ergebnis: { disziplin, richtung, wertungText, eintraege[], stats }
   * eintraege: { platz, gleichstand, name, wert, info, datum, versuche, ... } */
  function rangliste(disziplin, ergebnisse, overrides = {}) {
    const r = richtung(disziplin, overrides);
    const roh = ergebnisse.filter(e =>
      e.disziplinId === disziplin.id && Number.isFinite(Number(e.wert)));

    /* Bester Versuch je Schütze (Mehrfachstarts) */
    const versuche = new Map();
    const beste = new Map();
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
    }));

    liste.sort((a, b) => {
      if (a.wert !== b.wert) return r === 'runter' ? a.wert - b.wert : b.wert - a.wert;
      return a.name.localeCompare(b.name, 'de', { sensitivity: 'base' });
    });

    /* Wettkampf-Ränge: 1, 2, 2, 4 … */
    let prev = null;
    for (let i = 0; i < liste.length; i++) {
      liste[i].platz = (prev && liste[i].wert === prev.wert) ? prev.platz : i + 1;
      prev = liste[i];
    }
    const haeufig = new Map();
    for (const x of liste) haeufig.set(x.wert, (haeufig.get(x.wert) || 0) + 1);
    for (const x of liste) x.gleichstand = haeufig.get(x.wert) > 1;

    const sieger = liste.filter(x => x.platz === 1);
    return {
      disziplin,
      richtung: r,
      wertungText: wertungText(disziplin, r),
      eintraege: liste,
      stats: {
        teilnehmer: liste.length,
        ergebnisse: roh.length,
        gleichstaende: liste.filter(x => x.gleichstand).length,
        sieger: sieger.map(x => x.name).join(', ') || '–',
        siegerWert: sieger.length ? formatWert(sieger[0].wert, disziplin.einheit) : '–'
      }
    };
  }

  /* Alle Ranglisten – nur Disziplinen mit Ergebnissen */
  function alleRanglisten(disziplinen, ergebnisse, overrides = {}) {
    return disziplinen
      .map(d => rangliste(d, ergebnisse, overrides))
      .filter(l => l.eintraege.length > 0);
  }

  return { richtung, besser, formatWert, einheitLabel, wertungText, rangliste, alleRanglisten };
})();
window.WERTUNG = WERTUNG;

/* =====================================================================
 * EXPORT – Formate
 * ===================================================================== */
const EXPORT = (() => {

  const FORMATE = [
    { id: 'html', icon: '🌐', label: 'HTML',        hinweis: 'Eigenständige Ergebnisliste zum Ansehen und Weitergeben' },
    { id: 'pdf',  icon: '🖨️', label: 'PDF',         hinweis: 'Druckdialog öffnet sich – „Als PDF speichern“ wählen' },
    { id: 'xls',  icon: '📊', label: 'Excel (XLS)', hinweis: 'Mappe mit Übersicht, je Disziplin ein Blatt und Rohdaten – zur manuellen Nachbearbeitung' },
    { id: 'csv',  icon: '🧾', label: 'Excel (CSV)', hinweis: 'Eine Tabelle, Semikolon-getrennt, direkt in Excel öffenbar' },
    { id: 'json', icon: '💾', label: 'JSON',        hinweis: 'Vollständiges Backup inkl. Schützen und Einstellungen – wieder importierbar' }
  ];

  /* ---------- Helfer ---------- */
  const esc = s => String(s ?? '').replace(/[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const heute = () => new Date().toISOString().slice(0, 10);

  const datumDE = iso => {
    const t = Date.parse(iso);
    return Number.isFinite(t)
      ? new Date(t).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
      : '';
  };

  function download(inhalt, dateiname, mime) {
    const blob = new Blob([inhalt], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = dateiname;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  /* ---------- CSV (Excel de-DE: BOM, Semikolon, Dezimalkomma) ---------- */
  function csvFeld(v) {
    const s = String(v ?? '');
    return /[";\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  const zahlDE = n => String(n).replace('.', ',');

  function buildCSV(paket) {
    const zeilen = [[
      'Kennziffer', 'Disziplin', 'Waffe', 'Wertung', 'Platz', 'Schütze',
      'Ergebnis', 'Einheit', 'Gleichstand', 'Versuche', 'Info', 'Datum'
    ]];
    for (const l of paket.listen) {
      const d = l.disziplin;
      for (const e of l.eintraege) {
        zeilen.push([
          d.nr, d.titel, d.waffe || '', l.wertungText, e.platz, e.name,
          zahlDE(e.wert), WERTUNG.einheitLabel(d.einheit),
          e.gleichstand ? 'ja' : '', e.versuche, e.info, datumDE(e.datum)
        ]);
      }
    }
    return '\uFEFF' + zeilen.map(z => z.map(csvFeld).join(';')).join('\r\n');
  }

  /* ---------- XLS (SpreadsheetML 2003, mehrblatt, ohne Bibliothek) ---------- */
  function buildXLS(paket) {
    const zelle = (v, style, num = false) => {
      const st = style ? ` ss:StyleID="${style}"` : '';
      if (num && Number.isFinite(Number(v))) {
        return `<Cell${st}><Data ss:Type="Number">${Number(v)}</Data></Cell>`;
      }
      return `<Cell${st}><Data ss:Type="String">${esc(v)}</Data></Cell>`;
    };
    const zeile = (...zellen) => `<Row>${zellen.join('')}</Row>`;

    const styles = `<Styles>
      <Style ss:ID="Default" ss:Name="Normal"><Alignment ss:Vertical="Center"/><Font ss:FontName="Calibri" ss:Size="11"/></Style>
      <Style ss:ID="sTitel"><Font ss:FontName="Calibri" ss:Size="15" ss:Bold="1" ss:Color="#16213E"/></Style>
      <Style ss:ID="sMeta"><Font ss:FontName="Calibri" ss:Size="10" ss:Color="#667085"/></Style>
      <Style ss:ID="sKopf"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#16213E" ss:Pattern="Solid"/></Style>
      <Style ss:ID="sGold"><Font ss:Bold="1"/><Interior ss:Color="#FFF3C4" ss:Pattern="Solid"/></Style>
      <Style ss:ID="sSilber"><Interior ss:Color="#ECEFF4" ss:Pattern="Solid"/></Style>
      <Style ss:ID="sBronze"><Interior ss:Color="#F6E3CB" ss:Pattern="Solid"/></Style>
      <Style ss:ID="sZahl"><NumberFormat ss:Format="0.00"/></Style>
    </Styles>`;

    const namen = new Set();
    function blattName(wunsch) {
      const basis = String(wunsch).replace(/[\\/?*[\]:]/g, '-').trim().slice(0, 31) || 'Blatt';
      let n = basis, i = 2;
      while (namen.has(n.toLowerCase())) {
        const suf = ' (' + i++ + ')';
        n = basis.slice(0, 31 - suf.length) + suf;
      }
      namen.add(n.toLowerCase());
      return n;
    }

    function blatt(name, inhalt, breiten, freeze) {
      const cols = (breiten || []).map(w => `<Column ss:Width="${w}"/>`).join('');
      const opt = freeze
        ? `<x:WorksheetOptions><x:FreezePanes/><x:SplitHorizontal>${freeze}</x:SplitHorizontal><x:TopRowBottomPane>${freeze}</x:TopRowBottomPane><x:ActivePane>2</x:ActivePane></x:WorksheetOptions>`
        : '';
      return `<Worksheet ss:Name="${esc(name)}"><Table>${cols}${inhalt}</Table>${opt}</Worksheet>`;
    }

    const blaetter = [];
    const stand = paket.erstellt.toLocaleString('de-DE');

    /* Blatt 1: Übersicht */
    {
      const rows = [
        zeile(zelle(paket.titel + ' – Auswertung', 'sTitel')),
        zeile(zelle('Stand: ' + stand + ' · ' + paket.stats.disziplinen + ' Disziplinen · ' +
          paket.stats.schuetzen + ' Schützen · ' + paket.stats.ergebnisse + ' Ergebnisse', 'sMeta')),
        zeile(zelle('Kennziffer', 'sKopf'), zelle('Disziplin', 'sKopf'), zelle('Waffe', 'sKopf'),
          zelle('Wertung', 'sKopf'), zelle('Teilnehmer', 'sKopf'), zelle('Sieger', 'sKopf'),
          zelle('Ergebnis', 'sKopf'), zelle('Gleichstände', 'sKopf'))
      ];
      for (const l of paket.listen) {
        const d = l.disziplin;
        rows.push(zeile(
          zelle(d.nr), zelle(d.titel), zelle(d.waffe || ''), zelle(l.wertungText),
          zelle(l.stats.teilnehmer, '', true), zelle(l.stats.sieger),
          zelle(l.stats.siegerWert), zelle(l.stats.gleichstaende, '', true)
        ));
      }
      blaetter.push(blatt('Übersicht', rows.join(''), [60, 170, 220, 190, 70, 160, 70, 80], 3));
    }

    /* Je Disziplin ein Blatt */
    for (const l of paket.listen) {
      const d = l.disziplin;
      const rows = [
        zeile(zelle(d.nr + ' · ' + d.titel, 'sTitel')),
        zeile(zelle((d.waffe || d.teilName || '') + ' · ' + l.wertungText +
          ' · Wertung in ' + WERTUNG.einheitLabel(d.einheit), 'sMeta')),
        zeile(zelle('Platz', 'sKopf'), zelle('Schütze', 'sKopf'), zelle('Ergebnis', 'sKopf'),
          zelle('Einheit', 'sKopf'), zelle('Hinweis', 'sKopf'), zelle('Versuche', 'sKopf'),
          zelle('Info', 'sKopf'), zelle('Datum', 'sKopf'))
      ];
      for (const e of l.eintraege) {
        const st = e.platz === 1 ? 'sGold' : e.platz === 2 ? 'sSilber' : e.platz === 3 ? 'sBronze' : '';
        const zahlStil = st || ((d.einheit === 'punkte' || d.einheit === 'zeit') ? 'sZahl' : '');
        rows.push(zeile(
          zelle(e.platz, st, true),
          zelle(e.name, st),
          zelle(e.wert, zahlStil, true),
          zelle(WERTUNG.einheitLabel(d.einheit), st),
          zelle(e.gleichstand ? 'Gleichstand' : '', st),
          zelle(e.versuche, st, true),
          zelle(e.info, st),
          zelle(datumDE(e.datum), st)
        ));
      }
      blaetter.push(blatt(blattName(d.nr + ' ' + d.titel), rows.join(''),
        [45, 170, 75, 65, 85, 60, 200, 115], 3));
    }

    /* Letztes Blatt: Rohdaten (alle Ergebnisse, unbewertet) */
    {
      const rows = [zeile(
        zelle('ID', 'sKopf'), zelle('Schütze', 'sKopf'), zelle('Kennziffer', 'sKopf'),
        zelle('Disziplin', 'sKopf'), zelle('Wert', 'sKopf'), zelle('Einheit', 'sKopf'),
        zelle('Treffer', 'sKopf'), zelle('Zeit', 'sKopf'), zelle('Info', 'sKopf'),
        zelle('Datum', 'sKopf'), zelle('Quelle', 'sKopf')
      )];
      const roh = [...paket.rohdaten].sort((a, b) => String(a.datum).localeCompare(String(b.datum)));
      for (const e of roh) {
        const d = (typeof getDisziplin === 'function') ? getDisziplin(e.disziplinId) : null;
        rows.push(zeile(
          zelle(e.id, '', true), zelle(e.schuetzeName || ''),
          zelle(d ? d.nr : '?'), zelle(d ? d.titel : e.disziplinId),
          zelle(e.wert, 'sZahl', true), zelle(d ? WERTUNG.einheitLabel(d.einheit) : ''),
          zelle(e.treffer ?? '', '', e.treffer != null), zelle(e.zeit ?? '', '', e.zeit != null),
          zelle(e.info || ''), zelle(datumDE(e.datum)), zelle(e.quelle || '')
        ));
      }
      blaetter.push(blatt('Rohdaten', rows.join(''), [45, 170, 65, 170, 70, 65, 60, 60, 200, 115, 80], 1));
    }

    return `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:o="urn:schemas-microsoft-com:office:office"
 xmlns:x="urn:schemas-microsoft-com:office:excel"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">${styles}${blaetter.join('')}</Workbook>`;
  }

  /* ---------- HTML (Bildschirm + Druck = PDF) ---------- */
  function buildHTML(paket, { autoPrint = false } = {}) {
    const s = paket.stats;
    const stand = paket.erstellt.toLocaleString('de-DE', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });

    const sections = paket.listen.map(l => {
      const d = l.disziplin;
      const rows = l.eintraege.map(e => {
        const klasse = e.platz <= 3 ? ` class="p${e.platz}"` : '';
        const medal = e.platz === 1 ? '🥇' : e.platz === 2 ? '🥈' : e.platz === 3 ? '🥉' : e.platz;
        const hinweis = [
          e.versuche > 1 ? `${e.versuche} Versuche · bester zählt` : '',
          e.info || ''
        ].filter(Boolean).join(' · ');
        return `<tr${klasse}>
          <td class="platz">${medal}</td>
          <td class="name">${esc(e.name)}${e.gleichstand ? '<span class="tie">Gleichstand</span>' : ''}</td>
          <td class="wert">${WERTUNG.formatWert(e.wert, d.einheit)}<span class="eh">${esc(WERTUNG.einheitLabel(d.einheit))}</span></td>
          <td class="meta">${esc(hinweis)}</td>
        </tr>`;
      }).join('');

      return `<section class="disziplin">
        <header>
          <span class="nr">${esc(d.nr)}</span>
          <div class="titel"><h2>${esc(d.titel)}</h2><p>${esc(d.waffe || d.teilName || '')}</p></div>
          <span class="wertung">${esc(l.wertungText)}</span>
        </header>
        <table>
          <thead><tr><th>Platz</th><th>Schütze</th><th>Ergebnis</th><th>Hinweis</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <footer>${l.stats.teilnehmer} Teilnehmer · ${l.stats.ergebnisse} Ergebnisse${l.stats.gleichstaende ? ` · ${l.stats.gleichstaende} Gleichstände` : ''}</footer>
      </section>`;
    }).join('');

    const druckScript = autoPrint
      ? `<script>window.addEventListener('load',function(){setTimeout(function(){window.print()},400)});<\/script>`
      : '';

    return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(paket.titel)} – Auswertung</title>
<style>
  :root{--navy:#16213e;--navy2:#1f2b52;--rot:#e94560;--papier:#f4f6fb;--tinte:#101828;--grau:#667085;--linie:#e4e7ec}
  *{box-sizing:border-box;margin:0;padding:0}
  body{font-family:system-ui,'Segoe UI',Roboto,sans-serif;background:var(--papier);color:var(--tinte);line-height:1.45}
  .blatt{max-width:920px;margin:0 auto;padding:28px 20px 60px}
  .kopf{display:flex;gap:18px;align-items:center;background:linear-gradient(120deg,var(--navy),var(--navy2) 60%,#2a3a6e);color:#fff;border-radius:16px;padding:26px 28px;border-bottom:4px solid #f4b400;box-shadow:0 12px 30px rgba(22,33,62,.25)}
  .marke{font-size:44px;filter:drop-shadow(0 4px 10px rgba(0,0,0,.35))}
  h1{font-size:26px;letter-spacing:.3px}
  .sub{color:#c7d0e8;font-size:14px;margin-top:4px}
  .chips{display:flex;flex-wrap:wrap;gap:10px;margin:18px 0 26px}
  .chip{background:#fff;border:1px solid var(--linie);border-radius:999px;padding:7px 14px;font-size:13px;font-weight:600;color:var(--navy);box-shadow:0 1px 3px rgba(16,24,40,.06)}
  .chip b{color:var(--rot)}
  .disziplin{background:#fff;border:1px solid var(--linie);border-radius:14px;margin-bottom:22px;overflow:hidden;box-shadow:0 2px 10px rgba(16,24,40,.05)}
  .disziplin>header{display:flex;align-items:center;gap:14px;padding:14px 18px;border-bottom:1px solid var(--linie);background:linear-gradient(180deg,#fbfcff,#f4f6fb)}
  .nr{background:var(--navy);color:#fff;font-weight:700;border-radius:8px;padding:6px 10px;font-size:14px;letter-spacing:.5px;white-space:nowrap}
  .titel h2{font-size:17px}
  .titel p{font-size:12.5px;color:var(--grau)}
  .wertung{margin-left:auto;font-size:11.5px;font-weight:700;color:var(--rot);background:#fdecef;border:1px solid #f9c6d0;border-radius:999px;padding:5px 10px;white-space:nowrap}
  table{width:100%;border-collapse:collapse}
  th{font-size:11px;text-transform:uppercase;letter-spacing:.8px;color:var(--grau);text-align:left;padding:9px 18px;border-bottom:1px solid var(--linie);background:#fafbfe}
  td{padding:10px 18px;border-bottom:1px solid #f0f2f7;font-size:14.5px;vertical-align:middle}
  tbody tr:nth-child(even){background:#fafbfe}
  tr.p1{background:linear-gradient(90deg,#fff6d8,#fffdf4)!important;font-weight:700}
  tr.p2{background:#f2f4f8!important}
  tr.p3{background:#faf0e2!important}
  .platz{width:64px;font-size:17px;text-align:center}
  .wert{white-space:nowrap;font-variant-numeric:tabular-nums;font-weight:700}
  .eh{font-weight:500;color:var(--grau);font-size:12px;margin-left:6px}
  .tie{display:inline-block;background:#fff3cd;color:#8a6d00;border:1px solid #ffe08a;font-size:10.5px;font-weight:700;border-radius:999px;padding:2px 8px;margin-left:8px;vertical-align:middle}
  .meta{color:var(--grau);font-size:12.5px}
  .disziplin>footer{padding:9px 18px;font-size:12px;color:var(--grau);background:#fafbfe}
  .fuss{margin-top:30px;text-align:center;color:var(--grau);font-size:12px}
  .werkzeug{position:sticky;top:0;z-index:5;display:flex;gap:14px;align-items:center;justify-content:center;background:rgba(22,33,62,.97);color:#dfe6f5;padding:10px 16px;font-size:13px}
  .werkzeug button{background:var(--rot);border:0;color:#fff;font-weight:700;border-radius:8px;padding:8px 16px;font-size:13px;cursor:pointer}
  .werkzeug button:hover{background:#d63a54}
  @media print{
    @page{size:A4;margin:12mm}
    body{background:#fff}
    .werkzeug{display:none}
    .blatt{max-width:none;padding:0}
    .kopf{border-radius:0;box-shadow:none}
    .kopf,.disziplin>header,tr.p1,tr.p2,tr.p3,.nr,.tie,.wertung{-webkit-print-color-adjust:exact;print-color-adjust:exact}
    .disziplin{box-shadow:none}
    .disziplin>header{break-after:avoid}
    tr{break-inside:avoid}
    th{background:#fafbfe!important}
  }
</style>
</head>
<body>
<div class="werkzeug">
  <span>Ergebnisliste – über den Drucken-Dialog als PDF speicherbar</span>
  <button onclick="window.print()">🖨️ Drucken / Als PDF speichern</button>
</div>
<div class="blatt">
  <header class="kopf">
    <div class="marke">🎯</div>
    <div>
      <h1>${esc(paket.titel)}</h1>
      <p class="sub">Ergebnisliste · Stand ${esc(stand)} Uhr</p>
    </div>
  </header>
  <div class="chips">
    <span class="chip"><b>${s.disziplinen}</b> Disziplinen</span>
    <span class="chip"><b>${s.schuetzen}</b> Schützen</span>
    <span class="chip"><b>${s.ergebnisse}</b> Ergebnisse</span>
    ${s.gleichstaende ? `<span class="chip"><b>${s.gleichstaende}</b> Gleichstände</span>` : ''}
  </div>
  ${sections}
  <p class="fuss">Erstellt mit VM-Auswertung · ${esc(stand)} Uhr · Gleichstände erhalten die gleiche Platzierung</p>
</div>
${druckScript}
</body>
</html>`;
  }

  /* ---------- Backup prüfen (für JSON-Import in app.js) ---------- */
  function parseBackup(text) {
    let data;
    try { data = JSON.parse(text); }
    catch { throw new Error('Datei ist kein gültiges JSON.'); }
    if (!data || !Array.isArray(data.schuetzen) || !Array.isArray(data.ergebnisse)) {
      throw new Error('Kein VM-Auswertung-Backup: „schuetzen“ / „ergebnisse“ fehlen.');
    }
    return data;
  }

  /* ---------- Daten sammeln und Export ausführen ----------
   * opts: { scope: 'ergebnis'|'aktiv'|'favoriten', disziplinId, titel }
   * Rückgabe: { ok, dateiname, meldung } – app.js zeigt sie als Toast. */
  async function run(format, opts = {}) {
    const [ergebnisse, einstellungen] = await Promise.all([
      DB.getAll('ergebnisse'), DB.getEinstellungen()
    ]);
    const disziplinen = getAlleDisziplinen();
    const overrides = einstellungen.wertungOverride || {};

    let pool = disziplinen;
    if (opts.disziplinId) {
      pool = pool.filter(d => d.id === opts.disziplinId);
    } else if (opts.scope === 'aktiv') {
      const aktiv = einstellungen.aktiveBloecke || [];
      pool = pool.filter(d => aktiv.includes(d.blockId));
    } else if (opts.scope === 'favoriten') {
      const fav = einstellungen.favoriten || [];
      pool = pool.filter(d => fav.includes(d.id));
    }

    const listen = WERTUNG.alleRanglisten(pool, ergebnisse, overrides);
    if (!listen.length && format !== 'json') {
      return { ok: false, grund: 'leer', meldung: 'Keine Ergebnisse im gewählten Umfang – nichts zu exportieren.' };
    }

    const paket = {
      titel: opts.titel || einstellungen.vereinsname || 'Vereinsmeisterschaft',
      erstellt: new Date(),
      listen,
      rohdaten: ergebnisse,
      stats: {
        disziplinen: listen.length,
        schuetzen: new Set(listen.flatMap(l => l.eintraege.map(e => e.schuetzeId))).size,
        ergebnisse: listen.reduce((sum, l) => sum + l.stats.ergebnisse, 0),
        gleichstaende: listen.reduce((sum, l) => sum + l.stats.gleichstaende, 0)
      }
    };

    const suffix = opts.disziplinId && listen.length
      ? '_' + listen[0].disziplin.nr.replace(/[^\w.-]/g, '')
      : '';
    const basis = `VM-Auswertung_${heute()}${suffix}`;

    switch (format) {
      case 'json': {
        const backup = await DB.exportAll();
        if (typeof SB !== 'undefined' && SB.diagnose) backup.disziplinenStand = SB.diagnose().jeTeil;
        download(JSON.stringify(backup, null, 2), basis + '.json', 'application/json');
        return { ok: true, dateiname: basis + '.json', meldung: 'Backup gespeichert – über „JSON importieren“ wiederherstellbar.' };
      }
      case 'csv':
        download(buildCSV(paket), basis + '.csv', 'text/csv;charset=utf-8');
        return { ok: true, dateiname: basis + '.csv', meldung: 'CSV gespeichert – öffnet direkt in Excel.' };
      case 'xls':
        download(buildXLS(paket), basis + '.xls', 'application/vnd.ms-excel;charset=utf-8');
        return { ok: true, dateiname: basis + '.xls', meldung: 'Excel-Mappe gespeichert (Übersicht + Disziplin-Blätter + Rohdaten).' };
      case 'html':
        download(buildHTML(paket), basis + '.html', 'text/html;charset=utf-8');
        return { ok: true, dateiname: basis + '.html', meldung: 'HTML-Ergebnisliste gespeichert.' };
      case 'pdf': {
        const w = window.open('', '_blank');
        if (!w) {
          download(buildHTML(paket), basis + '.html', 'text/html;charset=utf-8');
          return { ok: true, dateiname: basis + '.html', meldung: 'Popup blockiert – HTML heruntergeladen. Öffnen und mit Strg+P als PDF drucken.' };
        }
        w.document.open();
        w.document.write(buildHTML(paket, { autoPrint: true }));
        w.document.close();
        return { ok: true, dateiname: 'PDF über Druckdialog', meldung: 'Druckdialog öffnet sich – „Als PDF speichern“ wählen.' };
      }
      default:
        return { ok: false, meldung: 'Unbekanntes Format: ' + format };
    }
  }

  return { FORMATE, run, parseBackup, buildHTML, buildCSV, buildXLS };
})();
window.EXPORT = EXPORT;