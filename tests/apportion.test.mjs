import test from 'node:test';
import assert from 'node:assert/strict';
import { divisor, largestRemainder, apportion, DIVISORS, sum, clears } from '../js/engine/apportion.js';
import { gallagher, loosemoreHanby, effectiveParties, banzhaf } from '../js/engine/metrics.js';
import { rng } from '../js/engine/lottery.js';

test('textbook example: 100k / 80k / 30k / 20k for 8 seats', () => {
  const v = [100000, 80000, 30000, 20000];
  assert.deepEqual(divisor(v, 8).seats, [4, 3, 1, 0]);
  assert.deepEqual(divisor(v, 8, { method: 'saintelague' }).seats, [3, 3, 1, 1]);
});

test('largest remainder: Hare and Droop differ on the same votes', () => {
  const v = [47000, 16000, 15900, 12000, 6000, 3100];
  assert.deepEqual(largestRemainder(v, 10).seats, [5, 2, 1, 1, 1, 0]);
  assert.deepEqual(largestRemainder(v, 10, { quota: 'droop' }).seats, [5, 2, 2, 1, 0, 0]);
});

test('Alabama paradox: one more seat in the house can cost a party one under Hare, never under a divisor method', () => {
  const v = [6, 6, 2];
  assert.deepEqual(largestRemainder(v, 10).seats, [4, 4, 2]);
  assert.deepEqual(largestRemainder(v, 11).seats, [5, 5, 1]);
});

test('divisor methods: right total, monotone in house size, and the price reproduces the seats', () => {
  const r = rng(11);
  const round = { down: Math.floor, up: Math.ceil, nearest: Math.round };
  for (let t = 0; t < 300; t++) {
    const n = 2 + Math.floor(r() * 9);
    const v = Array.from({ length: n }, () => 1 + Math.floor(r() ** 3 * 1e6));
    const s = n + Math.floor(r() * 200);
    for (const method of Object.keys(DIVISORS)) {
      const a = divisor(v, s, { method }), b = divisor(v, s + 1, { method });
      assert.equal(sum(a.seats), s);
      a.seats.forEach((x, i) => assert.ok(b.seats[i] >= x));
      if (!a.tie && (method === 'dhondt' || method === 'saintelague' || method === 'adams')) {
        assert.deepEqual(v.map(x => round[DIVISORS[method].round](x / a.price)), a.seats, method);
      }
    }
  }
});

test("D'Hondt never gives a party less than its rounded-down share", () => {
  const r = rng(5);
  for (let t = 0; t < 200; t++) {
    const v = Array.from({ length: 6 }, () => 1 + Math.floor(r() * 1e6)), s = 50;
    divisor(v, s).seats.forEach((x, i) => assert.ok(x >= Math.floor(v[i] * s / sum(v))));
  }
});

test('initial seats, caps and thresholds', () => {
  assert.deepEqual(divisor([500, 300, 200], 10, { initial: [6, 0, 0] }).seats, [6, 3, 1]);
  assert.deepEqual(divisor([500, 300, 200], 10, { cap: [2, 99, 99] }).seats, [2, 5, 3]);
  assert.deepEqual(clears([600, 360, 40], { share: 0.05 }), [true, true, false]);
  assert.deepEqual(clears([600, 360, 40], { share: 0.05, exempt: [false, false, true] }), [true, true, true]);
});

test('a real tie for the last seat is reported', () => {
  assert.deepEqual(divisor([100, 100], 3).tie, [0, 1]);
  assert.equal(divisor([100, 90], 3).tie, null);
  assert.ok(largestRemainder([100, 100], 3).tie);
});

test('unknown methods are refused', () => {
  assert.throws(() => apportion([1, 2], 3, { method: 'nope' }));
});

test('disproportionality measures', () => {
  assert.equal(gallagher([50, 50], [5, 5]), 0);
  assert.ok(Math.abs(gallagher([60, 40], [10, 0]) - 40) < 1e-9);
  assert.ok(Math.abs(loosemoreHanby([60, 40], [10, 0]) - 40) < 1e-9);
  assert.ok(Math.abs(effectiveParties([1, 1, 1, 1]) - 4) < 1e-9);
});

test('Banzhaf power matches a count of every coalition', () => {
  const r = rng(3);
  for (let t = 0; t < 40; t++) {
    const s = Array.from({ length: 7 }, () => Math.floor(r() * 30));
    const q = Math.floor(sum(s) / 2) + 1;
    const swings = s.map((x, i) => {
      let c = 0;
      for (let mask = 0; mask < 128; mask++) if (!(mask >> i & 1)) {
        const tot = s.reduce((a, y, j) => a + (mask >> j & 1 ? y : 0), 0);
        if (tot < q && tot + x >= q) c++;
      }
      return c;
    });
    const all = sum(swings) || 1;
    banzhaf(s).forEach((p, i) => assert.ok(Math.abs(p - swings[i] / all) < 1e-9));
  }
});
