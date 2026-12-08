import { state, defaults, laden, autoAnsicht } from '../core/store.js';
import { $ } from '../core/util.js';
import { emit } from '../core/bus.js';
import { applyMode } from '../ui/view.js';

export async function jsonImport(){
  const f = $('import-json-file').files[0]; if (!f) return;
  try {
    const data = EXPORT.parseBackup(await f.text());
    if (!confirm('Backup importieren? Aktuelle Daten werden ersetzt.')) return;
    await DB.importAll(data, { replace:true });
    state.settings = { ...defaults(), ...(await DB.getEinstellungen()) };
    await laden();
    applyMode(state.settings.modus || autoAnsicht());
    emit('refresh');
    alert('Backup importiert.');
  } catch (e){ alert('Import fehlgeschlagen: ' + e.message); }
  $('import-json-file').value = '';
}