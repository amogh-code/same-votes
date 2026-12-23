// Ten things to play with, from counting on fingers to Arrow's theorem.
import { el, svg, fmt, pct, still } from './util.js';
import { realBallots } from '../engine/ballots.js';
import { plurality, runoff, instantRunoff, condorcet, condorcetOrMinimax, borda, headToHead } from '../engine/single.js';
import { sum } from '../engine/apportion.js';
import { banzhaf } from '../engine/metrics.js';
import { rng } from '../engine/lottery.js';

const C = ['#7d3cb0', '#2272c3', '#e3b505', '#2f9e5b', '#e0608f'], INK = '#0d0f12';
// Drawings shrink on a phone, so their lettering grows to stay readable.
const T = (x, y, s, { most = 1.65, ...o } = {}) => svg('text', { x, y, fill: INK, 'font-weight': 600, ...o, 'font-size': (o['font-size'] || 16) * (innerWidth < 700 ? most : 1) }, document.createTextNode(s));
const slider = (name, min, max, value, oninput, step = 1) => { const n = el('b', { text: String(value) }); const i = el('input', { type: 'range', min, max, step, value, oninput: () => { n.textContent = i.value; oninput(+i.value); } }); const l = el('label', {}, name, i, n); l.set = v => { i.value = v; n.textContent = v; }; return l; };
const btn = (text, onclick, cls = 'line') => el('button', { class: cls, text, onclick });
const choices = (items, pick) => { const b = items.map(([k, t]) => btn(t, () => { mark(k); pick(k); })), mark = k => b.forEach((x, i) => x.setAttribute('aria-pressed', String(items[i][0] === k))); b.mark = mark; return b; };
const drag = (node, move) => { node.style.touchAction = 'none'; node.addEventListener('pointerdown', e => { node.setPointerCapture(e.pointerId); const f = v => move(v); f(e); const up = () => { node.removeEventListener('pointermove', f); node.removeEventListener('pointerup', up); node.removeEventListener('pointercancel', up); }; node.addEventListener('pointermove', f); node.addEventListener('pointerup', up); node.addEventListener('pointercancel', up); }); };
const inside = (root, e) => { const m = root.getScreenCTM().inverse(), p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m); return [p.x, p.y]; };

/** Ballots as columns, first choice on top. */
function ballots(piles, names, { x = 0, y = 0, w = 1000, h = 190, dead = [] } = {}) {
  const n = sum(piles.map(b => b.w)), g = svg('g'), cw = w / n, rows = Math.max(...piles.map(b => b.r.length)); let i = 0;
  for (const b of piles) { for (let k = 0; k < b.w; k++, i++) { const live = b.r.filter(c => !dead.includes(c)); b.r.forEach((c, j) => g.append(svg('rect', { x: x + i * cw, y: y + j * h / rows, width: Math.max(1, cw - 2), height: h / rows - 2, fill: C[c], opacity: dead.includes(c) ? 0.08 : c === live[0] ? 1 : 0.3 }))); } }
  return g;
}
const bars = (votes, names, { y = 0, w = 1000, max = Math.max(...votes), win = -1, unit = '' } = {}) => svg('g', {}, votes.map((v, i) => svg('g', { opacity: v > 0 ? 1 : 0.25 }, T(0, y + i * 38 + 21, names[i], { 'font-weight': i === win ? 850 : 600 }), svg('rect', { x: 120, y: y + i * 38 + 3, width: Math.max(0, (w - 220) * v / (max || 1)), height: 26, fill: C[i] }), T(130 + (w - 220) * Math.max(0, v) / (max || 1), y + i * 38 + 22, (Number.isInteger(v) ? v : v.toFixed(1)) + unit + (i === win ? '  wins' : ''), { 'font-weight': i === win ? 850 : 500 }))));

// 1 -----------------------------------------------------------------------------
function five(table, say) {
  const N = ['Idli', 'Dosa', 'Poha', 'Paratha', 'Upma'], P = [[18, 0, 3, 4, 2, 1], [12, 1, 4, 3, 2, 0], [10, 2, 1, 4, 3, 0], [9, 3, 2, 4, 1, 0], [4, 4, 1, 3, 2, 0], [2, 4, 2, 3, 1, 0]].map(([w, ...r]) => ({ w, r })), src = realBallots(5, P), seen = new Set(), s = svg('svg', { viewBox: '0 0 1000 400' });
  const R = { a: ['Most first choices', () => { const r = plurality(src); return [r.winner, r.votes, []]; }], b: ['Top two meet again', () => { const r = runoff(src); return [r.winner, r.rounds[1].votes, [0, 1, 2, 3, 4].filter(i => !r.finalists.includes(i))]; }], c: ['Last one out, repeat', () => { const r = instantRunoff(src, { full: true }); return [r.winner, r.rounds.at(-1).votes, r.out]; }], d: ['Points for every place', () => { const r = borda(src); return [r.winner, r.points, []]; }], e: ['Beat everyone one on one', () => { const r = condorcet(src); return [r.winner, r.wins, []]; }] };
  const show = k => { const [w, v, dead] = R[k][1](); seen.add(w); s.replaceChildren(ballots(P, N, { dead }), bars(v, N, { y: 208, win: w, unit: k === 'e' ? ' rivals beaten' : k === 'd' ? ' points' : '' })); say(seen.size === 5 ? 'Five fair-sounding rules, five different breakfasts. The ballots never changed.' : `${N[w]} wins. Same 55 ballots, ${seen.size} ${seen.size === 1 ? 'winner' : 'different winners'} so far.`); };
  const b = choices(Object.entries(R).map(([k, r]) => [k, r[0]]), show); table.append(s, el('div', { class: 'tools' }, b)); b.mark('a'); show('a');
}

// 2 -----------------------------------------------------------------------------
function lines(table, say) {
  const O = new Set([1, 3, 6, 8, 11, 13, 16, 18, 21, 23]), G = ['#0d0f12', '#5a626b', '#97a0a8', '#7b5a3c', '#3f6f74'];
  let own = new Array(25).fill(-1), pen = 0, full = false; const s = svg('svg', { viewBox: '0 0 700 440', style: 'max-height:62vh' }), adj = i => [i % 5 && i - 1, i % 5 < 4 && i + 1, i > 4 && i - 5, i < 20 && i + 5].filter((x, k) => x !== false && !(k === 0 && i % 5 === 0) && !(k === 2 && i < 5));
  const whole = d => { const m = own.map((x, i) => i).filter(i => own[i] === d); if (m.length !== 5) return false; const seen = new Set([m[0]]), q = [m[0]]; while (q.length) for (const j of adj(q.pop())) if (own[j] === d && !seen.has(j)) { seen.add(j); q.push(j); } return seen.size === 5; };
  const draw = () => {
    s.replaceChildren(); const z = 84; let o = 0, done = 0;
    for (let i = 0; i < 25; i++) { const x = 10 + (i % 5) * z, y = 10 + Math.floor(i / 5) * z; s.append(svg('rect', { x, y, width: z, height: z, fill: own[i] < 0 ? '#fff' : G[own[i]], 'fill-opacity': own[i] < 0 ? 1 : 0.2 }), svg('circle', { cx: x + z / 2, cy: y + z / 2, r: 23, fill: O.has(i) ? C[0] : C[1] })); }
    for (let i = 0; i < 25; i++) { const x = 10 + (i % 5) * z, y = 10 + Math.floor(i / 5) * z; if (i % 5 < 4) s.append(svg('path', { d: `M${x + z} ${y}v${z}`, stroke: INK, 'stroke-width': own[i] !== own[i + 1] ? 6 : 0.5, 'stroke-linecap': 'round' })); if (i < 20) s.append(svg('path', { d: `M${x} ${y + z}h${z}`, stroke: INK, 'stroke-width': own[i] !== own[i + 5] ? 6 : 0.5, 'stroke-linecap': 'round' })); }
    s.append(svg('rect', { x: 10, y: 10, width: 420, height: 420, fill: 'none', stroke: INK, 'stroke-width': 6 }));
    for (let d = 0; d < 5; d++) { const m = own.map((x, i) => i).filter(i => own[i] === d), a = m.filter(i => O.has(i)).length, ok = whole(d); if (ok) { done++; if (a > 2) o++; } const g = svg('g', { style: 'cursor:pointer', onclick: () => { pen = d; draw(); } }, svg('rect', { x: 466, y: 14 + d * 84, width: 220, height: 66, fill: pen === d ? '#e9ecee' : '#fff', stroke: INK, 'stroke-width': pen === d ? 4 : 1.5 }), Array.from({ length: 5 }, (_, k) => svg('circle', { cx: 494 + k * 30, cy: 47 + d * 84, r: 11, fill: k < a ? C[0] : k < m.length ? C[1] : '#fff', stroke: k < m.length ? 'none' : '#b9c0c6', 'stroke-width': 1.5 })), T(644, 53 + d * 84, ok ? '✓' : m.length + '/5', { fill: ok ? (a > 2 ? C[0] : C[1]) : INK, 'font-weight': 800, 'font-size': 18, most: 1.1 })); s.append(g); }
    say(done < 5 ? `Purple has 10 voters, blue has 15. Draw five joined districts of five so that purple wins three. ${done} of 5 done.` : o >= 3 ? `Purple wins ${o} of 5 districts with 40% of the voters. You drew the lines, not the votes.` : `Purple wins ${o} of 5. Same people, different lines. Try to reach three.`);
  };
  const cell = e => { const [x, y] = inside(s, e), i = Math.floor((x - 10) / 84), j = Math.floor((y - 10) / 84); if (i < 0 || i > 4 || j < 0 || j > 4) return; const k = j * 5 + i;
    // Touch a painted square to rub it out; drag over empty ones to fill the chosen district.
    if (e.type === 'pointerdown') { full = false; if (own[k] >= 0) { pen = own[k]; own[k] = -1; full = true; draw(); return; } }
    if (full || own[k] >= 0 || own.filter(x => x === pen).length > 4) return;
    own[k] = pen; if (own.filter(x => x === pen).length === 5) { full = true; const n = [0, 1, 2, 3, 4].find(d => own.filter(x => x === d).length < 5); if (n !== undefined) pen = n; } draw();
  };
  drag(s, cell);
  const set = str => { own = [...str].map(Number); draw(); };
  table.append(s, el('div', { class: 'tools' }, btn('Clear', () => { own.fill(-1); pen = 0; draw(); }), btn('Show purple winning 3', () => set(SOL.three)), btn('Show purple winning 0', () => set(SOL.zero)), btn('Show purple winning 2', () => set(SOL.two)))); draw();
}
export const SOL = { three: '0000122301233312344124441', zero: '0001100112331223442233444', two: '0001203012333123411244442' };

// 3 -----------------------------------------------------------------------------
function price(table, say) {
  const V = [47000, 26000, 14000, 8000, 5000], N = ['Kites', 'Mangoes', 'Rivers', 'Lamps', 'Drums'], s = svg('svg', { viewBox: '0 0 1000 300' });
  const show = p => { const seats = V.map(v => Math.floor(v / p)), t = sum(seats); s.replaceChildren(); V.forEach((v, i) => { const y = i * 58, k = 760 / 47000; s.append(T(0, y + 30, N[i]), svg('rect', { x: 100, y: y + 6, width: v * k, height: 40, fill: C[i], opacity: 0.22 })); for (let j = 0; j < seats[i]; j++) s.append(svg('rect', { x: 100 + j * p * k + 1.5, y: y + 6, width: p * k - 3, height: 40, fill: C[i] })); s.append(T(112 + v * k, y + 34, seats[i], { 'font-size': 24, 'font-weight': 850 })); }); say(t === 10 ? `Exactly 10 seats sold at ${fmt(p)} votes each. That is the whole D’Hondt method.` : t > 10 ? `${t} seats sold, but only 10 exist. Raise the price.` : `Only ${t} of 10 seats sold. Lower the price.`); };
  table.append(s, el('div', { class: 'tools' }, slider('Votes per seat', 5000, 16000, 14000, show, 100))); show(14000);
}

// 4 -----------------------------------------------------------------------------
function spoiler(table, say) {
  const X = [300, 640, 900], N = ['A', 'B', 'C'], s = svg('svg', { viewBox: '0 0 1000 420' }), rand = rng(5), V = Array.from({ length: 300 }, () => 500 + 170 * Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(6.2832 * rand())).filter(x => x > 10 && x < 990).sort((a, b) => a - b);
  const stack = {}; const pts = V.map(x => { const k = Math.round(x / 14); stack[k] = (stack[k] || 0) + 1; return [k * 14, 300 - stack[k] * 11]; });
  const draw = () => {
    s.replaceChildren(); const P = V.map(x => ({ w: 1, r: [0, 1, 2].sort((a, b) => Math.abs(X[a] - x) - Math.abs(X[b] - x)) })), src = realBallots(3, P), f = plurality(src), i = instantRunoff(src).winner, c = condorcetOrMinimax(src).winner;
    pts.forEach(([x, y], k) => s.append(svg('circle', { cx: x, cy: y, r: 5, fill: C[P[k].r[0]] }))); s.append(svg('path', { d: 'M10 312H990', stroke: INK, 'stroke-width': 2 }));
    X.forEach((x, k) => s.append(svg('path', { d: `M${x} 320l-20 26v34h40v-34z`, fill: C[k], stroke: INK, 'stroke-width': 2, style: 'cursor:grab', 'data-k': k }), T(x, 370, N[k], { fill: '#fff', 'text-anchor': 'middle', 'font-weight': 850, 'font-size': 20, 'pointer-events': 'none' }), T(x, 404, f.votes[k], { 'text-anchor': 'middle' })));
    say(`Most votes: ${N[f.winner]}. Instant runoff: ${N[i]}. One on one: ${N[c]}. ${f.winner !== c ? 'The person who beats everyone alone just lost.' : 'Drag someone until the three rules disagree.'}`);
  };
  let k = -1; s.style.touchAction = 'none'; s.addEventListener('pointerdown', e => { const [x, y] = inside(s, e); if (y < 300) return; k = [0, 1, 2].sort((a, b) => Math.abs(X[a] - x) - Math.abs(X[b] - x))[0]; s.setPointerCapture(e.pointerId); }); s.addEventListener('pointermove', e => { if (k < 0) return; X[k] = Math.max(25, Math.min(975, inside(s, e)[0])); draw(); }); const off = () => { k = -1; }; s.addEventListener('pointerup', off); s.addEventListener('pointercancel', off);
  const set = v => { v.forEach((x, i) => { X[i] = x; }); draw(); }; table.append(s, el('div', { class: 'tools' }, btn('Split the vote', () => set([380, 560, 690])), btn('Squeeze the middle', () => set([400, 500, 600])), btn('Start over', () => set([300, 640, 900])))); draw();
}

// 5 -----------------------------------------------------------------------------
function cycle(table, say) {
  const N = ['Rock', 'Paper', 'Scissors'], W = [60, 20, 30], O = [[0, 2, 1], [1, 0, 2], [2, 1, 0]], s = svg('svg', { viewBox: '0 0 1000 420' }), at = [[500, 70], [820, 330], [180, 330]];
  const draw = () => {
    const src = realBallots(3, O.map((r, i) => ({ w: W[i], r })).filter(b => b.w)), m = headToHead(src), c = condorcet(src, m), tot = sum(W); s.replaceChildren();
    for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const w = m[a][b] > m[b][a] ? a : b, l = w === a ? b : a, [x1, y1] = at[w], [x2, y2] = at[l], d = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / d, uy = (y2 - y1) / d; if (m[a][b] === m[b][a]) continue; const ex = x2 - ux * 78, ey = y2 - uy * 78; s.append(svg('path', { d: `M${x1 + ux * 66} ${y1 + uy * 66}L${ex} ${ey}`, stroke: C[w], 'stroke-width': 5 + 40 * (m[w][l] / tot - 0.5) }), svg('path', { d: `M${ex + ux * 18} ${ey + uy * 18}L${ex - uy * 17} ${ey + ux * 17}L${ex + uy * 17} ${ey - ux * 17}z`, fill: C[w] }), T((x1 + x2) / 2 + (y1 === y2 ? 0 : (x1 + x2) / 2 > 500 ? 22 : -22), (y1 + y2) / 2 + (y1 === y2 ? 40 : 0), `${m[w][l]} beat ${m[l][w]}`, { 'text-anchor': y1 === y2 ? 'middle' : (x1 + x2) / 2 > 500 ? 'start' : 'end' })); }
    at.forEach(([x, y], i) => s.append(svg('circle', { cx: x, cy: y, r: 60, fill: C[i], stroke: c.winner === i ? INK : 'none', 'stroke-width': 7 }), T(x, y + 6, N[i], { 'text-anchor': 'middle', fill: i === 2 ? INK : '#fff', 'font-weight': 800, 'font-size': 19, most: 1.3 })));
    say(c.cycle ? 'A circle. Every winner loses to someone, though each voter’s own ranking makes perfect sense.' : c.winner >= 0 ? `${N[c.winner]} beats both others. Shift the three piles until nobody does.` : 'A dead heat. Nudge a pile.');
  };
  table.append(s, el('div', { class: 'tools' }, O.map((r, i) => slider(r.map(x => N[x]).join(' > '), 0, 60, W[i], v => { W[i] = v; draw(); })))); draw();
}

// 6 -----------------------------------------------------------------------------
function lose(table, say) {
  const N = ['Asha', 'Bilal', 'Chen'], s = svg('svg', { viewBox: '0 0 1000 430' });
  const show = k => { const P = [{ w: 39 + k, r: [0, 1, 2] }, { w: 35 - k, r: [1, 2, 0] }, { w: 26, r: [2, 0, 1] }], r = instantRunoff(realBallots(3, P), { full: true }); s.replaceChildren(T(0, 18, 'First choices'), svg('g', { transform: 'translate(0 26)' }, bars(r.rounds[0].votes, N, { max: 65 })), T(0, 182, `${N[r.out[0]]} is last and goes out. Their voters move on.`), svg('g', { transform: 'translate(0 190)' }, bars(r.rounds[1].votes, N, { max: 65, win: r.winner })), ballots(P, N, { y: 330, h: 95, dead: [r.out[0]] })); say(r.winner === 0 ? (k ? `${k} of Bilal’s voters now put Asha first. Asha still wins. Win over a few more.` : 'Asha wins this runoff. Now make Asha more popular and see what happens.') : `Asha gained ${k} supporters and lost the election. Nothing else changed.`); };
  table.append(s, el('div', { class: 'tools' }, slider('Voters won over by Asha', 0, 10, 0, show, 2))); show(0);
}

// 7 -----------------------------------------------------------------------------
export const CENSUS = { 'New York': 5082871, Pennsylvania: 4282891, Ohio: 3198062, Illinois: 3077871, Missouri: 2168380, Indiana: 1978301, Massachusetts: 1783085, Kentucky: 1648690, Michigan: 1636937, Iowa: 1624615, Texas: 1591749, Tennessee: 1542359, Georgia: 1542180, Virginia: 1512565, 'North Carolina': 1399750, Wisconsin: 1315497, Alabama: 1262505, Mississippi: 1131597, 'New Jersey': 1131116, Kansas: 996096, 'South Carolina': 995577, Louisiana: 939946, Maryland: 934943, California: 864694, Arkansas: 802525, Minnesota: 780773, Maine: 648936, Connecticut: 622700, 'West Virginia': 618457, Nebraska: 452402, 'New Hampshire': 346991, Vermont: 332286, 'Rhode Island': 276531, Florida: 269493, Colorado: 194327, Oregon: 174768, Delaware: 146608, Nevada: 62266 };
/** Exact shares rounded down (every state keeps at least one), then largest leftovers. */
export function hamilton(V, h) {
  const t = sum(V), out = V.map(v => Math.max(1, Math.floor(v * h / t))), left = V.map((v, i) => (v * h < t ? -1 : (v * h) % t));
  V.map((_, i) => i).sort((a, b) => left[b] - left[a]).slice(0, h - sum(out)).forEach(i => { out[i]++; }); return out;
}
function extra(table, say) {
  const N = Object.keys(CENSUS), V = Object.values(CENSUS), s = svg('svg', { viewBox: '0 0 1000 330' });
  const show = h => { const a = hamilton(V, h), b = hamilton(V, h - 1), i = N.indexOf('Alabama'); s.replaceChildren(); N.forEach((n, k) => { const x = k * 26 + 6; for (let j = 0; j < a[k]; j++) s.append(svg('rect', { x, y: 290 - j * 9, width: 21, height: 7, fill: a[k] > b[k] && j === a[k] - 1 ? C[3] : k === i ? C[0] : '#9aa3ab' })); if (a[k] < b[k]) s.append(svg('rect', { x, y: 290 - a[k] * 9, width: 21, height: 7, fill: 'none', stroke: C[0], 'stroke-width': 2 })); s.append(T(x + 10, 313, n.split(' ').map(w => w[0]).join(''), { 'font-size': 11, 'text-anchor': 'middle', 'font-weight': k === i ? 850 : 500 })); }); s.append(T(440, 60, `${h} seats`, { 'font-size': 44, 'font-weight': 850 }), T(440, 92, `Alabama gets ${a[i]}`, { 'font-size': 22, fill: C[0], 'font-weight': 800 })); const lost = N.filter((_, k) => a[k] < b[k]); say(lost.length ? `The House grew by one seat and ${lost.join(' and ')} lost one. This really stopped the US Congress in 1881.` : 'Green marks who gained the newest seat. Keep adding seats and watch Alabama.'); };
  table.append(s, el('div', { class: 'tools' }, slider('Seats in the House', 290, 310, 295, show))); show(295);
}

// 8 -----------------------------------------------------------------------------
function power(table, say) {
  const N = ['Germany', 'France', 'Italy', 'Netherlands', 'Belgium', 'Luxembourg'], W = [4, 4, 4, 2, 2, 1], COL = [...C, '#7a8791'], s = svg('svg', { viewBox: '0 0 1000 380' });
  const show = q => { const z = banzhaf(W, q), pow = z.share || z.index || z, t = sum(pow); s.replaceChildren(T(150, 18, 'Votes'), T(590, 18, 'Real power')); N.forEach((n, i) => { const y = 32 + i * 56, p = t ? pow[i] / t : 0; s.append(T(0, y + 27, n)); for (let j = 0; j < W[i]; j++) s.append(svg('rect', { x: 150 + j * 84, y, width: 78, height: 40, fill: COL[i] })); s.append(svg('rect', { x: 590, y, width: 300 * p / 0.34, height: 40, fill: COL[i] }), T(600 + 300 * p / 0.34, y + 27, pct(p, 0), { 'font-weight': 850, 'font-size': 20 })); }); const lux = pow[5]; say(lux === 0 ? `At ${q} votes to pass, Luxembourg’s vote can never change anything. That was the real rule from 1958 to 1973.`.replace(q === 12 ? '' : ' That was the real rule from 1958 to 1973.', '') : `At ${q} votes to pass, Luxembourg holds ${pct(lux / t, 0)} of the power with 6% of the votes. Votes are not power.`); };
  table.append(s, el('div', { class: 'tools' }, slider('Votes needed, of 17', 9, 17, 12, show))); show(12);
}

// 9 -----------------------------------------------------------------------------
function yee(table, say) {
  const P = [[0.37, 0.35], [0.5, 0.46], [0.62, 0.58], [0.66, 0.74]], S = 600, cv = el('canvas', { width: S, height: S, style: 'width:100%;max-width:560px;margin:auto;touch-action:none;cursor:grab;aspect-ratio:1' }), g = cv.getContext('2d'), R = rng(9), D = Array.from({ length: 220 }, () => { const a = 6.2832 * R(), r = 0.2 * Math.sqrt(-2 * Math.log(1 - R())); return [r * Math.cos(a), r * Math.sin(a)]; }); let rule = 'irv', grab = -1, slow = 0;
  const rgb = C.map(h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)));
  const winner = (cx, cy) => { const n = 4, B = D.map(([dx, dy]) => P.map(([x, y]) => (x - cx - dx) ** 2 + (y - cy - dy) ** 2)); if (rule === 'one') { let b = 0; for (let i = 1; i < n; i++) { let v = 0; for (const d of B) if (d[i] < d[b]) v++; if (v * 2 > B.length) b = i; } return b; } const on = [1, 1, 1, 1]; for (let left = n; ; left--) { const v = [0, 0, 0, 0]; for (const d of B) { let b = -1; for (let i = 0; i < n; i++) if (on[i] && (b < 0 || d[i] < d[b])) b = i; v[b]++; } let hi = -1, lo = -1; for (let i = 0; i < n; i++) if (on[i]) { if (hi < 0 || v[i] > v[hi]) hi = i; if (lo < 0 || v[i] < v[lo]) lo = i; } if (rule === 'fptp' || v[hi] * 2 > B.length || left < 3) return hi; on[lo] = 0; } };
  const draw = N => { const im = new ImageData(N, N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const c = rgb[winner((x + 0.5) / N, (y + 0.5) / N)], k = 4 * (y * N + x); im.data[k] = c[0]; im.data[k + 1] = c[1]; im.data[k + 2] = c[2]; im.data[k + 3] = 255; } const t = el('canvas', { width: N, height: N }); t.getContext('2d').putImageData(im, 0, 0); g.imageSmoothingEnabled = false; g.drawImage(t, 0, 0, S, S); P.forEach(([x, y], i) => { g.beginPath(); g.arc(x * S, y * S, 17, 0, 7); g.fillStyle = C[i]; g.fill(); g.lineWidth = 5; g.strokeStyle = '#fff'; g.stroke(); g.lineWidth = 1.5; g.strokeStyle = INK; g.beginPath(); g.arc(x * S, y * S, 20, 0, 7); g.stroke(); }); };
  const soon = () => { draw(50); clearTimeout(slow); slow = setTimeout(() => cv.isConnected && draw(150), 180); };
  const xy = e => { const b = cv.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]; };
  cv.addEventListener('pointerdown', e => { const [x, y] = xy(e); grab = [0, 1, 2, 3].sort((a, b) => Math.hypot(P[a][0] - x, P[a][1] - y) - Math.hypot(P[b][0] - x, P[b][1] - y))[0]; cv.setPointerCapture(e.pointerId); }); cv.addEventListener('pointermove', e => { if (grab < 0) return; P[grab] = xy(e).map(v => Math.max(0.03, Math.min(0.97, v))); soon(); }); for (const k of ['pointerup', 'pointercancel']) cv.addEventListener(k, () => { grab = -1; });
  const tell = { fptp: 'Most votes: someone sitting right between rivals loses their own ground.', irv: 'Instant runoff: look for islands and jagged edges. Moving towards a candidate can make them lose.', one: 'One on one: every point goes to the nearest candidate. Clean straight borders.' };
  const b = choices([['fptp', 'Most votes'], ['irv', 'Instant runoff'], ['one', 'One on one']], k => { rule = k; soon(); say(tell[k]); }); table.append(cv, el('div', { class: 'tools' }, b)); b.mark('irv'); soon(); say(tell.irv); return () => clearTimeout(slow);
}

// 10 ----------------------------------------------------------------------------
function arrow(table, say) {
  const N = ['A', 'B', 'C'], s = svg('svg', { viewBox: '0 0 1000 330' }), broken = new Set(), all = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]; let R = rng(Date.now() & 65535);
  const RULES = { plurality: ['Most first choices', b => plurality(b).winner], irv: ['Instant runoff', b => instantRunoff(b).winner], borda: ['Points for places', b => borda(b).winner], pair: ['One on one', b => condorcetOrMinimax(b).winner], boss: ['One voter decides', null] };
  const win = (k, P, out) => { const A = [0, 1, 2].filter(c => c !== out); if (k === 'boss') return P[0].r.find(c => c !== out); const m = P.map(b => ({ w: b.w, r: b.r.filter(c => c !== out).map(c => A.indexOf(c)) })); return A[RULES[k][1](realBallots(A.length, m))]; };
  const test = k => { let P, tries = 0; for (; tries < 20000; tries++) { P = Array.from({ length: 11 }, () => ({ w: 1, r: all[Math.floor(R() * 6)] })); const w = win(k, P, -1); if (k !== 'boss') { const f = plurality(realBallots(3, P)); if (f.tie) continue; if (k === 'borda' && borda(realBallots(3, P)).tie) continue; } for (const out of [0, 1, 2]) if (out !== w && win(k, P, out) !== w) { const v = win(k, P, out); broken.add(k); s.replaceChildren(T(0, 18, `With all three: ${N[w]} wins`, { 'font-size': 20, 'font-weight': 800 }), ballots(P, N, { y: 28, h: 110 }), T(0, 186, `${N[out]} drops out, no one changes their mind: ${N[v]} wins`, { 'font-size': 20, 'font-weight': 800 }), ballots(P, N, { y: 196, h: 110, dead: [out] })); say(broken.size >= 4 ? 'Every rule breaks. In 1951 Kenneth Arrow proved it: only letting one voter decide everything never does.' : `Broken. ${N[out]} was losing anyway, yet leaving changed who won. ${broken.size} of 5 rules broken.`); return; } } s.replaceChildren(T(0, 18, '20,000 random elections, not one break', { 'font-size': 20, 'font-weight': 800 }), ballots(P, N, { y: 28, h: 110 }), svg('rect', { x: -1, y: 24, width: 90, height: 118, fill: 'none', stroke: INK, 'stroke-width': 5 })); say('This one never breaks. The voter in the box simply decides for everybody. Democracy is the part that breaks.'); };
  const b = choices(Object.entries(RULES).map(([k, r]) => [k, r[0]]), test); table.append(s, el('div', { class: 'tools' }, b)); s.append(...C.slice(0, 3).map((c, i) => svg('g', {}, svg('rect', { x: 120 + i * 270, y: 60, width: 220, height: 200, fill: c }), T(230 + i * 270, 178, N[i], { 'text-anchor': 'middle', fill: i === 2 ? INK : '#fff', 'font-size': 60, 'font-weight': 850 })))); say('Pick a rule. The page will hunt for an election where a loser quitting changes the winner.');
}

export const PUZZLES = [
  { id: 'five', t: 'Five winners, one pile', d: 'The same 55 ballots', q: 'What should the canteen cook? Count the same ballots five ways.', f: five, why: 'An example shared by the mathematician Joseph Malkevitch. Each column is one voter, favourite on top.' },
  { id: 'lines', t: 'Draw the lines', d: 'Win with 40%', q: 'Drag across the squares to draw districts.', f: lines, why: 'This is gerrymandering, named after Governor Elbridge Gerry’s 1812 map of Massachusetts. Rules that share seats by votes leave nothing to win by drawing lines.' },
  { id: 'price', t: 'Sell ten seats', d: 'Find the right price', q: 'Seats cost votes. Set one price for everybody and sell exactly ten.', f: price, why: 'Dividing by a price and rounding down gives the same answer as the D’Hondt table used in Spain, the Netherlands and Japan. Rounding to the nearest instead gives Sainte-Laguë, used in Germany and New Zealand.' },
  { id: 'spoiler', t: 'The spoiler', d: 'Drag to ruin it', q: 'Every dot votes for the nearest house. Drag the houses.', f: spoiler, why: 'Two similar candidates split their voters under most votes wins. Instant runoff repairs that, but can drop the one in the middle who would beat either rival alone.' },
  { id: 'cycle', t: 'Rock, paper, voters', d: 'Make a circle', q: 'Three groups of voters. Change their sizes until nobody can win.', f: cycle, why: 'The Marquis de Condorcet described this in 1785. A crowd can prefer A to B, B to C, and C to A, even when no single person does.' },
  { id: 'lose', t: 'Win by losing', d: 'More votes, no seat', q: 'Asha is winning. Give Asha more supporters.', f: lose, why: 'Mathematicians call this a failure of monotonicity. Any rule that knocks out candidates round by round can do it.' },
  { id: 'extra', t: 'The seat that vanished', d: 'The Alabama paradox', q: 'Add seats to the US House of 1880, one at a time.', f: extra, why: 'Each state gets its exact share rounded down, but never less than one seat, then the largest leftovers get one more. A bigger House shifts every leftover, so a state can slip down the queue. Populations are from the 1880 census.' },
  { id: 'power', t: 'Votes are not power', d: 'The Luxembourg surprise', q: 'Six countries vote together. Move the bar for a yes.', f: power, why: 'Power here means how often your vote turns a losing side into a winning one, over all 64 possible line-ups. It is called the Banzhaf index. The weights are those of the European Economic Community from 1958 to 1973.' },
  { id: 'map', t: 'The map of every election', d: '22,500 elections at once', q: 'Each point is a whole town living around that spot. Its colour shows who wins there. Drag the candidates.', f: yee, why: 'Ka-Ping Yee drew these in 2005. Voters are scattered around each point in a bell shape and vote for the nearest candidate.' },
  { id: 'arrow', t: 'Break every rule', d: 'Arrow’s theorem', q: 'Can a losing candidate change the result just by leaving?', f: arrow, why: 'Kenneth Arrow showed that with three or more choices, no ranking rule can respect unanimous wishes, ignore irrelevant candidates and avoid a dictator all at once. He shared the 1972 Nobel prize in economics.' },
];

const thumbs = {
  five: () => svg('g', {}, [0, 1, 2, 3, 4].map(i => svg('g', {}, [0, 1, 2, 3, 4].map(j => svg('rect', { x: 20 + i * 54, y: 16 + j * 28, width: 48, height: 24, fill: C[(i + j * (i + 1)) % 5] }))))),
  lines: () => svg('g', {}, Array.from({ length: 15 }, (_, i) => svg('circle', { cx: 50 + (i % 5) * 50, cy: 35 + Math.floor(i / 5) * 50, r: 14, fill: i % 5 % 2 ? C[0] : C[1] })), svg('path', { d: 'M75 10v50h50v50h50v-50h50v100', fill: 'none', stroke: INK, 'stroke-width': 6 })),
  price: () => svg('g', {}, [5, 3, 2, 1].map((n, i) => svg('g', {}, Array.from({ length: n }, (_, j) => svg('rect', { x: 20 + j * 52, y: 18 + i * 36, width: 48, height: 28, fill: C[i] }))))),
  spoiler: () => svg('g', {}, Array.from({ length: 48 }, (_, i) => { const a = i % 12, b = Math.floor(i / 12); return b < 4 - Math.abs(a - 5.5) / 1.8 ? svg('circle', { cx: 25 + a * 23, cy: 125 - b * 22, r: 8, fill: C[a < 5 ? 0 : a < 8 ? 1 : 2] }) : null; })),
  cycle: () => svg('g', {}, [[150, 38], [240, 130], [60, 130]].map(([x, y], i) => svg('circle', { cx: x, cy: y, r: 28, fill: C[i] })), svg('path', { d: 'M176 66l36 36M205 132H98M86 104l38-38', stroke: INK, 'stroke-width': 6 })),
  lose: () => svg('g', {}, svg('path', { d: 'M20 140L130 80 170 100 280 24', fill: 'none', stroke: C[0], 'stroke-width': 10 }), svg('path', { d: 'M248 110l34 34m0-34l-34 34', stroke: INK, 'stroke-width': 8 })),
  extra: () => svg('g', {}, [7, 5, 4, 3, 3, 2, 2, 1, 1].map((n, i) => svg('g', {}, Array.from({ length: n }, (_, j) => svg('rect', { x: 18 + i * 30, y: 138 - j * 18, width: 24, height: 14, fill: i === 4 && j === 2 ? 'none' : i === 4 ? C[0] : '#9aa3ab', stroke: i === 4 && j === 2 ? C[0] : 'none', 'stroke-width': 3 }))))),
  power: () => svg('g', {}, [4, 4, 4, 2, 2, 1].map((n, i) => svg('rect', { x: 20, y: 12 + i * 25, width: n * 60, height: 20, fill: [...C, '#7a8791'][i], opacity: i === 5 ? 0.35 : 1 }))),
  map: () => svg('g', {}, svg('path', { d: 'M0 0h160l-20 90L0 110z', fill: C[0] }), svg('path', { d: 'M160 0h140v80l-160 10z', fill: C[1] }), svg('path', { d: 'M0 110l140-20 40 80H0z', fill: C[2] }), svg('path', { d: 'M140 90l160-10v90H180z', fill: C[3] }), svg('path', { d: 'M190 50l30-12 14 24-26 14z', fill: C[2] })),
  arrow: () => svg('g', {}, [0, 1, 2].map(i => svg('rect', { x: 26 + i * 88, y: 30, width: 72, height: 110, fill: C[i], opacity: i === 1 ? 0.15 : 1 })), svg('path', { d: 'M100 24l100 122', stroke: INK, 'stroke-width': 8 })),
};

export function puzzles(root, id) {
  const k = PUZZLES.findIndex(p => p.id === id);
  if (k < 0) { root.append(el('h1', { class: 'sr', text: 'Puzzles' }), el('div', { class: 'wall' }, PUZZLES.map(p => el('a', { href: '#/puzzles/' + p.id }, svg('svg', { viewBox: '0 0 300 170', preserveAspectRatio: p.id === 'map' ? 'xMidYMid slice' : 'xMidYMid meet' }, thumbs[p.id]()), el('b', { text: p.t }), el('span', { text: p.d }))))); return; }
  const p = PUZZLES[k], table = el('div', { class: 'table' }), verdict = el('p', { 'data-busy': true, class: 'verdict', 'aria-live': 'polite' }), a = PUZZLES[k - 1], b = PUZZLES[k + 1];
  root.append(el('div', { class: 'puzzle' }, el('h1', { text: p.t }), el('p', { class: 'ask', text: p.q }), table, verdict, el('details', { class: 'why' }, el('summary', { text: 'Why?' }), el('p', { text: p.why })), el('div', { class: 'next' }, el('a', { href: a ? '#/puzzles/' + a.id : '#/puzzles', text: a ? 'Back: ' + a.t : 'All puzzles' }), el('a', { href: b ? '#/puzzles/' + b.id : '#/', text: b ? 'Next: ' + b.t : 'Now try it on a real country' }))));
  return p.f(table, t => { verdict.textContent = t; });
}
