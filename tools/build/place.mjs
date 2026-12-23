// Matches constituencies to boundary shapes and gives each a tile on the map.
// Tile positions are saved in tiles/ because they take a minute to compute.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { centre, neighbours, tiles, groups } from './tilemap.mjs';

const HERE = path.join(path.dirname(fileURLToPath(import.meta.url)), 'tiles');

function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

/** Pair units with features by region and name, allowing for spelling. */
export function match(units, map) {
  const free = new Map(map.features.map((f, i) => [i, map.key(f)]));
  const out = new Array(units.length).fill(-1), later = [];
  units.forEach((u, k) => {
    const [r, n] = map.unit(u);
    for (const [i, [fr, fn]] of free) if (fr === r && fn === n) { out[k] = i; free.delete(i); return; }
    later.push(k);
  });
  const notes = [];
  while (later.length) {
    let best = null;
    for (const k of later) { const [r, n] = map.unit(units[k]);
      for (const [i, [fr, fn]] of free) if (fr === r) { const d = distance(n, fn); if (!best || d < best.d) best = { d, k, i, n, fn }; } }
    if (!best) break;
    out[best.k] = best.i; free.delete(best.i); later.splice(later.indexOf(best.k), 1);
    notes.push(`${best.n} = ${best.fn} (${best.d})`);
  }
  return { out, notes, missing: later.map(k => units[k].n), unused: [...free.values()].map(x => x.join('/')) };
}

/**
 * Seats with no shape on the map (overseas, abroad, or a second layer of
 * seats on the same land) stand in tidy blocks to the left of it.
 */
function beside(d, map, xy) {
  const seen = xy.filter(Boolean), left = Math.min(...seen.map(p => p[0])), top = Math.min(...seen.map(p => p[1])), low = Math.max(...seen.map(p => p[1]));
  const row = Math.sqrt(3) / 2;
  for (const [region, { cols, at, gap = 2 }] of Object.entries(map.blocks || {})) {
    const own = d.units.map((u, k) => k).filter(k => !xy[k] && d.regions[d.units[k].r][0] === region), rows = Math.ceil(own.length / cols);
    const y0 = Math.round((top + at * (low - top)) / row - rows / 2);
    const near = Math.min(...seen.filter(p => p[1] > (y0 - 1.5) * row && p[1] < (y0 + rows + 0.5) * row).map(p => p[0]), left + 6);
    const x0 = Math.floor(near) - gap - cols;
    own.forEach((k, i) => { const r = Math.floor(i / cols), y = y0 + r; xy[k] = [x0 + (i % cols) + (y & 1) / 2, y * row]; });
  }
}

/** Slides far-off islands nearer the mainland, one grid step at a time. */
function closer(xy, gap = 2.3) {
  const on = xy.map((p, k) => (p ? k : -1)).filter(k => k >= 0), group = new Map(), sets = [];
  const near = (a, b) => Math.hypot(xy[a][0] - xy[b][0], xy[a][1] - xy[b][1]);
  for (const k of on) { if (group.has(k)) continue; const set = [k]; group.set(k, sets.length);
    for (let i = 0; i < set.length; i++) for (const j of on) if (!group.has(j) && near(set[i], j) < 1.8) { group.set(j, sets.length); set.push(j); } sets.push(set); }
  sets.sort((a, b) => b.length - a.length);
  const land = sets[0].slice(), h = Math.sqrt(3) / 2, away = (set, dx, dy) => { let m = Infinity; for (const a of set) for (const b of land) m = Math.min(m, Math.hypot(xy[a][0] + dx - xy[b][0], xy[a][1] + dy - xy[b][1])); return m; };
  for (const set of sets.slice(1)) {
    for (let n = 0; n < 60 && away(set, 0, 0) > gap + 0.8; n++) {
      const [dx, dy] = [[1, 0], [-1, 0], [0.5, h], [-0.5, h], [0.5, -h], [-0.5, -h]].sort((a, b) => away(set, ...a) - away(set, ...b))[0];
      if (away(set, dx, dy) < gap) break;
      for (const k of set) xy[k] = [xy[k][0] + dx, xy[k][1] + dy];
    }
    land.push(...set);
  }
}

export function place(d, map) {
  fs.mkdirSync(HERE, { recursive: true });
  const file = path.join(HERE, d.id + '.json');
  if (fs.existsSync(file) && !process.env.FRESH) return JSON.parse(fs.readFileSync(file));
  let xy;
  if (map.ready) xy = d.units.map(map.ready);
  else {
    const m = match(d.units, map);
    if (m.notes.length) console.log('  matched by spelling:', m.notes.join('; '));
    if (m.missing.length || m.unused.length) console.log('  no shape for:', m.missing.join(', '), '| unused:', m.unused.join(', '));
    const on = d.units.map((_, k) => k).filter(k => m.out[k] >= 0), shapes = on.map(k => map.features[m.out[k]].geometry);
    const pts = shapes.map((g, i) => ({ ...centre(g, map.proj), region: d.units[on[i]].r }));
    xy = []; tiles(pts, neighbours(shapes), map.opt).forEach((p, i) => { xy[on[i]] = [p.x, p.y]; });
    closer(xy);
    beside(d, map, xy);
  }
  const minX = Math.min(...xy.map(p => p[0])), minY = Math.min(...xy.map(p => p[1]));
  xy = xy.map(([x, y]) => [+(x - minX).toFixed(3), +(y - minY).toFixed(3)]);
  const pts = xy.map(([x, y], k) => ({ x, y, region: d.units[k].r }));
  const res = { xy, two: groups(pts, 2, { min: 2, max: 3 }), four: groups(pts, 4, { min: 3, max: 5 }) };
  fs.writeFileSync(file, JSON.stringify(res));
  return res;
}
