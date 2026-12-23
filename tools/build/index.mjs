// Builds everything in data/ from the source files listed in data/SOURCES.tsv.
//   RAW=../ee-raw/data/raw node tools/build/index.mjs [country ...]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { OUT, raw, finish, write } from './common.mjs';
import { place } from './place.mjs';
import { fit, weightFrom, contests, fromCounts, fromRunoffs, stops, tidy, errors } from './second.mjs';
import scotland, { byParty, fromBallots } from './scotland.mjs';
import checks from './checks.mjs';
import { modelledBallots, realBallots } from '../../js/engine/ballots.js';
import { instantRunoff } from '../../js/engine/single.js';
import { stvBallots } from '../../js/engine/stv.js';

const POWER = 0.25; // how much a candidate's local strength pulls transfers; chosen on the Australian test
const COUNTRIES = ['india', 'uk', 'canada', 'australia', 'france', 'germany', 'newzealand'];
const want = process.argv.slice(2), on = c => !want.length || want.includes(c);
const EXPECT = {
  'india-2024': [543, { BJP: 240, INC: 99, SP: 37, AITC: 29, DMK: 22, TDP: 16 }], 'uk-2024': [650, { Lab: 411, Con: 121, LD: 72, SNP: 9, Reform: 5, Green: 4 }],
  'canada-2025': [343, { LPC: 169, CPC: 144, BQ: 22, NDP: 7, GPC: 1 }], 'australia-2025': [150, { ALP: 94, 'L/NP': 43, GRN: 1 }],
  'france-2024': [577, { NFP: 178, ENS: 150, RN: 125, LR: 39 }], 'germany-2025': [299, { CDU: 143, AfD: 46, SPD: 45, CSU: 47 }], 'newzealand-2026': [71, { NAT: 40, LAB: 22, TPM: 5, GRN: 3, ACT: 1 }],
};

// ---- Scottish ballots -------------------------------------------------------
const councils = scotland();
const wards = councils.flatMap(c => c.wards.filter(w => w.piles.length).map(w => ({ c: c.c, ...byParty(w) })));
const PK = [...new Set(wards.flatMap(w => w.p))];
const ballotModel = (() => {
  const learn = ws => { const A = fit(fromBallots(ws), PK, POWER), a = {}, b = {}; for (const w of ws) w.p.forEach((k, i) => { a[k] = (a[k] || 0) + w.one[i]; b[k] = (b[k] || 0) + w.v[i]; }); return { A, stop: Object.fromEntries(Object.keys(a).map(k => [k, a[k] / b[k]])) }; };
  const seen = [];
  for (const c of councils) { // each council predicted from the other 31
    const m = learn(wards.filter(w => w.c !== c.c));
    for (const w of wards.filter(x => x.c === c.c)) {
      const real = realBallots(w.p.length, w.piles), truth = instantRunoff(real, { full: true }), guess = modelledBallots(w.v, weightFrom(m.A, w.p, w.s, POWER), o => m.stop[w.p[o]] || 0);
      const last = truth.rounds.at(-1).votes, two = last.map((x, i) => i).filter(i => last[i] > 0), on2 = w.p.map((_, i) => two.includes(i)), g = guess.tally(on2).votes, W = truth.winner;
      seen.push({ right: instantRunoff(guess).winner === W, err: two.length < 2 ? 0 : Math.abs(g[W] / (g[two[0]] + g[two[1]]) - last[W] / (last[two[0]] + last[two[1]])) });
    }
  }
  return { ...learn(wards), test: errors(seen), blind: wards.filter(w => { const r = instantRunoff(realBallots(w.p.length, w.piles)).winner; return w.v[r] === Math.max(...w.v); }).length };
})();
console.log('Scottish ballots', ballotModel.test, 'first choices alone', ballotModel.blind);

if (on('scotland')) {
  fs.mkdirSync(path.join(OUT, 'scotland'), { recursive: true });
  const index = [];
  const other = fs.existsSync(process.env.RECOUNT || '') ? JSON.parse(fs.readFileSync(process.env.RECOUNT)) : null;
  for (const c of councils) {
    const ws = c.wards.map(w => {
      // Winners according to Denis Mollison's independent recount.
      const m = other && other[w.key];
      const names = m ? m.elec.replace(/^Elected:\s*/, '').split(/\),\s*/).map(x => x.replace(/\s*\([^()]*\)?$/, '').trim()) : null;
      return { n: w.n, seats: w.seats, c: w.cands, e: names ? names.map(x => w.cands.findIndex(k => k[0] === x)) : undefined, b: w.piles.map(b => b.w + ':' + b.r.map(x => x.toString(36)).join('')).join(' ') };
    });
    write(`scotland/${c.c}.json`, { name: c.name, wards: ws });
    index.push([c.c, c.name, c.wards.map(w => [w.n, w.seats, w.piles.reduce((t, b) => t + b.w, 0)])]);
  }
  write('scotland/index.json', index);
}

// ---- Countries --------------------------------------------------------------
const entry = [];
for (const c of COUNTRIES) {
  if (!on(c)) continue;
  const { d, map, official } = (await import(`./${c}.mjs`)).default();
  const spots = place(d, map), us = contests(d), keys = d.parties.map(p => p.k), won = {};
  for (const u of d.units) { u.w ??= 0; const k = keys[u.v[2 * u.w]]; won[k] = (won[k] || 0) + 1; }
  const [n, seats] = EXPECT[d.id];
  if (d.units.length !== n) throw new Error(`${d.id}: ${d.units.length} units, expected ${n}`);
  for (const k in seats) if (won[k] !== seats[k]) throw new Error(`${d.id}: ${k} has ${won[k]} seats, expected ${seats[k]}`);
  const big = new Set(keys.filter(k => us.some(u => u.p.includes(k) && u.s[u.p.indexOf(k)] > 0.04) && us.filter(u => u.p.includes(k)).length > 2));

  if (c === 'australia') {
    const seen = [], learn = xs => fit(fromCounts(xs), keys, POWER);
    for (let g = 0; g < d.regions.length; g++) { // each state predicted from the others
      const A = learn(us.filter(u => u.region !== g));
      for (const u of us.filter(x => x.region === g)) {
        const src = modelledBallots(u.v, weightFrom(A, u.p, u.s, POWER)), last = u.u.steps.at(-1), two = last.map((x, i) => i).filter(i => last[i] > 0), t = src.tally(u.v.map((_, i) => two.includes(i))).votes;
        seen.push({ right: instantRunoff(src).winner === u.w, err: Math.abs(t[u.w] / (t[two[0]] + t[two[1]]) - last[u.w] / (last[two[0]] + last[two[1]])) });
      }
    }
    d.second = [{ kind: 'counted', power: POWER, A: tidy(learn(us), big), test: errors(seen), blind: us.filter(u => u.v[u.w] === Math.max(...u.v)).length }];
  } else if (c === 'france') {
    const seen = [];
    for (let g = 0; g < d.regions.length; g++) {
      const rest = us.filter(u => u.region !== g), A = fromRunoffs(rest, keys, POWER, 12), st = stops(rest, A, POWER);
      for (const u of us.filter(x => x.region === g && x.u.second)) {
        const fin = u.u.second.filter((_, i) => i % 2 === 0), real = u.u.second.filter((_, i) => i % 2), t = modelledBallots(u.v, weightFrom(A, u.p, u.s, POWER), o => st[u.p[o]] || 0).tally(u.v.map((_, i) => fin.includes(i))).votes;
        const tot = fin.reduce((a, i) => a + t[i], 0), R = real.reduce((a, b) => a + b, 0), best = fin.reduce((b, i) => (t[i] > t[b] ? i : b), fin[0]);
        seen.push({ right: best === u.w, err: Math.abs(t[u.w] / tot - real[fin.indexOf(u.w)] / R) });
      }
    }
    const A = fromRunoffs(us, keys, POWER), st = stops(us, A, POWER);
    d.second = [{ kind: 'runoff', power: POWER, A: tidy(A, big), stop: Object.fromEntries(Object.entries(st).filter(([k]) => big.has(k)).map(([k, v]) => [k, +v.toFixed(3)])), test: errors(seen), blind: us.filter(u => u.u.second && u.v[u.w] === Math.max(...u.v)).length }];
  } else if (c === 'uk') {
    const scot = d.regions.findIndex(r => r[0] === 'Scotland'), ni = d.regions.findIndex(r => r[0] === 'Northern Ireland');
    // YouGov asked 2,085 people to put the parties in order, 8-9 July 2024.
    // First and second places added together, by party voted for.
    const Y = { Con: { Lab: 12, LD: 36, Reform: 47, Green: 8, PC: 20 }, Lab: { Con: 4, LD: 53, Reform: 8, Green: 39, PC: 47 }, LD: { Con: 13, Lab: 51, Reform: 7, Green: 39, PC: 4 }, Reform: { Con: 63, Lab: 10, LD: 15, Green: 12, PC: 14 }, Green: { Con: 5, Lab: 38, LD: 53, Reform: 4, PC: 55 } };
    const S = tidy(ballotModel.A, new Set(['SNP', 'Con', 'Lab', 'LD', 'Green', 'Alba', 'Ind'])), re = o => (o === 'Green' ? 'SGP' : o);
    const A = Object.fromEntries(Object.entries(S).map(([o, r]) => [re(o), Object.fromEntries(Object.entries(r).map(([k, v]) => [re(k), v]))]));
    d.second = [{ kind: 'ballots', regions: [scot], power: POWER, A, stop: Object.fromEntries(Object.entries(ballotModel.stop).filter(([k]) => S[k]).map(([k, v]) => [re(k), +v.toFixed(3)])), test: ballotModel.test, blind: ballotModel.blind },
      { kind: 'survey', regions: d.regions.map((_, i) => i).filter(i => i !== scot && i !== ni), power: POWER, A: Y }, { kind: 'none', regions: [ni] }];
  } else if (c === 'canada') {
    // Innovative Research Group, 21-23 April 2025, 1,089 decided voters.
    const row = (CPC, LPC, NDP, BQ, GPC, PPC) => ({ CPC, LPC, NDP, BQ, GPC, PPC });
    d.second = [{ kind: 'survey', power: POWER, A: { CPC: row(0, 19, 13, 3, 6, 10), LPC: row(18, 0, 38, 5, 6, 2), NDP: row(12, 41, 0, 4, 16, 5), BQ: row(14, 24, 8, 0, 6, 3), GPC: row(21, 13, 19, 4, 0, 15) }, stop: { CPC: 0.37, LPC: 0.18, NDP: 0.1, BQ: 0.31, GPC: 0.09 } }];
  } else d.second = [{ kind: 'none' }];

  for (const u of d.units) for (const k of ['code', 'nr', 'e', 'id', 'steps']) if (k !== 'steps' || c !== 'australia') delete u[k];
  d.units.forEach((u, i) => { u.xy = spots.xy[i]; });
  d.two = spots.two; d.four = spots.four;
  // Renumber official results with the parties.
  const before = d.parties.slice(); finish(d); const to = before.map(p => d.parties.indexOf(p));
  if (official) d.official = c === 'germany'
    ? { seated: d.units.map((_, i) => (official.seated[i + 1] === undefined ? -1 : to[official.seated[i + 1]])), fromList: official.fromList.map(o => Object.fromEntries(Object.entries(o).map(([p, s]) => [to[p], s]))) }
    : { party: Object.fromEntries(Object.entries(official.party).map(([p, s]) => [to[p], s])) };
  const size = write(d.id + '.json', d);
  entry.push({ id: d.id, name: d.name, year: d.year, house: d.house, seats: d.seats || d.units.length });
  console.log(d.id, d.units.length, 'units', d.parties.length, 'parties', Math.round(size / 1024) + ' KB', d.second.map(s => s.kind + (s.test ? ` ${s.test.right}/${s.test.seats} (blind ${s.blind}) typical ${s.test.typical} nine in ten ${s.test.nine}` : '')).join(' | '));
}
if (!want.length) write('index.json', entry);
if (on('checks')) {
  const us = JSON.parse(execFileSync('python3', ['-I', new URL('usa.py', import.meta.url).pathname, raw('usa', '2024presgeresults.xlsx')]));
  write('checks.json', checks(us));
}
