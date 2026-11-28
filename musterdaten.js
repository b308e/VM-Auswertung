/* =====================================================================
 * musterdaten.js  –  VM-Auswertung · Datei 3 von 8
 * ---------------------------------------------------------------------
 * Beispieldaten für die Vereinsmeisterschaft:
 *   • 20 Schützen
 *   • 47 Ergebnisse über 9 Disziplinen aus 9 Blöcken (DSB + BDS)
 *   • Demo-Einstellungen: aktive Blöcke, 8 Favoriten, F1–F8 belegt
 *
 * Bewusst eingebaute Demo-Fälle für die Auswertung:
 *   • Punktgleichstand  (Trap: Ute Schwarz / Martina Braun, je 68)
 *   • Negativer Speed-Wert (Treffer − Zeit kann unter 0 fallen)
 *   • Steel Challenge als Zeitwertung (niedrigste Zeit gewinnt, SC 4.01)
 *
 * Laden (idempotent – vorhandene Einträge werden übersprungen):
 *   await MUSTER.laden()
 *   await MUSTER.laden({ ersetzen: true })   // Ergebnisse vorher leeren
 *
 * Benötigt: disziplinen.js (getDisziplin) und db.js (window.DB)
 * Fehlt eine Quelldatei (z. B. bds-sp.js wegen Syntaxfehler), werden
 * deren Ergebnisse übersprungen und im Rückgabewert ausgewiesen.
 * ===================================================================== */
'use strict';

const MUSTER = (() => {

  /* ---------- 20 Schützen ---------- */
  const SCHUETZEN = [
    'Max Mustermann',      'Anna Schütze',        'Thomas Müller',
    'Sabine Meyer',        'Klaus Weber',         'Petra Fischer',
    'Jürgen Wagner',       'Monika Becker',       'Stefan Hoffmann',
    'Claudia Schäfer',     'Michael Koch',        'Andrea Bauer',
    'Rainer Richter',      'Birgit Klein',        'Wolfgang Wolf',
    'Gabriele Schröder',   'Hans-Jürgen Neumann', 'Ute Schwarz',
    'Dieter Zimmermann',   'Martina Braun'
  ];

  /* ---------- Ergebnisse ----------
   * name         → wird beim Import über DB.getOrCreateSchuetze aufgelöst
   * disziplinId  → Original-IDs aus dsb.js / bds-sp.js / bds-sc.js
   * wert         → Endwertung (Speed: Treffer − Zeit, gerundet)
   * treffer/zeit → Komponenten, bleiben am Datensatz für die Detailansicht
   */
  const r2 = n => Math.round(n * 100) / 100;
  const speed = (name, treffer, zeit) => ({
    name, disziplinId: 'bds-1401',
    wert: r2(treffer - zeit), treffer, zeit,
    info: `${treffer} Treffer · ${zeit.toFixed(2).replace('.', ',')} s`
  });

  const ERGEBNISSE = [
    /* DSB 1.10 · Luftgewehr 10 m · Ringe (60 Schuss) */
    { name: 'Thomas Müller',     disziplinId: 'dsb-1.10', wert: 571 },
    { name: 'Jürgen Wagner',     disziplinId: 'dsb-1.10', wert: 567 },
    { name: 'Max Mustermann',    disziplinId: 'dsb-1.10', wert: 562 },
    { name: 'Klaus Weber',       disziplinId: 'dsb-1.10', wert: 559 },
    { name: 'Monika Becker',     disziplinId: 'dsb-1.10', wert: 551 },
    { name: 'Anna Schütze',      disziplinId: 'dsb-1.10', wert: 548 },
    { name: 'Petra Fischer',     disziplinId: 'dsb-1.10', wert: 543 },
    { name: 'Sabine Meyer',      disziplinId: 'dsb-1.10', wert: 534 },

    /* DSB 2.10 · Luftpistole 10 m · Ringe (60 Schuss) */
    { name: 'Rainer Richter',    disziplinId: 'dsb-2.10', wert: 551 },
    { name: 'Michael Koch',      disziplinId: 'dsb-2.10', wert: 545 },
    { name: 'Stefan Hoffmann',   disziplinId: 'dsb-2.10', wert: 538 },
    { name: 'Andrea Bauer',      disziplinId: 'dsb-2.10', wert: 529 },
    { name: 'Claudia Schäfer',   disziplinId: 'dsb-2.10', wert: 522 },
    { name: 'Hans-Jürgen Neumann', disziplinId: 'dsb-2.10', wert: 518 },

    /* DSB 3.10 · Flinte Trap · Treffer (75) – Punktgleichstand auf Platz 3 */
    { name: 'Dieter Zimmermann', disziplinId: 'dsb-3.10', wert: 71, info: 'von 75' },
    { name: 'Max Mustermann',    disziplinId: 'dsb-3.10', wert: 69, info: 'von 75' },
    { name: 'Ute Schwarz',       disziplinId: 'dsb-3.10', wert: 68, info: 'von 75' },
    { name: 'Martina Braun',     disziplinId: 'dsb-3.10', wert: 68, info: 'von 75' },
    { name: 'Klaus Weber',       disziplinId: 'dsb-3.10', wert: 64, info: 'von 75' },

    /* BDS 1101 (alt 1001) · Präzision 25 m KW · Ringe (30 Schuss) */
    { name: 'Gabriele Schröder', disziplinId: 'bds-1101', wert: 282 },
    { name: 'Birgit Klein',      disziplinId: 'bds-1101', wert: 278 },
    { name: 'Hans-Jürgen Neumann', disziplinId: 'bds-1101', wert: 271 },
    { name: 'Wolfgang Wolf',     disziplinId: 'bds-1101', wert: 265 },
    { name: 'Martina Braun',     disziplinId: 'bds-1101', wert: 259 },

    /* BDS 1201 · Mehrdistanz KW · Ringe (10/15/25 m) */
    { name: 'Ute Schwarz',       disziplinId: 'bds-1201', wert: 291 },
    { name: 'Gabriele Schröder', disziplinId: 'bds-1201', wert: 285 },
    { name: 'Martina Braun',     disziplinId: 'bds-1201', wert: 278 },
    { name: 'Hans-Jürgen Neumann', disziplinId: 'bds-1201', wert: 272 },
    { name: 'Dieter Zimmermann', disziplinId: 'bds-1201', wert: 268 },

    /* BDS 1301 · Fallscheiben 25 m GK · Treffer (6 × 5) */
    { name: 'Rainer Richter',    disziplinId: 'bds-1301', wert: 30, info: 'von 30' },
    { name: 'Wolfgang Wolf',     disziplinId: 'bds-1301', wert: 28, info: 'von 30' },
    { name: 'Andrea Bauer',      disziplinId: 'bds-1301', wert: 26, info: 'von 30' },
    { name: 'Birgit Klein',      disziplinId: 'bds-1301', wert: 24, info: 'von 30' },
    { name: 'Stefan Hoffmann',   disziplinId: 'bds-1301', wert: 22, info: 'von 30' },

    /* BDS 1401 · Speed 25 m KW · Punkte = Treffer − Zeit (höchste Zahl gewinnt) */
    speed('Klaus Weber',   15,  9.84),   //  5.16
    speed('Thomas Müller', 15, 11.27),   //  3.73
    speed('Anna Schütze',  14, 10.95),   //  3.05
    speed('Sabine Meyer',  13, 12.48),   //  0.52
    speed('Petra Fischer', 12, 13.66),   // −1.66  (negativ – Sortierung muss das können)

    /* BDS 2101 · Präzision 50 m liegend · Ringe (30 Schuss) */
    { name: 'Dieter Zimmermann', disziplinId: 'bds-2101', wert: 294 },
    { name: 'Wolfgang Wolf',     disziplinId: 'bds-2101', wert: 291 },
    { name: 'Rainer Richter',    disziplinId: 'bds-2101', wert: 288 },
    { name: 'Michael Koch',      disziplinId: 'bds-2101', wert: 285 },

    /* BDS 10003 · Steel Challenge Standard Pistol · Sekunden (niedrigste Zeit gewinnt) */
    { name: 'Stefan Hoffmann', disziplinId: 'bds-10003', wert:  79.48, info: '5 Stages · Streicher gewertet' },
    { name: 'Michael Koch',    disziplinId: 'bds-10003', wert:  84.62, info: '5 Stages · Streicher gewertet' },
    { name: 'Claudia Schäfer', disziplinId: 'bds-10003', wert:  96.31, info: '5 Stages · Streicher gewertet' },
    { name: 'Andrea Bauer',    disziplinId: 'bds-10003', wert: 103.87, info: '5 Stages · Streicher gewertet' }
  ];

  /* ---------- Zeitstempel: VM-Tag Sa 21.11.2026, Stationen ---------- */
  const STATIONEN = {
    'dsb-1.10':   '2026-11-21T09:00:00',
    'dsb-2.10':   '2026-11-21T10:00:00',
    'dsb-3.10':   '2026-11-21T11:00:00',
    'bds-1101':   '2026-11-21T13:00:00',
    'bds-1201':   '2026-11-21T13:30:00',
    'bds-1301':   '2026-11-21T14:00:00',
    'bds-1401':   '2026-11-21T14:30:00',
    'bds-2101':   '2026-11-21T15:00:00',
    'bds-10003':  '2026-11-21T15:30:00'
  };

  /* ---------- Demo-Einstellungen (Keys wie in app.js) ---------- */
  const EINSTELLUNGEN = {
    aktiveBloecke: ['DSB-1', 'DSB-2', 'DSB-3', 'BDS-11', 'BDS-12', 'BDS-13', 'BDS-14', 'BDS-21', 'BDS-100'],
    favoriten: ['dsb-1.10', 'dsb-2.10', 'dsb-3.10', 'bds-1101', 'bds-1201', 'bds-1301', 'bds-1401', 'bds-10003'],
    schnellwahl: [
      { taste: 'F1', disziplinId: 'dsb-1.10'   },
      { taste: 'F2', disziplinId: 'dsb-2.10'   },
      { taste: 'F3', disziplinId: 'dsb-3.10'   },
      { taste: 'F4', disziplinId: 'bds-1101'   },
      { taste: 'F5', disziplinId: 'bds-1201'   },
      { taste: 'F6', disziplinId: 'bds-1301'   },
      { taste: 'F7', disziplinId: 'bds-1401'   },
      { taste: 'F8', disziplinId: 'bds-10003'  }
    ],
    modus: 'pc'
  };

  /* ---------- Import ---------- */
  async function laden(opts = {}) {
    const {
      ersetzen = false,          // true: Ergebnisse vorher leeren
      mitEinstellungen = true,   // Demo-Favoriten/Tasten anwenden
      einstellungenModus = 'fehlend'  // 'fehlend' | 'ersetzen' | 'aus'
    } = opts;

    if (ersetzen) await DB.resetErgebnisse();

    /* 1) Schützen anlegen / finden */
    let schuetzenNeu = 0, schuetzenVorhanden = 0;
    const byName = new Map();
    for (const name of SCHUETZEN) {
      const r = await DB.getOrCreateSchuetze(name);
      r.neu ? schuetzenNeu++ : schuetzenVorhanden++;
      byName.set(r.schuetze.name.toLocaleLowerCase('de'), r.schuetze);
    }

    /* 2) Ergebnisse einfügen – fehlende Disziplinen sauber überspringen */
    const fehlend = new Set();
    let ergebnisseNeu = 0, ergebnisseUebersprungen = 0;
    const stationsZaehler = new Map();

    for (const e of ERGEBNISSE) {
      const disziplin = (typeof getDisziplin === 'function') ? getDisziplin(e.disziplinId) : null;
      if (!disziplin) { fehlend.add(e.disziplinId); ergebnisseUebersprungen++; continue; }

      const schuetze = byName.get(e.name.toLocaleLowerCase('de'));
      if (!schuetze) { ergebnisseUebersprungen++; continue; }

      const vorhanden = await DB.findErgebnis(schuetze.id, e.disziplinId);
      if (vorhanden) { ergebnisseUebersprungen++; continue; }

      const i = stationsZaehler.get(e.disziplinId) || 0;
      stationsZaehler.set(e.disziplinId, i + 1);
      const basis = STATIONEN[e.disziplinId] || '2026-11-21T09:00:00';
      const datum = new Date(new Date(basis).getTime() + i * 4 * 60000).toISOString();

      await DB.add('ergebnisse', {
        schuetzeId: schuetze.id,
        schuetzeName: schuetze.name,
        disziplinId: e.disziplinId,
        wert: e.wert,
        info: e.info || '',
        ...(e.treffer != null ? { treffer: e.treffer } : {}),
        ...(e.zeit != null ? { zeit: e.zeit } : {}),
        datum,
        quelle: 'musterdaten'
      });
      ergebnisseNeu++;
    }

    /* 3) Einstellungen: nur fehlende Keys setzen (eigene Auswahl bleibt erhalten) */
    let einstellungenGesetzt = 0;
    if (mitEinstellungen && einstellungenModus !== 'aus') {
      const aktuell = await DB.getEinstellungen();
      const patch = {};
      for (const [key, value] of Object.entries(EINSTELLUNGEN)) {
        if (einstellungenModus === 'ersetzen' || aktuell[key] == null) patch[key] = value;
      }
      if (Object.keys(patch).length) {
        await DB.setEinstellungen(patch);
        einstellungenGesetzt = Object.keys(patch).length;
      }
    }

    return {
      schuetzenNeu, schuetzenVorhanden,
      ergebnisseNeu, ergebnisseUebersprungen,
      einstellungenGesetzt,
      fehlendeDisziplinen: [...fehlend]
    };
  }

  /* ---------- Diagnose ---------- */
  function info() {
    const ids = [...new Set(ERGEBNISSE.map(e => e.disziplinId))];
    const fehlend = (typeof getDisziplin === 'function')
      ? ids.filter(id => !getDisziplin(id)) : ids;
    return {
      schuetzen: SCHUETZEN.length,
      ergebnisse: ERGEBNISSE.length,
      disziplinen: ids,
      fehlendeDisziplinen: fehlend
    };
  }

  return {
    schuetzen: SCHUETZEN,
    ergebnisse: ERGEBNISSE,
    einstellungen: EINSTELLUNGEN,
    laden, info
  };
})();

window.MUSTER = MUSTER;