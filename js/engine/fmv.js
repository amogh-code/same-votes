// Fair majority voting (Michel Balinski, 2008).
//
// Every constituency still elects exactly one member, and every party still
// ends up with its proportional number of seats. Each party gets one
// multiplier, the same everywhere, and a constituency goes to the candidate
// whose votes times multiplier is largest. The multipliers are the ones that
// make the party totals come out right.
//
// Finding them is an assignment problem: among all ways to give each
// constituency one of its candidates with the party totals fixed, take the
// one with the largest product of winning votes. The multipliers fall out as
// the prices of that problem. It is solved exactly by shortest paths between
// parties that hold too many constituencies and parties that hold too few.

/**
 * @param {number[][]} votes   votes[constituency][party]
 * @param {number[]}   target  seats each party must end with (sum = constituencies)
 * @returns {{winner:number[], multiplier:number[], moved:number, local:number[]} | null}
 *   null when no assignment exists (a party stands in too few places).
 */
export function fairMajority(votes, target) {
  const n = votes.length, m = target.length;
  const L = votes.map(row => row.map(v => (v > 0 ? Math.log(v) : -Infinity)));
  const local = votes.map(row => { let b = 0; for (let p = 1; p < m; p++) if (row[p] > row[b]) b = p; return b; });
  const win = local.slice();
  const count = new Array(m).fill(0);
  for (const p of win) count[p]++;

  // Cheapest single constituency to hand from party a to party b.
  const edges = () => {
    const w = Array.from({ length: m }, () => new Array(m).fill(Infinity));
    const via = Array.from({ length: m }, () => new Array(m).fill(-1));
    for (let i = 0; i < n; i++) {
      const a = win[i], La = L[i][a];
      for (let b = 0; b < m; b++) {
        if (b === a) continue;
        const c = La - L[i][b];
        if (c < w[a][b]) { w[a][b] = c; via[a][b] = i; }
      }
    }
    return { w, via };
  };

  for (;;) {
    const over = [], under = [];
    for (let p = 0; p < m; p++) { if (count[p] > target[p]) over.push(p); else if (count[p] < target[p]) under.push(p); }
    if (!over.length || !under.length) break;
    const { w, via } = edges();
    const dist = new Array(m).fill(Infinity), prev = new Array(m).fill(-1);
    for (const p of over) dist[p] = 0;
    for (let k = 0; k < m; k++) {
      let changed = false;
      for (let a = 0; a < m; a++) if (dist[a] < Infinity) for (let b = 0; b < m; b++) {
        if (dist[a] + w[a][b] < dist[b] - 1e-12) { dist[b] = dist[a] + w[a][b]; prev[b] = a; changed = true; }
      }
      if (!changed) break;
    }
    let end = -1;
    for (const p of under) if (dist[p] < Infinity && (end < 0 || dist[p] < dist[end])) end = p;
    if (end < 0) return null;
    for (let b = end; prev[b] >= 0; b = prev[b]) win[via[prev[b]][b]] = b;
    // The walk starts at a party holding too many and stops at one holding too few.
    let start = end; while (prev[start] >= 0) start = prev[start];
    count[start]--; count[end]++;
  }

  // Multipliers: log-prices that make each winner the best offer in its constituency.
  const { w } = edges();
  const lo = new Array(m).fill(0);
  for (let k = 0; k < m; k++) for (let a = 0; a < m; a++) if (target[a] > 0) for (let b = 0; b < m; b++) {
    if (lo[a] + w[a][b] < lo[b]) lo[b] = lo[a] + w[a][b];
  }
  const lead = target.reduce((b, t, p) => (t > target[b] ? p : b), 0);
  const multiplier = lo.map((x, p) => (target[p] > 0 ? Math.exp(x - lo[lead]) : 0));
  return { winner: win, multiplier, local, moved: win.reduce((t, p, i) => t + (p !== local[i] ? 1 : 0), 0) };
}
