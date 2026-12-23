import test from 'node:test';
import assert from 'node:assert/strict';
import { fairMajority } from '../js/engine/fmv.js';
import { divisor } from '../js/engine/apportion.js';
import { rng } from '../js/engine/lottery.js';

const totals = V => V[0].map((_, p) => V.reduce((t, r) => t + r[p], 0));

function bruteForce(V, target) {
  const n = V.length, m = target.length;
  let best = -Infinity;
  const left = target.slice();
  (function go(i, val) {
    if (i === n) { best = Math.max(best, val); return; }
    for (let p = 0; p < m; p++) if (left[p] > 0 && V[i][p] > 0) { left[p]--; go(i + 1, val + Math.log(V[i][p])); left[p]++; }
  })(0, 0);
  return best;
}

test('matches an exhaustive search on small elections', () => {
  const r = rng(21);
  for (let t = 0; t < 120; t++) {
    const n = 4 + Math.floor(r() * 5), m = 2 + Math.floor(r() * 3);
    const V = Array.from({ length: n }, () => Array.from({ length: m }, () => 1 + Math.floor(r() * 1000)));
    const target = divisor(totals(V), n).seats;
    const res = fairMajority(V, target);
    const got = target.map((_, p) => res.winner.filter(w => w === p).length);
    assert.deepEqual(got, target);
    const val = res.winner.reduce((s, p, i) => s + Math.log(V[i][p]), 0);
    assert.ok(Math.abs(val - bruteForce(V, target)) < 1e-9);
  }
});

test('the multipliers explain every single result', () => {
  const r = rng(8);
  for (let t = 0; t < 40; t++) {
    const n = 200, m = 6, lean = Array.from({ length: m }, () => 0.2 + r());
    const V = Array.from({ length: n }, () => lean.map(x => 1 + Math.floor(x * r() * r() * 50000)));
    const target = divisor(totals(V), n, { method: 'saintelague' }).seats;
    const { winner, multiplier } = fairMajority(V, target);
    winner.forEach((w, i) => {
      const mine = V[i][w] * multiplier[w];
      V[i].forEach((v, p) => assert.ok(v * multiplier[p] <= mine * (1 + 1e-9), `constituency ${i}`));
    });
  }
});

test('says so when no assignment exists', () => {
  assert.equal(fairMajority([[10, 5], [10, 0], [10, 0]], [1, 2]), null);
});
