// How do voters rank the rest? Learns second-choice weights from elections
// that publish them, and measures how far such a model can be trusted.
//
// Model: when candidate o is out, each of o's votes moves to a remaining
// candidate c with probability proportional to  A[o][c] * share(c)^power,
// where share(c) is c's own first-choice share in that contest. A is learned
// by the standard minorise-maximise steps for choice models.

/** events: {o, to:[{p, s, n}], stop} = pile of party o moving to candidates of party p (share s), n votes each. */
export function fit(events, parties, power, { rounds = 60, prior = 0.01 } = {}) {
  const A = {};
  for (const o of parties) {
    const mine = events.filter(e => e.o === o); if (!mine.length) continue;
    const got = {}, row = {}; let all = 0;
    for (const e of mine) for (const t of e.to) { got[t.p] = (got[t.p] || 0) + t.n; row[t.p] = 1; all += t.n; }
    const keys = Object.keys(row), pr = prior * all / keys.length;
    for (let k = 0; k < rounds; k++) {
      const need = {};
      for (const e of mine) {
        let tot = 0, n = 0; const w = e.to.map(t => t.s ** power);
        e.to.forEach((t, i) => { tot += row[t.p] * w[i]; n += t.n; });
        if (tot > 0) e.to.forEach((t, i) => { need[t.p] = (need[t.p] || 0) + n * w[i] / tot; });
      }
      let mean = 0; for (const p of keys) { row[p] = (got[p] + pr) / ((need[p] || 0) + pr); mean += row[p] / keys.length; }
      for (const p of keys) row[p] /= mean;
    }
    A[o] = row;
  }
  return A;
}

export const weightFrom = (A, party, share, power) => (o, c) => ((A[party[o]] || {})[party[c]] ?? 1) * share[c] ** power;

const NOBODY = '(nobody)';

/** Shape a country's contests for learning: party keys, votes, shares. */
export const contests = d => d.units.map(u => {
  const p = [], v = []; for (let i = 0; i < u.v.length; i += 2) { p.push(d.parties[u.v[i]].k); v.push(u.v[i + 1]); }
  const T = v.reduce((a, b) => a + b, 0) || 1;
  return { u, region: u.r, p, v, T, s: v.map(x => x / T), w: u.w };
});

/** Every official exclusion in an Australian count is one observation. */
export function fromCounts(us) {
  const E = [];
  for (const { u, p, v, s } of us) {
    let prev = v;
    for (const st of u.steps) {
      const o = prev.findIndex((x, i) => x > 0 && st[i] === 0);
      if (o >= 0) E.push({ o: p[o], to: st.map((x, i) => ({ p: p[i], s: s[i], n: x - prev[i] })).filter((_, i) => st[i] > 0) });
      prev = st;
    }
  }
  return E;
}

/**
 * France: the second round shows where knocked-out voters went, but only as
 * seat totals. Expectation-maximisation splits each candidate's gain between
 * the parties that could have supplied it, over and over, until the split
 * and the weights agree.
 */
export function fromRunoffs(us, parties, power, rounds = 25) {
  let A = {};
  for (let k = 0; k < rounds; k++) {
    const E = [];
    for (const { u, p, v, s } of us) {
      if (!u.second) continue;
      const fin = []; for (let i = 0; i < u.second.length; i += 2) fin.push([u.second[i], u.second[i + 1]]);
      const out = v.map((_, i) => i).filter(i => v[i] > 0 && !fin.some(f => f[0] === i));
      const dest = fin.map(([i, x]) => ({ p: p[i], s: s[i], g: Math.max(0, x - v[i]) }));
      const left = out.reduce((t, i) => t + v[i], 0) - dest.reduce((t, x) => t + x.g, 0);
      dest.push({ p: NOBODY, s: 1, g: Math.max(0, left) });
      const flow = out.map(i => { const w = dest.map(t => ((A[p[i]] || {})[t.p] ?? 1) * t.s ** power), S = w.reduce((a, b) => a + b, 0); return w.map(x => v[i] * x / S); });
      const col = dest.map((_, q) => flow.reduce((t, r) => t + r[q], 0));
      out.forEach((i, a) => E.push({ o: p[i], to: dest.map((t, q) => ({ p: t.p, s: t.s, n: col[q] ? flow[a][q] * t.g / col[q] : 0 })) }));
    }
    A = fit(E, parties, power, { rounds: 6, prior: 0.005 });
  }
  return A;
}

/** Average share of party o's voters who go to nobody. */
export function stops(us, A, power) {
  const a = {}, b = {};
  for (const { u, p, v, s } of us) {
    if (!u.second) continue; const fin = []; for (let i = 0; i < u.second.length; i += 2) fin.push(u.second[i]);
    p.forEach((o, i) => { if (fin.includes(i) || !A[o]) return; let t = 0; for (const f of fin) t += (A[o][p[f]] ?? 1) * s[f] ** power; const n = A[o][NOBODY] ?? 1; a[o] = (a[o] || 0) + v[i] * n / (t + n); b[o] = (b[o] || 0) + v[i]; });
  }
  return Object.fromEntries(Object.keys(a).map(k => [k, a[k] / b[k]]));
}

/** Keep only what matters, rounded: {origin: {party: weight}}. */
export function tidy(A, keep) {
  const out = {};
  for (const o of Object.keys(A)) { if (o === NOBODY || !keep.has(o)) continue; out[o] = {}; for (const c of Object.keys(A[o])) if (c !== NOBODY && keep.has(c) && c !== o) out[o][c] = +A[o][c].toPrecision(3); }
  return out;
}

export function errors(list) {
  const e = list.map(x => x.err).sort((a, b) => a - b);
  return { seats: list.length, right: list.filter(x => x.right).length, typical: +e[e.length >> 1].toFixed(4), nine: +e[Math.floor(e.length * 0.9)].toFixed(4) };
}
