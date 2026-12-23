// Ways of asking "if only these candidates were standing, who would each
// ballot count for?" Every single-winner rule below is written against that
// one question, so the same counting code runs on real ranked ballots and on
// modelled ones.

/**
 * Real ranked ballots.
 * @param {number} n  number of candidates
 * @param {{w:number, r:number[]}[]} piles  identical ballots bundled together:
 *        w ballots, each ranking the candidates in r from first choice down
 */
export function realBallots(n, piles) {
  let total = 0;
  for (const b of piles) if (b.r.length) total += b.w;
  return {
    n, total, piles, real: true,
    tally(active) {
      const votes = new Array(n).fill(0);
      let spent = 0;
      for (const b of piles) {
        if (!b.r.length) continue;
        let i = 0;
        while (i < b.r.length && !active[b.r[i]]) i++;
        if (i < b.r.length) votes[b.r[i]] += b.w; else spent += b.w;
      }
      return { votes, spent };
    },
  };
}

/**
 * Modelled second choices.
 *
 * Only first choices are known. The voters of candidate o are assumed to rank
 * everyone else at random with weights W[o][c]: whenever their current
 * candidate is out, they move to a remaining candidate c with probability
 * W[o][c] divided by the sum over everyone still in, plus `spent[o]` for
 * voters who ranked nobody else. (This is the Plackett-Luce model. Its useful
 * property is that the answer depends only on who is left, not on the order
 * the others went out, so expected tallies are exact and no sampling is
 * needed.)
 *
 * @param {number[]} first   first-choice votes
 * @param {(o:number,c:number)=>number} weight
 * @param {(o:number)=>number} [spent]  share of o's voters who stop at one choice
 */
export function modelledBallots(first, weight, spent = () => 0) {
  const n = first.length;
  const total = first.reduce((a, b) => a + b, 0);
  const W = first.map((_, o) => first.map((_, c) => (o === c ? 0 : Math.max(0, weight(o, c)))));
  const S = first.map((_, o) => Math.min(1, Math.max(0, spent(o))));
  return {
    n, total, real: false, first,
    tally(active) {
      const votes = new Array(n).fill(0);
      let gone = 0;
      for (let o = 0; o < n; o++) {
        const v = first[o];
        if (!v) continue;
        if (active[o]) { votes[o] += v; continue; }
        let t = 0;
        const row = W[o];
        for (let c = 0; c < n; c++) if (active[c]) t += row[c];
        if (t <= 0) { gone += v; continue; }
        const move = v * (1 - S[o]);
        gone += v - move;
        for (let c = 0; c < n; c++) if (active[c] && row[c]) votes[c] += move * row[c] / t;
      }
      return { votes, spent: gone };
    },
  };
}
