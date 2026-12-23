// Scotland's council elections, May 2022: every ballot paper, as ranked.
import fs from 'node:fs';
import path from 'node:path';
import { raw, text } from './common.mjs';

const ROOT = () => raw('scotland', 'SC2022_pref_format', 'SC2022_pref_format');
export const LABEL = { SLD: 'LD', Grn: 'Green', Lib: 'Libertarian' };

export default function () {
  const out = [];
  for (const c of fs.readdirSync(ROOT()).filter(x => x !== 'parties').sort()) {
    const dir = path.join(ROOT(), c), wards = [];
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.blt')).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
    for (const f of files) {
      const L = text(path.join(dir, f)).split(/\r?\n/), [seats, n, m] = L[1].trim().split(/\s+/).map(Number);
      const cands = L.slice(2, 2 + n).map(x => { const i = x.lastIndexOf(','), p = x.slice(i + 1).trim(); return [x.slice(0, i).trim(), LABEL[p] || p]; });
      const piles = L.slice(2 + n, 2 + n + m).map(x => { const a = x.trim().split(/\s+/).map(Number); return { w: a[0], r: a.slice(1, -1).map(k => k - 1) }; }).filter(b => b.w && b.r.length);
      wards.push({ key: c + '/' + f.replace('.blt', ''), n: L[0].replace(/^\d+\s*/, '').trim(), seats, cands, piles });
    }
    out.push({ c, name: c.replace(/_/g, ' '), wards });
  }
  return out;
}

/** Ballots with party labels only: one entry per party, independents apart. */
export function byParty(w) {
  const p = [], map = w.cands.map(([, k]) => { if (k === 'Ind') return p.push('Ind') - 1; const i = p.indexOf(k); return i >= 0 ? i : p.push(k) - 1; });
  const bag = new Map();
  for (const b of w.piles) { const r = []; for (const x of b.r) if (!r.includes(map[x])) r.push(map[x]); const k = r.join(); const e = bag.get(k); if (e) e.w += b.w; else bag.set(k, { w: b.w, r }); }
  const piles = [...bag.values()], v = p.map(() => 0), one = p.map(() => 0); let T = 0;
  for (const b of piles) { v[b.r[0]] += b.w; T += b.w; if (b.r.length === 1) one[b.r[0]] += b.w; }
  return { p, piles, v, one, T, s: v.map(x => x / T) };
}

/** First to second choices, one observation per party and ward. */
export function fromBallots(ws) {
  const E = [];
  for (const w of ws) {
    const n = w.p.length, to = w.p.map(() => new Array(n).fill(0));
    for (const b of w.piles) if (b.r.length > 1) to[b.r[0]][b.r[1]] += b.w;
    w.p.forEach((o, i) => { if (w.v[i]) E.push({ o, to: to[i].map((x, c) => ({ p: w.p[c], s: w.s[c], n: x })).filter((_, c) => c !== i) }); });
  }
  return E;
}
