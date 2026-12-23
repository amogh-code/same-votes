// Australia, House of Representatives 2025. Voters number every box, and the
// commission publishes each step of each count.
import fs from 'node:fs';
import { raw, text, table, Parties, titleCase, norm } from './common.mjs';
import { laea } from './tilemap.mjs';

const KNOWN = {
  ALP: { k: 'ALP', n: 'Australian Labor Party', c: '#D9262E' }, LNC: { k: 'L/NP', n: 'Liberal/National Coalition', c: '#154B8B' },
  GRN: { k: 'GRN', n: 'The Greens', c: '#3D9B35' }, ON: { k: 'ON', n: "Pauline Hanson's One Nation", c: '#F08A24' },
  TOP: { k: 'ToP', n: 'Trumpet of Patriots', c: '#C9A400' }, FFPA: { k: 'FFP', n: 'Family First', c: '#4F86C6' },
  XEN: { k: 'CA', n: 'Centre Alliance', c: '#E9692C' }, KAP: { k: 'KAP', n: "Katter's Australian Party", c: '#8B1E3F' },
  LCA: { k: 'LC', n: 'Legalise Cannabis', c: '#6FB04A' }, AJP: { k: 'AJP', n: 'Animal Justice Party', c: '#7D8F3A' },
  IND: { k: 'IND', n: 'Independents', c: '#8C8C8C', solo: 1 },
};
const SAME = { LP: 'LNC', LNP: 'LNC', NP: 'LNC', CLP: 'LNC', GVIC: 'GRN', '': 'IND', NAFD: 'IND' };
const STATE = { NSW: 'New South Wales', VIC: 'Victoria', QLD: 'Queensland', WA: 'Western Australia', SA: 'South Australia', TAS: 'Tasmania', ACT: 'Australian Capital Territory', NT: 'Northern Territory' };

export default function () {
  const f = n => table(text(raw('australia', n + '-31496.csv')), ',', 1);
  const P = new Parties(KNOWN), regions = [], units = new Map();
  for (const r of f('HouseFirstPrefsByCandidateByVoteTypeDownload')) {
    if (r.CandidateID === '999') continue; // informal ballots
    let ri = regions.findIndex(x => x[0] === STATE[r.StateAb]); if (ri < 0) ri = regions.push([STATE[r.StateAb], 0]) - 1;
    if (!units.has(r.DivisionID)) { units.set(r.DivisionID, { n: r.DivisionNm, r: ri, c: [] }); regions[ri][1]++; }
    const ab = SAME[r.PartyAb] || r.PartyAb;
    units.get(r.DivisionID).c.push({ id: r.CandidateID, p: P.id(ab, r.PartyNm), v: +r.TotalVotes, name: titleCase(`${r.GivenNm} ${r.Surname}`), won: r.Elected === 'Y' });
  }
  for (const u of units.values()) u.c.sort((a, b) => b.v - a.v);
  // The official count: totals after every exclusion.
  const steps = new Map();
  for (const r of f('HouseDopByDivisionDownload')) {
    if (r.CalculationType !== 'Preference Count') continue;
    const u = units.get(r.DivisionID), k = +r.CountNumber;
    if (!steps.has(r.DivisionID)) steps.set(r.DivisionID, []);
    const s = steps.get(r.DivisionID); (s[k] ||= new Array(u.c.length).fill(0))[u.c.findIndex(c => c.id === r.CandidateID)] = +r.CalculationValue;
  }
  const list = [...units].map(([id, u]) => ({ n: u.n, r: u.r, v: u.c.flatMap(c => [c.p, c.v]), c: u.c.slice(0, 3).map(c => c.name), w: u.c.findIndex(c => c.won), steps: steps.get(id).slice(1) }));
  const geo = JSON.parse(fs.readFileSync(raw('australia', 'geo', 'simple.geojson')));
  return {
    d: { id: 'australia-2025', name: 'Australia', year: 2025, house: 'House of Representatives', date: '2025-05-03', rule: 'irv', unit: ['division', 'divisions'], area: 'state or territory', parties: P.list, regions, units: list },
    map: { proj: laea(134, -27), features: geo.features, key: x => ['', norm(x.properties.Elect_div)], unit: u => ['', norm(u.n)], opt: { squeeze: 0.3, pull: 0.2, anchor: 0.0006, steps: 2200, seed: 4 } },
  };
}
