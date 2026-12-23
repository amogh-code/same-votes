// Standard ways of describing the gap between votes and seats.
import { sum } from './apportion.js';

const shares = xs => { const t = sum(xs) || 1; return xs.map(x => x / t); };

/** Gallagher's least squares index, 0 to 100. 0 means seats match votes exactly. */
export function gallagher(votes, seats) {
  const v = shares(votes), s = shares(seats);
  return 100 * Math.sqrt(0.5 * v.reduce((t, x, i) => t + (x - s[i]) ** 2, 0));
}

/** Loosemore-Hanby index: the share of seats that sit with a different party
 *  than exact proportion would give. */
export function loosemoreHanby(votes, seats) {
  const v = shares(votes), s = shares(seats);
  return 100 * 0.5 * v.reduce((t, x, i) => t + Math.abs(x - s[i]), 0);
}

/** Effective number of parties (Laakso and Taagepera, 1979). */
export function effectiveParties(xs) {
  const s = shares(xs);
  const h = s.reduce((t, x) => t + x * x, 0);
  return h ? 1 / h : 0;
}

/** Seats needed to outvote everyone else. */
export const majorityOf = size => Math.floor(size / 2) + 1;

/**
 * Banzhaf power: of all the coalitions a party could tip from losing to
 * winning, what share are its own? Counted exactly by dynamic programming.
 */
export function banzhaf(seats, quota = majorityOf(sum(seats))) {
  const size = sum(seats);
  const ways = new Float64Array(size + 1); ways[0] = 1;
  for (const s of seats) if (s) for (let k = size; k >= s; k--) ways[k] += ways[k - s];
  const swings = seats.map(s => {
    if (!s) return 0;
    const w = new Float64Array(size + 1); // coalitions without this party
    for (let k = 0; k <= size; k++) w[k] = ways[k] - (k >= s ? w[k - s] : 0);
    let t = 0;
    for (let k = Math.max(0, quota - s); k < quota; k++) t += w[k];
    return t;
  });
  const all = sum(swings) || 1;
  return swings.map(x => x / all);
}
