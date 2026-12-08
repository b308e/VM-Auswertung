import { state, setzen, modus, MODUS_NAME, profileMap, autoSaveAktiv, handbremseAn, findD } from '../core/store.js';
import { $, esc, toast } from '../core/util.js';
import { applySymbolModus, applyTheme, applyAkzent } from './view.js';
import { filterStreng } from '../domain/profile.js';
import { emit } from '../core/bus.js';

export function settingsTab(id){
  document.querySelectorAll('#settings-tabs .tab').forEach(t => t.classList.toggle('active', t.dataset.tab === id));
  document.querySelectorAll('#modal-einstellungen .tab-panel').forEach(p => p.classList.toggle('active', p.id === id));
  if (id === 'tab-diagnose') renderDiagnose();
  if (id === 'tab-darstellung') renderDarstellung();
}

export function renderDarstellung(){
  const th = $('theme-modus');
  if (th){
    const aktuell = state.settings.theme === 'light' ? 'light' : 'dark';
    const optionen = [
      { id:'dark', name:'Dunkel', text:'Schwarze Flächen, helle Schrift. Für Halle und Abend.' },
      { id:'light', name:'Hell', text:'Helle Flächen, dunkle Schrift. Für Sonne am Stand.' }
    ];
    th.innerHTML = optionen.map(o => `<label class="check-row"><input type="radio" name="theme-modus" value="${o.id}" ${aktuell === o.id ? 'checked' : ''}><span><b>${esc(o.name)}</b><br><small>${esc(o.text)}</small></span></label>`).join('');
    th.querySelectorAll('input[name="theme-modus"]').forEach(r => r.onchange = async ev => {
      if (!ev.target.checked) return;
      await setzen('theme', ev.target.value); applyTheme(ev.target.value);
      toast('Erscheinungsbild: ' + optionen.find(o => o.id === ev.target.value).name);
    });
  }
  const ak = $('akzent-modus');
  if (ak){
    const aktuell = state.settings.akzent === 'alternativ' ? 'alternativ' : 'standard';
    const optionen = [
      { id:'standard', name:'Standard', text:'Die voreingestellte Akzentfarbe.' },
      { id:'alternativ', name:'Alternative Akzentfarbe', text:'Zweite Farbwelt für Linien, Symbole und Hervorhebungen.' }
    ];
    ak.innerHTML = optionen.map(o => `<label class="check-row akzent-zeile ${o.id}"><input type="radio" name="akzent-modus" value="${o.id}" ${aktuell === o.id ? 'checked' : ''}><span class="akzent-probe" aria-hidden="true"></span><span><b>${esc(o.name)}</b><br><small>${esc(o.text)}</small></span></label>`).join('');
    ak.querySelectorAll('input[name="akzent-modus"]').forEach(r => r.onchange = async ev => {
      if (!ev.target.checked) return;
      await setzen('akzent', ev.target.value); applyAkzent(ev.target.value);
      toast('Akzent: ' + optionen.find(o => o.id === ev.target.value).name);
    });
  }
  renderSymbolModus();
}

export function renderSymbolModus(){
  const box = $('symbol-modus'); if (!box) return;
  const aktuell = state.settings.symbolModus || 'auto';
  const texte = [
    { id:'auto', name:'Wie gewählt', text:'Symbole nur in der Handy-Ansicht, Text auf PC und Touch. Grundstellung.' },
    { id:'symbole', name:'Symbole überall', text:'Symbole in allen Ansichten, auch auf PC und Touch.' },
    { id:'text', name:'Text überall', text:'Wörter statt Symbole in allen Ansichten.' }
  ];
  box.innerHTML = texte.map(t => `<label class="check-row"><input type="radio" name="symbol-modus" value="${t.id}" ${aktuell === t.id ? 'checked' : ''}><span><b>${esc(t.name)}</b><br><small>${esc(t.text)}</small></span></label>`).join('');
  box.querySelectorAll('input[name="symbol-modus"]').forEach(r => r.onchange = async ev => {
    if (!ev.target.checked) return;
    await setzen('symbolModus', ev.target.value); applySymbolModus();
    toast('Darstellung: ' + texte.find(t => t.id === ev.target.value).name);
  });
}

export function renderEingabemodus(){
  const box = $('eingabemodus-liste'); if (!box) return;
  const aktuell = modus();
  const hatDaten = state.daten.ergebnisse.length > 0 || Object.keys(profileMap()).length > 0;
  const texte = [
    { id:'standard', name:'Standard', text:'Nummer tippen, dann Name, dann Ergebnis. Nach dem Speichern wird alles geleert.' },
    { id:'superfast', name:'F.L.I.N.K', text:'Fokus · Loop · Impuls · Nummer · Klick. Die Disziplin bleibt markiert stehen; Enter/Tab bestätigt, eine Ziffer überschreibt.' },
    { id:'special', name:'S.P.E.C.I.A.L', text:'Schnellwahl · Präfix · Enter · Check · Intelligent · Auto · Loop. Position 1 vorausgewählt; Präfix gegen die Reihenfolge.' },
    { id:'reverse', name:'S.M.A.R.T', text:'Schnitt · Match · Abgleich · Ranking · Trefferliste. Disziplin + Ergebnis, Namen nach Wahrscheinlichkeit. Benötigt Profile oder Historie.', disabled:!hatDaten }
  ];
  const radios = texte.map(t => `<label class="check-row${t.disabled ? ' disabled' : ''}"><input type="radio" name="eingabemodus" value="${t.id}" ${aktuell === t.id ? 'checked' : ''} ${t.disabled ? 'disabled' : ''}><span><b>${esc(t.name)}</b>${t.disabled ? ' <small>(keine Daten)</small>' : ''}<br><small>${esc(t.text)}</small></span></label>`).join('');
  const ohne = aktuell === 'standard', an = handbremseAn();
  const zustand = ohne ? 'Standard bestätigt bereits jeden Schritt – der Schalter hat hier keine Wirkung.'
    : (an ? 'Aktiv – nichts wird automatisch übernommen, jeder Schritt braucht Tab oder Enter.' : 'Aus – die App springt automatisch weiter, sobald etwas eindeutig ist.');
  box.innerHTML = radios + `<div class="hb-panel"><label class="hb-row${ohne ? ' disabled' : ''}"><span class="hb-text"><b>Handbremse</b><small>Für alle, die lieber selbst bestätigen: Die Vorauswahl bleibt voll aktiv, es wird nur nichts von allein übernommen.</small></span><input type="checkbox" id="handbremse" class="hb-input" ${an ? 'checked' : ''} ${ohne ? 'disabled' : ''}><span class="hb-track"><span class="hb-knob"></span></span></label><p class="hb-state${an && !ohne ? ' an' : ''}">${esc(zustand)}</p></div>`;

  box.querySelectorAll('input[name="eingabemodus"]').forEach(r => r.onchange = async ev => {
    if (!ev.target.checked) return;
    await setzen('eingabemodus', ev.target.value);
    toast('Eingabemodus: ' + MODUS_NAME[ev.target.value]);
    emit('mode'); emit('refresh'); renderEingabemodus();
  });
  const hb = box.querySelector('#handbremse');
  if (hb) hb.onchange = async ev => {
    await setzen('handbremse', ev.target.checked);
    toast(ev.target.checked ? 'Handbremse aktiv' : 'Handbremse gelöst');
    renderEingabemodus(); emit('refresh');
  };

  const as = $('auto-save');
  if (as){ as.checked = autoSaveAktiv(); as.onchange = async ev => { await setzen('autoSave', ev.target.checked); toast(ev.target.checked ? 'Auto-Speichern an' : 'Auto-Speichern aus'); }; }

  const fd = $('filter-disziplin');
  if (fd){
    fd.checked = filterStreng();
    const lab = fd.closest('.check-row')?.querySelector('span');
    if (lab) lab.innerHTML = '<b>Nur passende Schützen zeigen</b><br><small>Aus (empfohlen): alle Namen bleiben sichtbar, wer die Disziplin nachweislich schießt, steht mit ★ oben. An: Namen ohne Profil für diese Disziplin werden ausgeblendet – das kann die Liste leeren.</small>';
    fd.onchange = async ev => {
      await setzen('filterDisziplin', ev.target.checked ? 'streng' : false);
      emit('refresh');
      toast(ev.target.checked ? 'Strenger Filter: nur passende Schützen' : 'Alle Namen sichtbar, passende zuerst');
    };
  }
  const pc = $('profile-count'); if (pc) pc.textContent = `Aktuell ${Object.keys(profileMap()).length} Profile hinterlegt.`;
}

export function renderBlocks(){
  const box = $('block-liste'); const aktiv = new Set(state.settings.aktiveBloecke || []); box.innerHTML = '';
  for (const [teil, blocks] of getBloeckeNachVerband(state.katalog.disziplinen)){
    const h = document.createElement('h3'); h.textContent = teil; box.appendChild(h);
    const grid = document.createElement('div'); grid.className = 'block-grid';
    for (const b of blocks){
      const lab = document.createElement('label'); lab.className = 'check-row';
      lab.innerHTML = `<input type="checkbox" ${aktiv.has(b.id) ? 'checked' : ''}><span>${esc(b.label)} (${b.count})</span>`;
      lab.querySelector('input').onchange = async ev => {
        const set = new Set(state.settings.aktiveBloecke || []);
        ev.target.checked ? set.add(b.id) : set.delete(b.id);
        await setzen('aktiveBloecke', [...set]);
        emit('refresh'); renderBlocks();
      };
      grid.appendChild(lab);
    }
    box.appendChild(grid);
  }
}

export function renderFavSettings(){
  const filter = $('fav-filter').value.trim().toLowerCase();
  const fav = new Set(state.settings.favoriten || []);
  const box = $('fav-disz-liste'); box.innerHTML = '';
  for (const d of state.katalog.disziplinen.filter(d => !filter || d.suchtext.includes(filter)).slice(0, 250)){
    const lab = document.createElement('label'); lab.className = 'check-row';
    lab.innerHTML = `<input type="checkbox" ${fav.has(d.id) ? 'checked' : ''}><span><b>${esc(d.nr)}</b> ${esc(d.titel)}${d.waffe ? ' · ' + esc(d.waffe) : ''}</span>`;
    lab.querySelector('input').onchange = async ev => {
      let a = [...(state.settings.favoriten || [])];
      if (ev.target.checked){ if (!a.includes(d.id)) a.push(d.id); }
      else { a = a.filter(x => x !== d.id); await setzen('schnellwahl', (state.settings.schnellwahl || []).filter(s => s.disziplinId !== d.id)); }
      await setzen('favoriten', a);
      emit('refresh'); renderFavSettings(); renderKeys();
    };
    box.appendChild(lab);
  }
}

export function renderKeys(){
  const box = $('tasten-belegung');
  const fav = (state.settings.favoriten || []).map(findD).filter(Boolean);
  if (!fav.length){ box.innerHTML = '<p class="hint">Erst Favoriten auswählen.</p>'; return; }
  const keys = ['F1','F2','F3','F4','F5','F6','F7','F8','F9','F10','F11','F12', ...'123456789'.split(''), ...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')];
  box.innerHTML = '';
  for (const k of keys){
    const cur = (state.settings.schnellwahl || []).find(x => x.taste === k);
    const row = document.createElement('label'); row.className = 'key-row';
    row.innerHTML = `<kbd>${k}</kbd><select><option value="">frei</option>${fav.map(d => `<option value="${esc(d.id)}" ${cur?.disziplinId === d.id ? 'selected' : ''}>${esc(d.nr)} ${esc(d.titel)}</option>`).join('')}</select>`;
    row.querySelector('select').onchange = async ev => {
      let a = (state.settings.schnellwahl || []).filter(x => x.taste !== k);
      if (ev.target.value) a.push({ taste:k, disziplinId:ev.target.value });
      await setzen('schnellwahl', a); emit('refresh');
    };
    box.appendChild(row);
  }
}

export function renderWertungSettings(){
  const box = $('wertung-liste');
  const ids = new Set([...state.daten.ergebnisse.map(e => e.disziplinId), ...(state.settings.favoriten || [])]);
  const list = state.katalog.disziplinen.filter(d => ids.has(d.id));
  box.innerHTML = list.map(d => {
    const ov = (state.settings.wertungOverride || {})[d.id] || '';
    return `<label class="key-row"><span><b>${esc(d.nr)}</b> ${esc(d.titel)}</span><select data-id="${esc(d.id)}"><option value="">Standard (${d.richtung === 'runter' ? 'niedrigste Zeit' : 'höchste Zahl'})</option><option value="hoch" ${ov === 'hoch' ? 'selected' : ''}>höchste Zahl gewinnt</option><option value="runter" ${ov === 'runter' ? 'selected' : ''}>niedrigste Zahl gewinnt</option></select></label>`;
  }).join('') || '<p class="hint">Noch keine relevanten Disziplinen.</p>';
  box.querySelectorAll('select').forEach(sel => sel.onchange = async () => {
    const o = { ...(state.settings.wertungOverride || {}) };
    if (sel.value) o[sel.dataset.id] = sel.value; else delete o[sel.dataset.id];
    await setzen('wertungOverride', o);
    if (!$('modal-auswertung').classList.contains('hidden')) import('./modals.js').then(m => m.renderAuswertung());
  });
}

export async function renderDiagnose(){
  const db = await DB.diagnose(); const sb = SB.diagnose();
  $('diagnose-box').textContent =
    'ANSICHT: ' + (state.settings.modus || 'pc') + ' · MODUS: ' + modus() +
    ' · THEME: ' + (state.settings.theme || 'dark') + ' · AKZENT: ' + (state.settings.akzent || 'standard') +
    ' · SYMBOLE: ' + (state.settings.symbolModus || 'auto') +
    ' · HANDBREMSE: ' + (handbremseAn() ? 'an' : 'aus') +
    ' · AUTO: ' + (autoSaveAktiv() ? 'an' : 'aus') +
    ' · NAMENFILTER: ' + (filterStreng() ? 'streng' : 'alle sichtbar') +
    ' · PROFILE: ' + Object.keys(profileMap()).length +
    '\n\nQUELLEN:\n' + state.katalog.quellen.map(q => `${q.ok ? 'OK' : 'FEHLT'} ${q.file}${q.fehler ? ' – ' + q.fehler : ''}`).join('\n') +
    '\n\nTEILE:\n' + sb.jeTeil.map(t => `${t.key}: ${t.count}`).join('\n') +
    `\nGesamt: ${sb.anzahlDisziplinen}\nFehlend: ${sb.fehlend.join(', ') || 'keine'}` +
    `\n\nDATENBANK: Version ${db.version}\nSchützen: ${db.counts.schuetzen}\nErgebnisse: ${db.counts.ergebnisse}\nEinstellungen: ${db.counts.einstellungen}`;
}

export function renderSettings(){
  $('verein-name').value = state.settings.vereinsname || 'Vereinsmeisterschaft';
  renderEingabemodus(); renderDarstellung(); renderBlocks(); renderFavSettings(); renderKeys(); renderWertungSettings(); renderDiagnose();
}