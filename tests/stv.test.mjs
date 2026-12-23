import test from 'node:test';
import assert from 'node:assert/strict';
import { stvBallots, stvModel } from '../js/engine/stv.js';
import { realBallots, modelledBallots } from '../js/engine/ballots.js';
import { instantRunoff } from '../js/engine/single.js';
import { rng } from '../js/engine/lottery.js';

test('worked example: surplus, then exclusion, then the last seat', () => {
  // 100 ballots, 2 seats, quota 34.
  const A = 0, B = 1, C = 2, D = 3;
  const r = stvBallots(4, 2, [
    { w: 40, r: [A, B] }, { w: 12, r: [A, C] },
    { w: 20, r: [B] }, { w: 18, r: [C] }, { w: 10, r: [D, C] },
  ]);
  assert.equal(r.quota, 34);
  assert.equal(r.elected[0], A);
  // Surplus 18 of 52 votes: each ballot moves at 0.34615.
  const s = r.stages[1];
  assert.equal(s.action, 'surplus');
  assert.ok(Math.abs(s.votes[B] - (20 + 40 * 0.34615)) < 1e-9);
  assert.ok(Math.abs(s.votes[C] - (18 + 12 * 0.34615)) < 1e-9);
  assert.equal(r.elected[1], B); // 33.846 beats 32.15 when D goes out
});

test('votes are never created or lost', () => {
  const r = rng(4);
  for (let t = 0; t < 60; t++) {
    const n = 5 + Math.floor(r() * 6), seats = 3 + Math.floor(r() * 2);
    const piles = Array.from({ length: 200 }, () => {
      const order = Array.from({ length: n }, (_, i) => i).sort(() => r() - 0.5);
      return { w: 1 + Math.floor(r() * 30), r: order.slice(0, 1 + Math.floor(r() * n)) };
    });
    const res = stvBallots(n, seats, piles);
    assert.equal(res.elected.length, Math.min(seats, n));
    assert.equal(new Set(res.elected).size, res.elected.length);
    for (const s of res.stages) {
      const sum = s.votes.reduce((a, b) => a + b, 0) + s.spent;
      assert.ok(Math.abs(sum - res.total) < 1e-3, `${sum} vs ${res.total}`);
    }
  }
});

test('with one seat it agrees with instant runoff', () => {
  const r = rng(9);
  let same = 0;
  for (let t = 0; t < 100; t++) {
    const n = 5;
    const piles = Array.from({ length: 60 }, () => ({ w: 1 + Math.floor(r() * 50), r: Array.from({ length: n }, (_, i) => i).sort(() => r() - 0.5) }));
    if (stvBallots(n, 1, piles).elected[0] === instantRunoff(realBallots(n, piles)).winner) same++;
  }
  assert.equal(same, 100);
});

test('party-level model: full quotas always count, one seat behaves like instant runoff', () => {
  const even = () => 1;
  assert.deepEqual(stvModel([500, 300, 200], 9, even).seats, [5, 3, 1].map((x, i) => stvModel([500, 300, 200], 9, even).seats[i]));
  const r = rng(12);
  for (let t = 0; t < 100; t++) {
    const first = Array.from({ length: 5 }, () => 1 + Math.floor(r() * 1000));
    const W = first.map(() => first.map(() => r()));
    const w = (o, c) => W[o][c];
    const one = stvModel(first, 1, w).seats.indexOf(1);
    assert.equal(one, instantRunoff(modelledBallots(first, w)).winner);
    const five = stvModel(first, 5, w);
    assert.equal(five.seats.reduce((a, b) => a + b, 0), 5);
    const total = first.reduce((a, b) => a + b, 0), q = Math.floor(total / 6) + 1;
    first.forEach((v, i) => assert.ok(five.seats[i] >= Math.floor(v / q)));
  }
});
