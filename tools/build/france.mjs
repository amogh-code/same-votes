// France, Assemblée nationale 2024. Two rounds. The Interior Ministry labels
// each candidate with a political shade ("nuance"), used here as the party.
import fs from 'node:fs';
import { raw, text, csv, Parties, titleCase } from './common.mjs';
import { laea } from './tilemap.mjs';

const KNOWN = {
  RN: { k: 'RN', n: 'Rassemblement National', c: '#12285F' }, UG: { k: 'NFP', n: 'Union of the left (Nouveau Front populaire)', c: '#D3204C' },
  ENS: { k: 'ENS', n: 'Ensemble (presidential majority)', c: '#F2B705' }, LR: { k: 'LR', n: 'Les Républicains', c: '#2A74C9' },
  UXD: { k: 'UXD', n: 'Union of the far right (Ciotti-RN alliance)', c: '#55648F' }, DVD: { k: 'DVD', n: 'Other right', c: '#84AEE0' },
  DVG: { k: 'DVG', n: 'Other left', c: '#F0A3B5' }, DVC: { k: 'DVC', n: 'Other centre', c: '#F6D77F' }, EXG: { k: 'EXG', n: 'Far left', c: '#8E1B1B' },
  REG: { k: 'REG', n: 'Regionalists', c: '#8A7B4F' }, REC: { k: 'REC', n: 'Reconquête', c: '#3B2A4A' }, HOR: { k: 'HOR', n: 'Horizons', c: '#3AA6B9' },
  ECO: { k: 'ECO', n: 'Ecologists', c: '#5BAA4A' }, UDI: { k: 'UDI', n: 'Union of Democrats and Independents', c: '#7E6BB5' }, DIV: { k: 'DIV', n: 'Miscellaneous', c: '#9A9A9A', solo: 1 },
  DSV: { k: 'DSV', n: 'Sovereigntist right', c: '#5E7B9C' }, EXD: { k: 'EXD', n: 'Far right', c: '#2C2C3A' }, SOC: { k: 'SOC', n: 'Socialist Party', c: '#E86C8D' },
  RDG: { k: 'RDG', n: 'Radical Party of the Left', c: '#E9B0C0' }, FI: { k: 'FI', n: 'La France insoumise', c: '#B31D3B' }, COM: { k: 'COM', n: 'French Communist Party', c: '#C40D0D' }, VEC: { k: 'VEC', n: 'The Ecologists', c: '#3E8F3E' },
};
const REGION = {
  'Auvergne-Rhône-Alpes': '01 03 07 15 26 38 42 43 63 69 73 74', 'Bourgogne-Franche-Comté': '21 25 39 58 70 71 89 90', Bretagne: '22 29 35 56',
  'Centre-Val de Loire': '18 28 36 37 41 45', Corse: '2A 2B', 'Grand Est': '08 10 51 52 54 55 57 67 68 88', 'Hauts-de-France': '02 59 60 62 80',
  'Île-de-France': '75 77 78 91 92 93 94 95', Normandie: '14 27 50 61 76', 'Nouvelle-Aquitaine': '16 17 19 23 24 33 40 47 64 79 86 87',
  Occitanie: '09 11 12 30 31 32 34 46 48 65 66 81 82', 'Pays de la Loire': '44 49 53 72 85', "Provence-Alpes-Côte d'Azur": '04 05 06 13 83 84',
  'Overseas France': '971 972 973 974 975 976 977 978 986 987 988 ZA ZB ZC ZD ZM ZN ZP ZS ZW ZX', 'French citizens abroad': 'ZZ',
};
const OVERSEAS = { ZA: '971', ZB: '972', ZC: '973', ZD: '974', ZM: '976', ZS: '975' };
const num = s => parseInt(String(s).replace(/\D/g, '') || '0', 10);

function round(file) {
  const rows = csv(text(raw('france', file)), ';').slice(1).filter(r => r.length > 20), out = new Map();
  for (const r of rows) {
    const dep = r[0].padStart(2, '0'), code = dep + '-' + r[2].slice(-2), c = [];
    for (let i = 18; i + 8 < r.length + 1; i += 9) if (r[i + 1]) c.push({ no: r[i], nu: r[i + 1], name: `${r[i + 3]} ${titleCase(r[i + 2])}`, v: num(r[i + 5]), won: !!(r[i + 8] || '').trim() });
    out.set(code, { dep, depName: r[1], n: r[3], roll: num(r[4]), c });
  }
  return out;
}

export default function () {
  const one = round('t1-resultats-definitifs-par-circonscriptions-legislatives.csv'), two = round('t2-resultats-definitifs-par-circonscription.csv');
  const P = new Parties(KNOWN), regions = [], units = [];
  for (const [code, u] of one) {
    const g = Object.keys(REGION).find(k => REGION[k].split(' ').includes(u.dep));
    if (!g) throw new Error('No region for ' + u.dep + ' ' + u.depName);
    let ri = regions.findIndex(x => x[0] === g); if (ri < 0) ri = regions.push([g, 0]) - 1; regions[ri][1]++;
    u.c.sort((a, b) => b.v - a.v);
    const o = { n: `${u.depName} ${parseInt(code.slice(-2), 10)}`, r: ri, v: u.c.flatMap(c => [P.id(c.nu), c.v]), c: u.c.slice(0, 3).map(c => c.name), w: u.c.findIndex(c => c.won), roll: u.roll, code };
    const s = two.get(code);
    if (s) {
      o.second = s.c.flatMap(c => { const i = u.c.findIndex(x => x.name === c.name); if (i < 0) throw new Error('Second-round candidate not found: ' + code + ' ' + c.name); return [i, c.v]; });
      const w = s.c.find(c => c.won); o.w = u.c.findIndex(x => x.name === w.name);
      // One winner carries a different label in round two; the official seat count uses that one.
      const id = P.id(w.nu); if (o.v[2 * o.w] !== id) o.v[2 * o.w] = id;
    }
    units.push(o);
  }
  const geo = JSON.parse(fs.readFileSync(raw('france', 'geo', 'circonscriptions-legislatives-p10.geojson')));
  return {
    d: { id: 'france-2024', name: 'France', year: 2024, house: 'Assemblée nationale', date: '2024-06-30', rule: 'france', unit: ['constituency', 'constituencies'], area: 'region', parties: P.list, regions, units },
    map: {
      proj: laea(2.5, 46.6),
      features: geo.features.filter(f => !/^Z|^97|^98/.test(f.properties.codeDepartement)),
      key: f => ['', f.properties.codeDepartement + '-' + f.properties.codeCirconscription.slice(-2)], unit: u => ['', u.code],
      blocks: { 'French citizens abroad': { cols: 3, at: 0.16 }, 'Overseas France': { cols: 4, at: 0.8 } },
      opt: { squeeze: 0.95, pull: 0.12, anchor: 0.006, seed: 2 },
    },
  };
}
