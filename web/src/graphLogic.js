import { isBox } from './json.js';

const LIMIT = 60, RING = 8;
const clip = (x, n) => { const v = String(x); return v.length > n ? v.slice(0, n).trimEnd() + '…' : v; };
const nice = (k) => String(k).replace(/[_-]+/g, ' ');
const many = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const verbS = (n, w) => n === 1 ? w + 's' : w;
const none = (v) => v === undefined || v === null || v === '';
function when(x) {
  const d = new Date(x);
  if (none(x) || isNaN(d)) return '';
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? time : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ', ' + time;
}
const SHAPES = ['50%', '7px', '50% 50% 50% 6px', '50% 6px', '6px 6px 50% 50%'], SHAPE_WORD = ['round', 'square', 'drop', 'leaf', 'arch'];
const TINTS = [['#ffffff', '#dbeafa', '#8fb6dd'], ['#fff4e8', '#ffc794', '#ee9444'], ['#f0fbf8', '#a9ddd2', '#56a898'], ['#f7f2ff', '#cbb9ec', '#8f77c4'], ['#fff1f4', '#f3b7c6', '#cf7690']];
const ball = (c, brick) => brick ? `linear-gradient(145deg, ${c[0]} 0%, ${c[1]} 45%, ${c[2]} 100%)` : `radial-gradient(circle at 32% 28%, ${c[0]} 0%, ${c[1]} 42%, ${c[2]} 100%)`;
const SKIN = {
  holds: { c: ['#ffffff', '#dbeafa', '#8fb6dd'], ink: '#d5e6f6', line: '213,230,246', chip: '#ffffff', text: '#0b2f55', edge: '#9db4ca' },
  'needs a person': { c: ['#fff4e8', '#ffc794', '#ee9444'], ink: '#ffdcba', line: '255,199,148', chip: '#ffe6d6', text: '#86340a', edge: '#ffb48a' },
  broke: { c: ['#ffc0ab', '#f4512c', '#a8230c'], ink: '#ffc4b3', line: '255,122,80', chip: '#fdeceb', text: '#a3211a', edge: '#e5a19c' }
};
const SOURCE = 'radial-gradient(circle at 32% 28%, #4d7fb3 0%, #0b2f55 55%, #061c35 100%)';

// ---------- any graph, made ready for the screen ----------
// a link can be told apart in two ways: "needs" (the first stands on the second) or "breaks" (the first shows the second is wrong).
// if nobody says what the links mean, it is still drawn, only without broke or holds
function ready(G) {
  const nodes = new Map(), M = G.meanings || {};
  (G.nodes || []).forEach((n) => nodes.set(String(n.id), { ...n, id: String(n.id), type: n.type || 'node', label: String(none(n.label) ? n.name || n.id : n.label), known: true }));
  const links = (G.links || []).filter((e) => !none(e.from) && !none(e.to)).map((e) => ({ ...e, from: String(e.from), to: String(e.to), type: e.type || 'linked to' }));
  links.forEach((e) => [e.from, e.to].forEach((id) => { if (!nodes.has(id)) nodes.set(id, { id, type: 'not sent', label: id, known: false }); }));
  const means = links.some((e) => M[e.type]), ways = links.map((e) => {
    const m = M[e.type];
    return !m ? { a: e.from, b: e.to, type: e.type, verb: e.type, quiet: means } : m.means === 'breaks' ? { a: e.from, b: e.to, type: e.type, verb: m.word || e.type, breaks: true } : { a: e.to, b: e.from, type: e.type, verb: m.word || 'needed by', needs: true };
  });
  const types = [...new Set([...nodes.values()].map((n) => n.type))], near = new Map([...nodes.keys()].map((id) => [id, []]));
  ways.forEach((w) => { near.get(w.a).push(w); if (w.a !== w.b) near.get(w.b).push(w); });
  const into = (id, k) => near.get(id).filter((w) => w.b === id && w[k]).map((w) => w.a);
  let start = null;
  if (means) { let best = 0; nodes.forEach((n, id) => { const c = near.get(id).filter((w) => w.a === id && w.breaks).length; if (c > best) { best = c; start = id; } }); }
  const out = types.includes(G.outcome) ? G.outcome : null;
  // same rule for every topic: proven false, or everything under it broke = broke. only a part broke = needs a person
  const judge = (marked) => {
    const memo = {}, order = [];
    const look = (id, depth) => {
      if (memo[id]) return memo[id];
      memo[id] = { word: 'holds', from: [] };
      if (depth > 4000) return memo[id];
      if (marked.has(id)) return (memo[id] = { word: 'broke', by: 'you', from: [] });
      const by = into(id, 'breaks').filter((x) => look(x, depth + 1).word !== 'broke');
      if (by.length) return (memo[id] = { word: 'broke', by: 'proof', from: by });
      const base = [...new Set(into(id, 'needs'))], gone = base.filter((x) => look(x, depth + 1).word === 'broke'), shaky = base.filter((x) => memo[x].word === 'needs a person');
      if (base.length && gone.length === base.length) return (memo[id] = { word: 'broke', by: 'all', from: gone, of: base.length });
      const weak = !out || nodes.get(id).type === out ? gone.concat(shaky) : gone;
      if (weak.length) return (memo[id] = { word: 'needs a person', by: 'part', from: weak, of: base.length });
      return memo[id];
    };
    nodes.forEach((n, id) => look(id, 0));
    return memo;
  };
  // the nodes worth drawing first, closest to the start or best connected
  const core = [...nodes.keys()].filter((id) => !means || near.get(id).some((w) => !w.quiet));
  const pickFirst = (ids) => {
    if (ids.length <= LIMIT) return ids;
    const inSet = new Set(ids), deg = (id) => near.get(id).length, seen = new Set(), line = [start && inSet.has(start) ? start : ids.slice().sort((a, b) => deg(b) - deg(a))[0]];
    while (line.length && seen.size < LIMIT) { const id = line.shift(); if (seen.has(id)) continue; seen.add(id); near.get(id).map((w) => w.a === id ? w.b : w.a).filter((x) => inSet.has(x) && !seen.has(x)).sort((a, b) => deg(b) - deg(a)).forEach((x) => line.push(x)); }
    return [...seen];
  };
  return { G, nodes, links, ways, near, types, means, start, out, judge, core, pickFirst, into, id: G.id };
}
// where each node sits. with meaning: cause on the left, effect on the right. without: linked nodes pull together
function place(K, ids) {
  const set = new Set(ids), W = K.ways.filter((w) => set.has(w.a) && set.has(w.b) && w.a !== w.b), pos = {};
  if (!ids.length) return pos;
  if (K.means) {
    const next = new Map(ids.map((id) => [id, []])), before = new Map(ids.map((id) => [id, []])), mark = {}, back = new Set(), layer = {};
    W.forEach((w) => { if (!w.quiet) next.get(w.a).push(w); });
    const dive = (id) => { mark[id] = 1; next.get(id).forEach((w) => { if (mark[w.b] === 1) back.add(w); else if (!mark[w.b]) dive(w.b); }); mark[id] = 2; };
    ids.forEach((id) => { if (!mark[id]) dive(id); });
    W.forEach((w) => { if (!w.quiet && !back.has(w)) before.get(w.b).push(w.a); });
    const deep = (id) => layer[id] !== undefined ? layer[id] : (layer[id] = 0, layer[id] = before.get(id).length ? 1 + Math.max(...before.get(id).map(deep)) : 0);
    ids.forEach(deep);
    // something with no cause of its own sits just before what stands on it
    ids.forEach((id) => { if (id !== K.start && !before.get(id).length) { const d = next.get(id).filter((w) => !back.has(w)).map((w) => layer[w.b]); if (d.length) layer[id] = Math.max(0, Math.min(...d) - 1); else { const q = W.find((w) => w.quiet && (w.a === id || w.b === id)); if (q) layer[id] = layer[q.a === id ? q.b : q.a]; } } });
    const most = Math.max(...ids.map((id) => layer[id])), ang = {}, up = (id) => before.get(id), down = (id) => next.get(id).map((w) => w.b), gap = Math.min(212, 850 / Math.max(1, most));
    ids.forEach((id, i) => { ang[id] = i * 2.4; });
    for (let pass = 0; pass < 8; pass++) for (let l = 0; l <= most; l++) {
      const row = ids.filter((id) => layer[id] === l).map((id) => { const c = (pass % 2 ? down(id) : up(id)).concat(pass > 5 ? down(id) : []); return { id, want: c.length ? Math.atan2(c.reduce((a, x) => a + Math.sin(ang[x]), 0), c.reduce((a, x) => a + Math.cos(ang[x]), 0)) : ang[id] }; }).sort((a, b) => a.want - b.want);
      row.forEach((r, i) => { ang[r.id] = row[0].want + i * Math.PI * 2 / row.length; });
    }
    const size = {}, nth = {}; ids.forEach((id) => { size[layer[id]] = (size[layer[id]] || 0) + 1; });
    ids.forEach((id) => { const l = layer[id], c = size[l], i = nth[l] = (nth[l] || 0) + 1, r = c === 1 ? 0 : Math.min(236, 150 + c * 9) * (c > 9 && i % 2 ? 0.55 : 1); pos[id] = { x: (l - most / 2) * gap, y: Math.sin(ang[id]) * r * 1.12, z: Math.cos(ang[id]) * r }; });
    return pos;
  }
  // a node with no links waits in a row at the bottom, so it can't push the others away
  const tied = new Set(W.flatMap((w) => [w.a, w.b])), alone = ids.length > 1 ? ids.filter((id) => !tied.has(id)) : [];
  if (alone.length && alone.length < ids.length) {
    Object.assign(pos, place(K, ids.filter((id) => tied.has(id))));
    alone.forEach((id, i) => { pos[id] = { x: (i % 9 - (Math.min(9, alone.length) - 1) / 2) * 105, y: 232 + Math.floor(i / 9) * 34, z: 0 }; });
    return pos;
  }
  const n = ids.length, at = {}, far = Math.cbrt(900 * 520 * 420 / n) * 0.72;
  const P = ids.map((id, i) => { at[id] = i; const t = Math.acos(1 - 2 * (i + 0.5) / n), f = i * 2.39996; return [Math.sin(t) * Math.cos(f) * 260, Math.cos(t) * 190, Math.sin(t) * Math.sin(f) * 200]; });
  for (let k = 0; k < 220; k++) {
    const heat = 26 * (1 - k / 220) + 0.5, F = P.map((p) => [-p[0] * 0.012, -p[1] * 0.03, -p[2] * 0.02]);
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const d = [0, 1, 2].map((a) => P[i][a] - P[j][a]), r = Math.hypot(...d) || 1, f = far * far / r / r; [0, 1, 2].forEach((a) => { F[i][a] += d[a] * f; F[j][a] -= d[a] * f; }); }
    W.forEach((w) => { const i = at[w.a], j = at[w.b], d = [0, 1, 2].map((a) => P[j][a] - P[i][a]), f = (Math.hypot(...d) || 1) / far * 0.35; [0, 1, 2].forEach((a) => { F[i][a] += d[a] * f; F[j][a] -= d[a] * f; }); });
    P.forEach((p, i) => { const l = Math.hypot(...F[i]) || 1, m = Math.min(l, heat) / l; [0, 1, 2].forEach((a) => { p[a] += F[i][a] * m; }); });
  }
  const mid = [0, 1, 2].map((a) => { const v = P.map((p) => p[a]).sort((x, y) => x - y), lo = v[Math.floor((n - 1) * 0.04)], hi = v[Math.ceil((n - 1) * 0.96)]; return [(lo + hi) / 2, Math.max(1, (hi - lo) / 2)]; }), fit = (x) => Math.max(-1.12, Math.min(1.12, x));
  ids.forEach((id, i) => { pos[id] = n === 1 ? { x: 0, y: 0, z: 0 } : { x: fit((P[i][0] - mid[0][0]) / mid[0][1]) * Math.min(400, 90 * n), y: fit((P[i][1] - mid[1][0]) / mid[1][1]) * Math.min(alone.length ? 170 : 195, 50 * n), z: fit((P[i][2] - mid[2][0]) / mid[2][1]) * 180 }; });
  return pos;
}
const says = (n) => { const d = isBox(n.data) ? n.data : {}, t = n.text || Object.values(d).filter((v) => typeof v === 'string').sort((a, b) => b.length - a.length)[0] || ''; return t.length > 24 ? clip(t, 320) : ''; };
const FRONT = [-0.32, -0.2, 1];

export { LIMIT, clip, nice, many, verbS, none, when, SHAPES, TINTS, ball, SKIN, SOURCE, ready, place, says, FRONT, RING, SHAPE_WORD };
