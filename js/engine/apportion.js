// Turning vote totals into seats: divisor methods and quota methods.
//
// Every function here is pure. Votes are non-negative numbers, one per party,
// and results come back in the same order.

/**
 * Divisor methods. `num(k)/den` is the divisor used for a party's (k+1)-th
 * seat. Divisors are kept as whole numbers so that two quotients can be
 * compared exactly by cross-multiplication (no rounding, so real ties are
 * seen as ties).
 */
export const DIVISORS = {
  dhondt: { label: "D'Hondt", also: 'Jefferson', num: k => k + 1, den: 1, round: 'down' },
  saintelague: { label: 'Sainte-Laguë', also: 'Webster', num: k => 2 * k + 1, den: 2, round: 'nearest' },
  modified: { label: 'Modified Sainte-Laguë (1.4)', also: 'Norway, Nepal', num: k => (k === 0 ? 14 : 10 * (2 * k + 1)), den: 20, round: 'nearest' },
  nordic12: { label: 'Modified Sainte-Laguë (1.2)', also: 'Sweden since 2018', num: k => (k === 0 ? 12 : 10 * (2 * k + 1)), den: 20, round: 'nearest' },
  adams: { label: 'Adams', also: 'smallest divisors', num: k => k, den: 1, round: 'up' },
};

export const QUOTAS = {
  hare: { label: 'Hare largest remainder', quota: (v, s) => v / s },
  droop: { label: 'Droop largest remainder', quota: (v, s) => Math.floor(v / (s + 1)) + 1 },
  hagenbach: { label: 'Hagenbach-Bischoff largest remainder', quota: (v, s) => v / (s + 1) },
};

export const sum = xs => { let t = 0; for (const x of xs) t += x; return t; };

/** Is a/b greater than c/d, with b and d possibly zero (meaning infinity)? */
function cmpFrac(a, b, c, d) {
  if (b === 0 && d === 0) return a - c;
  if (b === 0) return a > 0 ? 1 : -1;
  if (d === 0) return c > 0 ? -1 : 1;
  return a * d - c * b;
}

/**
 * Highest-averages allocation.
 *
 * @param {number[]} votes   votes per party
 * @param {number}   seats   seats to hand out in total (including `initial`)
 * @param {object}   [opt]
 * @param {string}   [opt.method='dhondt']  key of DIVISORS
 * @param {number[]} [opt.initial]  seats a party already holds; it starts its
 *        divisor row from there (this is how Scottish and Welsh top-up works)
 * @param {number[]} [opt.cap]  most seats a party may hold
 * @returns {{seats:number[], order:{p:number,k:number,q:number}[], price:number, tie:number[]|null}}
 *   `order` lists the seats in the sequence they were won. `price` is a number
 *   of votes that "one seat costs": dividing every party's votes by it and
 *   rounding gives the same answer. `tie` names parties level on the last seat.
 */
export function divisor(votes, seats, opt = {}) {
  const m = DIVISORS[opt.method || 'dhondt'];
  if (!m) throw new Error('Unknown divisor method ' + opt.method);
  const n = votes.length;
  const held = opt.initial ? opt.initial.slice() : new Array(n).fill(0);
  const cap = opt.cap || null;
  const order = [];
  let left = seats - sum(held);
  let tie = null, last = null;

  const best = () => {
    let b = -1, same = null;
    for (let p = 0; p < n; p++) {
      if (!(votes[p] > 0)) continue;
      if (cap && held[p] >= cap[p]) continue;
      if (b < 0) { b = p; same = null; continue; }
      const c = cmpFrac(votes[p], m.num(held[p]), votes[b], m.num(held[b]));
      if (c > 0) { b = p; same = null; }
      else if (c === 0) {
        // Level quotients: the party with more votes goes first, as most
        // electoral laws say; equal votes are a genuine tie.
        (same ||= [b]).push(p);
        if (votes[p] > votes[b]) b = p;
      }
    }
    return { b, same };
  };

  while (left > 0) {
    const { b, same } = best();
    if (b < 0) break;
    const d = m.num(held[b]);
    order.push({ p: b, k: held[b], q: d === 0 ? Infinity : votes[b] * m.den / d });
    last = { b, same };
    held[b]++;
    left--;
  }
  if (last && last.same) {
    const level = last.same.filter(p => p === last.b ||
      cmpFrac(votes[p], m.num(held[p]), votes[last.b], m.num(held[last.b] - 1)) === 0);
    if (level.length > 1) tie = level;
  }

  // Any price between the last winning quotient and the best losing one works.
  let price = 0;
  if (order.length) {
    const lo = best();
    const hiQ = Math.min(...order.map(o => o.q).filter(Number.isFinite), Infinity);
    const loQ = lo.b < 0 ? 0 : votes[lo.b] * m.den / m.num(held[lo.b]);
    price = Number.isFinite(hiQ) ? (hiQ + Math.min(loQ, hiQ)) / 2 : loQ;
  }
  return { seats: held, order, price, tie, unfilled: Math.max(0, left) };
}

/** Largest-remainder allocation. */
export function largestRemainder(votes, seats, opt = {}) {
  const Q = QUOTAS[opt.quota || 'hare'];
  if (!Q) throw new Error('Unknown quota ' + opt.quota);
  const total = sum(votes);
  const n = votes.length;
  if (!(total > 0) || seats <= 0) return { seats: new Array(n).fill(0), quota: 0, remainders: new Array(n).fill(0), tie: null };
  const quota = Q.quota(total, seats);
  // Work in whole numbers for the exact quotas so no seat hangs on a rounding error.
  const exact = opt.quota === 'droop' ? null : (opt.quota === 'hagenbach' ? seats + 1 : seats);
  const out = [], rem = [];
  for (const v of votes) {
    if (exact) {
      const x = v * exact;
      const s = Math.floor(x / total);
      out.push(s); rem.push(x - s * total);
    } else {
      const s = Math.floor(v / quota);
      out.push(s); rem.push(v - s * quota);
    }
  }
  let left = seats - sum(out);
  const idx = votes.map((_, i) => i).filter(i => votes[i] > 0)
    .sort((a, b) => rem[b] - rem[a] || votes[b] - votes[a] || a - b);
  let tie = null;
  if (left > 0 && left < idx.length) {
    const a = idx[left - 1], b = idx[left];
    if (rem[a] === rem[b] && votes[a] === votes[b]) tie = idx.filter(i => rem[i] === rem[a] && votes[i] === votes[a]);
  }
  for (let i = 0; left > 0 && idx.length; i++, left--) out[idx[i % idx.length]]++;
  // Hagenbach-Bischoff can hand out one seat too many on an exact tie.
  while (left < 0) {
    const i = idx.filter(j => out[j] > 0).sort((a, b) => rem[a] - rem[b] || votes[a] - votes[b])[0];
    out[i]--; left++;
  }
  const scale = exact ? exact : 1;
  return { seats: out, quota, remainders: rem.map(r => r / scale), tie };
}

/** One entry point for both families. */
export function apportion(votes, seats, opt = {}) {
  const method = opt.method || 'dhondt';
  if (method in DIVISORS) return divisor(votes, seats, opt);
  if (method in QUOTAS) return largestRemainder(votes, seats, { ...opt, quota: method });
  throw new Error('Unknown apportionment method ' + method);
}

/**
 * Which parties clear a legal threshold?
 * @param {number[]} votes
 * @param {object} o  {share: 0.05, base?: total votes to measure against,
 *                     exempt?: boolean[] parties let through regardless}
 */
export function clears(votes, o = {}) {
  const base = o.base ?? sum(votes);
  const share = o.share || 0;
  return votes.map((v, i) => v > 0 && ((o.exempt && o.exempt[i]) || v >= share * base));
}
