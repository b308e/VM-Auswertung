// ===== STATE =====
let alleDisziplinen = [];
let alleSchuetzen = [];
let alleErgebnisse = [];

// ===== INIT =====
document.addEventListener('DOMContentLoaded', async () => {
  await ladeDisziplinen();
  await ladeDaten();
  renderDisziplinSelects();
  renderSchuetzenDatalist();
  renderLetzteEintraege();
  setupNavigation();
  setupForm();
  setupSchuetzenView();
  setupAdminView();
  setupAuswertung();
});

// ===== DISZIPLINEN LADEN =====
function ladeDisziplinen() {
  // SB.teile wurde durch disziplinen.js gefüllt
  if (typeof SB !== 'undefined' && SB.teile) {
    SB.teile.forEach(teil => {
      if (teil.daten) {
        teil.daten.forEach(d => {
          alleDisziplinen.push({
            id: d.id,
            nr: (d.nr || '').trim(),
            titel: (d.titel || '').trim(),
            einheit: (d.einheit || 'ringe').trim(),
            waffe: (d.waffe || '').trim(),
            src: (d.src || '').trim()
          });
        });
      }
    });
  }
  // Nach Nummer sortieren
  alleDisziplinen.sort((a, b) => a.nr.localeCompare(b.nr, 'de', { numeric: true }));
  document.getElementById('disz-count').textContent = alleDisziplinen.length;
}

// ===== DATEN LADEN =====
async function ladeDaten() {
  alleSchuetzen = await dbGetAll('schuetzen');
  alleErgebnisse = await dbGetAll('ergebnisse');
}

// ===== NAVIGATION =====
function setupNavigation() {
  document.querySelectorAll('nav button').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('nav button').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
      btn.classList.add('active');
      document.getElementById('view-' + btn.dataset.view).classList.add('active');
      if (btn.dataset.view === 'auswertung') renderAuswertung();
      if (btn.dataset.view === 'schuetzen') renderSchuetzenListe();
    });
  });
}

// ===== ERFASSUNGS-FORMULAR =====
function setupForm() {
  const form = document.getElementById('ergebnis-form');
  const diszSelect = document.getElementById('disziplin-select');
  const einheitAnzeige = document.getElementById('einheit-anzeige');

  diszSelect.addEventListener('change', () => {
    const d = alleDisziplinen.find(x => x.id === diszSelect.value);
    if (d) {
      einheitAnzeige.textContent = d.einheit.toUpperCase();
    } else {
      einheitAnzeige.textContent = '–';
    }
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    const name = document.getElementById('schuetze-input').value.trim();
    const diszId = diszSelect.value;
    const wert = parseFloat(document.getElementById('ergebnis-input').value);
    const info = document.getElementById('info-input').value.trim();

    if (!name || !diszId || isNaN(wert)) {
      alert('Bitte alle Pflichtfelder ausfüllen.');
      return;
    }

    // Schütze suchen oder anlegen
    let schuetze = alleSchuetzen.find(s => s.name.toLowerCase() === name.toLowerCase());
    if (!schuetze) {
      const id = await dbAdd('schuetzen', { name, angelegt: new Date().toISOString() });
      schuetze = { id, name };
      alleSchuetzen.push(schuetze);
      renderSchuetzenDatalist();
    }

    await dbAdd('ergebnisse', {
      schuetzeId: schuetze.id,
      schuetzeName: schuetze.name,
      disziplinId: diszId,
      wert,
      info,
      datum: new Date().toISOString()
    });

    await ladeDaten();
    renderLetzteEintraege();
    form.reset();
    einheitAnzeige.textContent = '–';
    document.getElementById('schuetze-input').value = schuetze.name; // Name behalten
  });
}

// ===== RENDER DISZIPLIN-SELECTS =====
function renderDisziplinSelects() {
  const selects = [document.getElementById('disziplin-select'), document.getElementById('auswertung-select')];
  selects.forEach((sel, idx) => {
    const firstOption = sel.querySelector('option');
    sel.innerHTML = '';
    sel.appendChild(firstOption);
    alleDisziplinen.forEach(d => {
      const opt = document.createElement('option');
      opt.value = d.id;
      opt.textContent = `${d.nr} – ${d.titel} (${d.waffe || ''}) [${d.einheit}]`;
      sel.appendChild(opt);
    });
  });
}

// ===== RENDER SCHÜTZEN-DATALIST =====
function renderSchuetzenDatalist() {
  const dl = document.getElementById('schuetzen-liste');
  dl.innerHTML = '';
  alleSchuetzen
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))
    .forEach(s => {
      const opt = document.createElement('option');
      opt.value = s.name;
      dl.appendChild(opt);
    });
}

// ===== LETZTE EINTRÄGE =====
function renderLetzteEintraege() {
  const ul = document.getElementById('letzte-eintraege');
  ul.innerHTML = '';
  const letzte = alleErgebnisse.slice().reverse().slice(0, 10);
  if (letzte.length === 0) {
    ul.innerHTML = '<li>Noch keine Einträge.</li>';
    return;
  }
  letzte.forEach(e => {
    const d = alleDisziplinen.find(x => x.id === e.disziplinId);
    const li = document.createElement('li');
    li.innerHTML = `
      <span><b>${e.schuetzeName}</b> · ${d ? d.nr + ' ' + d.titel : '?'} · <b>${e.wert}</b> ${d ? d.einheit : ''}</span>
    `;
    ul.appendChild(li);
  });
}

// ===== AUSWERTUNG =====
function setupAuswertung() {
  document.getElementById('auswertung-select').addEventListener('change', renderAuswertung);
}

function renderAuswertung() {
  const sel = document.getElementById('auswertung-select');
  const filterId = sel.value;
  const container = document.getElementById('auswertung-content');
  container.innerHTML = '';

  const disziplinen = filterId
    ? alleDisziplinen.filter(d => d.id === filterId)
    : alleDisziplinen;

  disziplinen.forEach(d => {
    const ergebnisse = alleErgebnisse.filter(e => e.disziplinId === d.id);
    if (ergebnisse.length === 0) return;

    // Sortierung: immer höchste Zahl gewinnt (Ringe, Treffer, Punkte)
    ergebnisse.sort((a, b) => b.wert - a.wert);

    const div = document.createElement('div');
    div.className = 'rangliste';
    div.innerHTML = `<h3>${d.nr} – ${d.titel} <small>(${d.einheit})</small></h3>`;

    const table = document.createElement('table');
    table.innerHTML = `
      <thead><tr><th>Platz</th><th>Schütze</th><th>Wert</th><th>Einheit</th></tr></thead>
    `;
    const tbody = document.createElement('tbody');
    ergebnisse.forEach((e, i) => {
      const tr = document.createElement('tr');
      if (i === 0) tr.className = 'podium-1';
      else if (i === 1) tr.className = 'podium-2';
      else if (i === 2) tr.className = 'podium-3';
      const platz = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : (i + 1);
      tr.innerHTML = `<td>${platz}</td><td>${e.schuetzeName}</td><td><b>${e.wert}</b></td><td>${d.einheit}</td>`;
      tbody.appendChild(tr);
    });
    table.appendChild(tbody);
    div.appendChild(table);
    container.appendChild(div);
  });

  if (container.innerHTML === '') {
    container.innerHTML = '<p class="hint">Noch keine Ergebnisse erfasst.</p>';
  }
}

// ===== SCHÜTZEN-VIEW =====
function setupSchuetzenView() {
  document.getElementById('schuetze-neu-btn').addEventListener('click', async () => {
    const name = prompt('Name des neuen Schützen:');
    if (name && name.trim()) {
      const id = await dbAdd('schuetzen', { name: name.trim(), angelegt: new Date().toISOString() });
      alleSchuetzen.push({ id, name: name.trim() });
      renderSchuetzenListe();
      renderSchuetzenDatalist();
    }
  });

  document.getElementById('csv-import-btn').addEventListener('click', async () => {
    const fileInput = document.getElementById('csv-import');
    const file = fileInput.files[0];
    if (!file) { alert('Bitte CSV-Datei auswählen.'); return; }
    const text = await file.text();
    const zeilen = text.split(/\r?\n/).map(z => z.trim()).filter(z => z);
    let neu = 0;
    for (const name of zeilen) {
      if (!alleSchuetzen.find(s => s.name.toLowerCase() === name.toLowerCase())) {
        await dbAdd('schuetzen', { name, angelegt: new Date().toISOString() });
        neu++;
      }
    }
    await ladeDaten();
    renderSchuetzenListe();
    renderSchuetzenDatalist();
    alert(`${neu} neue Schützen importiert.`);
    fileInput.value = '';
  });
}

function renderSchuetzenListe() {
  const ul = document.getElementById('schuetzen-liste-admin');
  ul.innerHTML = '';
  alleSchuetzen
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))
    .forEach(s => {
      const li = document.createElement('li');
      li.innerHTML = `<span>${s.name}</span>`;
      ul.appendChild(li);
    });
}

// ===== ADMIN =====
function setupAdminView() {
  document.getElementById('export-btn').addEventListener('click', () => {
    const data = {
      schuetzen: alleSchuetzen,
      ergebnisse: alleErgebnisse,
      exportDatum: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vm-export-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  document.getElementById('reset-btn').addEventListener('click', async () => {
    if (confirm('Wirklich ALLE Ergebnisse löschen? Schützen bleiben erhalten.')) {
      await dbClear('ergebnisse');
      await ladeDaten();
      renderLetzteEintraege();
      renderAuswertung();
      alert('Ergebnisse gelöscht.');
    }
  });
}