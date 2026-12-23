// Every rule against a country that uses it, plus the facts the puzzles state.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CHECKS, forfeited } from '../js/engine/verify.js';
import { RULES, prepare, run } from '../js/engine/rules.js';
import { banzhaf } from '../js/engine/metrics.js';
import { CENSUS, SOL, hamilton } from '../js/ui/puzzles.js';

const read = f => JSON.parse(fs.readFileSync(new URL(`../data/${f}.json`, import.meta.url)));
for (const c of CHECKS) test(`${c.t}: ${c.w}`, () => {
  const out = c.f(c.scots ? read('scotland/index').map(x => read('scotland/' + x[0])) : c.need.map(read));
  assert.ok(out.length >= 100); assert.equal(out.filter(Boolean).length, out.length);
});
test('Japan 2026: the ruling party gave up 14 list seats, as reported', () => assert.equal(forfeited(read('checks'), '2026'), 14));
for (const { id } of read('index')) test(`${id}: every rule fills the house`, () => {
  const c = prepare(read(id));
  for (const r of RULES) { const x = run(c, r.id); assert.equal(x.seats.length, x.count.reduce((a, b) => a + b, 0), r.id); assert.ok(x.seats.every(s => s.p >= 0 && !c.none[s.p]), r.id); assert.ok([c.house, c.units.length].includes(x.house) || (r.id === 'mmp' && x.house === c.house + x.overhang), r.id); }
});
test('Alabama loses a seat when the House grows from 299 to 300', () => { const v = Object.values(CENSUS), i = Object.keys(CENSUS).indexOf('Alabama'); assert.equal(v.reduce((a, b) => a + b), 49371340); assert.deepEqual([299, 300].map(h => hamilton(v, h)[i]), [8, 7]); });
test('Luxembourg had no power before 1973', () => assert.equal(banzhaf([4, 4, 4, 2, 2, 1], 12)[5], 0));
test('District drawings give the promised number of seats', () => { const O = new Set([1, 3, 6, 8, 11, 13, 16, 18, 21, 23]); for (const [k, n] of [['three', 3], ['zero', 0], ['two', 2]]) { const s = [...SOL[k]]; assert.equal([0, 1, 2, 3, 4].filter(d => s.filter((x, i) => +x === d && O.has(i)).length > 2).length, n); } });
