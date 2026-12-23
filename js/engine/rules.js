// The switchboard: any of twelve ways to count, run on any country's votes.
//
// Every rule returns the same thing: a list of seats. Each seat knows the
// party that holds it, the piece of the map it answers to, and whether it
// would survive a modest mistake in the guessed second choices.
import { sum, apportion, divisor, clears } from './apportion.js';
import { modelledBallots } from './ballots.js';
import { runoff, instantRunoff, condorcetOrMinimax } from './single.js';
import { stvModel } from './stv.js';
import { greekBonus, germany2025 } from './mixed.js';
import { fairMajority } from './fmv.js';
import { rng, drawOne } from './lottery.js';

export const RULES = [
  { id: 'fptp', name: 'First past the post', short: 'Most votes wins the seat', where: 'India, UK, Canada, USA', family: 'one' },
  { id: 'tworound', name: 'Two rounds', short: 'Top two meet again', where: 'France', family: 'one', guess: true },
  { id: 'irv', name: 'Instant runoff', short: 'Rank them; last one out', where: 'Australia', family: 'one', guess: true },
  { id: 'condorcet', name: 'Condorcet', short: 'Beat every rival one on one', where: 'No parliament yet', family: 'one', guess: true },
  { id: 'lottery', name: 'Lottery voting', short: 'Draw one ballot per box', where: 'No parliament yet', family: 'one' },
  { id: 'sweep', name: 'Winner takes the state', short: 'Every seat to the leader', where: 'US Electoral College', family: 'one' },
  { id: 'list', name: 'Party list', short: 'Share the votes, share the seats', where: 'Netherlands, Spain, Brazil', family: 'share' },
  { id: 'stv', name: 'Single transferable vote', short: 'Rank people, fill 3 to 5 seats', where: 'Ireland, Malta, Scottish councils', family: 'share', guess: true },
  { id: 'mmp', name: 'Mixed, topped up', short: 'Local seats, then lists repair the shares', where: 'New Zealand, Germany', family: 'mix' },
  { id: 'parallel', name: 'Mixed, side by side', short: 'Local seats, lists simply added', where: 'Japan', family: 'mix' },
  { id: 'bonus', name: 'Winner’s bonus', short: 'Shares, plus a prize for first', where: 'Greece', family: 'mix' },
  { id: 'fmv', name: 'Fair majority', short: 'Local seats, scaled until shares fit', where: 'No parliament yet', family: 'mix' },
];

export const DEFAULTS = {
  method: 'dhondt', threshold: 0, area: 'country', // for rules that share seats out
  lean: null, strength: 0, // "everyone else leans to ..."
  seed: 1,
};
/** Where a rule is in real use, start from the fine print of that country's law. */
export const PRESET = { mmp: { method: 'saintelague', threshold: 0.05 }, bonus: { threshold: 0.03 }, fmv: { method: 'saintelague' } };

/** Fine print that belongs to each rule: which settings change its result. */
export const KNOBS = {
  tworound: ['lean'], irv: ['lean'], condorcet: ['lean'], stv: ['lean'], lottery: ['seed'],
  list: ['area', 'method', 'threshold'], mmp: ['method', 'threshold'], parallel: ['method', 'threshold'], bonus: ['threshold'], fmv: ['method', 'threshold'],
};

// ---- Reading a country's file ------------------------------------------------

/** Prepare a country once; everything here is reused by every rule. */
export function prepare(d) {
  const n = d.parties.length, solo = d.parties.map(p => !!p.solo), none = d.parties.map(p => !!p.none);
  const units = d.units.map((u, i) => {
    const p = [], v = [], refused = [];
    for (let k = 0; k < u.v.length; k += 2) if (none[u.v[k]]) refused.push(u.v[k + 1]); else { p.push(u.v[k]); v.push(u.v[k + 1]); }
    return { i, r: u.r, p, v, total: sum(v), refused: sum(refused), roll: u.roll, d: u };
  });
  // Votes by region for shares. Each independent stands as a list of one.
  const lists = d.regions.map(() => ({ votes: new Array(n).fill(0), solo: [], refused: 0 }));
  if (d.list) d.list.forEach((row, r) => row.forEach((v, p) => { lists[r].votes[p] += v; }));
  else for (const u of units) { lists[u.r].refused += u.refused; u.p.forEach((p, k) => { if (solo[p]) lists[u.r].solo.push({ p, v: u.v[k], u: u.i }); else lists[u.r].votes[p] += u.v[k]; }); }
  const national = new Array(n).fill(0); // everything, as people would quote it
  if (d.list) d.list.forEach(row => row.forEach((v, p) => { national[p] += v; }));
  else for (const u of units) { u.p.forEach((p, k) => { national[p] += u.v[k]; }); }
  const none0 = none.indexOf(true); if (none0 >= 0) national[none0] = sum(units.map(u => u.refused));
  const second = d.regions.map((_, r) => (d.second || []).find(s => !s.regions || s.regions.includes(r)) || { kind: 'none' });
  const bundle = ids => { const g = []; ids.forEach((k, i) => (g[k] ||= []).push(i)); return g; };
  return { d, n, solo, none, two: bundle(d.two), four: bundle(d.four), units, lists, national, second, keys: d.parties.map(p => p.k), house: d.seats || units.length };
}

/** Where votes go when their candidate is out. */
export function secondChoices(c, r, P, V, opt) {
  const s = c.second[r], t = sum(V) || 1, power = s.power ?? 0.5, A = s.A || {};
  const lean = opt.lean, up = lean && opt.strength ? Math.exp(4 * opt.strength) : 1;
  const favour = P.map(p => (lean && lean.includes(p) ? up : 1));
  const weight = (o, k) => ((A[c.keys[P[o]]] || {})[c.keys[P[k]]] ?? (A[c.keys[P[o]]] ? 0.5 * low(A[c.keys[P[o]]]) : 1)) * (V[k] / t) ** power * favour[k];
  const spent = s.stop ? o => s.stop[c.keys[P[o]]] || 0 : undefined;
  return { weight, spent };
}
// A party the survey never mentions gets half the smallest share it reports.
const low = row => { let m = Infinity; for (const k in row) if (row[k] > 0 && row[k] < m) m = row[k]; return m === Infinity ? 1 : m; };

/** How wrong the final share may be, nine times out of ten. */
const doubt = s => (s.kind === 'counted' ? 0 : s.test ? s.test.nine : s.kind === 'survey' ? 0.05 : 1);

// ---- Single seats --------------------------------------------------------------

function local(c, id, opt) {
  const random = rng(opt.seed * 7919);
  return c.units.map(u => {
    const best = u.v.length ? 0 : -1;
    const seat = (k, extra) => ({ p: k < 0 ? -1 : u.p[k], area: 'unit', at: u.i, u: u.i, k, open: false, ...extra });
    if (u.d.open) return seat(0, { uncontested: true });
    if (id === 'fptp') return seat(best);
    if (id === 'lottery') return seat(drawOne(u.v, random));
    const s = c.second[u.r], tilt = opt.lean && opt.strength;
    // Where the country really counts this way, use the real count.
    if (!tilt && id === 'irv' && u.d.steps) return seat(u.d.w, { real: true });
    if (!tilt && id === 'tworound' && c.d.id.startsWith('france')) return seat(u.d.w, { real: true });
    if (u.v[0] * 2 > u.total) return seat(0, { over: true });
    const w = secondChoices(c, u.r, u.p, u.v, opt), src = modelledBallots(u.v, w.weight, w.spent), e = doubt(s);
    if (id === 'tworound') { const r = runoff(src), t = r.rounds.at(-1).votes, [a, b] = r.finalists; return seat(r.winner, { open: Math.abs(t[a] / (t[a] + t[b]) - 0.5) < e, final: [a, b, t[a], t[b]] }); }
    if (id === 'irv') { const r = instantRunoff(src, { full: true }), t = r.rounds.at(-1).votes, o = t.map((x, i) => i).filter(i => t[i] > 0).sort((a, b) => t[b] - t[a]); return seat(r.winner, { open: o.length > 1 && Math.abs(t[o[0]] / (t[o[0]] + t[o[1]]) - 0.5) < e, rounds: r.rounds }); }
    const r = condorcetOrMinimax(src), row = r.table[r.winner]; let near = 1;
    row.forEach((x, j) => { if (j !== r.winner && x + r.table[j][r.winner] > 0) near = Math.min(near, Math.abs(x / (x + r.table[j][r.winner]) - 0.5)); });
    return seat(r.winner, { open: near < e, table: r.table, cycle: r.cycle });
  });
}

// ---- Shares ---------------------------------------------------------------------

/** Pool several regions, keeping each independent apart. */
function pool(c, regions) {
  const votes = new Array(c.n).fill(0), solo = []; let refused = 0;
  for (const r of regions) { c.lists[r].votes.forEach((v, p) => { votes[p] += v; }); solo.push(...c.lists[r].solo); refused += c.lists[r].refused; }
  return { votes, solo, refused, total: sum(votes) + sum(solo.map(s => s.v)) };
}

function share(c, regions, seats, opt, held) {
  const a = pool(c, regions), names = [...a.votes.map((_, p) => p), ...a.solo.map(s => s.p)], v = [...a.votes, ...a.solo.map(s => s.v)];
  const cap = v.map((_, i) => (i < c.n ? Infinity : 1));
  const ok = clears(v, { share: opt.threshold, base: a.total, exempt: names.map((p, i) => i < c.n && !!(opt.exempt || {})[p]) });
  const r = apportion(v.map((x, i) => (ok[i] ? x : 0)), seats, { method: opt.method, cap, initial: held });
  const out = new Array(c.n).fill(0); r.seats.forEach((s, i) => { out[names[i]] += s; });
  return { seats: out, alloc: r, votes: a.votes, total: a.total, qualified: ok.slice(0, c.n) };
}

/** Seats each region holds: its constituencies, scaled up when the house is bigger. */
export const regionSeats = c => (c.house === c.units.length ? c.d.regions.map(r => r[1]) : divisor(c.d.regions.map(r => r[1]), c.house, { method: 'saintelague' }).seats);

const spread = (seats, extra) => seats.flatMap((s, p) => Array.from({ length: s }, () => ({ p, open: false, ...extra })));

// ---- Mixed ------------------------------------------------------------------------

/**
 * Local halves of a mixed system. Countries that already have list seats keep
 * their constituencies. Elsewhere neighbouring constituencies are joined in
 * pairs so that half the house can come from lists without adding members.
 */
function locals(c) {
  if (c.house !== c.units.length) return local(c, 'fptp', {}).map(s => ({ ...s, tiles: [s.at] }));
  return c.two.map((tiles, g) => {
    const v = new Array(c.n).fill(0), solo = [];
    for (const i of tiles) c.units[i].p.forEach((p, k) => { if (c.solo[p]) solo.push([p, c.units[i].v[k]]); else v[p] += c.units[i].v[k]; });
    let p = 0; v.forEach((x, q) => { if (x > v[p]) p = q; }); let b = v[p]; for (const [q, x] of solo) if (x > b) { p = q; b = x; }
    if (tiles.every(i => c.units[i].d.open)) p = c.units[tiles[0]].p[0];
    return { p, area: 'pair', at: g, tiles, open: false };
  });
}

// ---- Entry point ---------------------------------------------------------------------

/**
 * @param {object} c   from prepare()
 * @param {string} id  one of RULES
 * @returns {{id, seats: {p,area,at,open}[], count:number[], house:number, ...}}
 */
export function run(c, id, options = {}) {
  const opt = { ...DEFAULTS, ...PRESET[id], ...options }, all = c.d.regions.map((_, r) => r);
  let seats, more = {};
  switch (id) {
    case 'fptp': case 'tworound': case 'irv': case 'condorcet': case 'lottery': seats = local(c, id, opt); break;
    case 'sweep': {
      const n = regionSeats(c); more.regions = [];
      seats = all.flatMap(r => { const a = pool(c, [r]); let p = 0; a.votes.forEach((v, q) => { if (v > a.votes[p]) p = q; }); more.regions.push(p); return Array.from({ length: n[r] }, () => ({ p, area: 'region', at: r, open: false })); });
      break;
    }
    case 'list': {
      if (opt.area === 'region') {
        const n = regionSeats(c); more.regions = all.map(r => share(c, [r], n[r], opt));
        seats = more.regions.flatMap((a, r) => spread(a.seats, { area: 'region', at: r }));
      } else { more.nation = share(c, all, c.house, opt); seats = spread(more.nation.seats, { area: 'country', at: 0 }); }
      break;
    }
    case 'stv': {
      more.groups = c.four.map((tiles, g) => {
        const P = [], V = [], own = new Map(), r = c.units[tiles[0]].r;
        for (const i of tiles) c.units[i].p.forEach((p, k) => { const v = c.units[i].v[k]; if (!v) return; if (c.solo[p]) { P.push(p); V.push(v); } else if (own.has(p)) V[own.get(p)] += v; else { own.set(p, P.length); P.push(p); V.push(v); } });
        const w = secondChoices(c, r, P, V, opt), m = stvModel(V, tiles.length, w.weight, { spent: w.spent, cap: P.map(p => (c.solo[p] ? 1 : tiles.length)) });
        // The last seat in each group is the one second choices decide.
        const firm = V.map(v => Math.floor(v / m.quota)); let t = tiles.length;
        const s = []; m.seats.forEach((x, i) => { for (let k = 0; k < x; k++) s.push({ p: P[i], area: 'group', at: g, tiles, open: k >= firm[i] && c.second[r].kind !== 'counted' && doubt(c.second[r]) >= 1 }); });
        for (; s.length < t;) s.push({ p: P[0] ?? 0, area: 'group', at: g, tiles, open: false });
        return { tiles, seats: s, model: m, P, V };
      });
      seats = more.groups.flatMap(g => g.seats); break;
    }
    case 'mmp': {
      if (c.d.rule === 'germany') {
        const win = local(c, 'fptp', {}), ssw = c.keys.map(k => k === 'SSW');
        const g = germany2025({ second: c.d.list, winners: win.map(s => ({ unit: s.at, state: c.units[s.at].r, party: s.p, share: c.units[s.at].v[0] / c.units[s.at].total })), exempt: ssw }, { seats: c.house, threshold: opt.threshold });
        seats = [...g.seated.map(w => ({ ...win[w.unit], tiles: [w.unit] })), ...spread(g.list, { area: 'list', at: 0 })];
        more = { local: g.local, list: g.list, overhang: 0, unseated: g.unseated.map(w => w.unit), byState: g.byState }; break;
      }
      const L = locals(c), held = new Array(c.n).fill(0); for (const s of L) held[s.p]++;
      const base = c.house, a = pool(c, all), ex = {}; held.forEach((h, p) => { if (h && !c.solo[p]) ex[p] = true; });
      const outside = held.reduce((t, h, p) => t + (c.solo[p] ? h : 0), 0);
      const ok = clears(a.votes, { share: opt.threshold, base: a.total, exempt: a.votes.map((_, p) => !!ex[p]) });
      const r = apportion(a.votes.map((v, p) => (ok[p] && !c.solo[p] ? v : 0)), base - outside, { method: opt.method });
      const list = r.seats.map((s, p) => Math.max(0, s - held[p])), over = r.seats.map((s, p) => (c.solo[p] ? 0 : Math.max(0, held[p] - s)));
      seats = [...L, ...spread(list, { area: 'list', at: 0 })]; more = { local: held, list, overhang: sum(over), over }; break;
    }
    case 'parallel': {
      const L = locals(c), held = new Array(c.n).fill(0); for (const s of L) held[s.p]++;
      const a = share(c, all, c.house - L.length, opt);
      seats = [...L, ...spread(a.seats, { area: 'list', at: 0 })]; more = { local: held, list: a.seats }; break;
    }
    case 'bonus': {
      // The Greek prize is up to 50 seats of 300; scaled to the size of the house.
      const a = pool(c, all), f = c.house / 300, g = greekBonus([...a.votes, ...a.solo.map(s => s.v)], { seats: 300, threshold: opt.threshold, solo: c.solo });
      const prize = Math.round(g.bonus * f), r = share(c, all, c.house - prize, { ...opt, method: 'hare' });
      seats = [...spread(r.seats, { area: 'country', at: 0 }), ...Array.from({ length: prize }, () => ({ p: g.lead, area: 'prize', at: 0, open: false }))]; more = { prize, lead: g.lead }; break;
    }
    case 'fmv': {
      // Independents who lead their constituency keep it. The other seats are
      // shared by national votes, and no party can be owed more seats than
      // the number of constituencies it stands in.
      seats = local(c, 'fptp', opt);
      const kept = new Set(c.units.filter(u => u.d.open || !u.v.length || c.solo[u.p[0]]).map(u => u.i)), a = pool(c, all);
      const ok = clears(a.votes, { share: opt.threshold, base: a.total });
      for (;;) {
        const live = c.units.filter(u => !kept.has(u.i)), stand = new Array(c.n).fill(0);
        for (const u of live) for (const p of new Set(u.p)) stand[p]++;
        const goal = apportion(a.votes.map((v, p) => (ok[p] && !c.solo[p] && stand[p] ? v : 0)), live.length, { method: opt.method, cap: stand }).seats;
        const stuck = unmatched(live, goal);
        if (stuck.length) { for (const u of stuck) kept.add(u.i); continue; }
        const who = goal.map((s, p) => p).filter(p => goal[p] > 0), col = new Map(who.map((p, i) => [p, i]));
        const f = fairMajority(live.map(u => { const row = new Array(who.length).fill(0); u.p.forEach((p, k) => { if (col.has(p)) row[col.get(p)] += u.v[k]; }); return row; }), who.map(p => goal[p]));
        more = { goal, moved: 0, kept: kept.size, multiplier: new Array(c.n).fill(0) };
        who.forEach((p, i) => { more.multiplier[p] = f.multiplier[i]; });
        live.forEach((u, i) => { const s = seats[u.i], q = who[f.winner[i]]; if (s.p !== q) more.moved++; seats[u.i] = { ...s, p: q, k: u.p.indexOf(q), lifted: s.p !== q }; });
        break;
      }
      break;
    }
    default: throw new Error('Unknown rule ' + id);
  }
  const count = new Array(c.n).fill(0); for (const s of seats) if (s.p >= 0) count[s.p]++;
  return { id, seats, count, house: seats.length, open: seats.filter(s => s.open).length, options: opt, ...more };
}

/**
 * Constituencies that cannot be given to any party still owed a seat there
 * (say, one small party is the only qualifier in two places but is owed one
 * seat). Found by matching constituencies to seats; they keep their leader.
 */
function unmatched(live, goal) {
  const held = goal.map(() => []), out = [];
  const put = (i, seen) => {
    for (const p of new Set(live[i].p)) {
      if (!goal[p] || seen.has(p)) continue; seen.add(p);
      if (held[p].length < goal[p]) { held[p].push(i); return true; }
      for (let k = 0; k < held[p].length; k++) if (put(held[p][k], seen)) { held[p][k] = i; return true; }
    }
    return false;
  };
  live.forEach((u, i) => { if (!put(i, new Set())) out.push(u); });
  return out;
}
