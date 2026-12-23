import { el, fmt, load } from './util.js';
import { CHECKS } from '../engine/verify.js';

export async function proof(root) {
  let live = true; const total = el('span', { class: 'score', text: '0' }), grid = el('div', { class: 'proofs' });
  root.append(el('div', { class: 'room' }, el('h1', { text: 'Does it count right?' }), el('p', { class: 'lead' }, total, ' real outcomes matched, counted just now. One square each. White means a miss.'), grid, limits()));
  let n = 0, of = 0;
  const cards = CHECKS.map(c => { const cv = el('canvas'), s = el('span', { class: 'score', text: '…' }); grid.append(el('div', { class: 'proof' }, s, el('b', { text: c.t }), el('span', { text: c.w }), cv)); return { c, cv, s }; });
  for (const { c, cv, s } of cards) {
    try {
      const files = c.scots ? (await load('data/scotland/index.json')).map(x => 'data/scotland/' + x[0] + '.json') : c.need.map(x => `data/${x}.json`), data = await Promise.all(files.map(load)); if (!live) return;
      await new Promise(r => setTimeout(r, 30)); const out = c.f(data), ok = out.filter(Boolean).length; n += ok; of += out.length; s.textContent = `${fmt(ok)} of ${fmt(out.length)}`; total.textContent = `${fmt(n)} of ${fmt(of)}`; squares(cv, out);
    } catch (e) { console.error(e); s.textContent = 'Could not load'; }
  }
  root.dataset.done = `${n}/${of}`;
  return () => { live = false; };
}
function squares(cv, out) {
  const W = cv.clientWidth || 300, q = Math.min(2, devicePixelRatio || 1), z = Math.max(3.2, Math.min(9, Math.sqrt(W * 120 / out.length))), cols = Math.floor(W / z), H = Math.ceil(out.length / cols) * z; cv.width = W * q; cv.height = H * q; cv.style.height = H + 'px'; cv.style.marginTop = '8px';
  const g = cv.getContext('2d'); g.scale(q, q); out.forEach((ok, i) => { const x = (i % cols) * z, y = Math.floor(i / cols) * z; if (ok) { g.fillStyle = '#0d0f12'; g.fillRect(x, y, z - 1, z - 1); } else { g.fillStyle = '#fff'; g.fillRect(x, y, z - 1, z - 1); } });
}
const A = (t, u) => el('a', { href: u, text: t });
function limits() {
  const li = (...x) => el('li', {}, ...x);
  return el('div', {}, el('details', { class: 'fold' }, el('summary', { text: 'What it cannot know' }), el('ul', { class: 'limits' },
    li('People would vote differently under different rules. Parties would run differently too. This page moves the counting, never the voters.'),
    li('Most countries never ask for a second choice. Hollow seats show where that matters. Tested on 346 Scottish boxes, first choices plus a learned pattern name the right single winner in 315.'),
    li('Condorcet, lottery voting and fair majority have no parliament to check against. Their maths is tested against brute force instead.'),
    li('India’s file is an unofficial copy of the Election Commission’s results. All 543 winners match, but its vote total is 914 higher than the official one.'),
    li('New Zealand, Spain, Greece and the Scottish Parliament come from Wikipedia’s tables of official results. One New Zealand electorate, Wairarapa, is worked out from the national totals.'),
    li('Voting in pairs or groups of four uses groups drawn by this page, not by any boundary commission.'))),
  el('details', { class: 'fold' }, el('summary', { text: 'Where the votes come from' }), el('ul', { class: 'src' }, [['India 2024', 'https://github.com/thecont1/india-votes-data'], ['UK 2024, UK Parliament', 'https://electionresults.parliament.uk/general-elections/6'], ['Canada 2025, Elections Canada', 'https://www.elections.ca/res/rep/off/ovrGE45/62/data_donnees/table_tableau12.csv'], ['Australia 2025, AEC', 'https://results.aec.gov.au/31496/Website/Downloads/HouseFirstPrefsByCandidateByVoteTypeDownload-31496.csv'], ['France 2024, Ministry of the Interior', 'https://www.data.gouv.fr/fr/datasets/elections-legislatives-des-30-juin-et-7-juillet-2024-resultats-definitifs-du-1er-tour/'], ['Germany 2025, Federal Returning Officer', 'https://www.bundeswahlleiterin.de/bundestagswahlen/2025/ergebnisse/opendata/btw25/csv/kerg2.csv'], ['New Zealand 2026', 'https://en.wikipedia.org/wiki/Results_of_the_2026_New_Zealand_general_election'], ['Scottish ballots 2022, Denis Mollison', 'https://www.macs.hw.ac.uk/~denis/stv_elections/SC2022/details.html'], ['UK second choices, YouGov', 'https://yougov.com/en-gb/articles/50091-how-do-britons-rank-the-main-parties'], ['Canada second choices, Innovative Research', 'https://innovativeresearch.ca/wp-content/uploads/2025/04/CTM-2504-Wave-3-In-Depth-RELEASE-2025-04-25.pdf'], ['US 2024, Federal Election Commission', 'https://www.fec.gov/documents/5645/2024presgeresults.xlsx'], ['Every file, with licences', 'https://github.com/amogh-code/election-engine/blob/main/data/SOURCES.tsv']].map(([t, u]) => el('li', {}, A(t, u))))));
}
