import { key } from './util.js';

export const MODI = ['standard','superfast','special','reverse'];
export const MODUS_NAME = { standard:'Standard', superfast:'F.L.I.N.K', special:'S.P.E.C.I.A.L', reverse:'S.M.A.R.T' };
export const ANSICHTEN = ['pc','touch','mobile'];
export const ANSICHT_TEXT = { pc:'PC', touch:'Touch', mobile:'Handy' };
export const MAX_STELLEN = { ringe:3, treffer:2 };
export const REV_PAGE = 6;

export const state = {
  katalog:{ disziplinen:[], bloecke:[], quellen:[] },
  daten:{ schuetzen:[], ergebnisse:[] },
  settings:{},
  ui:{ editId:null },
  eingabe:{ disziplin:null, reversePage:1, kandidaten:[], autoTimer:null }
};

export const autoAnsicht = () => window.innerWidth <= 700 ? 'mobile' : (matchMedia('(pointer: coarse)').matches ? 'touch' : 'pc');

export const defaults = () => ({
  aktiveBloecke: state.katalog.bloecke.map(b => b.id),
  favoriten:[], schnellwahl:[], wertungOverride:{},
  eingabemodus:'standard', autoSave:true, filterDisziplin:true, handbremse:false,
  symbolModus:'auto', theme:'dark', akzent:'standard',
  profile:{}, modus:autoAnsicht(), vereinsname:'Vereinsmeisterschaft'
});

export async function laden(){
  state.daten.schuetzen = await DB.getAll('schuetzen');
  state.daten.ergebnisse = await DB.getAll('ergebnisse');
}
export async function setzen(k, v){ state.settings[k] = v; await DB.setEinstellung(k, v); }

export const modus = () => MODI.includes(state.settings.eingabemodus) ? state.settings.eingabemodus : 'standard';
export const autoSaveAktiv = () => state.settings.autoSave !== false;
export const filterAktiv = () => state.settings.filterDisziplin !== false;
export const profileMap = () => state.settings.profile || {};
export const handbremseAn = () => state.settings.handbremse === true;
export const handbremseAktiv = () => handbremseAn() && modus() !== 'standard';
export const findD = id => state.katalog.disziplinen.find(d => d.id === id) || null;
export const aktiveDisziplinen = () => state.katalog.disziplinen.filter(d => (state.settings.aktiveBloecke || []).includes(d.blockId));
export const tasteFuer = id => (state.settings.schnellwahl || []).find(x => x.disziplinId === id)?.taste || '';
export const schnellwahlListe = () => (state.settings.favoriten || []).map(findD).filter(Boolean);
export const bekannterName = w => state.daten.schuetzen.find(s => s.nameKey === key(w)) || null;