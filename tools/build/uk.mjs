// United Kingdom, House of Commons 2024.
import fs from 'node:fs';
import { raw, text, table, Parties } from './common.mjs';

const KNOWN = {
  Labour: { k: 'Lab', c: '#D50032' }, Conservative: { k: 'Con', c: '#0A6FC2' }, 'Reform UK': { k: 'Reform', c: '#12B0C6' },
  'Liberal Democrat': { k: 'LD', n: 'Liberal Democrats', c: '#F9A01B' }, 'Green Party': { k: 'Green', n: 'Green Party (England & Wales)', c: '#3D9B35' },
  'Scottish National Party': { k: 'SNP', c: '#E8C500' }, 'Scottish Green Party': { k: 'SGP', c: '#7DBB5A' },
  'Sinn Féin': { k: 'SF', c: '#1F5F50' }, 'Workers Party of Britain': { k: 'WPB', c: '#7A0019' }, 'Plaid Cymru': { k: 'PC', c: '#0B7A6B' },
  'Democratic Unionist Party': { k: 'DUP', c: '#B5482F' }, Alliance: { k: 'APNI', n: 'Alliance Party of Northern Ireland', c: '#D9A900' },
  'Ulster Unionist Party': { k: 'UUP', c: '#6A9FD8' }, 'Social Democratic & Labour Party': { k: 'SDLP', c: '#4F9D69' },
  'Traditional Unionist Voice': { k: 'TUV', c: '#1D3A6B' },
  Independent: { k: 'Ind', n: 'Independents', c: '#8C8C8C', solo: 1 }, Speaker: { k: 'Speaker', n: 'The Speaker', c: '#4A4A4A', solo: 1 },
};

export default function () {
  const rows = table(text(raw('uk', 'candidacies-ge2024.csv')));
  const hex = JSON.parse(fs.readFileSync(raw('uk', 'geo', 'uk-constituencies-2023.hexjson'))).hexes;
  const P = new Parties(KNOWN), regions = [], units = new Map();
  for (const r of rows) {
    const g = r['English region name'] || r['Country name'], code = r['Constituency geographic code'];
    let ri = regions.findIndex(x => x[0] === g); if (ri < 0) ri = regions.push([g, 0]) - 1;
    if (!units.has(code)) { units.set(code, { n: r['Constituency name'], r: ri, code, e: +r.Electorate, c: [] }); regions[ri][1]++; }
    const party = r['Candidate is standing as Commons Speaker'] === 'true' ? 'Speaker' : r['Candidate is standing as independent'] === 'true' ? 'Independent' : r['Main party name'];
    units.get(code).c.push([P.id(party), +r['Candidate vote count'], `${r['Candidate given name']} ${r['Candidate family name']}`.trim(), r['Candidate result position'] === '1']);
  }
  const list = [...units.values()].map(u => {
    u.c.sort((a, b) => b[1] - a[1]);
    return { n: u.n, r: u.r, v: u.c.flatMap(c => [c[0], c[1]]), c: u.c.slice(0, 3).map(c => c[2]), w: u.c.findIndex(c => c[3]), code: u.code };
  });
  return {
    d: { id: 'uk-2024', name: 'United Kingdom', year: 2024, house: 'House of Commons', date: '2024-07-04', rule: 'fptp', unit: ['constituency', 'constituencies'], area: 'nation or region', parties: P.list, regions, units: list },
    map: { ready: u => { const h = hex[u.code]; return [h.q + (h.r & 1 ? 0.5 : 0), -h.r * Math.sqrt(3) / 2]; } },
  };
}
