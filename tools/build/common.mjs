// Shared helpers for the data builders.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAW = process.env.RAW || path.resolve('../ee-raw/data/raw');
export const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../data');
export const raw = (...p) => path.join(RAW, ...p);
export const text = f => fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '');

/** CSV with quotes, any one-character separator. Returns arrays. */
export function csv(str, sep = ',') {
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < str.length; i++) {
    const c = str[i];
    if (q) {
      if (c === '"') { if (str[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

/** Rows as objects, using line `head` as the header. */
export function table(str, sep = ',', head = 0) {
  const rows = csv(str, sep), h = rows[head];
  return rows.slice(head + 1).filter(r => r.length > 1).map(r => Object.fromEntries(h.map((k, i) => [k, r[i]])));
}

/** Hands out party numbers in the order parties are first asked for. */
export class Parties {
  constructor(known) { this.known = known; this.list = []; this.at = new Map(); }
  id(key, name) {
    if (this.at.has(key)) return this.at.get(key);
    const k = this.known[key] || {};
    const p = { k: k.k || key, n: k.n || name || key };
    if (k.c) p.c = k.c;
    if (k.a) p.a = k.a;
    if (k.solo) p.solo = 1;
    if (k.none) p.none = 1;
    this.list.push(p); this.at.set(key, this.list.length - 1);
    return this.list.length - 1;
  }
}

/**
 * Puts parties in order of national votes (independents and "none" last),
 * renumbers every reference to them, and sorts each contest by votes.
 */
export function finish(d) {
  const tot = d.parties.map(() => 0);
  for (const u of d.units) for (let i = 0; i < u.v.length; i += 2) tot[u.v[i]] += u.v[i + 1];
  if (d.list) { tot.fill(0); for (const row of d.list) row.forEach((v, p) => { tot[p] += v; }); }
  const rank = d.parties.map((_, i) => i).sort((a, b) =>
    (d.parties[a].none || 0) - (d.parties[b].none || 0) || (d.parties[a].solo || 0) - (d.parties[b].solo || 0) || tot[b] - tot[a]);
  const to = []; rank.forEach((o, i) => { to[o] = i; });
  d.parties = rank.map(i => d.parties[i]);
  for (const u of d.units) for (let i = 0; i < u.v.length; i += 2) u.v[i] = to[u.v[i]];
  if (d.list) d.list = d.list.map(row => rank.map(i => row[i] || 0));
  return d;
}

export function write(name, d) {
  fs.mkdirSync(OUT, { recursive: true });
  const f = path.join(OUT, name);
  // One unit per line keeps diffs readable without bloating the file.
  let s;
  if (d.units) {
    const { units, ...rest } = d;
    s = JSON.stringify(rest).slice(0, -1) + ',"units":[\n' + units.map(u => JSON.stringify(u)).join(',\n') + '\n]}\n';
  } else s = JSON.stringify(d) + '\n';
  fs.writeFileSync(f, s);
  return s.length;
}

export const titleCase = s => s.toLowerCase().replace(/(^|[\s\-.(/'’])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());
export const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim();
