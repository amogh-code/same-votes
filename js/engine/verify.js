// Every rule against a place that really uses it. Used by the proof page and
// by the tests, so both always say the same thing. Each check returns
// squares: one per thing compared, true when ours equals the official one.
import { prepare, run } from './rules.js';
import { divisor, clears, sum } from './apportion.js';
import { additionalMember, parallel, greekBonus } from './mixed.js';
import { modelledBallots } from './ballots.js';
import { plurality, instantRunoff } from './single.js';
import { stvBallots } from './stv.js';

const perSeat = (ours, official) => official.flatMap((s, i) => Array.from({ length: s }, (_, k) => k < ours[i]));
const last = v => v.map((x, i) => i).filter(i => v[i] > 0);

export const CHECKS = [
  { id: 'fptp', t: 'First past the post', w: 'India, UK, Canada', unit: 'seats', need: ['india-2024', 'uk-2024', 'canada-2025'], f: cs => cs.flatMap(d => d.units.map(u => u.open || plurality(modelledBallots(u.v.filter((_, i) => i % 2), () => 1)).winner === u.w)) },
  { id: 'irv', t: 'Instant runoff', w: 'Australia 2025: who goes out, in which order, who wins', unit: 'counts', need: ['australia-2025'], f: ([d]) => d.units.map(u => {
    // Replay the published count: at each step our rule picks who leaves.
    const votes = [u.v.filter((_, i) => i % 2), ...u.steps]; let ok = true;
    for (let k = 0; k < votes.length - 1; k++) { const on = last(votes[k]), low = Math.min(...on.map(i => votes[k][i])), gone = on.find(i => votes[k + 1][i] === 0); if (votes[k][gone] !== low) ok = false; }
    const end = votes.at(-1); return ok && end.indexOf(Math.max(...end)) === u.w; }) },
  { id: 'tworound', t: 'Two rounds', w: 'France 2024: who may stand again, and who wins', unit: 'constituencies', need: ['france-2024'], f: ([d]) => d.units.map(u => {
    const v = u.v.filter((_, i) => i % 2), t = sum(v), rank = v.map((_, i) => i).sort((a, b) => v[b] - v[a]), over = v[rank[0]] * 2 > t && v[rank[0]] >= u.roll / 4;
    if (!u.second) return over && rank[0] === u.w; const fin = u.second.filter((_, i) => i % 2 === 0), w = u.second.filter((_, i) => i % 2), may = new Set(v.map((_, i) => i).filter(i => v[i] >= u.roll / 8)); may.add(rank[0]); if (may.size < 2) may.add(rank[1]);
    return !over && fin.every(i => may.has(i)) && fin[w.indexOf(Math.max(...w))] === u.w; }) },
  { id: 'stv', t: 'Single transferable vote', w: 'Scotland 2022: 346 boxes against an independent recount', unit: 'councillors', scots: true, f: councils => councils.flatMap(c => c.wards.filter(w => w.b && w.e).flatMap(w => { const r = stvBallots(w.c.length, w.seats, w.b.split(' ').map(x => { const i = x.indexOf(':'); return { w: +x.slice(0, i), r: [...x.slice(i + 1)].map(q => parseInt(q, 36)) }; })).elected; return w.e.map(i => r.includes(i)); })) },
  { id: 'nz', t: 'Mixed, topped up', w: 'New Zealand 2026, with its 10 extra seats', unit: 'seats', need: ['newzealand-2026'], f: ([d]) => { const r = run(prepare(d), 'mmp'); return perSeat(r.count, d.parties.map((_, p) => (d.official.party[p] || [0, 0])[1])); } },
  { id: 'de', t: 'Germany’s own law', w: 'Bundestag 2025: every state list and all 299 constituencies', unit: 'seats', need: ['germany-2025'], f: ([d]) => { const r = run(prepare(d), 'mmp'), out = [], sit = new Map(r.seats.filter(s => s.area === 'unit').map(s => [s.at, s.p])); d.official.seated.forEach((p, i) => { if (p >= 0) out.push(sit.get(i) === p); else if (sit.has(i)) out.push(false); }); const list = r.byState.map((row, st) => row.map((s, p) => s - d.units.filter((u, i) => u.r === st && d.official.seated[i] === p).length)); d.official.fromList.forEach((o, st) => { for (const p in o) for (let k = 0; k < o[p]; k++) out.push(k < list[st][p]); }); return out; } },
  { id: 'nl', t: 'Party list, whole country', w: 'Netherlands 2025', unit: 'seats', need: ['checks'], f: ([c]) => { const v = c.netherlands.map(x => x[1]), t = sum(v) / 150; return perSeat(divisor(v.map(x => (x >= t ? x : 0)), 150, { method: 'dhondt' }).seats, c.netherlands.map(x => x[2])); } },
  { id: 'es', t: 'Party list, province by province', w: 'Spain 2023: 52 provinces', unit: 'seats', need: ['checks'], f: ([c]) => c.spain.flatMap(p => perSeat(divisor(p.p.map(x => (x[1] >= 0.03 * p.valid ? x[1] : 0)), sum(p.p.map(x => x[2])), { method: 'dhondt' }).seats, p.p.map(x => x[2]))) },
  { id: 'sco', t: 'Top-up inside each region', w: 'Scottish Parliament 2021 and 2026', unit: 'list seats', need: ['checks'], f: ([c]) => Object.values(c.scotland).flatMap(rs => rs.flatMap(g => { const r = additionalMember([{ votes: g.p.map(x => x[1]), local: g.p.map(x => x[2]), list: 7 }]); return perSeat(r.list, g.p.map(x => x[3])); })) },
  { id: 'jp', t: 'Mixed, side by side', w: 'Japan 2024 and 2026. Parties that ran out of names on their list are held to the seats they filled.', unit: 'list seats', need: ['checks'], f: ([c]) => Object.values(c.japan).flatMap(bs => bs.flatMap(b => { const v = b.p.map(x => x[1]), n = sum(b.p.map(x => x[2])), free = divisor(v, n, { method: 'dhondt' }).seats, cap = b.p.map((x, i) => (x[2] < free[i] ? x[2] : Infinity)); return perSeat(parallel([{ votes: v, local: v.map(() => 0), list: n, cap }]).list, b.p.map(x => x[2])); })) },
  { id: 'gr', t: 'Winner’s bonus', w: 'Greece, June 2023', unit: 'seats', need: ['checks'], f: ([c]) => perSeat(greekBonus(c.greece.map(x => x[1])).seats, c.greece.map(x => x[2])) },
  { id: 'us', t: 'Winner takes the state', w: 'US Electoral College 2024. Maine and Nebraska split by district, so only their two statewide electors count here.', unit: 'electors', need: ['checks'], f: ([c]) => c.usa.flatMap(([s, n, t, h, vt, vh]) => { const k = s === 'ME' || s === 'NE' ? 2 : n; return Array.from({ length: k }, () => (vt > vh ? t >= k : h >= k)); }) },
];
/** How many list seats Japan's parties gave away because their lists ran out. */
export const forfeited = (c, year) => sum(c.japan[year].flatMap(b => { const free = divisor(b.p.map(x => x[1]), sum(b.p.map(x => x[2])), { method: 'dhondt' }).seats; return b.p.map((x, i) => (x[0].startsWith('Liberal Democratic') ? Math.max(0, free[i] - x[2]) : 0)); }));
