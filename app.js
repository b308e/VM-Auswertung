// ===== STATE =====
let alleDisziplinen = [];
let alleSchuetzen = [];
let alleErgebnisse = [];
let bloecke = [];
let einstellungen = {
  aktiveBloecke: [],
  favoriten: [],
  schnellwahl: [],  // { taste, disziplinId }
  modus: 'pc'       // 'pc' | 'touch'
};
let aktuelleDisziplin = null;

// ===== INIT =====
document.addEventListener('DOMContentLoaded', async () => {
  alleDisziplinen = getAlleDisziplinen();
  bloecke = getBloecke(alleDisziplinen);
  
  await ladeEinstellungen();
  await ladeDaten();
  
  applyModus(einstellungen.modus);
  renderBlockListe();
  renderFavoriten();
  renderDiszListe();
  renderSchuetzenDatalist();
  renderLetzteListe();
  renderTastenBelegung();
  setupEventListeners();
  setupKeyboard();
  
  // Erste Disziplin als Default (falls Favoriten existieren)
  if (einstellungen.favoriten.length > 0) {
    waehleDisziplin(einstellungen.favoriten[0]);
  }
});

// ===== EINSTELLUNGEN LADEN/SPEICHERN =====
async function ladeEinstellungen() {
  const stored = localStorage.getItem('vm-einstellungen');
  if (stored) {
    einstellungen = { ...einstellungen, ...JSON.parse(stored) };
  } else {
    // Default: alle Blöcke aktiv
    einstellungen.aktiveBloecke = bloecke.map(b => b.praefix);
  }
}
function speichereEinstellungen() {
  localStorage.setItem('vm-einstellungen', JSON.stringify(einstellungen));
}

// ===== DATEN LADEN =====
async function ladeDaten() {
  alleSchuetzen = await dbGetAll('schuetzen');
  alleErgebnisse = await dbGetAll('ergebnisse');
}

// ===== MODUS (PC/TOUCH) =====
function applyModus(modus) {
  einstellungen.modus = modus;
  document.body.classList.remove('pc-mode', 'touch-mode');
  document.body.classList.add(modus + '-mode');
  document.getElementById('modus-label').textContent = modus.toUpperCase();
  document.getElementById('btn-pc').classList.toggle('active', modus === 'pc');
  document.getElementById('btn-touch').classList.toggle('active', modus === 'touch');
  speichereEinstellungen();
}

// ===== EVENT LISTENERS =====
function setupEventListeners() {
  // Modus-Umschalter
  document.getElementById('btn-pc').onclick = () => applyModus('pc');
  document.getElementById('btn-touch').onclick = () => applyModus('touch');
  
  // Modals
  document.getElementById('btn-einstellungen').onclick = () => toggleModal('modal-einstellungen', true);
  document.getElementById('btn-auswertung').onclick = () => { renderAuswertung(); toggleModal('modal-auswertung', true); };
  document.getElementById('btn-export').onclick = () => toggleModal('modal-export', true);
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = (e) => toggleModal(e.target.closest('.modal').id, false));
  
  // Pflichtfeld-Validierung
  document.getElementById('schuetze-input').addEventListener('input', checkValid);
  document.getElementById('ergebnis-input').addEventListener('input', checkValid);
  document.getElementById('btn-schuetze-clear').onclick = () => {
    document.getElementById('schuetze-input').value = '';
    checkValid();
  };
  
  // Speichern
  document.getElementById('btn-speichern').onclick = speichern;
  
  // Reset
  document.getElementById('btn-reset').onclick = resetForm;
  
  // Letzter löschen
  document.getElementById('btn-letzter-loeschen').onclick = async () => {
    if (alleErgebnisse.length === 0) return;
    if (!confirm('Letzten Eintrag wirklich löschen?')) return;
    const letzter = alleErgebnisse[alleErgebnisse.length - 1];
    await dbDelete('ergebnisse', letzter.id);
    await ladeDaten();
    renderLetzteListe();
  };
  
  // Musterdaten
  document.getElementById('btn-musterdaten').onclick = async () => {
    if (!confirm('Musterdaten laden? (20 Schützen + Beispiel-Ergebnisse)')) return;
    await ladeMusterdaten();
    await ladeDaten();
    renderLetzteListe();
    renderSchuetzenDatalist();
    alert('Musterdaten geladen!');
  };
  
  // Disziplin-Filter
  document.getElementById('disz-filter').addEventListener('input', renderDiszListe);
  document.getElementById('fav-filter').addEventListener('input', renderFavDiszListe);
  
  // Export-Buttons
  document.querySelectorAll('[data-format]').forEach(btn => {
    btn.onclick = () => exportiere(btn.dataset.format);
  });
  
  // Auswertung-Select
  document.getElementById('auswertung-select').addEventListener('change', renderAuswertung);
}

// ===== PFLICHTFELD-VALIDIERUNG =====
function checkValid() {
  const name = document.getElementById('schuetze-input').value.trim();
  const wert = document.getElementById('ergebnis-input').value;
  const diszId = document.getElementById('disziplin-id').value;
  
  const valid = name && wert !== '' && diszId;
  document.getElementById('btn-speichern').disabled = !valid;
  
  const badge = document.getElementById('disziplin-anzeige');
  badge.classList.toggle('incomplete', !diszId);
  
  return valid;
}

// ===== DISZIPLIN WÄHLEN =====
function waehleDisziplin(id) {
  const d = alleDisziplinen.find(x => x.id === id);
  if (!d) return;
  aktuelleDisziplin = d;
  document.getElementById('disziplin-id').value = id;
  document.getElementById('disziplin-text').textContent = `${d.nr} – ${d.titel} [${d.einheit}]`;
  document.getElementById('einheit-select').value = d.einheit;
  
  // Visual feedback in Listen
  document.querySelectorAll('.disz-item, .schnellwahl-btn').forEach(el => {
    el.classList.toggle('active', el.dataset.id === id);
  });
  
  checkValid();
  document.getElementById('ergebnis-input').focus();
}

// ===== RENDER FUNKTIONEN =====
function renderFavoriten() {
  const container = document.getElementById('favoriten-liste');
  if (einstellungen.favoriten.length === 0) {
    container.innerHTML = '<p class="hint">Noch keine Favoriten. In ⚙️ Einstellungen hinzufügen.</p>';
    return;
  }
  container.innerHTML = '';
  einstellungen.favoriten.forEach((id, idx) => {
    const d = alleDisziplinen.find(x => x.id === id);
    if (!d) return;
    const taste = einstellungen.schnellwahl.find(s => s.disziplinId === id)?.taste;
    const btn = document.createElement('button');
    btn.className = 'schnellwahl-btn';
    btn.dataset.id = id;
    btn.innerHTML = `${taste ? `<kbd>${taste}</kbd>` : ''}${d.nr} ${d.titel.substring(0, 20)}`;
    btn.onclick = () => waehleDisziplin(id);
    container.appendChild(btn);
  });
}

function renderDiszListe() {
  const container = document.getElementById('disz-liste');
  const filter = document.getElementById('disz-filter').value.toLowerCase();
  container.innerHTML = '';
  
  const gefiltert = alleDisziplinen.filter(d => {
    if (!einstellungen.aktiveBloecke.includes(getBlockPraefix(d.nr))) return false;
    if (filter && !(`${d.nr} ${d.titel} ${d.waffe}`.toLowerCase().includes(filter))) return false;
    return true;
  });
  
  gefiltert.slice(0, 100).forEach(d => {
    const div = document.createElement('div');
    div.className = 'disz-item';
    div.dataset.id = d.id;
    div.textContent = `${d.nr} – ${d.titel} [${d.einheit}]`;
    div.onclick = () => waehleDisziplin(d.id);
    container.appendChild(div);
  });
  
  if (gefiltert.length > 100) {
    const more = document.createElement('div');
    more.className = 'hint';
    more.style.padding = '0.5rem';
    more.textContent = `... und ${gefiltert.length - 100} weitere. Filter eingrenzen.`;
    container.appendChild(more);
  }
}

function renderSchuetzenDatalist() {
  const dl = document.getElementById('schuetzen-datalist');
  dl.innerHTML = '';
  alleSchuetzen
    .slice().sort((a, b) => a.name.localeCompare(b.name, 'de'))
    .forEach(s => {
      const opt = document.createElement('option');
      opt.value = s.name;
      dl.appendChild(opt);
    });
}

function renderLetzteListe() {
  const ul = document.getElementById('letzte-liste');
  ul.innerHTML = '';
  const letzte = alleErgebnisse.slice(-10).reverse();
  if (letzte.length === 0) {
    ul.innerHTML = '<li class="hint">Noch keine Einträge</li>';
    return;
  }
  letzte.forEach(e => {
    const d = alleDisziplinen.find(x => x.id === e.disziplinId);
    const li = document.createElement('li');
    li.innerHTML = `<span>${e.schuetzeName}</span><span><b>${e.wert}</b> ${d?.nr || ''}</span>`;
    ul.appendChild(li);
  });
}

function renderBlockListe() {
  const container = document.getElementById('block-liste');
  container.innerHTML = '';
  bloecke.forEach(b => {
    const div = document.createElement('div');
    div.className = 'block-item';
    const checked = einstellungen.aktiveBloecke.includes(b.praefix) ? 'checked' : '';
    div.innerHTML = `
      <input type="checkbox" data-block="${b.praefix}" ${checked}>
      <label><b>${b.praefix}</b> ${b.titel} (${b.count})</label>
    `;
    div.querySelector('input').onchange = (e) => {
      if (e.target.checked) {
        if (!einstellungen.aktiveBloecke.includes(b.praefix)) {
          einstellungen.aktiveBloecke.push(b.praefix);
        }
      } else {
        einstellungen.aktiveBloecke = einstellungen.aktiveBloecke.filter(x => x !== b.praefix);
      }
      speichereEinstellungen();
      renderDiszListe();
    };
    container.appendChild(div);
  });
}

function renderFavDiszListe() {
  const container = document.getElementById('fav-disz-liste');
  const filter = document.getElementById('fav-filter').value.toLowerCase();
  container.innerHTML = '';
  
  alleDisziplinen
    .filter(d => !filter || `${d.nr} ${d.titel}`.toLowerCase().includes(filter))
    .slice(0, 200)
    .forEach(d => {
      const isFav = einstellungen.favoriten.includes(d.id);
      const div = document.createElement('div');
      div.className = 'block-item';
      div.innerHTML = `
        <input type="checkbox" data-id="${d.id}" ${isFav ? 'checked' : ''}>
        <label>${d.nr} – ${d.titel}</label>
      `;
      div.querySelector('input').onchange = (e) => {
        if (e.target.checked) {
          if (!einstellungen.favoriten.includes(d.id)) einstellungen.favoriten.push(d.id);
        } else {
          einstellungen.favoriten = einstellungen.favoriten.filter(x => x !== d.id);
          // Auch Schnellwahl entfernen
          einstellungen.schnellwahl = einstellungen.schnellwahl.filter(s => s.disziplinId !== d.id);
        }
        speichereEinstellungen();
        renderFavoriten();
        renderTastenBelegung();
      };
      container.appendChild(div);
    });
}

function renderTastenBelegung() {
  const container = document.getElementById('tasten-belegung');
  container.innerHTML = '';
  
  // Verfügbare Tasten: F1-F12, 1-9, A-Z
  const tasten = ['F1','F2','F3','F4','F5','F6','F7','F8','F9','F10','F11','F12'];
  for (let i = 1; i <= 9; i++) tasten.push(String(i));
  'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach(c => tasten.push(c));
  
  tasten.forEach(t => {
    const belegt = einstellungen.schnellwahl.find(s => s.taste === t);
    const d = belegt ? alleDisziplinen.find(x => x.id === belegt.disziplinId) : null;
    const div = document.createElement('div');
    div.className = 'block-item';
    div.innerHTML = `
      <kbd style="min-width:40px;text-align:center">${t}</kbd>
      <select data-taste="${t}" style="flex:1">
        <option value="">— frei —</option>
        ${einstellungen.favoriten.map(fid => {
          const fd = alleDisziplinen.find(x => x.id === fid);
          return fd ? `<option value="${fid}" ${belegt?.disziplinId === fid ? 'selected' : ''}>${fd.nr} ${fd.titel.substring(0, 30)}</option>` : '';
        }).join('')}
      </select>
    `;
    div.querySelector('select').onchange = (e) => {
      einstellungen.schnellwahl = einstellungen.schnellwahl.filter(s => s.taste !== t);
      if (e.target.value) {
        einstellungen.schnellwahl.push({ taste: t, disziplinId: e.target.value });
      }
      speichereEinstellungen();
      renderFavoriten();
    };
    container.appendChild(div);
  });
}

// ===== TASTATUR-SHORTCUTS =====
function setupKeyboard() {
  document.addEventListener('keydown', (e) => {
    // Nicht triggern wenn in Input-Feld
    const tag = document.activeElement.tagName;
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(tag)) {
      // Ausnahme: Enter im Ergebnis-Feld → Speichern
      if (e.key === 'Enter' && tag === 'INPUT' && document.activeElement.id === 'ergebnis-input') {
        e.preventDefault();
        if (!document.getElementById('btn-speichern').disabled) speichern();
      }
      return;
    }
    
    let taste = e.key;
    if (e.key.startsWith('F') && e.key.length <= 3) taste = e.key;
    else if (e.key.length === 1) taste = e.key.toUpperCase();
    else return;
    
    const sw = einstellungen.schnellwahl.find(s => s.taste === taste);
    if (sw) {
      e.preventDefault();
      waehleDisziplin(sw.disziplinId);
    }
  });
}

// ===== SPEICHERN =====
async function speichern() {
  if (!checkValid()) return;
  
  const name = document.getElementById('schuetze-input').value.trim();
  const wert = parseFloat(document.getElementById('ergebnis-input').value);
  const info = document.getElementById('info-input').value.trim();
  const diszId = aktuelleDisziplin.id;
  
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
  renderLetzteListe();
  
  // Nur Ergebnis-Feld leeren, Name und Disziplin behalten
  document.getElementById('ergebnis-input').value = '';
  document.getElementById('info-input').value = '';
  document.getElementById('btn-speichern').disabled = true;
  document.getElementById('ergebnis-input').focus();
  
  // Kurzes Feedback
  flash(document.getElementById('btn-speichern'), '#0f9d58');
}

function resetForm() {
  document.getElementById('schuetze-input').value = '';
  document.getElementById('ergebnis-input').value = '';
  document.getElementById('info-input').value = '';
  document.getElementById('disziplin-id').value = '';
  document.getElementById('disziplin-text').textContent = '– bitte wählen –';
  aktuelleDisziplin = null;
  document.querySelectorAll('.disz-item, .schnellwahl-btn').forEach(el => el.classList.remove('active'));
  checkValid();
}

// ===== MODAL =====
function toggleModal(id, show) {
  document.getElementById(id).classList.toggle('hidden', !show);
}

function flash(el, color) {
  const orig = el.style.background;
  el.style.background = color;
  setTimeout(() => el.style.background = orig, 300);
}