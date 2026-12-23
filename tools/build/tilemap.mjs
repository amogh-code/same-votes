// Gives every constituency one hexagon of the same size, roughly where it is
// on the real map.
//
//   1. take each constituency's centre
//   2. let equal circles push each other apart while real neighbours pull
//      together, so crowded cities swell and empty deserts shrink
//   3. drop the circles onto a hexagon grid with the least total movement
//   4. swap neighbouring tiles while that brings real neighbours, and members
//      of the same state, closer together
import { rng } from '../../js/engine/lottery.js';

const R = 6371;
const rad = d => d * Math.PI / 180;

/** Lambert azimuthal equal-area projection around a centre. */
export function laea(lon0, lat0) {
  const l0 = rad(lon0), p0 = rad(lat0);
  return ([lon, lat]) => {
    const l = rad(lon) - l0, p = rad(lat);
    const k = Math.sqrt(2 / (1 + Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(l)));
    return [R * k * Math.cos(p) * Math.sin(l), -R * k * (Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(l))];
  };
}

/** Area centroid of a feature's polygons, in projected units. */
export function centre(geometry, proj) {
  const polys = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.type === 'MultiPolygon' ? geometry.coordinates : [];
  let best = null, A = 0;
  for (const poly of polys) {
    const ring = poly[0].map(proj);
    let a = 0, x = 0, y = 0;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
      a += f; x += (ring[j][0] + ring[i][0]) * f; y += (ring[j][1] + ring[i][1]) * f;
    }
    if (!a) continue;
    const c = { a: Math.abs(a / 2), x: x / (3 * a), y: y / (3 * a) };
    A += c.a;
    if (!best || c.a > best.a) best = c;
  }
  return best && { x: best.x, y: best.y, area: A };
}

/** Which features share a border? Found by shared vertices. */
export function neighbours(geometries) {
  const seen = new Map();
  geometries.forEach((g, i) => {
    if (!g) return;
    const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
    const mine = new Set();
    for (const poly of polys) for (const ring of poly) for (const [x, y] of ring) mine.add(x.toFixed(4) + ',' + y.toFixed(4));
    for (const k of mine) { if (!seen.has(k)) seen.set(k, []); seen.get(k).push(i); }
  });
  const count = new Map();
  for (const ids of seen.values()) for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) {
    const k = ids[a] * 1e5 + ids[b]; count.set(k, (count.get(k) || 0) + 1);
  }
  return [...count].filter(([, c]) => c >= 2).map(([k]) => [Math.floor(k / 1e5), k % 1e5]);
}

/** Least-cost assignment (Jonker-Volgenant style shortest augmenting paths). */
export function assign(cost) {
  const n = cost.length, m = cost[0].length;
  const u = new Float64Array(n + 1), v = new Float64Array(m + 1), p = new Int32Array(m + 1), way = new Int32Array(m + 1);
  for (let i = 1; i <= n; i++) {
    p[0] = i; let j0 = 0;
    const minv = new Float64Array(m + 1).fill(Infinity), used = new Uint8Array(m + 1);
    do {
      used[j0] = 1; const i0 = p[j0]; let d = Infinity, j1 = 0;
      for (let j = 1; j <= m; j++) if (!used[j]) {
        const c = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (c < minv[j]) { minv[j] = c; way[j] = j0; }
        if (minv[j] < d) { d = minv[j]; j1 = j; }
      }
      for (let j = 0; j <= m; j++) if (used[j]) { u[p[j]] += d; v[j] -= d; } else minv[j] -= d;
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const out = new Int32Array(n);
  for (let j = 1; j <= m; j++) if (p[j]) out[p[j] - 1] = j - 1;
  return out;
}

/**
 * @param {{x,y,region}[]} pts
 * @param {[number,number][]} links  real neighbours
 * @returns {{x:number,y:number}[]}  centres on a hex grid, spacing 1
 */
export function tiles(pts, links, { seed = 1, steps = 900, squeeze = 0.9, sweeps = 160, pull = 0.08, anchor = 0.003 } = {}) {
  const n = pts.length, random = rng(seed);
  // Work in units of one tile.
  let area = 0; { const xs = pts.map(p => p.area || 0); area = xs.reduce((a, b) => a + b, 0); }
  const span = Math.sqrt((area || 1) / (n * 0.866)) * squeeze;
  const X = pts.map(p => p.x / span), Y = pts.map(p => p.y / span), X0 = X.slice(), Y0 = Y.slice();
  for (let s = 0; s < steps; s++) {
    const cool = 1 - s / steps, dx = new Float64Array(n), dy = new Float64Array(n);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const ex = X[j] - X[i]; if (ex > 1.02 || ex < -1.02) continue;
      const ey = Y[j] - Y[i]; if (ey > 1.02 || ey < -1.02) continue;
      const d = Math.hypot(ex, ey) || 1e-6;
      if (d < 1.02) { const f = 0.42 * (1.02 - d) / d; dx[i] -= ex * f; dy[i] -= ey * f; dx[j] += ex * f; dy[j] += ey * f; }
    }
    for (const [i, j] of links) {
      const ex = X[j] - X[i], ey = Y[j] - Y[i], d = Math.hypot(ex, ey) || 1e-6;
      if (d > 1.05) { const f = pull * Math.min(d - 1.05, 2) / d; dx[i] += ex * f; dy[i] += ey * f; dx[j] -= ex * f; dy[j] -= ey * f; }
    }
    for (let i = 0; i < n; i++) {
      X[i] += dx[i] + (X0[i] - X[i]) * anchor * cool;
      Y[i] += dy[i] + (Y0[i] - Y[i]) * anchor * cool;
    }
  }
  // Candidate cells: every grid point near a circle.
  const H = Math.sqrt(3) / 2, cells = [], key = new Map();
  const minX = Math.min(...X) - 2, maxX = Math.max(...X) + 2, minY = Math.min(...Y) - 2, maxY = Math.max(...Y) + 2;
  for (let r = Math.floor(minY / H); r <= Math.ceil(maxY / H); r++) for (let q = Math.floor(minX); q <= Math.ceil(maxX); q++) {
    const x = q + (r & 1 ? 0.5 : 0), y = r * H;
    let near = Infinity; for (let i = 0; i < n; i++) near = Math.min(near, (X[i] - x) ** 2 + (Y[i] - y) ** 2);
    if (near < 1.4) { key.set(q + ',' + r, cells.length); cells.push({ q, r, x, y }); }
  }
  const at = assign(Array.from({ length: n }, (_, i) => cells.map(c => ((X[i] - c.x) ** 2 + (Y[i] - c.y) ** 2) ** 1.1)));

  // Tidy by swapping: neighbours should touch, states should hold together,
  // and nobody should drift far.
  const owner = new Int32Array(cells.length).fill(-1); at.forEach((c, i) => { owner[c] = i; });
  const adj = Array.from({ length: n }, () => []); for (const [i, j] of links) { adj[i].push(j); adj[j].push(i); }
  const around = c => { const o = c.r & 1; return [[1, 0], [-1, 0], [o ? 1 : 0, -1], [o ? 0 : -1, -1], [o ? 1 : 0, 1], [o ? 0 : -1, 1]].map(([a, b]) => key.get((c.q + a) + ',' + (c.r + b))).filter(k => k !== undefined); };
  const ring = cells.map(around);
  const energy = i => {
    const c = cells[at[i]]; let e = 0.12 * ((X[i] - c.x) ** 2 + (Y[i] - c.y) ** 2);
    for (const j of adj[i]) { const d = cells[at[j]]; e += 0.5 * Math.max(0, Math.hypot(c.x - d.x, c.y - d.y) - 1); }
    let kin = 0;
    for (const k of ring[at[i]]) {
      const o = owner[k];
      if (o < 0) { let full = 0; for (const m of ring[k]) if (owner[m] >= 0) full++; e += full >= 5 ? 0.5 : full === 4 ? 0.2 : 0.06; }
      else if (pts[o].region === pts[i].region) kin++;
    }
    return e - 0.35 * Math.min(kin, 4);
  };
  for (let s = 0; s < sweeps; s++) {
    const T = 0.35 * (1 - s / sweeps) ** 2 + 1e-4;
    for (let t = 0; t < n; t++) {
      const i = Math.floor(random() * n), here = at[i];
      const opts = ring[here]; if (!opts.length) continue;
      const there = opts[Math.floor(random() * opts.length)], j = owner[there];
      const touched = new Set([i, ...adj[i]]); if (j >= 0) { touched.add(j); for (const k of adj[j]) touched.add(k); }
      for (const c of [here, there]) for (const k of ring[c]) if (owner[k] >= 0) touched.add(owner[k]);
      let before = 0; for (const k of touched) before += energy(k);
      const swap = (a, b) => { owner[here] = b; owner[there] = a; at[i] = a === i ? there : here; if (j >= 0) at[j] = a === i ? here : there; };
      swap(i, j);
      let after = 0; for (const k of touched) after += energy(k);
      if (after > before && random() >= Math.exp((before - after) / T)) { owner[here] = i; owner[there] = j; at[i] = here; if (j >= 0) at[j] = there; }
    }
  }
  // Close any hole left inside: walk from it to the nearest coast and move
  // every tile on the way one step inland.
  const outside = () => {
    const seen = new Uint8Array(cells.length), q = [];
    cells.forEach((c, k) => { if (owner[k] < 0 && ring[k].length < 6) { seen[k] = 1; q.push(k); } });
    while (q.length) for (const k of ring[q.pop()]) if (owner[k] < 0 && !seen[k]) { seen[k] = 1; q.push(k); }
    return seen;
  };
  for (let guard = 0; guard < 200; guard++) {
    const sea = outside();
    const hole = cells.findIndex((_, k) => owner[k] < 0 && !sea[k]);
    if (hole < 0) break;
    const from = new Int32Array(cells.length).fill(-2); from[hole] = -1;
    let q = [hole], end = -1;
    while (q.length && end < 0) {
      const next = [];
      for (const a of q) for (const b of ring[a]) if (from[b] === -2 && owner[b] >= 0) {
        from[b] = a; next.push(b);
        if (end < 0 && ring[b].some(k => sea[k])) end = b;
      }
      q = next;
    }
    if (end < 0) break;
    const path = []; for (let k = end; k >= 0; k = from[k]) path.push(k);
    for (let t = path.length - 1; t > 0; t--) { const i = owner[path[t - 1]]; owner[path[t]] = i; at[i] = path[t]; owner[path[t - 1]] = -1; }
  }
  return Array.from(at, c => ({ x: cells[c].x, y: cells[c].y }));
}

/**
 * Cut each region into compact groups of `size` tiles (sizes vary by one when
 * the numbers do not divide). Used for two-seat and four-seat constituencies.
 */
export function groups(pts, size, { min = size - 1, max = size + 1, seed = 3 } = {}) {
  const random = rng(seed), out = new Int32Array(pts.length).fill(-1);
  let next = 0;
  const regions = [...new Set(pts.map(p => p.region))];
  for (const g of regions) {
    const ids = pts.map((_, i) => i).filter(i => pts[i].region === g);
    let k = Math.max(1, Math.round(ids.length / size));
    while (ids.length / k > max) k++;
    while (k > 1 && ids.length / k < min) k--;
    const base = Math.floor(ids.length / k), extra = ids.length % k;
    const caps = Array.from({ length: k }, (_, i) => base + (i < extra ? 1 : 0));
    let best = null, bestCost = Infinity;
    for (let tryNo = 0; tryNo < 14; tryNo++) {
      // Balanced k-means: assign tiles to seats of k centres, move centres, repeat.
      let cen = []; const pool = ids.slice();
      cen.push(pts[pool[Math.floor(random() * pool.length)]]);
      while (cen.length < k) {
        const d = pool.map(i => Math.min(...cen.map(c => (c.x - pts[i].x) ** 2 + (c.y - pts[i].y) ** 2)));
        let t = d.reduce((a, b) => a + b, 0) * random(), j = 0; while ((t -= d[j]) > 0 && j < d.length - 1) j++;
        cen.push(pts[pool[j]]);
      }
      let slot = null, cost = 0;
      for (let it = 0; it < 12; it++) {
        const seats = caps.flatMap((c, j) => new Array(c).fill(j));
        const a = assign(ids.map(i => seats.map(j => (cen[j].x - pts[i].x) ** 2 + (cen[j].y - pts[i].y) ** 2)));
        slot = Array.from(a, s => seats[s]);
        cen = caps.map((_, j) => { const m = ids.filter((_, t) => slot[t] === j); return { x: m.reduce((s, i) => s + pts[i].x, 0) / m.length, y: m.reduce((s, i) => s + pts[i].y, 0) / m.length }; });
        cost = ids.reduce((s, i, t) => s + (cen[slot[t]].x - pts[i].x) ** 2 + (cen[slot[t]].y - pts[i].y) ** 2, 0);
      }
      if (cost < bestCost - 1e-9) { bestCost = cost; best = slot; }
    }
    ids.forEach((i, t) => { out[i] = next + best[t]; });
    next += k;
  }
  return Array.from(out);
}
