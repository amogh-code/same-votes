// India, Lok Sabha 2024.
import fs from 'node:fs';
import { raw, text, table, Parties, titleCase, norm } from './common.mjs';
import { laea } from './tilemap.mjs';

const N = 'NDA', I = 'INDIA';
const KNOWN = {
  'Bharatiya Janata Party': { k: 'BJP', c: '#F47B20', a: N },
  'Indian National Congress': { k: 'INC', c: '#1C9AD6', a: I },
  'Samajwadi Party': { k: 'SP', c: '#D8232A', a: I },
  'All India Trinamool Congress': { k: 'AITC', c: '#2FA84F', a: I },
  'Dravida Munnetra Kazhagam': { k: 'DMK', c: '#7A1420', a: I },
  'Telugu Desam': { k: 'TDP', n: 'Telugu Desam Party', c: '#F2C200', a: N },
  'Janata Dal  (United)': { k: 'JD(U)', n: 'Janata Dal (United)', c: '#0E4B3C', a: N },
  'Shiv Sena (Uddhav Balasaheb Thackrey)': { k: 'SS(UBT)', n: 'Shiv Sena (Uddhav Balasaheb Thackeray)', c: '#F2A65A', a: I },
  'Nationalist Congress Party – Sharadchandra Pawar': { k: 'NCP(SP)', n: 'Nationalist Congress Party (Sharadchandra Pawar)', c: '#4A5FA5', a: I },
  'Shiv Sena': { k: 'SHS', c: '#C4551A', a: N },
  'Lok Janshakti Party(Ram Vilas)': { k: 'LJP(RV)', n: 'Lok Janshakti Party (Ram Vilas)', c: '#5B3E96', a: N },
  'Yuvajana Sramika Rythu Congress Party': { k: 'YSRCP', c: '#1547A8' },
  'Rashtriya Janata Dal': { k: 'RJD', c: '#6CBF3F', a: I },
  'Communist Party of India  (Marxist)': { k: 'CPI(M)', n: 'Communist Party of India (Marxist)', c: '#B3003C', a: I },
  'Aam Aadmi Party': { k: 'AAP', c: '#12506E', a: I },
  'Bahujan Samaj Party': { k: 'BSP', c: '#3A3DBF' },
  'Biju Janata Dal': { k: 'BJD', c: '#0B7A53' },
  'All India Anna Dravida Munnetra Kazhagam': { k: 'AIADMK', c: '#8A7A1E' },
  'Indian Union Muslim League': { k: 'IUML', c: '#1F7A3A', a: I },
  'Jharkhand Mukti Morcha': { k: 'JMM', c: '#3E8E41', a: I },
  'Janasena Party': { k: 'JSP', c: '#E0443E', a: N },
  'Communist Party of India  (Marxist-Leninist)  (Liberation)': { k: 'CPI(ML)L', n: 'Communist Party of India (Marxist-Leninist) Liberation', c: '#C2185B', a: I },
  'Janata Dal  (Secular)': { k: 'JD(S)', n: 'Janata Dal (Secular)', c: '#5E8C31', a: N },
  'Viduthalai Chiruthaigal Katchi': { k: 'VCK', c: '#2B4C9B', a: I },
  'Communist Party of India': { k: 'CPI', c: '#E2583E', a: I },
  'Rashtriya Lok Dal': { k: 'RLD', c: '#7FB069', a: N },
  'Jammu & Kashmir National Conference': { k: 'JKNC', c: '#A23B4A', a: I },
  'United People’s Party, Liberal': { k: 'UPPL', c: '#C99700', a: N },
  'Asom Gana Parishad': { k: 'AGP', c: '#3AAFA9', a: N },
  'Hindustani Awam Morcha (Secular)': { k: 'HAM(S)', c: '#5C6B73', a: N },
  'Kerala Congress': { k: 'KC', c: '#8E5572', a: I },
  'Revolutionary Socialist Party': { k: 'RSP', c: '#9B2226', a: I },
  'Nationalist Congress Party': { k: 'NCP', c: '#00A5B5', a: N },
  'Voice of the People Party': { k: 'VPP', c: '#6D597A' },
  'Zoram People’s Movement': { k: 'ZPM', c: '#355070' },
  'Shiromani Akali Dal': { k: 'SAD', c: '#0F4C81' },
  'Rashtriya Loktantrik Party': { k: 'RLP', c: '#B5A642', a: I },
  'Bharat Adivasi Party': { k: 'BAP', c: '#BC4749', a: I },
  'Sikkim Krantikari Morcha': { k: 'SKM', c: '#A44A3F', a: N },
  'Marumalarchi Dravida Munnetra Kazhagam': { k: 'MDMK', c: '#C1121F', a: I },
  'Aazad Samaj Party (Kanshi Ram)': { k: 'ASP(KR)', c: '#4361EE' },
  'Apna Dal (Soneylal)': { k: 'AD(S)', c: '#E07A5F', a: N },
  'AJSU Party': { k: 'AJSU', c: '#577590', a: N },
  'All India Majlis-E-Ittehadul Muslimeen': { k: 'AIMIM', c: '#136F63' },
  'Bharat Rashtra Samithi': { k: 'BRS', c: '#D45D9E' },
  'Naam Tamilar Katchi': { k: 'NTK', c: '#6A040F' },
  Independent: { k: 'IND', n: 'Independents', c: '#8C8C8C', solo: 1 },
  'None of the Above': { k: 'NOTA', n: 'None of the above', c: '#D0D0D0', none: 1 },
};
const STATE = { 'NCT OF Delhi': 'Delhi', 'Dadra & Nagar Haveli and Daman & Diu': 'Dadra & Nagar Haveli and Daman & Diu' };

export default function () {
  const rows = table(text(raw('india', 'thecont1-2024-parliamentary.csv')), ';');
  const P = new Parties(KNOWN), regions = [], units = new Map();
  for (const r of rows) {
    const st = STATE[r.State] || r.State;
    let ri = regions.findIndex(x => x[0] === st); if (ri < 0) ri = regions.push([st, 0]) - 1;
    const name = titleCase(r.Constituency.trim().replace(/\s+/g, ' ')), key = st + '|' + name;
    if (!units.has(key)) { units.set(key, { n: name, r: ri, c: [] }); regions[ri][1]++; }
    const open = !/^\d+$/.test(r.Votes);
    if (open) units.get(key).open = 1; // elected unopposed, no poll held
    units.get(key).c.push([P.id(r.Party, r.Party.replace(/\s+/g, ' ')), open ? 0 : +r.Votes, titleCase(r.Candidate.trim())]);
  }
  const list = [...units.values()].map(u => {
    u.c.sort((a, b) => b[1] - a[1]);
    const o = { n: u.n, r: u.r, v: u.c.flatMap(c => [c[0], c[1]]), c: u.c.slice(0, 3).map(c => c[2]) };
    if (u.open) o.open = 1;
    return o;
  });

  const geo = JSON.parse(fs.readFileSync(raw('india', 'geo', 'india_ls_seats_543.geojson')));
  return {
    d: {
      id: 'india-2024', name: 'India', year: 2024, house: 'Lok Sabha', date: '2024-06-04', rule: 'fptp',
      unit: ['constituency', 'constituencies'], area: 'state',
      parties: P.list, regions, units: list,
    },
    map: {
      proj: laea(80, 23), features: geo.features, opt: { squeeze: 1.1, pull: 0.14, anchor: 0.01, seed: 2 },
      key: f => [norm(f.properties.state_ut_name.replace(/^Andaman & Nicobar$/, 'Andaman & Nicobar Islands')), norm(f.properties.ls_seat_name.replace(/\(ex.*\)/, ''))],
      unit: u => [norm(regions[u.r][0]), norm(u.n)],
    },
  };
}
