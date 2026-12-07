import { state, setzen, profileMap, filterAktiv } from '../core/store.js';
import { toast } from '../core/util.js';
import { emit } from '../core/bus.js';

const SIGMA_MIN = 3, SIGMA_FALLBACK = 8;

export function profilFuer(schuetzeId, disziplinId){
  const g = profileMap()[schuetzeId + '|' + disziplinId];
  if (g) return g;
  const w = state.daten.ergebnisse.filter(e => e.schuetzeId === schuetzeId && e.disziplinId === disziplinId).map(e => Number(e.wert)).filter(Number.isFinite);
  if (!w.length) return null;
  const m = w.reduce((a,b) => a+b, 0) / w.length;
  const v = w.length > 1 ? w.reduce((a,b) => a + (b-m)**2, 0) / (w.length-1) : SIGMA_FALLBACK**2;
  return { mittel:m, sigma:Math.max(SIGMA_MIN, Math.sqrt(v)), n:w.length };
}
export function gestarteteIds(disziplinId){
  return new Set(state.daten.ergebnisse.filter(e => e.disziplinId === disziplinId).map(e => e.schuetzeId));
}
export function hatDisziplinDaten(disziplinId){
  if (!disziplinId) return false;
  if (Object.keys(profileMap()).some(k => k.endsWith('|' + disziplinId))) return true;
  return state.daten.ergebnisse.some(e => e.disziplinId === disziplinId);
}
export function eligible(disziplinId, eigenerId = null){
  const weg = gestarteteIds(disziplinId);
  let liste = state.daten.schuetzen.filter(s => !weg.has(s.id) || s.id === eigenerId);
  if (filterAktiv() && hatDisziplinDaten(disziplinId)) liste = liste.filter(s => profilFuer(s.id, disziplinId));
  return liste;
}
export function kandidaten(disziplinId, wert, eigenerId = null){
  const pool = eligible(disziplinId, eigenerId).map(s => ({ s, p:profilFuer(s.id, disziplinId) })).filter(x => x.p);
  const z = pool.map(x => {
    const sigma = Math.max(SIGMA_MIN, Number(x.p.sigma) || SIGMA_FALLBACK);
    const zz = (wert - x.p.mittel) / sigma;
    return { id:x.s.id, name:x.s.name, like:Math.exp(-.5*zz*zz), dev:wert - x.p.mittel };
  });
  const sum = z.reduce((a,b) => a+b.like, 0) || 1;
  z.forEach(x => x.pct = Math.max(1, Math.round(100 * x.like / sum)));
  return z.sort((a,b) => b.like - a.like || a.name.localeCompare(b.name, 'de'));
}
export async function profileBerechnen(){
  const map = {}, gruppen = new Map();
  for (const e of state.daten.ergebnisse){
    const k = e.schuetzeId + '|' + e.disziplinId;
    if (!gruppen.has(k)) gruppen.set(k, []);
    gruppen.get(k).push(e);
  }
  for (const [k, arr] of gruppen){
    const w = arr.map(e => Number(e.wert)).filter(Number.isFinite);
    if (!w.length) continue;
    const m = w.reduce((a,b) => a+b, 0) / w.length;
    const v = w.length > 1 ? w.reduce((a,b) => a + (b-m)**2, 0) / (w.length-1) : 64;
    const jahre = arr.map(e => new Date(e.datum).getFullYear()).filter(Number.isFinite);
    map[k] = { name:arr[0].schuetzeName, mittel:Math.round(m*10)/10, sigma:Math.max(3, Math.round(Math.sqrt(v)*10)/10), n:w.length, letzte:jahre.length ? Math.max(...jahre) : null };
  }
  await setzen('profile', map);
  toast(Object.keys(map).length + ' Profile berechnet.');
  emit('refresh');
}