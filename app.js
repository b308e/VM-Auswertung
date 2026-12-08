import { state, defaults, laden, setzen, modus, autoAnsicht } from './core/store.js';
import { $, toast } from './core/util.js';
import { on, emit } from './core/bus.js';
import { profileBerechnen } from './domain/profile.js';
import { applyMode, ansichtWeiterschalten, applySymbolModus, applyTheme, applyAkzent, injectHandbremseStyles, initSwipe } from './ui/view.js';
import { initRender, renderBase, renderDiszListe } from './ui/render.js';
import { initReverse, renderReverse } from './ui/reverse.js';
import { selectDisziplin, weiterNachDisziplin, fokusName, fokusErgebnis, fokusNummer, checkValid, naechsterDurchgang, resetForm, editErgebnis } from './ui/form.js';
import { initModals, openModal, awTab, renderAuswertung, renderErgebnisse, renderSchuetzen } from './ui/modals.js';
import { renderSettings, renderEingabemodus, renderDiagnose, renderBlocks, renderFavSettings, settingsTab } from './ui/settings.js';
import { csvImport } from './io/import-names.js';
import { profileImport } from './io/import-profiles.js';
import { jsonImport } from './io/backup.js';
import { speichern, deleteErgebnis, nummerEingabe, nummerWeiter, nameEingabe, nameWeiter, ergebnisEingabe, ergebnisWeiter, zurueckErfassen } from './workflow.js';

const VERSION = '1.4.0';
const modalOffen = () => !!document.querySelector('.modal:not(.hidden)');

function renderAll(){
  renderBase(); renderReverse(); checkValid();
  if (!$('modal-auswertung').classList.contains('hidden')){ renderAuswertung(); renderErgebnisse(); }
  if (!$('modal-schuetzen').classList.contains('hidden')) renderSchuetzen();
  if (!$('modal-einstellungen').classList.contains('hidden')) renderEingabemodus();
}

function alleAnwendungen(){
  applyMode(state.settings.modus || autoAnsicht());
  applySymbolModus();
  applyTheme(state.settings.theme || 'dark');
  applyAkzent(state.settings.akzent || 'standard');
}

function setupEvents(){
  /* Reiter per Delegation – überlebt jeden Neuaufbau */
  document.addEventListener('click', e => {
    const t = e.target.closest('#settings-tabs .tab');
    if (t){ settingsTab(t.dataset.tab); return; }
    const a = e.target.closest('.aw-tab');
    if (a){ awTab(a.id === 'aw-tab-rang' ? 'rang' : 'liste'); }
  });

  $('btn-ansicht').onclick = ansichtWeiterschalten;
  $('btn-erfassen').onclick = zurueckErfassen;
  $('btn-einstellungen').onclick = () => { openModal('modal-einstellungen'); renderSettings(); settingsTab('tab-eingabe'); };
  $('btn-auswertung').onclick = () => { openModal('modal-auswertung'); awTab('rang'); };
  $('btn-export').onclick = () => openModal('modal-export');
  $('btn-schuetzen').onclick = () => { openModal('modal-schuetzen'); renderSchuetzen(); };
  $('btn-warn-details').onclick = () => { openModal('modal-einstellungen'); renderSettings(); settingsTab('tab-diagnose'); };

  /* Zähler als Sprungziele */
  $('chip-btn-schuetzen').onclick = () => { openModal('modal-schuetzen'); renderSchuetzen(); };
  $('chip-btn-ergebnisse').onclick = () => { openModal('modal-auswertung'); awTab('liste'); };
  $('chip-btn-disziplinen').onclick = () => { openModal('modal-einstellungen'); renderSettings(); settingsTab('tab-bloecke'); };

  $('disz-filter').addEventListener('input', nummerEingabe);
  $('schuetze-input').addEventListener('input', nameEingabe);
  $('schuetze-input').addEventListener('change', nameEingabe);
  $('ergebnis-input').addEventListener('input', ergebnisEingabe);
  $('reverse-more').onclick = () => { state.eingabe.reversePage++; renderReverse(); };
  $('reverse-manual').onclick = () => fokusName();

  $('btn-schuetze-clear').onclick = () => { $('schuetze-input').value = ''; checkValid(); fokusName(); };
  $('btn-speichern').onclick = speichern;
  $('btn-reset').onclick = resetForm;
  $('btn-neuer-schuetze').onclick = () => {
    $('schuetze-input').value = ''; $('ergebnis-input').value = ''; $('info-input').value = '';
    const ib = $('info-block'); if (ib) ib.open = false;
    state.eingabe.reversePage = 1; checkValid(); renderReverse(); fokusName();
  };
  $('btn-letzter-loeschen').onclick = () => {
    const last = [...state.daten.ergebnisse].sort((a,b) => b.id - a.id)[0];
    if (last) deleteErgebnis(last.id); else toast('Keine Einträge vorhanden.');
  };

  $('fav-filter').addEventListener('input', renderFavSettings);
  $('verein-name').addEventListener('change', async e => {
    await setzen('vereinsname', e.target.value.trim() || 'Vereinsmeisterschaft'); renderBase();
  });
  $('btn-alle-bloecke-an').onclick = async () => { await setzen('aktiveBloecke', state.katalog.bloecke.map(b => b.id)); emit('refresh'); renderBlocks(); };
  $('btn-alle-bloecke-aus').onclick = async () => { await setzen('aktiveBloecke', []); emit('refresh'); renderBlocks(); };
  $('btn-profile-compute').onclick = profileBerechnen;
  $('btn-profile-import').onclick = profileImport;

  $('auswertung-scope').onchange = renderAuswertung;
  $('auswertung-select').onchange = renderAuswertung;
  $('erg-search').addEventListener('input', renderErgebnisse);
  $('erg-filter-disziplin').onchange = renderErgebnisse;
  $('schuetzen-search').addEventListener('input', renderSchuetzen);

  $('btn-schuetze-neu').onclick = async () => {
    const name = prompt('Name des neuen Schützen:');
    if (!name || !name.trim()) return;
    await DB.getOrCreateSchuetze(name); await laden(); emit('refresh'); renderSchuetzen();
  };
  $('btn-csv-import').onclick = csvImport;
  $('btn-import-json').onclick = () => $('import-json-file').click();
  $('import-json-file').onchange = async () => { await jsonImport(); alleAnwendungen(); };

  $('btn-musterdaten').onclick = async () => {
    const ersetzen = $('muster-ersetzen').checked;
    if (ersetzen && !confirm('Vorhandene Ergebnisse ersetzen?')) return;
    const r = await MUSTER.laden({ ersetzen, einstellungenModus:ersetzen ? 'ersetzen' : 'fehlend' });
    state.settings = { ...defaults(), ...(await DB.getEinstellungen()) };
    await laden(); alleAnwendungen(); emit('refresh'); renderSettings();
    alert(`Musterdaten geladen: ${r.ergebnisseNeu} Ergebnisse.`);
  };
  $('btn-reset-ergebnisse').onclick = async () => {
    if (!confirm('Alle Ergebnisse löschen?')) return;
    await DB.resetErgebnisse(); await laden(); emit('refresh');
  };
  $('btn-reset-alles').onclick = async () => {
    if (!confirm('Alles löschen? Schützen, Ergebnisse und Einstellungen.')) return;
    await DB.resetAlles(); state.settings = defaults(); await laden();
    alleAnwendungen(); emit('refresh'); renderSettings();
  };
  $('btn-diagnose-refresh').onclick = renderDiagnose;

  $('export-scope').onchange = () => $('export-disziplin').classList.toggle('hidden', $('export-scope').value !== 'disziplin');
  document.querySelectorAll('[data-format]').forEach(b => b.onclick = async () => {
    const r = await EXPORT.run(b.dataset.format, { scope:$('export-scope').value, disziplinId:$('export-disziplin').value });
    toast(r.meldung);
  });

  $('vm-version').textContent = 'v' + VERSION;
  $('vm-update').onclick = async () => {
    try {
      if ('serviceWorker' in navigator){
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map(r => r.unregister()));
      }
      if (window.caches){ const keys = await caches.keys(); await Promise.all(keys.map(k => caches.delete(k))); }
    } catch {}
    location.reload(true);
  };

  document.addEventListener('keydown', e => {
    const aktiv = document.activeElement, id = aktiv?.id || '';
    if (e.key === 'Escape'){
      const m = [...document.querySelectorAll('.modal:not(.hidden)')].pop();
      if (m) m.classList.add('hidden'); else resetForm();
      return;
    }
    const istEnter = e.key === 'Enter' || e.keyCode === 13;
    const istWeiter = istEnter || (e.key === 'Tab' && !e.shiftKey);
    if (istWeiter && !modalOffen()){
      if (id === 'disz-filter'){ e.preventDefault(); nummerWeiter(); return; }
      if (id === 'schuetze-input'){ e.preventDefault(); nameWeiter(); return; }
      if (id === 'ergebnis-input'){ e.preventDefault(); ergebnisWeiter(); return; }
      if (id === 'info-input'){ e.preventDefault(); ergebnisWeiter(); return; }
    }
    if (e.key === 'Tab' && e.shiftKey && !modalOffen()){
      if (id === 'schuetze-input'){ e.preventDefault(); fokusNummer(); return; }
      if (id === 'ergebnis-input'){ e.preventDefault(); fokusName(); return; }
      if (id === 'info-input'){ e.preventDefault(); fokusErgebnis(); return; }
    }
    if (e.key === 'ArrowDown' && id === 'disz-filter'){
      const erste = $('disz-liste').querySelector('.disz-row');
      if (erste){ e.preventDefault(); selectDisziplin(erste.dataset.id); $('disz-filter').value = ''; renderDiszListe(); weiterNachDisziplin(); }
      return;
    }
    if (e.ctrlKey || e.altKey || e.metaKey || modalOffen()) return;
    const inField = aktiv && ['INPUT','SELECT','TEXTAREA'].includes(aktiv.tagName);
    const t = /^F\d{1,2}$/.test(e.key) ? e.key : (!inField && e.key.length === 1 ? e.key.toUpperCase() : null);
    const sw = t && (state.settings.schnellwahl || []).find(x => x.taste === t);
    if (sw){ e.preventDefault(); selectDisziplin(sw.disziplinId); weiterNachDisziplin(); }
  });

  initSwipe(zurueckErfassen);
}

async function boot(){
  try {
    injectHandbremseStyles();
    $('boot-text').textContent = 'Datenbank öffnen…';
    await DB.init();

    $('boot-text').textContent = 'Disziplinen laden…';
    state.katalog.quellen = (typeof ladeOriginalDateien === 'function') ? await ladeOriginalDateien() : [];
    state.katalog.disziplinen = getAlleDisziplinen();
    state.katalog.bloecke = getBloecke(state.katalog.disziplinen);

    let saved = await DB.getEinstellungen();
    const leer = (await DB.count('schuetzen')) === 0 && (await DB.count('ergebnisse')) === 0;
    if (leer && Object.keys(saved).length === 0 && typeof MUSTER !== 'undefined'){
      await MUSTER.laden(); saved = await DB.getEinstellungen();
    }
    state.settings = { ...defaults(), ...saved };
    if (state.settings.eingabemodus === 'smart') state.settings.eingabemodus = 'special';
    if (typeof state.settings.handbremse !== 'boolean'){
      state.settings.handbremse = ['confirm_superfast','confirm_special','confirm_reverse'].some(k => state.settings[k] === true);
    }
    if (!['auto','symbole','text'].includes(state.settings.symbolModus)) state.settings.symbolModus = 'auto';
    if (!['dark','light'].includes(state.settings.theme)){
      let ls = null; try { ls = localStorage.getItem('vm-theme'); } catch {}
      state.settings.theme = ls === 'light' ? 'light' : 'dark';
    }
    if (!['standard','alternativ'].includes(state.settings.akzent)){
      let ls = null; try { ls = localStorage.getItem('vm-akzent'); } catch {}
      state.settings.akzent = ls === 'alternativ' ? 'alternativ' : 'standard';
    }
    if (!Array.isArray(state.settings.aktiveBloecke)) state.settings.aktiveBloecke = state.katalog.bloecke.map(b => b.id);

    await laden();
    alleAnwendungen();

    initRender({ onPick:id => { selectDisziplin(id); weiterNachDisziplin(); }, onEdit:editErgebnis, onDel:deleteErgebnis });
    initReverse({ onPick:speichern, fokusErgebnis });
    initModals({ onEdit:editErgebnis, onDel:deleteErgebnis });

    on('refresh', renderAll);
    on('schuetzen', () => { if (!$('modal-schuetzen').classList.contains('hidden')) renderSchuetzen(); });
    on('mode', () => { renderBase(); if (!modalOffen()) naechsterDurchgang(); });

    setupEvents();
    renderAll();
    $('boot').classList.add('hidden');
    naechsterDurchgang();
  } catch (e){
    console.error('[BOOT]', e);
    $('boot-text').textContent = 'Start fehlgeschlagen: ' + e.message;
  }
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();

window.APP = { state, selectDisziplin, speichern, resetForm, modus, applyMode, naechsterDurchgang, settingsTab };