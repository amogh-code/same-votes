// One seat, one winner. Each function takes a ballot source from ballots.js
// and returns who wins plus enough detail to draw the count.

const EPS = 1e-9;

function top(votes, active) {
  let b = -1, level = [];
  for (let i = 0; i < votes.length; i++) {
    if (active && !active[i]) continue;
    if (b < 0 || votes[i] > votes[b] + EPS) { b = i; level = [i]; }
    else if (Math.abs(votes[i] - votes[b]) <= EPS) level.push(i);
  }
  return { b, level };
}

const everyone = n => new Array(n).fill(true);

/** First past the post: most first choices wins. */
export function plurality(src) {
  const { votes } = src.tally(everyone(src.n));
  const { b, level } = top(votes);
  return { winner: b, votes, tie: level.length > 1 ? level : null, majority: votes[b] * 2 > src.total };
}

/**
 * Two rounds. Someone with more than half wins outright; otherwise the top
 * two meet again and everyone else's voters choose between them.
 */
export function runoff(src) {
  const n = src.n;
  const { votes } = src.tally(everyone(n));
  const rank = votes.map((_, i) => i).sort((a, b) => votes[b] - votes[a] || a - b);
  const rounds = [{ votes, spent: 0 }];
  if (n === 1 || votes[rank[0]] * 2 > src.total) return { winner: rank[0], rounds, finalists: [rank[0]], decided: 1, tie: null };
  const active = new Array(n).fill(false);
  active[rank[0]] = active[rank[1]] = true;
  const second = src.tally(active);
  rounds.push(second);
  const { b, level } = top(second.votes, active);
  return { winner: b, rounds, finalists: [rank[0], rank[1]], decided: 2, tie: level.length > 1 ? level : null };
}

/**
 * Instant runoff (ranked choice, alternative vote, preferential voting).
 * The last-placed candidate goes out, their ballots move to the next choice,
 * and so on until someone holds more than half of the ballots still in play.
 *
 * @param {object} [opt] {full: true} keeps going until two are left, the way
 *        Australian returning officers do, even after someone has passed half.
 */
export function instantRunoff(src, opt = {}) {
  const n = src.n;
  const active = everyone(n);
  const rounds = [];
  const out = [];
  let tie = null, winner = -1, decided = 0;
  for (let left = n; ; left--) {
    const t = src.tally(active);
    rounds.push({ ...t, out: null });
    const { b, level } = top(t.votes, active);
    const live = src.total - t.spent;
    if (winner < 0 && (t.votes[b] * 2 > live + EPS || left <= 1)) { winner = b; decided = rounds.length; }
    if (left <= 2 && winner < 0) { winner = b; decided = rounds.length; if (level.length > 1) tie = level; }
    if (winner >= 0 && (!opt.full || left <= 2)) break;
    // Who goes out? Fewest votes; level candidates are separated by the
    // earliest round in which they differed, then by first choices.
    let low = -1;
    for (let i = 0; i < n; i++) {
      if (!active[i]) continue;
      if (low < 0) { low = i; continue; }
      const d = t.votes[i] - t.votes[low];
      if (d < -EPS) low = i;
      else if (Math.abs(d) <= EPS) {
        let k = rounds.length - 2;
        while (k >= 0 && Math.abs(rounds[k].votes[i] - rounds[k].votes[low]) <= EPS) k--;
        if (k >= 0 ? rounds[k].votes[i] < rounds[k].votes[low] : false) low = i;
      }
    }
    active[low] = false;
    out.push(low);
    rounds[rounds.length - 1].out = low;
  }
  return { winner, rounds, out, decided, tie };
}

/** Head-to-head table: beats[i][j] = ballots preferring i to j. */
export function headToHead(src) {
  const n = src.n;
  const m = Array.from({ length: n }, () => new Array(n).fill(0));
  if (src.real) {
    // One pass over the ballots is far quicker than n² tallies.
    const seen = new Array(n);
    for (const b of src.piles) {
      seen.fill(false);
      for (const c of b.r) {
        seen[c] = true;
        for (let j = 0; j < n; j++) if (!seen[j]) m[c][j] += b.w;
      }
    }
    return m;
  }
  const active = new Array(n).fill(false);
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
    active[i] = active[j] = true;
    const { votes } = src.tally(active);
    m[i][j] = votes[i]; m[j][i] = votes[j];
    active[i] = active[j] = false;
  }
  return m;
}

/** The candidate who beats every other one head to head, if there is one. */
export function condorcet(src, table = headToHead(src)) {
  const n = src.n;
  const wins = table.map((row, i) => row.reduce((t, v, j) => t + (j !== i && v > table[j][i] + EPS ? 1 : 0), 0));
  let winner = wins.findIndex(w => w === n - 1);
  if (n === 1) winner = 0;
  return { winner, wins, table, cycle: winner < 0 };
}

/**
 * Condorcet with a fallback for the rare cycle: the candidate whose worst
 * head-to-head defeat is the smallest (minimax).
 */
export function condorcetOrMinimax(src) {
  const c = condorcet(src);
  if (c.winner >= 0) return c;
  const worst = c.table.map((row, i) => Math.max(...row.map((v, j) => (j === i ? -Infinity : c.table[j][i] - v))));
  let b = 0;
  for (let i = 1; i < worst.length; i++) if (worst[i] < worst[b] - EPS) b = i;
  return { ...c, winner: b, worst };
}

/**
 * Borda count: a point for every candidate ranked below you on every ballot.
 * On a ballot that stops early, everyone left off counts as ranked below
 * everyone listed, and the unlisted share nothing between them.
 */
export function borda(src, table = headToHead(src)) {
  const points = table.map(row => row.reduce((a, b) => a + b, 0));
  const { b, level } = top(points);
  return { winner: b, points, tie: level.length > 1 ? level : null };
}
