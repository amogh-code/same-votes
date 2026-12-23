// Canada, House of Commons 2025.
import fs from 'node:fs';
import { raw, text, csv, Parties } from './common.mjs';

const KNOWN = {
  Liberal: { k: 'LPC', n: 'Liberal Party', c: '#D71B1E' }, Conservative: { k: 'CPC', n: 'Conservative Party', c: '#12417E' },
  NDP: { k: 'NDP', n: 'New Democratic Party', c: '#F0801E' }, Bloc: { k: 'BQ', n: 'Bloc Québécois', c: '#2BA6D9' },
  Green: { k: 'GPC', n: 'Green Party', c: '#3D9B35' }, PPC: { k: 'PPC', n: "People's Party", c: '#5B4A9B' },
  Independent: { k: 'Ind', n: 'Independents', c: '#8C8C8C', solo: 1 }, None: { k: 'NA', n: 'No affiliation', c: '#A5A5A5', solo: 1 },
};
// Party names are glued to the end of the candidate's name in the source file.
const ENDS = [
  ['Liberal/Libéral', 'Liberal'], ['Conservative/Conservateur', 'Conservative'], ['NDP-New Democratic Party/NPD-Nouveau Parti démocratique', 'NDP'],
  ["People's Party - PPC/Parti populaire - PPC", 'PPC'], ['Green Party/Parti Vert', 'Green'], ['Bloc Québécois/Bloc Québécois', 'Bloc'],
  ['Independent/Indépendant(e)', 'Independent'], ['No Affiliation/Aucune appartenance', 'None'],
  ["Christian Heritage Party/Parti de l'Héritage Chrétien", 'Christian Heritage Party'], ['Parti Rhinocéros Party/Parti Rhinocéros Party', 'Parti Rhinocéros Party'],
  ['Canadian Future Party/Parti Avenir Canadien', 'Canadian Future Party'], ['United Party of Canada (UP)/Parti Uni du Canada (UP)', 'United Party of Canada'],
  ['Animal Protection Party/Parti Protection Animaux', 'Animal Protection Party'], ['Marijuana Party/Parti Marijuana', 'Marijuana Party'],
  ['Communist/Communiste', 'Communist Party'], ['Marxist-Leninist/Marxiste-Léniniste', 'Marxist-Leninist Party'],
  ['Libertarian/Libertarien', 'Libertarian Party'], ['Centrist/Centriste', 'Centrist Party'],
];

export default function () {
  const rows = csv(text(raw('canada', 'table_tableau12.csv'))).slice(1).filter(r => r.length > 6);
  const P = new Parties(KNOWN), regions = [], units = new Map(), odd = new Set();
  for (const r of rows) {
    const g = r[0].split('/')[0];
    let ri = regions.findIndex(x => x[0] === g); if (ri < 0) ri = regions.push([g, 0]) - 1;
    if (!units.has(r[2])) { units.set(r[2], { n: r[1].split('/')[0], id: +r[2], r: ri, c: [] }); regions[ri][1]++; }
    const s = r[3].trim(), e = ENDS.find(([x]) => s.endsWith(x));
    let party, name;
    if (e) { party = e[1]; name = s.slice(0, -e[0].length); } else { odd.add(s); party = 'None'; name = s; }
    units.get(r[2]).c.push([P.id(party), +r[6], name.replace(/\*\*/g, '').trim(), r[8].trim() !== '']);
  }
  if (odd.size) console.log('  unknown party label:', [...odd].slice(0, 8).join(' | '), odd.size);
  const list = [...units.values()].map(u => {
    u.c.sort((a, b) => b[1] - a[1]);
    return { n: u.n, r: u.r, v: u.c.flatMap(c => [c[0], c[1]]), c: u.c.slice(0, 3).map(c => c[2]), w: u.c.findIndex(c => c[3]), id: u.id };
  });
  const geo = JSON.parse(fs.readFileSync(raw('canada', 'geo', 'simple-light.geojson')));
  return {
    d: { id: 'canada-2025', name: 'Canada', year: 2025, house: 'House of Commons', date: '2025-04-28', rule: 'fptp', unit: ['riding', 'ridings'], area: 'province', parties: P.list, regions, units: list },
    map: { proj: ([lon, lat]) => [lon * 91, -lat * 111], features: geo.features, key: f => ['', String(f.properties.FED_NUM)], unit: u => ['', String(u.id)], opt: { squeeze: 2.8, pull: 0.14, anchor: 0.008, steps: 1400, seed: 2 } },
  };
}
