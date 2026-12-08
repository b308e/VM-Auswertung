export const $ = id => document.getElementById(id);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const num = s => { const t = String(s ?? '').trim().replace(',', '.'); return t === '' ? NaN : Number(t); };
export const key = s => String(s || '').trim().replace(/\s+/g, ' ').toLocaleLowerCase('de');
export const nurZiffern = s => String(s || '').replace(/[^0-9A-Za-z]/g, '').toUpperCase();
export function toast(text){
  const box = $('toast-container'); if (!box) return;
  const el = document.createElement('div'); el.className = 'toast'; el.textContent = text;
  box.appendChild(el); setTimeout(() => el.remove(), 4500);
}