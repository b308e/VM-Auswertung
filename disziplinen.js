/* =====================================================================
 * disziplinen.js  –  VM-Auswertung
 * ---------------------------------------------------------------------
 * Diese Datei MUSS vor den 4 Original-Dateien geladen werden:
 *
 *   <script src="disziplinen.js"></script>
 *   <script src="dsb.js"></script>
 *   <script src="bds-sp.js"></script>
 *   <script src="bds-w.js"></script>
 *   <script src="bds-sc.js"></script>
 *   <script src="db.js"></script>
 *   ...
 *
 * Die Original-Dateien rufen SB.teile.add({...}) auf.
 * Die Keys dort haben Leerzeichen am Ende ("nr ", "titel ", ...).
 * Diese Datei bereinigt sie SOFORT beim Hinzufügen (rekursiv),
 * damit app.js ohne Race-Condition mit sauberen Daten arbeitet.
 * ===================================================================== */

/* ---------- 1) Rekursiver Key- und Value-Cleaner ---------- */
function sbClean(value) {
  if (Array.isArray(value)) return value.map(sbClean);
  if (value && typeof value === 'object') {
    const out = {};
    for (const k of Object.keys(value)) out[k.trim()] = sbClean(value[k]);
    return out;
  }
  return typeof value === 'string' ? value.trim() : value;
}

/* ---------- 2) SB-Objekt (Schnittstelle zu den Original-Dateien) ---------- */
const SB = {
  teile: [],
  erwartet: ['DSB', 'BDS-SP', 'BDS-SC', 'BDS-W'],

  add(teilRaw) {
    const teil = sbClean(teilRaw);
    teil.daten = (teil.daten || []).map(d => normalisiereDisziplin(d, teil));

    // Doppelte IDs abfangen (kommt bei Updates der Listen vor)
    const bekannt = new Set(SB.teile.flatMap(t => t.daten.map(d => d.id)));
    teil.daten = teil.daten.filter(d => !bekannt.has(d.id));

    SB.teile.push(teil);
    SB.teile.sort((a, b) => (a.pos || 0) - (b.pos || 0));
    return teil;
  },

  /* Diagnose: welche der 4 Dateien ist wirklich angekommen? */
  diagnose() {
    const geladen = SB.teile.map(t => t.key);
    return {
      geladen,
      fehlend: SB.erwartet.filter(k => !geladen.includes(k)),
      anzahlTeile: SB.teile.length,
      anzahlDisziplinen: SB.teile.reduce((s, t) => s + t.daten.length, 0),
      jeTeil: SB.teile.map(t => ({ key: t.key, name: t.name, stand: t.stand, count: t.daten.length }))
    };
  }
};

// Die Original-Dateien nutzen "SB.teile.add(...)" – beides erlauben:
SB.teile.add = SB.add;
window.SB = SB;

/* ---------- 3) Block-Zuordnung ---------- */
/* BDS:  1101 -> 11xx | 10001 -> 100xx
 * DSB:  1.10 -> DSB 1.xx (Gewehr), 2.40 -> DSB 2.xx (Pistole) ...        */
const BDS_BLOCK_TITEL = {
  '11': 'Präzision 25 m (Kurzwaffe)',
  '12': 'Mehrdistanz (Kurzwaffe)',
  '13': 'Fallscheiben 25 m (GK-Pistole)',
  '14': 'Speed 25 m (Kurzwaffe)',
  '15': 'Fallscheiben 25 m (KK-Pistole)',
  '20': 'Präzision 25 m (Büchse)',
  '21': 'Präzision 50 m',
  '22': 'Intervall 50 m',
  '23': 'Zeitserie 50 m',
  '24': 'Fertigkeit 50 m',
  '25': 'Fallscheiben 25 m (GK-Büchse)',
  '26': 'Symbolscheibe 50 m',
  '27': 'Fallscheiben 25 m (KK-Büchse)',
  '28': 'Präzision 25 m (Büchse, alt)',
  '31': 'Präzision 100 m',
  '32': 'Intervall 100 m',
  '33': 'Zeitserie 100 m',
  '34': 'Fertigkeit 100 m',
  '38': 'Mehrdistanz (Büchse LW-Kaliber)',
  '41': 'Präzision 300 m',
  '43': 'Speed 25 m (Flinte)',
  '44': 'Fallscheiben 15 m (Flinte)',
  '45': 'Mehrdistanz (Flinte)',
  '46': 'Speed 25 m (Büchse)',
  '47': 'Wurfscheibe',
  '48': 'Mehrdistanz (Büchse)',
  '49': 'Long Range 500 m',
  '51': 'Silhouetten Big Bore Pistol',
  '52': 'Silhouetten Small Bore Pistol',
  '53': 'Silhouetten Field Pistol',
  '54': 'Silhouetten Big Bore Rifle',
  '55': 'Silhouetten Small Bore Rifle',
  '61': 'Perkussion Pistole/Revolver',
  '64': 'Perkussion Gewehr',
  '65': 'Perkussion Gewehr (alt)',
  '71': 'Field Target',
  '81': 'IPSC Kurzwaffe',
  '82': 'IPSC Flinte',
  '83': 'IPSC Büchse / Mini Rifle',
  '84': 'IPSC PCC',
  '91': 'Western 1890er',
  '92': 'Western 1880er',
  '93': 'Western 1870er',
  '94': 'Western 97-11 / 1900 / 1917',
  '95': 'Western Sidematch',
  '100': 'Steel Challenge'
};

const DSB_BLOCK_TITEL = {
  '1': 'Gewehr / Büchse',
  '2': 'Pistole / Revolver',
  '3': 'Flinte',
  '4': 'Laufende Scheibe',
  '5': 'Armbrust',
  '6': 'Bogen',
  '7': 'Vorderlader',
  '8': 'Sommerbiathlon'
};

function getBlockId(nr, verband) {
  const n = String(nr || '');
  if (verband === 'DSB' || /^\d+\.\d+/.test(n)) {
    return 'DSB-' + (n.split('.')[0] || '0');
  }
  const z = n.replace(/\D/g, '');
  return 'BDS-' + (z.length >= 5 ? z.slice(0, 3) : z.slice(0, 2));
}

function getBlockLabel(blockId) {
  const [verband, prefix] = blockId.split('-');
  if (verband === 'DSB') {
    return `DSB ${prefix}.xx – ${DSB_BLOCK_TITEL[prefix] || 'Sonstige'}`;
  }
  return `${prefix}xx – BDS ${BDS_BLOCK_TITEL[prefix] || 'Sonstige'}`;
}

/* ---------- 4) Wertungsrichtung ---------- */
/* Standard: höchste Zahl gewinnt (Ringe, Treffer, Speed-Punkte).
 * Ausnahme laut Sporthandbuch Steel Challenge (SC 4.01):
 * niedrigste Gesamtzeit gewinnt. In den Einstellungen pro Disziplin
 * überschreibbar (Einstellungen -> Disziplinen -> Richtung).           */
function ermittleWertung(d, teil) {
  let einheit = (d.einheit || 'ringe').toLowerCase();
  let richtung = 'hoch';

  if (teil.key === 'BDS-SC') {
    einheit = 'zeit';       // Sekunden
    richtung = 'runter';    // niedrigste Zeit gewinnt
  }
  return { einheit, richtung };
}

const EINHEIT_LABEL = {
  ringe: 'Ringe',
  treffer: 'Treffer',
  punkte: 'Punkte',
  zeit: 'Sekunden'
};

/* ---------- 5) Disziplin normalisieren ---------- */
function normalisiereDisziplin(d, teil) {
  const verband = (d.src || teil.verband || '').trim();
  const nr = String(d.nr || '');
  const blockId = getBlockId(nr, verband);
  const { einheit, richtung } = ermittleWertung(d, teil);

  const titel = d.titel || '';
  const waffe = d.waffe || '';

  /* Höchstwert aus der Schusszahl ableiten:
   * Ringe  = 10 pro Schuss (z. B. 2.10: 60 Schuss → max. 600)
   * Treffer = 1 pro Schuss
   * Ohne Schussangabe (z. B. BDS) bleibt maxWert null → keine Obergrenze. */
  const schuss = Number(d.schuss);
  let maxWert = null;
  if (Number.isFinite(schuss) && schuss > 0) {
    if (einheit === 'ringe') maxWert = schuss * 10;
    else if (einheit === 'treffer') maxWert = schuss;
  }

  return {
    ...d,                              // alle Originalfelder bleiben erhalten
    id: d.id || `${verband}-${nr}`,
    nr,
    nr2: d.nr2 || '',
    titel,
    waffe,
    art: d.art || '',
    verband,
    teilKey: teil.key,
    teilName: teil.name,
    teilPos: teil.pos || 0,
    blockId,
    blockLabel: getBlockLabel(blockId),
    einheit,
    einheitLabel: EINHEIT_LABEL[einheit] || einheit,
    richtung,                          // 'hoch' | 'runter' (Default, überschreibbar)
    minWert: 0,
    maxWert,                           // aus Schusszahl abgeleitet, sonst null
    label: `${nr} · ${titel}${waffe ? ' – ' + waffe : ''}`,
    kurz: `${nr} ${titel}`.trim(),
    suchtext: [nr, d.nr2, titel, waffe, d.art, verband, teil.key]
      .filter(Boolean).join(' ').toLowerCase()
  };
}

/* ---------- 6) Öffentliche Helper ---------- */
function getAlleDisziplinen() {
  const liste = SB.teile.flatMap(t => t.daten);
  return liste.sort((a, b) => {
    if (a.teilPos !== b.teilPos) return a.teilPos - b.teilPos;
    return a.nr.localeCompare(b.nr, 'de', { numeric: true });
  });
}

function getDisziplin(id) {
  return getAlleDisziplinen().find(d => d.id === id) || null;
}

/* Blockliste für das Einstellungs-Menü (10xx, 11xx, 12xx, 13xx ...) */
function getBloecke(disziplinen = getAlleDisziplinen()) {
  const map = new Map();
  for (const d of disziplinen) {
    if (!map.has(d.blockId)) {
      map.set(d.blockId, {
        id: d.blockId,
        label: d.blockLabel,
        verband: d.verband,
        teilKey: d.teilKey,
        count: 0
      });
    }
    map.get(d.blockId).count++;
  }
  return [...map.values()].sort((a, b) => {
    if (a.verband !== b.verband) return a.verband === 'DSB' ? -1 : 1;
    const na = parseInt(a.id.split('-')[1], 10) || 0;
    const nb = parseInt(b.id.split('-')[1], 10) || 0;
    return na - nb;
  });
}

/* Nach Verband gruppiert (für "alle an / alle aus"-Schalter) */
function getBloeckeNachVerband(disziplinen = getAlleDisziplinen()) {
  const gruppen = new Map();
  for (const b of getBloecke(disziplinen)) {
    if (!gruppen.has(b.teilKey)) gruppen.set(b.teilKey, []);
    gruppen.get(b.teilKey).push(b);
  }
  return gruppen;
}