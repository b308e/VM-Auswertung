import { state, ANSICHTEN, ANSICHT_TEXT } from '../core/store.js';
import { $, toast } from '../core/util.js';

export function applyMode(mode){
  const m = ANSICHTEN.includes(mode) ? mode : 'pc';
  document.body.classList.remove('pc-mode','touch-mode','mobile-mode');
  document.body.classList.add(m + '-mode');
  const b = $('btn-ansicht');
  if (b){
    b.textContent = ANSICHT_TEXT[m];
    const n = ANSICHTEN[(ANSICHTEN.indexOf(m) + 1) % ANSICHTEN.length];
    b.title = 'Ansicht: ' + ANSICHT_TEXT[m] + ' – klicken für ' + ANSICHT_TEXT[n];
  }
  state.settings.modus = m; DB.setEinstellung('modus', m);
}
export function ansichtWeiterschalten(){
  const j = state.settings.modus || 'pc';
  const n = ANSICHTEN[(ANSICHTEN.indexOf(j) + 1) % ANSICHTEN.length];
  applyMode(n); toast('Ansicht: ' + ANSICHT_TEXT[n]);
}
export function applySymbolModus(){
  const m = state.settings.symbolModus || 'auto';
  document.body.classList.remove('sym-auto','sym-alle','sym-text');
  document.body.classList.add(m === 'symbole' ? 'sym-alle' : m === 'text' ? 'sym-text' : 'sym-auto');
}
export function applyTheme(theme){
  const t = theme === 'light' ? 'light' : 'dark';
  document.body.classList.remove('theme-dark','theme-light');
  document.body.classList.add('theme-' + t);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', t === 'light' ? '#ffffff' : '#08090b');
  try { localStorage.setItem('vm-theme', t); } catch {}
}
export function applyAkzent(akzent){
  const a = akzent === 'alternativ' ? 'alternativ' : 'standard';
  document.body.classList.remove('akzent-standard','akzent-alt');
  document.body.classList.add(a === 'alternativ' ? 'akzent-alt' : 'akzent-standard');
  try { localStorage.setItem('vm-akzent', a); } catch {}
}

export function injectHandbremseStyles(){
  if (document.getElementById('hb-styles')) return;
  const s = document.createElement('style'); s.id = 'hb-styles';
  s.textContent = `.hb-panel{margin-top:12px;padding:12px;border:1px solid var(--linie);border-left:4px solid var(--gold);border-radius:var(--radius-klein);background:var(--flaeche-2)}
.hb-row{display:flex;align-items:center;gap:12px;cursor:pointer}.hb-row.disabled{opacity:.55;cursor:not-allowed}
.hb-text{flex:1 1 auto;min-width:0}.hb-text b{display:block;font-size:13.5px;color:var(--text)}
.hb-text small{display:block;margin-top:3px;font-size:12px;line-height:1.4;color:var(--text-3)}
.hb-input{position:absolute;opacity:0;width:0;height:0;pointer-events:none}
.hb-track{flex:0 0 auto;width:52px;height:30px;border-radius:999px;background:var(--feld-bg);border:1px solid var(--feld-linie);position:relative;transition:background .18s,border-color .18s}
.hb-knob{position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:var(--text-3);transition:transform .18s,background .18s}
.hb-input:checked + .hb-track{background:var(--gold-fill);border-color:var(--gold-fill)}
.hb-input:checked + .hb-track .hb-knob{transform:translateX(22px);background:#14171a}
.hb-input:focus-visible + .hb-track{outline:2px solid var(--gold);outline-offset:2px}
.hb-state{margin-top:9px;font-size:11.5px;color:var(--text-3)}.hb-state.an{color:var(--gold);font-weight:700}
.hb-badge{display:flex;align-items:center;gap:8px;padding:7px 11px;border:1px solid var(--linie);border-left:4px solid var(--gold);border-radius:var(--radius-klein);background:var(--flaeche-2);color:var(--gold);font-size:12px;font-weight:700}
body.mobile-mode .hb-badge{font-size:11.5px;padding:6px 9px}
body.touch-mode .hb-track{width:60px;height:34px}body.touch-mode .hb-knob{width:26px;height:26px}
body.touch-mode .hb-input:checked + .hb-track .hb-knob{transform:translateX(26px)}

.name-chips{display:flex;flex-direction:column;gap:6px}
.name-chips-kopf{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap;font-size:11px;color:var(--text-3)}
.name-chips-kopf span{font-weight:700;color:var(--text-2)}
.name-chips-kopf small{font-size:10.5px;color:var(--text-3)}
.name-chips-reihe{display:flex;gap:6px;overflow-x:auto;padding-bottom:3px}
.name-chips-reihe::-webkit-scrollbar{height:5px}
.name-chip{flex:0 0 auto;display:inline-flex;align-items:center;gap:6px;min-height:34px;padding:6px 12px;border:1px solid var(--feld-linie);border-radius:999px;background:var(--feld-bg);color:var(--text);font-size:12.5px;font-weight:600;white-space:nowrap;transition:border-color .14s,background .14s,transform .14s}
.name-chip:hover{border-color:var(--gold);background:var(--flaeche-hover)}
.name-chip:active{transform:translateY(1px)}
.name-chip i{font-style:normal;color:var(--gold);font-size:11px}
.name-chip.mit-profil{border-color:color-mix(in srgb,var(--gold) 55%,var(--feld-linie))}
.name-chips-leer{font-size:11.5px;color:var(--text-3);line-height:1.45}
.name-chips-mehr{font-size:10.5px;color:var(--text-3)}
body.touch-mode .name-chip{min-height:42px;font-size:13.5px;padding:8px 14px}
body.mobile-mode .name-chip{min-height:38px;font-size:12.5px;padding:7px 12px}`;
  document.head.appendChild(s);
}

export function initSwipe(onBack){
  const z = $('swipe-zone'); if (!z) return;
  let s = null, last = null, lastBack = 0;
  const pt = e => (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]) || e;
  const down = e => { const p = pt(e); s = { x:p.clientX, y:p.clientY, t:performance.now() }; last = { x:p.clientX, y:p.clientY }; z.classList.add('aktiv'); };
  const move = e => {
    if (!s) return;
    const p = pt(e); last = { x:p.clientX, y:p.clientY };
    const dy = s.y - p.clientY;
    z.style.setProperty('--zug', Math.max(0, Math.min(60, dy)) + 'px');
    if (dy > 6 && e.cancelable) e.preventDefault();
  };
  const up = () => {
    if (!s) return;
    const g = s, p = last || g; s = null;
    z.classList.remove('aktiv'); z.style.setProperty('--zug','0px');
    const dy = g.y - p.y, dx = Math.abs(p.x - g.x), dt = performance.now() - g.t;
    if (dy >= 44 && dt <= 600 && dx < 46){ lastBack = performance.now(); onBack(); }
  };
  const cancel = () => { s = null; z.classList.remove('aktiv'); z.style.setProperty('--zug','0px'); };
  if ('PointerEvent' in window){
    z.addEventListener('pointerdown', down);
    z.addEventListener('pointermove', move, { passive:false });
    z.addEventListener('pointerup', up);
    z.addEventListener('pointercancel', cancel);
  } else {
    z.addEventListener('touchstart', down, { passive:true });
    z.addEventListener('touchmove', move, { passive:false });
    z.addEventListener('touchend', up);
    z.addEventListener('touchcancel', cancel);
    z.addEventListener('mousedown', down);
    window.addEventListener('mousemove', move);
    window.addEventListener('mouseup', up);
  }
  z.addEventListener('click', () => { if (!s && performance.now() - lastBack > 400){ lastBack = performance.now(); onBack(); } });
  z.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); onBack(); } });
}