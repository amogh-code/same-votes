// Seats as dots that walk: from bench to bench, and from chamber to map.
import { still } from './util.js';

/** Positions in a half circle, left to right. Unit: width 2, height 1. */
export function arc(n) {
  if (n < 1) return { pts: [], r: 0.05 };
  let best = null;
  for (let rows = 1; rows <= 22; rows++) {
    const inner = n < 12 ? 0.55 : 0.36, gap = rows > 1 ? (1 - inner) / (rows - 1) : 0.3, R = Array.from({ length: rows }, (_, i) => 1 - (rows > 1 ? i * gap : 0)), len = R.reduce((a, b) => a + b, 0);
    const step = Math.PI * len / n, d = Math.min(step, rows > 1 ? gap * 1.02 : 0.3); if (!best || d > best.d) best = { d, R, len };
  }
  const { R, len, d } = best, pts = []; let left = n, rest = len;
  R.forEach((r, i) => { const k = i === R.length - 1 ? left : Math.round(left * r / rest); left -= k; rest -= r; for (let j = 0; j < k; j++) { const a = k === 1 ? Math.PI / 2 : Math.PI - Math.PI * j / (k - 1); pts.push({ x: Math.cos(a) * r, y: -Math.sin(a) * r, a }); } });
  pts.sort((p, q) => q.a - p.a || p.x - q.x);
  return { pts, r: d * 0.44 };
}

/** Draw a small still parliament. */
export function mini(canvas, count, order, colours) {
  const n = count.reduce((a, b) => a + b, 0), { pts, r } = arc(n), w = canvas.clientWidth || 240, h = w * 0.54, q = Math.min(3, devicePixelRatio || 1);
  canvas.width = w * q; canvas.height = h * q; canvas.style.height = h + 'px';
  const g = canvas.getContext('2d'), s = w / 2 / (1 + r); g.scale(q, q); g.translate(w / 2, h - r * s - 1);
  let i = 0; for (const p of order) { g.fillStyle = colours[p]; g.beginPath(); for (let k = 0; k < count[p]; k++, i++) { const t = pts[i]; g.moveTo(t.x * s + r * s, t.y * s); g.arc(t.x * s, t.y * s, r * s, 0, 7); } g.fill(); }
}

export class Chamber {
  constructor(canvas, { onhover, onpick }) {
    this.c = canvas; this.g = canvas.getContext('2d'); this.dots = []; this.view = 'chamber'; this.t0 = 0; this.run = false;
    this.ro = new ResizeObserver(() => { this.fit(); this.place(true); this.draw(1); }); this.ro.observe(canvas.parentElement);
    const at = e => { const b = canvas.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = null, m = 17; for (const d of this.dots) if (!d.gone) { const k = Math.hypot(d.x - x, d.y - y); if (k < Math.max(m, d.r)) { m = k; best = d; } } return best; };
    canvas.addEventListener('pointermove', e => { const d = at(e); canvas.style.cursor = d && d.seat.tile !== undefined ? 'pointer' : ''; onhover(d && d.seat, e); });
    canvas.addEventListener('pointerleave', e => onhover(null, e));
    canvas.addEventListener('click', e => { const d = at(e); if (d) onpick(d.seat, e); });
    this.fit();
  }
  destroy() { this.ro.disconnect(); this.run = false; }
  fit() {
    const w = this.c.parentElement.clientWidth, tall = this.view === 'map' ? 0.62 : 0.53, h = Math.max(230, Math.min(w * tall, innerHeight * (innerWidth < 900 ? 0.5 : 0.6))), q = Math.min(2.5, devicePixelRatio || 1);
    this.w = w; this.h = h; this.c.style.height = h + 'px'; this.c.width = w * q; this.c.height = h * q; this.q = q;
  }

  /** seats: [{p, colour, open, tile, side}], order: parties left to right, map: {xy, ...} */
  show(seats, { order, map, view, ghost, quick } = {}) {
    if (view && view !== this.view) { this.view = view; this.fit(); }
    this.order = order; this.map = map; this.majority = Math.floor(seats.length / 2) + 1; this.ghost = ghost;
    // Keep as many dots as possible where they are: first by place, then by party.
    const old = this.dots.filter(d => !d.gone), next = new Array(seats.length), used = new Set();
    const by = new Map(); for (const d of old) { const k = d.seat.p + ':' + d.seat.tile; if (d.seat.tile !== undefined) by.set(k, d); }
    seats.forEach((s, i) => { const d = s.tile !== undefined && by.get(s.p + ':' + s.tile); if (d && !used.has(d)) { next[i] = d; used.add(d); } });
    const pools = new Map(); for (const d of old) if (!used.has(d)) { if (!pools.has(d.seat.p)) pools.set(d.seat.p, []); pools.get(d.seat.p).push(d); }
    seats.forEach((s, i) => { if (next[i]) return; const a = pools.get(s.p); if (a && a.length) next[i] = a.shift(); });
    const spare = [...pools.values()].flat();
    seats.forEach((s, i) => { if (!next[i]) { const d = spare.shift(); if (d) { d.moved = true; next[i] = d; } else next[i] = { x: this.w / 2, y: this.h + 20, r: 0, col: s.colour, fresh: true }; } });
    for (const d of spare) { d.gone = true; d.tx = d.x; d.ty = this.h + 30; d.tr = 0; }
    next.forEach((d, i) => { d.seat = seats[i]; d.from = d.col; d.to = seats[i].colour; });
    this.dots = [...next, ...spare]; this.live = next; this.place(quick || still());
  }

  place(quick) {
    if (!this.live) return;
    const pos = this.view === 'map' ? this.mapSpots() : this.benches();
    this.live.forEach((d, i) => { const p = pos[i]; d.x0 = d.x; d.y0 = d.y; d.r0 = d.r; d.tx = p.x; d.ty = p.y; d.tr = p.r; d.wait = d.moved ? 0.12 + 0.3 * (p.x / this.w) : 0.12 * (p.x / this.w); d.lift = d.moved ? 26 + 40 * Math.abs(p.x - d.x) / this.w : 0; });
    this.dots.forEach(d => { if (d.gone) { d.x0 = d.x; d.y0 = d.y; d.r0 = d.r; d.wait = 0; d.lift = 0; } });
    if (quick) { this.dots = this.dots.filter(d => !d.gone); for (const d of this.dots) { d.x = d.tx; d.y = d.ty; d.r = d.tr; d.col = d.to; d.moved = false; } this.run = false; this.draw(1); return; }
    this.t0 = performance.now(); if (!this.run) { this.run = true; requestAnimationFrame(t => this.tick(t)); }
  }

  benches() {
    const { pts, r } = arc(this.live.length), s = Math.min(this.w / 2 / (1 + r) - 2, this.h - 40), cx = this.w / 2, cy = this.h - r * s - 8, out = [];
    this.scale = { s, cx, cy, r: r * s };
    const idx = this.live.map((_, i) => i), rank = new Map(this.order.map((p, i) => [p, i]));
    // Inside a party, keep dots in the order they already stand to avoid crossings.
    idx.sort((a, b) => rank.get(this.live[a].seat.p) - rank.get(this.live[b].seat.p) || (this.live[a].seat.open ? 1 : 0) - (this.live[b].seat.open ? 1 : 0) || this.live[a].x - this.live[b].x);
    idx.forEach((i, k) => { out[i] = { x: cx + pts[k].x * s, y: cy + pts[k].y * s, r: r * s }; });
    return out;
  }

  mapSpots() {
    const { xy } = this.map, W = Math.max(...xy.map(p => p[0])) + 1.2, H = Math.max(...xy.map(p => p[1])) + 1.2, extra = this.live.filter(d => d.seat.tile === undefined).length;
    // Seats without a place stand in their own block beside the map.
    const rows0 = Math.ceil(Math.sqrt(extra * 1.4)), cols = extra ? Math.ceil(extra / Math.max(1, rows0)) + 2 : 0, s = Math.min(this.w / (W + cols), this.h / Math.max(H, rows0)), ox = (this.w - (W + cols) * s) / 2 + s * 0.6, oy = (this.h - H * s) / 2 + s * 0.6;
    const out = [], rank = new Map(this.order.map((p, i) => [p, i])), rest = [];
    this.live.forEach((d, i) => { if (d.seat.tile !== undefined) { const p = xy[d.seat.tile]; out[i] = { x: ox + p[0] * s, y: oy + p[1] * s, r: s * 0.46 }; } else rest.push(i); });
    rest.sort((a, b) => rank.get(this.live[a].seat.p) - rank.get(this.live[b].seat.p));
    const y0 = (this.h - rows0 * s) / 2; rest.forEach((i, k) => { out[i] = { x: ox + (W + Math.floor(k / rows0) + 0.6) * s, y: y0 + (k % rows0) * s + s / 2, r: s * 0.36 }; });
    this.block = extra ? { x: ox + (W + 0.1) * s, y: y0 - 12 } : null;
    return out;
  }

  tick(t) {
    if (!this.run) return;
    const k = (t - this.t0) / 1150; let busy = false;
    for (const d of this.dots) {
      const u = Math.max(0, Math.min(1, (k - d.wait) / 0.62)), e = u < 0.5 ? 4 * u ** 3 : 1 - (-2 * u + 2) ** 3 / 2; if (u < 1) busy = true;
      d.x = d.x0 + (d.tx - d.x0) * e; d.y = d.y0 + (d.ty - d.y0) * e - Math.sin(Math.PI * e) * d.lift; d.r = Math.max(0, d.r0 + (d.tr - d.r0) * e); d.col = u > 0.45 ? d.to || d.col : d.from || d.col;
    }
    this.draw(k);
    if (busy) requestAnimationFrame(x => this.tick(x)); else { this.run = false; this.dots = this.dots.filter(d => !d.gone); for (const d of this.dots) d.moved = false; this.draw(1); }
  }

  draw() {
    const g = this.g; g.setTransform(this.q, 0, 0, this.q, 0, 0); g.clearRect(0, 0, this.w, this.h);
    if (this.view === 'chamber' && this.scale) {
      const { s, cx, cy, r } = this.scale; g.strokeStyle = '#0d0f12'; g.lineWidth = 1.5; g.setLineDash([3, 4]); g.beginPath(); g.moveTo(cx, cy - s - r - 14); g.lineTo(cx, cy - s * 0.36 + r + 4); g.stroke(); g.setLineDash([]);
      g.fillStyle = '#0d0f12'; g.textAlign = 'center'; g.font = `800 ${Math.round(Math.max(26, s * 0.16))}px Archivo, sans-serif`; g.fillText(this.live.length, cx, cy - s * 0.05); g.font = '500 13px Archivo, sans-serif'; g.fillText(`seats, ${this.majority} to win`, cx, cy + 12 - s * 0.01);
    } else if (this.block) { g.fillStyle = '#0d0f12'; g.textAlign = 'left'; g.font = '600 13px Archivo, sans-serif'; g.fillText('List seats', this.block.x, this.block.y); }
    for (const top of [false, true]) for (const d of this.dots) {
      if (!!d.moved !== top || d.r < 0.3) continue;
      g.beginPath(); if (d.seat.open) { const w = Math.max(1.4, d.r * 0.36); g.arc(d.x, d.y, Math.max(0, d.r - w / 2), 0, 7); g.lineWidth = w; g.strokeStyle = d.col; g.fillStyle = '#fff'; g.fill(); g.stroke(); } else { g.arc(d.x, d.y, d.r, 0, 7); g.fillStyle = d.col; g.fill(); }
    }
  }
}
