import { el } from './ui/util.js';
const rooms = { '': () => import('./ui/parliament.js').then(m => m.parliament), puzzles: () => import('./ui/puzzles.js').then(m => m.puzzles), boxes: () => import('./ui/boxes.js').then(m => m.boxes), proof: () => import('./ui/proof.js').then(m => m.proof) };
const main = document.getElementById('main'); let leave = null, turn = 0;
async function go() {
  const [room = '', arg] = location.hash.replace(/^#\/?/, '').split('/'), mine = ++turn, name = room in rooms ? room : '';
  for (const a of document.querySelectorAll('.rooms a')) { if (a.getAttribute('href') === '#/' + name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
  if (leave) { leave(); leave = null; }
  try { const open = await rooms[name](); if (mine !== turn) return; main.replaceChildren(); scrollTo(0, 0); const out = await open(main, arg); if (mine === turn) leave = out; else if (out) out(); }
  catch (e) { console.error(e); main.replaceChildren(el('div', { class: 'room' }, el('p', { class: 'lead', text: 'The votes did not load. Check your connection, then reload the page.' }), el('button', { class: 'big', text: 'Reload', onclick: () => location.reload() }))); }
}
addEventListener('hashchange', go); go();
