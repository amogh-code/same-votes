export const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const k in props) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else if (k === 'text') n.textContent = v; else if (k === 'style') n.style.cssText = v; else n.setAttribute(k, v === true ? '' : v);
  }
  n.append(...kids.flat().filter(k => k != null && k !== false)); return n;
};
export const svg = (tag, props = {}, ...kids) => { const n = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in props) if (props[k] != null) { if (k.startsWith('on')) n.addEventListener(k.slice(2), props[k]); else n.setAttribute(k, props[k]); } n.append(...kids.flat().filter(k => k != null)); return n; };
export const fmt = n => Math.round(n).toLocaleString('en-GB');
export const pct = (x, d = 1) => (100 * x).toFixed(d) + '%';
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const cache = new Map();
export const load = f => { if (!cache.has(f)) cache.set(f, fetch(f).then(r => { if (!r.ok) throw new Error('Could not load ' + f); return r.json(); }).catch(e => { cache.delete(f); throw e; })); return cache.get(f); };
const tipBox = () => document.getElementById('tip');
export const tip = (x, y, ...body) => { const t = tipBox(); if (!body.length) { t.hidden = true; return; } t.replaceChildren(...body); t.hidden = false; const w = t.offsetWidth, h = t.offsetHeight; t.style.left = Math.max(6, Math.min(innerWidth - w - 6, x + 14)) + 'px'; t.style.top = (y + h + 24 > innerHeight ? y - h - 12 : y + 16) + 'px'; };
export const pencil = () => svg('svg', { viewBox: '0 0 34 34', 'aria-hidden': 'true' }, svg('path', { d: 'M6 7.5C12 13 21 22 28.5 27.5' }), svg('path', { d: 'M27.5 6C21 12.5 12 21 6.5 29' }));
export const ink = hex => { const n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? '#0d0f12' : '#fff'; };
/** Parties without a colour of their own get quiet greys. */
export const paint = d => d.parties.map((p, i) => p.c || ['#a3abb2', '#7f8890', '#bcc3c9', '#8f979e', '#6d757d'][i % 5]);
export const plural = (n, [a, b]) => `${fmt(n)} ${n === 1 ? a : b}`;
