// Germany, Bundestag 2025. Two votes: one for a person, one for a party list.
import fs from 'node:fs';
import { raw, text, csv, Parties } from './common.mjs';
import { laea } from './tilemap.mjs';

const KNOWN = {
  CDU: { k: 'CDU', n: 'Christian Democratic Union (CDU)', c: '#1E1E1E' }, CSU: { k: 'CSU', n: 'Christian Social Union (CSU)', c: '#5A6470' },
  AfD: { k: 'AfD', n: 'Alternative für Deutschland', c: '#0B9BD8' }, SPD: { k: 'SPD', n: 'Social Democratic Party', c: '#E2001A' },
  'GRÜNE': { k: 'Grüne', n: 'Bündnis 90/Die Grünen', c: '#3E9B3A' }, 'Die Linke': { k: 'Linke', n: 'Die Linke', c: '#B5307A' },
  BSW: { k: 'BSW', n: 'Bündnis Sahra Wagenknecht', c: '#7A3B52' }, FDP: { k: 'FDP', n: 'Free Democratic Party', c: '#EBC700' },
  'FREIE WÄHLER': { k: 'FW', n: 'Freie Wähler', c: '#E58E1A' }, SSW: { k: 'SSW', n: 'South Schleswig Voters’ Association', c: '#1C4E8A' },
};

export default function () {
  const L = csv(text(raw('germany', 'kerg2.csv')), ';'), h = L.findIndex(r => r[0] === 'Wahlart'), at = Object.fromEntries(L[h].map((k, i) => [k, i]));
  const P = new Parties(KNOWN), regions = [], land = new Map(), units = new Map(), list = [];
  const names = csv(text(raw('germany', 'btw25_wahlkreisnamen_utf8.csv')), ';').filter(r => /^\d+$/.test(r[0]));
  for (const [nr, name, l, lname] of names) {
    if (!land.has(+l)) { land.set(+l, regions.push([lname, 0]) - 1); list.push({}); }
    units.set(+nr, { n: name, r: land.get(+l), nr: +nr, c: [] }); regions[land.get(+l)][1]++;
  }
  for (const r of L.slice(h + 1)) {
    const g = k => r[at[k]];
    if (!r[at.Gruppenart]) continue;
    const kind = g('Gruppenart'), n = parseInt(g('Anzahl') || '0', 10) || 0;
    if (g('Gebietsart') === 'Wahlkreis' && g('Stimme') === '1' && (kind === 'Partei' || /Einzelbewerber|EB/.test(kind))) {
      if (!n) continue;
      const solo = kind !== 'Partei';
      const id = solo ? P.id('Independent', 'Independents') : P.id(g('Gruppenname'));
      if (solo) Object.assign(P.list[id], { k: 'EB', c: '#8C8C8C', solo: 1 });
      units.get(+g('Gebietsnummer')).c.push([id, n, (g('Gewählt') || '').trim()]);
    }
    if (g('Gebietsart') === 'Land' && g('Stimme') === '2' && kind === 'Partei' && n) list[land.get(+g('Gebietsnummer'))][P.id(g('Gruppenname'))] = n;
  }
  const us = [...units.values()].map(u => { u.c.sort((a, b) => b[1] - a[1]); return { n: u.n, r: u.r, v: u.c.flatMap(c => [c[0], c[1]]), nr: u.nr }; });
  // The official outcome: who sits for which constituency, and how many came
  // in from each state list.
  const code = Object.fromEntries(csv(text(raw('germany', 'btw25_parteien.csv')), ';').filter(r => /^\d+$/.test(r[0]) || /^\d+$/.test(r[1])).map(r => (/^\d+$/.test(r[1]) ? [r[1], r] : [r[0], r])));
  const group = { 1: 'CDU', 2: 'SPD', 3: 'GRÜNE', 4: 'Die Linke', 5: 'AfD', 6: 'CSU' };
  const party = g => { const n = group[g] || (code[g] || []).find(x => P.at.has(x)); if (!P.at.has(n)) throw new Error('Party code ' + g); return P.at.get(n); };
  const seated = {}, fromList = regions.map(() => ({}));
  for (const k of text(raw('germany', 'gewaehlte_02.xml')).split('<Kandidat>').slice(1)) {
    const won = k.match(/<Wahldaten ([^>]*)>\s*<(Direkt|Liste)([^>]*)>/), a = x => won[3].match(new RegExp(x + '="([^"]*)"'))[1];
    if (won[2] === 'Direkt') seated[+a('Gebietsnummer')] = party(a('Gruppe'));
    else { const r = land.get(+a('Gebietsnummer')), p = party(a('Gruppe')); fromList[r][p] = (fromList[r][p] || 0) + 1; }
  }
  const geo = JSON.parse(fs.readFileSync(raw('germany', 'geo', 'simple.geojson')));
  return {
    d: { id: 'germany-2025', name: 'Germany', year: 2025, house: 'Bundestag', date: '2025-02-23', rule: 'germany', seats: 630, unit: ['constituency', 'constituencies'], area: 'state', parties: P.list, regions, list: list.map(o => P.list.map((_, i) => o[i] || 0)), units: us },
    official: { seated, fromList },
    map: { proj: laea(10.4, 51.2), features: geo.features, key: f => ['', String(f.properties.WKR_NR)], unit: u => ['', String(u.nr)], opt: { squeeze: 0.95, pull: 0.12, anchor: 0.006, seed: 2 } },
  };
}
