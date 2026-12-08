const h = {};
export function on(ev, fn){ (h[ev] = h[ev] || []).push(fn); }
export function emit(ev, ...a){ (h[ev] || []).forEach(f => f(...a)); }