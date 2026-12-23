// Mixed systems: some members sit for a constituency, the rest come from lists.
import { divisor, apportion, clears, sum } from './apportion.js';

/**
 * New Zealand (Electoral Act 1993, ss 191-193).
 * Parties with 5% of the party vote or at least one electorate share 120
 * seats by Sainte-Laguë. A party that has already won more electorates than
 * its share keeps them all and the House grows (overhang).
 *
 * @param {object} e  {votes[], local[]: electorates won, solo?: boolean[]}
 *        `solo` marks independents, who have no list: their seats come off the 120.
 */
export function newZealand({ votes, local, solo = [] }, { seats = 120, threshold = 0.05, method = 'saintelague' } = {}) {
  const ok = clears(votes, { share: threshold, exempt: local.map((s, i) => s > 0 && !solo[i]) }).map((c, i) => c && !solo[i]);
  const outside = sum(local.filter((_, i) => !ok[i]));
  const alloc = divisor(votes.map((v, i) => (ok[i] ? v : 0)), seats - outside, { method });
  const total = alloc.seats.map((s, i) => (ok[i] ? Math.max(s, local[i]) : local[i]));
  return {
    seats: total, local: local.slice(), list: total.map((t, i) => t - local[i]),
    entitled: alloc.seats, overhang: total.map((t, i) => (ok[i] ? t - alloc.seats[i] : 0)),
    qualified: ok, size: sum(total), alloc,
  };
}

/**
 * Germany from 2025 (Federal Elections Act as amended in 2023, with the
 * three-constituency clause kept alive by the Constitutional Court in 2024).
 * 630 seats, no more overhang: seats go to parties, then to each party's
 * state lists, and constituency winners are seated in order of their vote
 * share until the state's seats run out. Some winners are left without one.
 *
 * @param {object} e {
 *   parties: n, second: number[state][party], winners: [{unit,state,party,share}], exempt: boolean[] }
 */
export function germany2025({ second, winners, exempt = [] }, { seats = 630, threshold = 0.05, clause = 3 } = {}) {
  const n = second[0].length;
  const national = new Array(n).fill(0);
  for (const row of second) row.forEach((v, p) => { national[p] += v; });
  const wins = new Array(n).fill(0);
  for (const w of winners) wins[w.party]++;
  const ok = clears(national, { share: threshold, exempt: national.map((_, p) => !!exempt[p] || wins[p] >= clause) });
  const top = divisor(national.map((v, p) => (ok[p] ? v : 0)), seats, { method: 'saintelague' });
  const byState = second.map(() => new Array(n).fill(0));
  for (let p = 0; p < n; p++) {
    if (!top.seats[p]) continue;
    const sub = divisor(second.map(row => row[p]), top.seats[p], { method: 'saintelague' });
    sub.seats.forEach((s, st) => { byState[st][p] = s; });
  }
  const seated = [], unseated = [];
  for (let st = 0; st < second.length; st++) for (let p = 0; p < n; p++) {
    const mine = winners.filter(w => w.state === st && w.party === p).sort((a, b) => b.share - a.share);
    mine.forEach((w, i) => (i < byState[st][p] ? seated : unseated).push(w));
  }
  const local = new Array(n).fill(0);
  for (const w of seated) local[w.party]++;
  return { seats: top.seats, byState, local, list: top.seats.map((s, p) => s - local[p]), qualified: ok, seated, unseated, alloc: top, size: sum(top.seats) };
}

/**
 * Additional member system (Scotland; Wales until 2021). In each region the
 * list seats go out by D'Hondt, with every party's row starting from the
 * constituencies it already holds there. No extra seats are ever added.
 *
 * @param {{votes:number[], local:number[], list:number}[]} regions
 */
export function additionalMember(regions, { method = 'dhondt', threshold = 0 } = {}) {
  const n = regions[0].votes.length;
  const list = new Array(n).fill(0), local = new Array(n).fill(0);
  const detail = regions.map(r => {
    const ok = clears(r.votes, { share: threshold });
    const a = divisor(r.votes.map((v, p) => (ok[p] ? v : 0)), sum(r.local) + r.list, { method, initial: r.local });
    a.seats.forEach((s, p) => { list[p] += s - r.local[p]; local[p] += r.local[p]; });
    return { ...a, list: a.seats.map((s, p) => s - r.local[p]) };
  });
  return { seats: list.map((s, p) => s + local[p]), list, local, detail, size: sum(list) + sum(local) };
}

/** Parallel voting (Japan): list seats are simply added on top. */
export function parallel(regions, { method = 'dhondt', threshold = 0 } = {}) {
  const n = regions[0].votes.length;
  const list = new Array(n).fill(0), local = new Array(n).fill(0);
  const detail = regions.map(r => {
    const ok = clears(r.votes, { share: threshold });
    const a = apportion(r.votes.map((v, p) => (ok[p] ? v : 0)), r.list, { method, cap: r.cap });
    a.seats.forEach((s, p) => { list[p] += s; });
    r.local.forEach((s, p) => { local[p] += s; });
    return a;
  });
  return { seats: list.map((s, p) => s + local[p]), list, local, detail, size: sum(list) + sum(local) };
}

/**
 * Proportional with a winner's bonus (Greece since 2020). The first party
 * gets 20 extra seats at 25% of the vote and one more for every further half
 * point, up to 50. The other seats are shared by largest remainder among
 * parties above 3%.
 */
export function greekBonus(votes, { seats = 300, threshold = 0.03, solo = [] } = {}) {
  const total = sum(votes);
  const ok = clears(votes, { share: threshold }).map((c, i) => c && !solo[i]);
  const lead = votes.reduce((b, v, i) => (ok[i] && (b < 0 || v > votes[b]) ? i : b), -1);
  const share = lead < 0 ? 0 : votes[lead] / total;
  const bonus = share < 0.25 ? 0 : Math.min(50, 20 + Math.floor((share - 0.25) / 0.005 + 1e-9));
  const v = votes.map((x, i) => (ok[i] ? x : 0));
  const pool = seats - bonus, base = sum(v);
  // Greek law: cut every party's exact share to whole seats, then give the
  // leftovers to the largest unused fractions.
  const a = apportion(v, pool, { method: 'hare' });
  const out = a.seats.slice();
  if (lead >= 0) out[lead] += bonus;
  return { seats: out, bonus, lead, qualified: ok, quota: base / pool };
}
