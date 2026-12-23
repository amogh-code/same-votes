// Real Scottish ballot boxes: open one, count it, find where rules disagree.
import { el, fmt, load, pct, still } from './util.js';
import { realBallots } from '../engine/ballots.js';
import { plurality, runoff, instantRunoff, condorcetOrMinimax, borda } from '../engine/single.js';
import { stvBallots } from '../engine/stv.js';

export const PARTY = { SNP: ['Scottish National Party', '#e8c500'], Lab: ['Labour', '#d50032'], Con: ['Conservative', '#0a6fc2'], LD: ['Liberal Democrat', '#f9a01b'], Green: ['Scottish Greens', '#3d9b35'], Alba: ['Alba', '#0f2f6b'], Ind: ['Independent', '#8c8c8c'], SFP: ['Scottish Family Party', '#6b4f9a'] };
const colour = k => (PARTY[k] || [0, '#a3abb2'])[1];
export const unpack = w => (w.b ? w.b.split(' ').map(x => { const i = x.indexOf(':'); return { w: +x.slice(0, i), r: [...x.slice(i + 1)].map(c => parseInt(c, 36)) }; }) : []);
const ONE = [['Most votes', plurality], ['Top two meet again', runoff], ['Instant runoff', instantRunoff], ['Points for places', borda], ['One on one', condorcetOrMinimax]];
export const winners = w => { const s = realBallots(w.c.length, unpack(w)); return ONE.map(([, f]) => f(s).winner); };
const nice = n => n.replace(/\b([A-Z][A-Z'’-]+)\b/g, m => m[0] + m.slice(1).toLowerCase()).replace(/\bMc([a-z])/g, (_, c) => 'Mc' + c.toUpperCase());

export async function boxes(root, arg) {
  const index = await load('data/scotland/index.json'); let live = true, timer = 0;
  const council = el('select', { class: 'pick', 'aria-label': 'Council', style: 'max-width:240px' }, index.map(([id, n]) => el('option', { value: id, text: n }))), ward = el('select', { class: 'pick', 'aria-label': 'Ward', style: 'max-width:300px' });
  const strip = el('canvas', { style: 'width:100%;height:150px', role: 'img', 'aria-label': 'Every ballot in the box, first choice on top' }), chart = el('div', { 'data-busy': true, class: 'count', style: 'gap:12px' }), step = el('p', { class: 'verdict', 'aria-live': 'polite' }), win = el('div', { class: 'winners' }), head = el('b');
  root.append(el('div', { class: 'room' }, el('h1', { text: 'Open a real ballot box' }), el('p', { class: 'lead', text: '1,851,607 ranked ballots. Scotland, May 2022.' }), el('div', { class: 'tools' }, council, ward, el('button', { class: 'big', text: 'Find a box where the rules disagree', onclick: hunt }), el('button', { class: 'line', text: 'Count again', onclick: () => count() })), el('div', { style: 'margin-top:16px' }, strip), el('div', { class: 'two' }, el('div', {}, step, chart), el('div', {}, head, win, el('p', { class: 'note', text: 'If the box could send only one person.' })))));
  let data, w;
  const pick = async (c, i) => { council.value = c; data = await load(`data/scotland/${c}.json`); if (!live) return; ward.replaceChildren(...data.wards.map((x, k) => el('option', { value: k, text: `${x.n}${x.b ? '' : ' (no contest)'}` }))); ward.value = i; w = data.wards[i]; count(); };
  council.onchange = () => pick(council.value, 0); ward.onchange = () => { w = data.wards[+ward.value]; count(); };

  async function hunt() {
    const spots = index.flatMap(([c, , ws]) => ws.map((x, i) => [c, i])).sort(() => Math.random() - 0.5); let best = null;
    for (const [c, i] of spots.slice(0, 60)) { const d = await load(`data/scotland/${c}.json`), x = d.wards[i]; if (!x.b || (data && x === w)) continue; const k = new Set(winners(x)).size; if (!best || k > best.k) best = { k, c, i }; if (k > 2) break; if (!live) return; }
    pick(best.c, best.i);
  }

  function drawStrip() {
    const q = Math.min(2, devicePixelRatio || 1), W = strip.clientWidth, H = 150; strip.width = W * q; strip.height = H * q; const g = strip.getContext('2d'); g.scale(q, q);
    const piles = unpack(w).sort((a, b) => a.r[0] - b.r[0] || (a.r[1] ?? 99) - (b.r[1] ?? 99) || (a.r[2] ?? 99) - (b.r[2] ?? 99)), T = piles.reduce((t, b) => t + b.w, 0), rows = Math.min(8, w.c.length), h = H / rows; let x = 0;
    for (const b of piles) { const d = b.w * W / T; b.r.slice(0, rows).forEach((c, j) => { g.fillStyle = colour(w.c[c][1]); g.globalAlpha = j ? 0.75 : 1; g.fillRect(x, j * h, d + 0.4, h - 1.5); }); x += d; }
  }
  function count() {
    clearTimeout(timer); chart.replaceChildren(); win.replaceChildren(); if (!w.b) { step.textContent = `${w.n} had as many candidates as seats, so nobody voted.`; strip.getContext('2d').clearRect(0, 0, 9999, 9999); return; }
    drawStrip(); const piles = unpack(w), r = stvBallots(w.c.length, w.seats, piles), name = i => nice(w.c[i][0]), max = Math.max(r.quota * 1.15, ...r.stages.flatMap(s => s.votes));
    const rows = w.c.map(([n, p], i) => { const bar = el('i', { style: `background:${colour(p)};width:0` }), v = el('span'), line = el('i', { style: `left:${100 * r.quota / max}%;width:2px;background:#0d0f12;inset-block:-4px` }), row = el('div', {}, el('span', { text: `${name(i)} (${(PARTY[p] || [p])[0]})` }), v, el('em', {}, bar, line)); return { row, bar, v }; });
    r.stages[0].votes.map((v, i) => i).sort((a, b) => r.stages[0].votes[b] - r.stages[0].votes[a]).forEach(i => chart.append(rows[i].row));
    const ones = winners(w), votes = new Set(ones); head.textContent = votes.size === 1 ? 'All five rules agree' : `${votes.size} different winners`; ONE.forEach(([t], k) => { const i = ones[k]; win.append(el('div', {}, el('span', { text: t }), el('b', {}, el('span', { class: 'swatch', style: 'background:' + colour(w.c[i][1]) }), name(i)))); });
    let k = 0; const go = () => {
      if (!live || !chart.isConnected) return; const s = r.stages[k], done = r.elected.filter(i => r.stages.slice(0, k + 1).some(z => (z.elected || []).includes(i)));
      rows.forEach((x, i) => { x.bar.style.width = 100 * s.votes[i] / max + '%'; x.v.textContent = s.votes[i] ? fmt(s.votes[i]) : ''; x.row.className = done.includes(i) ? 'win' : s.votes[i] < 1e-9 ? 'out' : ''; if (done.includes(i)) x.v.textContent = 'elected  ' + fmt(s.votes[i]); });
      step.textContent = k === r.stages.length - 1 ? `Elected: ${r.elected.map(name).join(', ')}.` : k === 0 ? `${w.seats} seats. Pass the black line (${fmt(r.quota)} votes) and you are in.` : s.action === 'exclude' ? `${name(s.who)} goes out. Their ballots move to the next name.` : `${name(s.who)} has votes to spare. The surplus moves on.`;
      if (++k < r.stages.length) timer = setTimeout(go, still() ? 60 : k === 1 ? 1500 : 1150);
    }; requestAnimationFrame(() => requestAnimationFrame(go));
  }
  await pick(...(arg && index.some(x => x[0] === arg) ? [arg, 0] : ['Highland', 0])); if (!arg) hunt();
  return () => { live = false; clearTimeout(timer); };
}
