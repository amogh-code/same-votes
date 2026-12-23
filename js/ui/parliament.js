import { el, fmt, load, paint, pencil, pct, tip, still } from './util.js';
import { RULES, KNOBS, DEFAULTS, PRESET, prepare, run, secondChoices } from '../engine/rules.js';
import { DIVISORS } from '../engine/apportion.js';
import { modelledBallots } from '../engine/ballots.js';
import { instantRunoff } from '../engine/single.js';
import { Chamber, mini } from './chamber.js';

const REAL = { 'india-2024': 'fptp', 'uk-2024': 'fptp', 'canada-2025': 'fptp', 'australia-2025': 'irv', 'france-2024': 'tworound', 'germany-2025': 'mmp', 'newzealand-2026': 'mmp' };
const state = { country: 'india-2024', rule: null, view: 'chamber', opts: {} };
const ready = new Map();

export async function country(id) {
  if (!ready.has(id)) { const c = prepare(await load(`data/${id}.json`)); c.id = id; c.colour = paint(c.d); c.real = REAL[id]; c.done = new Map(); ready.set(id, c); }
  return ready.get(id);
}
export function count(c, rule, opts = {}) { const k = rule + JSON.stringify(opts); if (!c.done.has(k)) { if (c.done.size > 90) c.done.clear(); c.done.set(k, run(c, rule, opts)); } return c.done.get(k); }

/** Left to right: alliances at the two ends if the country has them, else by votes. */
export const order = c => { const a = c.d.parties.map((p, i) => i), side = i => (c.d.parties[i].a === 'NDA' ? 0 : c.d.parties[i].a === 'INDIA' ? 2 : 1); return a.sort((x, y) => side(x) - side(y) || (side(x) === 2 ? c.national[x] - c.national[y] : c.national[y] - c.national[x])); };

/** Give every seat a hexagon, if it answers to a place. */
function spots(c, res) {
  const ord = order(c), rank = new Map(ord.map((p, i) => [p, i])), xy = c.d.units.map(u => u.xy), taken = new Set(), byX = (a, b) => xy[a][0] - xy[b][0] || xy[a][1] - xy[b][1];
  const seats = res.seats.map(s => ({ ...s, colour: s.p < 0 ? '#cfd5da' : c.colour[s.p] })), wait = new Map();
  for (const s of seats) { if (s.area === 'unit' || s.area === 'pair') { s.tile = (s.tiles || [s.at])[0]; taken.add(s.tile); } else { const k = s.area + ':' + s.at; if (!wait.has(k)) wait.set(k, []); wait.get(k).push(s); } }
  for (const [k, list] of wait) {
    const [area, at] = k.split(':'), free = (area === 'group' ? list[0].tiles : area === 'region' ? c.units.filter(u => u.r === +at).map(u => u.i) : c.units.map(u => u.i)).filter(i => !taken.has(i)).sort(byX);
    if (area === 'list' && free.length < list.length) continue;
    if (free.length < list.length) continue;
    list.sort((a, b) => rank.get(a.p) - rank.get(b.p)).forEach((s, i) => { s.tile = free[i]; taken.add(free[i]); });
  }
  return seats;
}

const label = (c, p) => c.d.parties[p].k.length > 14 ? c.d.parties[p].k.slice(0, 13) + '…' : c.d.parties[p].k;
const groupsOf = (c, x) => { const g = { NDA: 0, INDIA: 0 }; x.count.forEach((s, p) => { const a = c.d.parties[p].a; if (a) g[a] += s; }); return g; };

/** One plain sentence about what the switch did. */
export function sentence(c, res) {
  const real = count(c, c.real), a = res.count, b = real.count, name = p => c.d.parties[p].k, maj = Math.floor(res.house / 2) + 1, lead = a.indexOf(Math.max(...a)), was = b.indexOf(Math.max(...b));
  const wins = x => Math.max(...x.count) >= Math.floor(x.house / 2) + 1;
  if (res.id === c.real && a.every((s, p) => s === b[p])) return `This is the real result: ${name(lead)} ${a[lead]} of ${res.house} seats${wins(res) ? ', a majority.' : ', no majority.'}`;
  const share = res.house / real.house; let up = 0, down = 0; a.forEach((s, p) => { const d = s / share - b[p]; if (d > a[up] / share - b[up]) up = p; if (d < a[down] / share - b[down]) down = p; });
  const moved = Math.round(a.reduce((t, s, p) => t + Math.max(0, s / share - b[p]), 0));
  if (moved === 0) return 'Same votes, same winners. Nobody moves.';
  if (lead !== was) return `Same votes, new front runner: ${name(lead)} ${a[lead]}, ${name(was)} ${a[was]}.`;
  if (wins(real) && !wins(res)) return `Same votes. ${name(lead)} drops from ${b[lead]} to ${a[lead]} and loses its majority.`;
  if (!wins(real) && wins(res)) return `Same votes. ${name(lead)} goes from ${b[lead]} to ${a[lead]}: now a majority alone.`;
  if (res.house !== real.house) return `A house of ${res.house} instead of ${real.house}: ${name(lead)} leads with ${a[lead]}.`;
  return `Same votes. ${moved} seats change hands: ${name(up)} up ${a[up] - b[up]}, ${name(down)} down ${b[down] - a[down]}.`;
}

export async function parliament(root) {
  const index = await load('data/index.json'); let c = await country(state.country), chamber, touring = 0, fresh = state.country === 'india-2024' && !state.rule; if (!state.rule) state.rule = c.real;
  const tabs = el('div', { class: 'countries', role: 'group', 'aria-label': 'Country' }), ballot = el('div', { class: 'ballot', 'data-busy': true, role: 'radiogroup', 'aria-label': 'How to count the votes' });
  const canvas = el('canvas', { role: 'img' }), stage = el('div', { class: 'stage' }, canvas), say = el('p', { class: 'say', 'aria-live': 'polite' }), list = el('ul', { class: 'parties' }), note = el('p', { class: 'note' }), how = el('details', { class: 'how' }, el('summary', { text: 'How was this counted?' }), note), more = el('div');
  const views = [['chamber', 'Chamber'], ['map', 'Map'], ['all', 'All twelve']], seg = el('div', { class: 'seg', role: 'group', 'aria-label': 'View' }, views.map(([k, t]) => el('button', { onclick: () => { stop(); setView(k); }, 'data-v': k, text: t })));
  const play = el('button', { class: 'play', text: 'Play the demo', onclick: () => (touring ? stop() : tour()) });
  root.replaceChildren(el('h1', { class: 'sr', text: 'Same votes, different parliaments' }), el('div', { class: 'hall' }, ballot, el('div', { class: 'floor' }, tabs, say, stage, el('div', { class: 'bar' }, play, seg), list, how, more)), el('now-you-know', {}, el('p', { text: 'The rule picks the winner as much as the voters do.' }), el('p', { text: 'No voting rule is perfect. That is a proven theorem.' }), el('p', { text: 'In 2024 the same French votes could have made three different parties come first.' })));
  chamber = new Chamber(canvas, { onhover: hover, onpick: pick });
  for (const x of index) tabs.append(el('button', { 'data-c': x.id, text: x.name, onclick: async () => { stop(); await go(x.id); } }));

  async function go(id, rule) { state.country = id; c = await country(id); state.opts = {}; state.rule = rule || c.real; drawBallot(); render(); }
  function setView(v) { state.view = v; render(); }
  function choose(id) { state.rule = id; drawBallot(); render(); }

  function drawBallot() {
    ballot.replaceChildren(el('h2', { text: 'Mark one way to count' }));
    for (const r of RULES) {
      const on = r.id === state.rule;
      ballot.append(el('button', { class: 'row', role: 'radio', 'aria-checked': String(on), onclick: () => { stop(); if (state.view === 'all') state.view = 'chamber'; if (r.id !== state.rule) choose(r.id); else render(); } }, el('span', {}, el('b', { text: r.name }), el('i', { text: r.id === c.real ? `How ${c.d.name === 'United Kingdom' ? 'the UK' : c.d.name} really votes` : r.short })), el('span', { class: 'box' }, pencil())));
      if (on && KNOBS[r.id]) ballot.append(knobs(r.id));
    }
    for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.dataset.c === state.country));
  }

  function knobs(id) {
    const o = { ...DEFAULTS, ...PRESET[id], ...(state.opts[id] || {}) }, set = p => { stop(); state.opts[id] = { ...(state.opts[id] || {}), ...p }; render(); }, box = el('div', { class: 'fine' });
    for (const k of KNOBS[id]) {
      if (k === 'area') box.append(el('label', {}, 'Shared out by', el('select', { onchange: e => set({ area: e.target.value }) }, el('option', { value: 'country', text: 'whole country', selected: o.area === 'country' }), el('option', { value: 'region', text: 'each ' + c.d.area, selected: o.area === 'region' }))));
      if (k === 'method') box.append(el('label', {}, 'Rounding', el('select', { onchange: e => set({ method: e.target.value }) }, [['dhondt', 'D’Hondt'], ['saintelague', 'Sainte-Laguë'], ['hare', 'Largest remainder'], ['adams', 'Adams']].map(([v, t]) => el('option', { value: v, text: t, selected: o.method === v })))));
      if (k === 'threshold') { const n = el('b', { text: pct(o.threshold, 1) }); box.append(el('label', {}, 'Votes needed to get in', n, el('input', { type: 'range', min: 0, max: 12, step: 0.5, value: o.threshold * 100, oninput: e => { n.textContent = pct(e.target.value / 100, 1); set({ threshold: e.target.value / 100 }); } }))); }
      if (k === 'seed') box.append(el('button', { class: 'line', text: 'Draw again', onclick: () => set({ seed: (state.opts[id]?.seed || 1) + 1 }) }));
      if (k === 'lean') {
        const top = c.national.map((v, p) => p).filter(p => !c.solo[p] && !c.none[p]).slice(0, 8), n = el('b', { text: o.strength ? Math.round(o.strength * 100) + '%' : 'off' }), cur = o.lean ? o.lean[0] : top[0];
        const choice = () => +pickP.value, pickP = el('select', { 'aria-label': 'Party', onchange: () => o.strength && set({ lean: [choice()] }) }, top.map(p => el('option', { value: p, text: c.d.parties[p].k, selected: p === cur })));
        box.append(el('label', {}, 'Second choices lean to', pickP), el('label', {}, 'How strongly', n, el('input', { type: 'range', min: 0, max: 100, step: 5, value: o.strength * 100, oninput: e => { o.strength = e.target.value / 100; n.textContent = o.strength ? e.target.value + '%' : 'off'; set({ lean: [choice()], strength: o.strength }); } })));
      }
    }
    return box;
  }

  const current = () => count(c, state.rule, state.opts[state.rule] || {});
  function render(quick) {
    for (const b of seg.children) b.setAttribute('aria-pressed', String(b.dataset.v === state.view));
    more.replaceChildren(); stage.querySelector('.sheet')?.remove(); tip();
    const res = current(), all = state.view === 'all'; stage.hidden = all; list.hidden = all; how.hidden = all;
    if (all) { twelve(); return; }
    chamber.show(spots(c, res), { order: order(c), map: { xy: c.d.units.map(u => u.xy) }, view: state.view, quick });
    say.textContent = fresh ? 'India voted once. Mark another box.' : sentence(c, res); fresh = false; canvas.setAttribute('aria-label', say.textContent);
    legend(res); const why = explain(res).filter(Boolean); note.replaceChildren(...why); how.hidden = !why.length;
  }

  function legend(res) {
    const real = count(c, c.real), tot = c.national.reduce((a, b) => a + b, 0), show = c.national.map((v, p) => p).filter(p => res.count[p] || real.count[p]).sort((a, b) => res.count[b] - res.count[a] || real.count[b] - real.count[a]);
    const item = p => { const d = res.count[p] - real.count[p]; return el('li', { title: c.d.parties[p].n }, el('span', { class: 'dot', style: 'background:' + c.colour[p] }), el('span', { class: 'n' }, String(res.count[p]), d ? el('small', { text: (d > 0 ? '+' : '−') + Math.abs(d) }) : null), el('span', { class: 'k', text: `${label(c, p)}, ${pct(c.national[p] / tot, c.national[p] / tot < 0.01 ? 1 : 0)} of votes` })); };
    list.replaceChildren(...show.slice(0, 8).map(item)); const rest = show.slice(8).reduce((t, p) => t + res.count[p], 0);
    if (rest) list.append(el('li', {}, el('span', { class: 'dot', style: 'background:#a3abb2' }), el('span', { class: 'n', text: String(rest) }), el('span', { class: 'k', text: 'everyone else' })));
    if (c.d.id.startsWith('india')) { const g = groupsOf(c, res); list.append(el('li', {}, el('span'), el('span', { class: 'n', text: `${g.NDA} : ${g.INDIA}` }), el('span', { class: 'k', text: 'NDA : INDIA alliance' }))); }
  }

  function explain(res) {
    const out = [], kind = c.second.map(s => s.kind);
    if (['tworound', 'irv', 'condorcet', 'stv'].includes(res.id)) {
      if (res.seats.some(s => s.real)) out.push(el('b', { text: 'Counted for real. ' }), 'Every seat here is the official outcome under this rule.');
      else {
        if (res.open) out.push(el('b', { text: `${res.open} hollow seats` }), ' hang on second choices nobody can be sure of. ');
        const s = c.d.second.find(x => x.test) || c.d.second[0];
        out.push(kind.every(k => k === 'none') ? `Nobody in ${c.d.name} was asked for a second choice, so spare votes are shared in step with first choices, which never changes a winner. Lean them yourself with the slider.` : s.kind === 'counted' ? `Second choices come from the official count and pick the right winner in ${s.test.right} of ${s.test.seats} seats when tested on states they had not seen.` : s.kind === 'runoff' ? `Second choices are learned from the real second round and name ${s.test.right} of its ${s.test.seats} winners in regions they had not seen.` : c.d.id.startsWith('uk') ? 'Second choices: real 2022 council ballots in Scotland, a YouGov ranking survey in England and Wales.' : 'Second choices come from an April 2025 survey of 1,089 decided voters.');
      }
    }
    if (res.id === 'list' || res.id === 'bonus') out.push(state.view === 'map' ? 'These seats belong to everyone, not to a place, so the map fills up like one big bar.' : '');
    if (res.id === 'mmp') out.push(`${res.local.reduce((a, b) => a + b, 0)} local winners first, then ${res.list.reduce((a, b) => a + b, 0)} list seats repair the shares.${res.overhang ? ` ${res.overhang} extra seats, because some parties won more places than their share.` : ''}${res.unseated ? ` ${res.unseated.length} local winners get no seat under Germany’s 2025 law.` : ''}`);
    if (res.id === 'parallel') out.push(`${res.local.reduce((a, b) => a + b, 0)} local winners plus ${res.list.reduce((a, b) => a + b, 0)} list seats, never mixed.`);
    if (res.id === 'bonus') out.push(` The front runner gets ${res.prize} bonus seats.`);
    if (res.id === 'fmv') out.push(`Each party’s votes get one multiplier, the same everywhere. ${res.moved} ${c.d.unit[1]} go to someone other than their local leader so the totals fit.`);
    if ((res.id === 'mmp' || res.id === 'parallel') && c.house === c.units.length) out.push(` Neighbouring ${c.d.unit[1]} are joined in pairs to make room.`);
    if (res.id === 'stv') out.push(` Neighbouring ${c.d.unit[1]} are joined in groups of about four.`);
    return out;
  }

  function twelve() {
    say.textContent = `One election, twelve parliaments: ${c.d.name} ${c.d.year}.`;
    const grid = el('div', { class: 'grid12' }); more.replaceChildren(grid); const ord = order(c);
    for (const r of RULES) { const cv = el('canvas'), res = count(c, r.id, state.opts[r.id] || {}), top = res.count.map((s, p) => p).sort((a, b) => res.count[b] - res.count[a]).slice(0, 3); grid.append(el('button', { onclick: () => { state.view = 'chamber'; choose(r.id); scrollTo({ top: 0 }); } }, cv, el('b', { text: r.name + (r.id === c.real ? ' (real)' : '') }), el('span', { text: top.map(p => `${label(c, p)} ${res.count[p]}`).join('  ') }))); mini(cv, res.count, ord, c.colour); }
  }

  function hover(s, e) {
    if (!s || s.p < 0) return tip(); const p = c.d.parties[s.p], where = s.area === 'unit' ? c.d.units[s.at].n : s.area === 'pair' || s.area === 'group' ? s.tiles.map(i => c.d.units[i].n).join(', ') : s.area === 'region' ? c.d.regions[s.at][0] : s.area === 'prize' ? 'Bonus seat' : s.area === 'list' ? 'List seat' : 'Whole country';
    tip(e.clientX, e.clientY, el('b', { text: p.n }), el('br'), where, s.open ? el('span', {}, el('br'), 'Too close to call') : '');
  }

  /** Open one constituency and count it. */
  function pick(s) {
    if (s.area !== 'unit') return; tip(); stage.querySelector('.sheet')?.remove(); stop();
    const u = c.units[s.at], box = el('div', { class: 'count' }), sheet = el('div', { class: 'sheet' }, el('h3', { text: u.d.n }), el('button', { class: 'x', 'aria-label': 'Close', text: '×', onclick: () => sheet.remove() }), box); stage.append(sheet);
    if (!u.total) { box.append('Nobody else stood, so there was no vote.'); return; }
    const top = u.p.slice(0, 7), who = k => (u.d.c && u.d.c[k] ? u.d.c[k] : c.d.parties[u.p[k]].k), rows = top.map((p, k) => { const bar = el('i', { style: `background:${c.colour[p]};width:0` }), n = el('span'), row = el('div', {}, el('span', { text: `${who(k)}${u.d.c && u.d.c[k] ? ' (' + label(c, p) + ')' : ''}` }), n, el('em', {}, bar)); box.append(row); return { row, bar, n }; });
    const paintRow = (votes, win) => { const t = votes.reduce((a, b) => a + b, 0); rows.forEach((r, k) => { r.bar.style.width = 100 * votes[k] / Math.max(...u.v, ...votes) + '%'; r.n.textContent = fmt(votes[k]) + '  ' + pct(votes[k] / t); r.row.className = votes[k] <= 0 ? 'out' : k === win ? 'win' : ''; }); };
    let frames = [u.v], end = s.k;
    if (state.rule === 'irv') { if (u.d.steps && s.real) frames = [u.v, ...u.d.steps]; else { const w = secondChoices(c, u.r, u.p, u.v, { ...DEFAULTS, ...(state.opts.irv || {}) }); frames = instantRunoff(modelledBallots(u.v, w.weight, w.spent), { full: true }).rounds.map(r => r.votes); } }
    if (state.rule === 'tworound') { if (u.d.second && s.real) { const v = u.v.map(() => 0); for (let i = 0; i < u.d.second.length; i += 2) v[u.d.second[i]] = u.d.second[i + 1]; frames = [u.v, v]; } else if (s.final) { const v = u.v.map(() => 0); v[s.final[0]] = s.final[2]; v[s.final[1]] = s.final[3]; frames = [u.v, v]; } }
    let i = 0; const step = () => { if (!sheet.isConnected) return; paintRow(frames[i], i === frames.length - 1 ? end : -1); if (++i < frames.length) setTimeout(step, still() ? 0 : i === 1 ? 800 : 620); }; requestAnimationFrame(() => requestAnimationFrame(step));
    if (state.rule === 'fmv') { const m = current().multiplier; rows.forEach((r, k) => { if (m[u.p[k]]) r.row.append(el('span', { text: `× ${m[u.p[k]].toFixed(2)} = ${fmt(u.v[k] * m[u.p[k]])}` })); }); }
  }

  // ---- one-click demo
  const STEPS = [['india-2024', 'fptp', 'chamber'], ['india-2024', 'fptp', 'map'], ['india-2024', 'list', 'chamber'], ['india-2024', 'sweep', 'map'], ['uk-2024', 'fptp', 'chamber'], ['uk-2024', 'list', 'chamber'], ['france-2024', 'fptp', 'chamber'], ['france-2024', 'tworound', 'chamber'], ['france-2024', 'condorcet', 'map'], ['france-2024', 'condorcet', 'all']];
  function stop() { clearTimeout(touring); touring = 0; play.textContent = 'Play the demo'; }
  async function tour(i = 0) {
    if (!root.isConnected || !canvas.isConnected) return stop(); if (i >= STEPS.length) return stop();
    play.textContent = 'Stop'; const [id, rule, view] = STEPS[i]; touring = -1; state.view = view;
    if (id !== state.country) { c = await country(id); state.country = id; state.opts = {}; } state.rule = rule; drawBallot(); render(); if (touring === 0) return;
    touring = setTimeout(() => tour(i + 1), 3600);
  }
  drawBallot(); render();
  return () => { stop(); chamber.destroy(); tip(); };
}
