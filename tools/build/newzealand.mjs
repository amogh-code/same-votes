// New Zealand 2026. Two votes: a person for the electorate and a party for
// the country. Seven Māori electorates cover the same land as the other 64.
import fs from 'node:fs';
import { raw, text, table, Parties } from './common.mjs';
import { laea } from './tilemap.mjs';

const KNOWN = {
  National: { k: 'NAT', n: 'New Zealand National Party', c: '#1467B8' }, Labour: { k: 'LAB', n: 'New Zealand Labour Party', c: '#D42027' },
  Green: { k: 'GRN', n: 'Green Party of Aotearoa', c: '#2F9E44' }, ACT: { k: 'ACT', n: 'ACT New Zealand', c: '#F2C200' },
  NZF: { k: 'NZF', n: 'New Zealand First', c: '#1B1B1B' }, Opportunity: { k: 'OPP', n: 'The Opportunity Party', c: '#17A3A8' },
  TPM: { k: 'TPM', n: 'Te Pāti Māori', c: '#9C2F2F' }, IND: { k: 'IND', n: 'Independents and candidates without a party list', c: '#8C8C8C', solo: 1 },
};
const RULES = [[/National Party/, 'National'], [/Labour/, 'Labour'], [/^Green/, 'Green'], [/^ACT/, 'ACT'], [/New Zealand First/, 'NZF'], [/Opportunit/, 'Opportunity'], [/Te Pāti Māori|M[aā]ori Party/, 'TPM'],
  [/^Vision/, 'Vision New Zealand'], [/^Alliance/, 'Alliance'], [/^Free Palestine/, 'Free Palestine Party']];
const SOUTH = 'Banks Peninsula,Christchurch Central,Christchurch East,Dunedin,Ilam,Invercargill,Kaikōura,Nelson,Rangitata,Selwyn,Southland,Taieri,Waimakariri,Waitaki,West Coast-Tasman,Wigram'.split(',');
const NORTH = 'Auckland Central,Botany,East Coast Bays,Epsom,Glendene,Henderson,Kaipara ki Mahurangi,Manurewa,Maungakiekie,Mount Albert,Mount Roskill,Māngere,North Shore,Northcote,Northland,Pakuranga,Papakura,Port Waikato,Takanini,Tāmaki,Upper Harbour,Waitākere,Whangaparāoa,Whangārei,Ōtāhuhu'.split(',');

export default function () {
  const f = n => table(text(raw('new-zealand', '2026', n + '.csv')));
  const nat = f('national').filter(r => r.party !== 'Independent politician');
  const listed = new Set(), P = new Parties(KNOWN), name = s => (RULES.find(([re]) => re.test(s)) || [0, s])[1];
  for (const r of nat) { P.id(name(r.party), r.party); listed.add(name(r.party)); }
  const maori = JSON.parse(fs.readFileSync(raw('new-zealand', 'geo', 'maori_electorates_2025.geojson'))).features, general = JSON.parse(fs.readFileSync(raw('new-zealand', 'geo', 'general_electorates_2025.geojson'))).features;
  const isMaori = new Set(maori.map(x => x.properties.MED2025_V1_00_NAME));
  const regions = [['Auckland and Northland', 0], ['Rest of the North Island', 0], ['South Island', 0], ['Māori electorates', 0]], list = regions.map(() => []), units = new Map();
  const region = n => (isMaori.has(n) ? 3 : SOUTH.includes(n) ? 2 : NORTH.includes(n) ? 0 : 1);
  const rows = f('electorate_votes').concat(f('wairarapa_derived').map(r => ({ electorate: 'Wairarapa', party: r.party, candidate: '', candidate_votes: r.candidate_votes_derived, party_votes: r.party_votes_derived })));
  for (const r of rows) {
    const ri = region(r.electorate);
    if (!units.has(r.electorate)) { units.set(r.electorate, { n: r.electorate, r: ri, c: [] }); regions[ri][1]++; }
    const k = name(r.party), id = listed.has(k) ? P.id(k) : P.id('IND'), pv = +r.party_votes || 0, cv = +r.candidate_votes || 0;
    if (pv) list[ri][id] = (list[ri][id] || 0) + pv;
    if (cv) units.get(r.electorate).c.push([id, cv, r.candidate]);
  }
  const won = Object.fromEntries(f('electorate_winners_top3').map(r => [r.electorate, r]));
  const us = [...units.values()].map(u => { u.c.sort((a, b) => b[1] - a[1]); const o = { n: u.n, r: u.r, v: u.c.flatMap(c => [c[0], c[1]]), c: u.c.slice(0, 3).map(c => c[2]), w: u.c.findIndex(c => c[0] === P.id(name(won[u.n].winner_party))) }; if (u.n === 'Wairarapa') { o.c = [won[u.n].winner, won[u.n].second, won[u.n].third]; } return o; });
  return {
    d: { id: 'newzealand-2026', name: 'New Zealand', year: 2026, house: 'Parliament', date: '2026-11-07', rule: 'newzealand', seats: 120, unit: ['electorate', 'electorates'], area: 'region', parties: P.list, regions, units: us, list: list.map(o => P.list.map((_, i) => o[i] || 0)) },
    official: { party: Object.fromEntries(nat.map(r => [P.id(name(r.party)), [+r.electorate_seats, +r.total_seats, +r.party_votes]])) },
    map: { proj: laea(173, -41), features: general, key: x => ['', x.properties.GED2025_V1_00_NAME], unit: u => ['', u.n],
      blocks: { 'Māori electorates': { cols: 2, at: 0.3 } }, opt: { squeeze: 0.5, pull: 0.16, anchor: 0.002, steps: 2200, seed: 3 } },
  };
}
