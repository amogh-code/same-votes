// Single transferable vote.
//
// `stvBallots` counts real ranked ballots with the Weighted Inclusive Gregory
// Method, following the Scottish Local Government Elections Order 2011: Droop
// quota, every ballot of an elected candidate moves on at a reduced value,
// values cut (not rounded) to five decimal places.
//
// `stvModel` is for elections where only party totals are known.

const UNIT = 100000; // one whole vote, in the five-decimal units the law uses

/** floor(a*b/c) for whole numbers whose product stays below 2^53. */
function mulDiv(a, b, c) {
  const x = a * b;
  let q = Math.floor(x / c);
  while (q * c > x) q--;
  while ((q + 1) * c <= x) q++;
  return q;
}

/**
 * @param {number} n      candidates
 * @param {number} seats
 * @param {{w:number,r:number[]}[]} piles
 * @returns {{elected:number[], quota:number, stages:object[], lots:number}}
 *   `stages` holds the running totals after each step, in votes.
 *   `lots` counts ties the law would settle by drawing lots.
 */
export function stvBallots(n, seats, piles) {
  // state: 0 standing, 1 elected, 2 excluded
  const state = new Array(n).fill(0);
  const at = Array.from({ length: n }, () => []); // bundles held by each candidate
  let total = 0;
  for (const b of piles) {
    if (!b.r.length) continue;
    total += b.w;
    at[b.r[0]].push({ w: b.w, r: b.r, i: 0, val: UNIT });
  }
  const quota = Math.floor(total / (seats + 1)) + 1;
  const Q = quota * UNIT;
  const votes = at.map(bs => bs.reduce((t, b) => t + b.w * b.val, 0));
  let spent = 0;
  const elected = [];
  const history = [];
  const stages = [];
  const pending = []; // elected, surplus not yet moved
  let lots = 0;

  const snap = (action, who, moved) => {
    history.push(votes.slice());
    stages.push({ action, who, moved, votes: votes.map(v => v / UNIT), spent: spent / UNIT, state: state.slice(), elected: elected.slice() });
  };

  // Separate level candidates by the most recent earlier stage at which they differed.
  const earlier = (a, b) => {
    for (let k = history.length - 2; k >= 0; k--) if (history[k][a] !== history[k][b]) return history[k][a] - history[k][b];
    return 0;
  };

  const declare = () => {
    const winners = [];
    for (let c = 0; c < n; c++) if (state[c] === 0 && votes[c] >= Q) winners.push(c);
    winners.sort((a, b) => votes[b] - votes[a] || -earlier(a, b));
    for (const c of winners) {
      state[c] = 1; elected.push(c);
      if (votes[c] > Q) pending.push(c);
    }
  };

  const move = (c, valueOf) => {
    const moved = new Array(n).fill(0);
    let lost = 0;
    const keep = [];
    for (const b of at[c]) {
      const val = valueOf(b);
      let i = b.i + 1;
      while (i < b.r.length && state[b.r[i]] !== 0) i++;
      if (i < b.r.length) {
        const d = b.r[i];
        if (val > 0) { at[d].push({ w: b.w, r: b.r, i, val }); votes[d] += b.w * val; moved[d] += b.w * val; }
      } else lost += b.w * val;
    }
    at[c] = keep;
    return { moved: moved.map(v => v / UNIT), lost };
  };

  const standing = () => state.reduce((t, s) => t + (s === 0 ? 1 : 0), 0);
  const finish = () => {
    if (elected.length >= seats) return true;
    if (standing() <= seats - elected.length) {
      const rest = [];
      for (let c = 0; c < n; c++) if (state[c] === 0) rest.push(c);
      rest.sort((a, b) => votes[b] - votes[a] || -earlier(a, b));
      for (const c of rest) { state[c] = 1; elected.push(c); }
      if (rest.length) stages.push({ action: 'fill', who: rest, moved: null, votes: votes.map(v => v / UNIT), spent: spent / UNIT, state: state.slice(), elected: elected.slice() });
      return true;
    }
    return false;
  };

  declare();
  snap('first', -1, null);
  while (!finish()) {
    if (pending.length) {
      // Largest surplus first.
      pending.sort((a, b) => votes[b] - votes[a] || -earlier(a, b));
      if (pending.length > 1 && votes[pending[0]] === votes[pending[1]] && earlier(pending[0], pending[1]) === 0) lots++;
      const c = pending.shift();
      const T = votes[c], S = T - Q;
      const { moved, lost } = move(c, b => mulDiv(S, b.val, T));
      const passed = moved.reduce((a, b) => a + b, 0) * UNIT;
      votes[c] = Q;
      spent += S - Math.round(passed); // unlisted next choices, plus the crumbs lost to cutting decimals
      void lost;
      declare();
      snap('surplus', c, moved);
    } else {
      let low = -1;
      for (let c = 0; c < n; c++) {
        if (state[c] !== 0) continue;
        if (low < 0) { low = c; continue; }
        if (votes[c] < votes[low]) low = c;
        else if (votes[c] === votes[low]) {
          const e = earlier(c, low);
          if (e < 0) low = c; else if (e === 0) lots++;
        }
      }
      state[low] = 2;
      const { moved, lost } = move(low, b => b.val);
      votes[low] = 0;
      spent += lost;
      declare();
      snap('exclude', low, moved);
    }
  }
  return { elected: elected.slice(0, seats), quota, stages, lots, total };
}

/**
 * STV when only party totals are known. Each party stands as many candidates
 * as it could win and its voters stay loyal to its own list first; what is
 * left over after full quotas behaves like one more candidate. Second choices
 * between parties come from the same weights as `modelledBallots`.
 *
 * @param {number[]} first   votes by party
 * @param {number}   seats
 * @param {(o:number,c:number)=>number} weight
 * @param {object}   [opt]   {spent(o), cap[]: most seats a party can take}
 */
export function stvModel(first, seats, weight, opt = {}) {
  const n = first.length;
  const total = first.reduce((a, b) => a + b, 0);
  const quota = Math.floor(total / (seats + 1)) + 1;
  const spentOf = opt.spent || (() => 0);
  const cap = opt.cap || new Array(n).fill(seats);
  const hold = first.map((v, o) => first.map((_, c) => (o === c ? v : 0))); // hold[origin][party]
  const active = first.map(v => v > 0);
  const won = new Array(n).fill(0);
  const steps = [];
  let left = seats;
  const votesOf = c => { let t = 0; for (let o = 0; o < n; o++) t += hold[o][c]; return t; };

  const passOn = (c, share) => {
    // Send `share` of what c holds to the next choices.
    for (let o = 0; o < n; o++) {
      const v = hold[o][c] * share;
      if (!v) continue;
      hold[o][c] -= v;
      let t = 0;
      for (let d = 0; d < n; d++) if (active[d] && d !== c) t += o === d ? 0 : Math.max(0, weight(o, d));
      if (t <= 0) continue;
      const go = v * (1 - spentOf(o));
      for (let d = 0; d < n; d++) if (active[d] && d !== c && d !== o) hold[o][d] += go * Math.max(0, weight(o, d)) / t;
    }
  };

  for (let guard = 0; left > 0 && guard < 10 * (n + seats); guard++) {
    let c = -1, cv = 0;
    for (let i = 0; i < n; i++) if (active[i]) { const v = votesOf(i); if (c < 0 || v > cv) { c = i; cv = v; } }
    if (c < 0) break;
    if (cv >= quota) {
      won[c]++; left--;
      const f = (cv - quota) / cv;
      for (let o = 0; o < n; o++) hold[o][c] *= f;
      steps.push({ action: 'elect', who: c, votes: cv });
      if (won[c] >= cap[c]) { active[c] = false; passOn(c, 1); }
      continue;
    }
    const alive = [];
    for (let i = 0; i < n; i++) if (active[i]) alive.push(i);
    if (alive.length <= left) {
      alive.sort((a, b) => votesOf(b) - votesOf(a));
      for (const i of alive) if (left > 0 && won[i] < cap[i]) { won[i]++; left--; steps.push({ action: 'fill', who: i, votes: votesOf(i) }); }
      for (let k = 0; left > 0 && k < 1000; k++) {
        const i = alive[k % alive.length];
        if (won[i] < cap[i]) { won[i]++; left--; }
        else if (alive.every(j => won[j] >= cap[j])) break;
      }
      break;
    }
    let low = alive[0];
    for (const i of alive) if (votesOf(i) < votesOf(low)) low = i;
    active[low] = false;
    steps.push({ action: 'exclude', who: low, votes: votesOf(low) });
    passOn(low, 1);
  }
  return { seats: won, quota, steps, unfilled: left };
}
