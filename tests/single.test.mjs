import test from 'node:test';
import assert from 'node:assert/strict';
import { realBallots, modelledBallots } from '../js/engine/ballots.js';
import { plurality, runoff, instantRunoff, condorcet, condorcetOrMinimax, borda, headToHead } from '../js/engine/single.js';

// The classic 55-voter profile (Malkevitch) in which five rules pick five
// different winners from the same ballots.
const A = 0, B = 1, C = 2, D = 3, E = 4;
const classic = realBallots(5, [
  { w: 18, r: [A, D, E, C, B] },
  { w: 12, r: [B, E, D, C, A] },
  { w: 10, r: [C, B, E, D, A] },
  { w: 9, r: [D, C, E, B, A] },
  { w: 4, r: [E, B, D, C, A] },
  { w: 2, r: [E, C, D, B, A] },
]);

test('five rules, five winners, one set of ballots', () => {
  assert.equal(plurality(classic).winner, A);
  assert.equal(runoff(classic).winner, B);
  assert.equal(instantRunoff(classic).winner, C);
  assert.equal(borda(classic).winner, D);
  assert.equal(condorcet(classic).winner, E);
  assert.deepEqual(borda(classic).points, [72, 101, 107, 136, 134]);
});

test('Tennessee capital example', () => {
  const t = realBallots(4, [
    { w: 42, r: [0, 1, 2, 3] }, { w: 26, r: [1, 2, 3, 0] },
    { w: 15, r: [2, 3, 1, 0] }, { w: 17, r: [3, 2, 1, 0] },
  ]);
  assert.equal(plurality(t).winner, 0);       // Memphis
  assert.equal(instantRunoff(t).winner, 3);   // Knoxville
  assert.equal(condorcet(t).winner, 1);       // Nashville
  assert.equal(borda(t).winner, 1);           // Nashville
});

test('a rock-paper-scissors electorate has no Condorcet winner', () => {
  const t = realBallots(3, [{ w: 5, r: [0, 1, 2] }, { w: 4, r: [1, 2, 0] }, { w: 3, r: [2, 0, 1] }]);
  assert.equal(condorcet(t).cycle, true);
  assert.ok(condorcetOrMinimax(t).winner >= 0);
});

test('ballots that run out are counted as spent, not handed on', () => {
  const t = realBallots(3, [{ w: 40, r: [0] }, { w: 35, r: [1] }, { w: 25, r: [2] }]);
  const r = instantRunoff(t);
  assert.equal(r.winner, 0);
  assert.equal(r.rounds.at(-1).spent, 25);
});

test('modelled ballots: tallies conserve votes and ignore elimination order', () => {
  const first = [400, 300, 200, 100];
  const w = [[0, 1, 2, 3], [1, 0, 5, 1], [4, 1, 0, 1], [1, 1, 1, 0]];
  const src = modelledBallots(first, (o, c) => w[o][c], o => [0, 0.1, 0.2, 0.5][o]);
  const t = src.tally([true, true, false, false]);
  assert.ok(Math.abs(t.votes.reduce((a, b) => a + b, 0) + t.spent - 1000) < 1e-9);
  assert.ok(Math.abs(t.votes[0] - (400 + 160 * 4 / 5 + 50 / 2)) < 1e-9);
  const h = headToHead(src);
  assert.ok(Math.abs(h[0][1] - t.votes[0]) < 1e-9);
});

test('modelled and sampled ballots agree', () => {
  // Draw explicit rankings from the same weights and count them for real.
  let s = 7; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647;
  const first = [360, 330, 210, 100], n = 4;
  const w = [[0, 2, 1, 1], [1, 0, 3, 1], [1, 4, 0, 1], [2, 1, 1, 0]];
  const piles = [];
  for (let o = 0; o < n; o++) for (let i = 0; i < first[o] * 200; i++) {
    const r = [o], left = [0, 1, 2, 3].filter(c => c !== o);
    while (left.length) {
      let t = left.reduce((a, c) => a + w[o][c], 0) * rnd(), k = 0;
      while ((t -= w[o][left[k]]) > 0 && k < left.length - 1) k++;
      r.push(left.splice(k, 1)[0]);
    }
    piles.push({ w: 1, r });
  }
  const real = realBallots(n, piles), model = modelledBallots(first, (o, c) => w[o][c]);
  for (const act of [[true, true, false, false], [false, true, true, false], [true, false, true, true]]) {
    const a = real.tally(act).votes.map(x => x / 200), b = model.tally(act).votes;
    a.forEach((x, i) => assert.ok(Math.abs(x - b[i]) < 6, `${x} vs ${b[i]}`));
  }
  assert.equal(instantRunoff(real).winner, instantRunoff(model).winner);
});
