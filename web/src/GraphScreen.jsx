import React from 'react';
import GraphView from './GraphView.jsx';
import { cap } from './words.js';
import { isBox, show, lines } from './json.js';
import { clip, nice, many, verbS, none, when, SHAPES, TINTS, ball, SKIN, SOURCE, ready, place, says, FRONT, RING, SHAPE_WORD } from './graphLogic.js';

// every graph that came with a run, newest first
let GRAPHS = [];
export function setGraphs(raw) {
  GRAPHS = raw.filter((r) => r.graph && Array.isArray(r.graph.nodes)).sort((a, b) => (Date.parse(b.started_at) || 0) - (Date.parse(a.started_at) || 0)).map((r) => ({ ...r.graph, id: r.id, agent: r.agent, question: typeof r.question === 'string' ? r.question : '', started_at: r.started_at }));
  return GRAPHS.length;
}
export default class GraphScreen extends React.Component {
  constructor(p) {
    super(p);
    this.w = 980; this.h = 540;
    const first = GRAPHS.some((g) => g.id === p.start) ? p.start : GRAPHS.length ? GRAPHS[0].id : null;
    this.state = { graph: first, choose: false, pick: null, focus: null, marked: [], view: 'simple', folds: {}, only: null, all: false, extra: [], find: '' };
    this.load(first, false, []);
    this.stage = (el) => { if (el && el !== this.stageEl) { this.stageEl = el; this.listen(el); } };
    this.ink = (el) => { this.inkEl = el; };
    this.lower = (el) => { this.lowerEl = el; };
  }
  // chooses which nodes are drawn and gives them a place. nodes already on screen keep theirs
  load(g, all, extra, keep) {
    if (!GRAPHS.length) return;
    if (!this.K || this.K.at !== g) { this.K = ready(GRAPHS.find((x) => x.id === g)); this.K.at = g; }
    const K = this.K, ids = [...new Set(K.pickFirst(all ? [...K.nodes.keys()] : K.core).concat(extra.filter((id) => K.nodes.has(id))))], spot = keep ? {} : place(K, ids);
    this.ids = ids; this.on = new Set(ids); this.ways = K.ways.filter((w) => this.on.has(w.a) && this.on.has(w.b));
    if (keep) ids.forEach((id, i) => { spot[id] = this.home[id] || { x: Math.cos(i * 2.4) * 380, y: Math.sin(i * 2.4) * 190, z: Math.cos(i * 1.7) * 150 }; });
    this.home = spot;
    if (!keep) { this.pos = Object.fromEntries(ids.map((id) => [id, { ...spot[id] }])); [this.turn, this.tilt, this.zoom] = FRONT; this.trip = null; this.whole = null; }
    else ids.forEach((id) => { if (!this.pos[id]) this.pos[id] = { ...spot[id] }; });
  }
  componentDidMount() {
    this.calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const loop = () => { this.draw(); this.frame = requestAnimationFrame(loop); };
    this.frame = requestAnimationFrame(loop);
  }
  componentWillUnmount() { cancelAnimationFrame(this.frame); }
  open(g) { this.load(g, false, []); this.setState({ graph: g, choose: false, pick: null, focus: null, marked: [], folds: {}, only: null, all: false, extra: [], find: '' }); }
  // turns a place in 3d into a place on the screen
  see(q) {
    const c = Math.cos(this.turn), s = Math.sin(this.turn), a = Math.cos(this.tilt), b = Math.sin(this.tilt), x = q.x * c + q.z * s, z1 = -q.x * s + q.z * c, y = q.y * a - z1 * b, z = Math.min(1100, q.y * b + z1 * a);
    const f = 1250 / (1250 - z) * this.zoom * Math.min(1, this.w / 1120, this.h / 585);
    return { x: this.w / 2 - 6 + x * f, y: this.h / 2 - 18 + y * f, f, z };
  }
  look(q) { const p = this.see(q); return { ...p, at: 'translate(' + p.x.toFixed(1) + 'px, ' + p.y.toFixed(1) + 'px) scale(' + Math.max(0.72, Math.min(1.5, p.f)).toFixed(3) + ')', order: Math.round(3000 + p.z) }; }
  draw() {
    // nothing moves by itself. it only redraws where things are
    const el = this.stageEl, cv = this.inkEl;
    if (!el || !cv || !this.K) return;
    this.w = el.clientWidth || 980; this.h = el.clientHeight || 540;
    this.travel();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(this.w * dpr) || cv.height !== Math.round(this.h * dpr)) { cv.width = Math.round(this.w * dpr); cv.height = Math.round(this.h * dpr); }
    const g = cv.getContext('2d'), pts = {}, now = this.now || {}, keep = this.keep, { focus, only } = this.state, tags = [], pair = {};
    this.ids.forEach((id) => { pts[id] = this.look(this.pos[id]); });
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, this.w, this.h);
    this.ways.forEach((w) => {
      const A = pts[w.a], B = pts[w.b];
      if (w.a === w.b) return;
      const hit = now[w.b] && now[w.b].word !== 'holds' && now[w.b].from.includes(w.a) && !w.quiet, dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len;
      const ra = 17 * A.f + 4, rb = 17 * B.f + 7, x1 = A.x + ux * ra, y1 = A.y + uy * ra, x2 = B.x - ux * rb, y2 = B.y - uy * rb;
      const mine = !keep || (focus ? w.a === focus || w.b === focus : only && only.kind === 'link' ? w.type === only.v : keep.has(w.a) && keep.has(w.b)), near = (A.f + B.f) / 2 * (focus && mine ? 1.2 : 1);
      g.strokeStyle = g.fillStyle = 'rgba(' + (hit ? SKIN[now[w.b].word].line : '255,255,255') + ',' + (hit ? 0.95 : this.K.means ? 0.5 : 0.62) * (mine ? 1 : 0.1) + ')';
      g.lineWidth = (hit ? 2.6 : 1.5) * near;
      g.setLineDash(hit || !this.K.means ? [] : [5, 6]); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); g.setLineDash([]);
      const s = 9 * near; g.beginPath(); g.moveTo(x2 + ux * 3, y2 + uy * 3); g.lineTo(x2 - ux * s - uy * s * 0.6, y2 - uy * s + ux * s * 0.6); g.lineTo(x2 - ux * s + uy * s * 0.6, y2 - uy * s - ux * s * 0.6); g.fill();
      if (focus && mine && len > 90) {
        const key = [w.a, w.b].sort().join('|'), nth = pair[key] = (pair[key] || 0) + 1, word = cap(clip(w.verb, 26)), k = w.a === focus ? 0.6 : 0.42, mx = x1 + (x2 - x1) * k, my = y1 + (y2 - y1) * k + (nth - 1) * 24;
        g.font = '500 12px "Geist Variable", system-ui, sans-serif';
        const tw = g.measureText(word).width;
        if (tags.some((q) => Math.abs(q[0] - mx) < (q[2] + tw + 16) / 2 && Math.abs(q[1] - my) < 22)) return;
        tags.push([mx, my, tw + 14, word]);
      }
    });
    tags.forEach(([mx, my, tw, word]) => { g.font = '500 12px "Geist Variable", system-ui, sans-serif'; g.fillStyle = 'rgba(8,44,84,.92)'; g.beginPath(); g.roundRect(mx - tw / 2, my - 10, tw, 20, 5); g.fill(); g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(word, mx, my + 0.5); });
    const list = [...el.querySelectorAll('[data-n]')];
    list.forEach((b) => { const p = pts[b.getAttribute('data-n')]; if (p) { b.style.transform = p.at; b.style.zIndex = p.order; } });
    this.tidyNames(list, pts, tags);
  }
  // two names never sit on top of each other: the more useful one stays, the other shows when you turn, point or click
  tidyNames(list, pts, tags) {
    const { focus, pick } = this.state, now = this.now || {}, K = this.K, next = this.keep && focus ? this.keep : new Set(), crowd = next.size > 14;
    const rank = (n) => this.over === n.id ? 12 : n.id === (focus || pick) ? 11 : (focus && next.has(n.id) ? (crowd ? 5 : 10) : 0) + (n.type === K.out ? 2 : 0) + (now[n.id] && now[n.id].word !== 'holds' ? 1 : 0) + (K.means ? 0 : Math.min(2, K.near.get(n.id).length / 6)) + (this.keep && !this.keep.has(n.id) ? -20 : 0);
    const taken = tags.map((q) => [q[0] - q[2] / 2, q[1] - 10, q[0] + q[2] / 2, q[1] + 10]);
    const boxes = this.ids.map((id) => {
      const n = K.nodes.get(id), p = pts[id], k = Math.max(0.72, Math.min(1.5, p.f)), wide = Math.min(150, n.label.length * 6.8) * k, tall = (n.label.length > 23 ? 50 : 34) * k, side = this.beside && this.beside[id] || 0, up = (focus && id === focus ? 35 : id === K.start ? 29 : 21) * k;
      return { id, box: side ? [p.x + (side > 0 ? 24 * k : -24 * k - wide), p.y - 22 * k, p.x + (side > 0 ? 24 * k + wide : -24 * k), p.y + 24 * k] : [p.x - wide / 2, p.y + up, p.x + wide / 2, p.y + up + tall], ball: [p.x - 13 * k, p.y - 13 * k, p.x + 13 * k, p.y + 13 * k], score: rank(n) + p.f * 0.5 };
    }).sort((a, b) => b.score - a.score);
    const hits = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3], show = {};
    boxes.forEach((q) => { const ok = q.score > 8 || (q.score > -3 && !taken.some((t) => hits(q.box, t)) && !boxes.some((o) => o.id !== q.id && hits(q.box, o.ball))); show[q.id] = ok; if (ok) taken.push(q.box); });
    list.forEach((b) => { const t = b.children[1]; if (t) t.style.opacity = show[b.getAttribute('data-n')] ? '1' : '0'; });
  }
  listen(el) {
    let mode = null, x = 0, y = 0, far = 0;
    const which = (e) => { const b = e.target.closest && e.target.closest('[data-n]'); return b ? b.getAttribute('data-n') : null; };
    el.addEventListener('pointerdown', (e) => { mode = { n: which(e) }; x = e.clientX; y = e.clientY; far = 0; try { el.setPointerCapture(e.pointerId); } catch (err) { /* fine without it */ } });
    el.addEventListener('pointermove', (e) => {
      if (!mode) { this.over = which(e); return; }
      const box = el.getBoundingClientRect(), k = box.width ? el.clientWidth / box.width : 1, dx = (e.clientX - x) * k, dy = (e.clientY - y) * k;
      x = e.clientX; y = e.clientY; far += Math.abs(dx) + Math.abs(dy);
      if (far < 5) return;
      this.trip = null;
      if (mode.n === null) { this.turn += dx * 0.006; this.tilt = Math.max(-1.3, Math.min(1.3, this.tilt - dy * 0.006)); return; }
      const q = this.pos[mode.n];
      if (!q) return;
      const f = this.see(q).f, c = Math.cos(this.turn), s = Math.sin(this.turn), a = Math.cos(this.tilt), b = Math.sin(this.tilt), X = dx / f, Y = dy / f, z1 = -Y * b;
      q.x += X * c - z1 * s; q.z += X * s + z1 * c; q.y += Y * a;
    });
    el.addEventListener('pointerup', () => { if (mode && far < 5 && mode.n !== null) this.choose(mode.n); mode = null; });
    el.addEventListener('pointercancel', () => { mode = null; });
    el.addEventListener('pointerleave', () => { this.over = null; });
    el.addEventListener('keydown', (e) => { const id = which(e); if ((e.key === 'Enter' || e.key === ' ') && id !== null) { e.preventDefault(); this.choose(id); } });
    el.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); this.nearer(e.deltaY < 0 ? 1.08 : 0.93); }, { passive: false });
  }
  nearer(k) { this.zoom = Math.max(0.4, Math.min(3, this.zoom * k)); }
  // a click brings the node to the centre. what comes before it goes left, what follows goes right
  choose(id) {
    const K = this.K, W = K.near.get(id).filter((w) => w.a !== w.b && (this.state.all || !w.quiet)), ends = [...new Set(W.map((w) => w.a === id ? w.b : w.a))];
    let extra = this.state.extra;
    const fresh = [id, ...ends.slice(0, 40)].filter((x) => !this.on.has(x));
    if (!this.state.focus) { this.home = Object.fromEntries(this.ids.map((x) => [x, { ...this.pos[x] }])); this.whole = [this.turn, this.tilt, this.zoom]; }
    if (fresh.length) { extra = fresh.concat(extra.filter((x) => ends.includes(x))); this.load(this.state.graph, this.state.all, extra, true); }
    const left = [...new Set(W.filter((w) => w.b === id).map((w) => w.a))].filter((x) => this.on.has(x)), right = ends.filter((x) => this.on.has(x) && !left.includes(x));
    const goal = Object.fromEntries(this.ids.map((x) => [x, { x: this.home[x].x * 1.15, y: this.home[x].y * 1.15, z: this.home[x].z - 520 }]));
    this.beside = {};
    const side = (list, dir) => list.forEach((x, i) => {
      const col = Math.floor(i / RING), inCol = Math.min(RING, list.length - col * RING), m = i % RING - (inCol - 1) / 2, gap = Math.min(150, 460 / inCol);
      goal[x] = { x: dir * (292 - Math.abs(m) * 20 + (list.length > RING ? col * 74 - 70 : 0)), y: m * gap + (col % 2 ? gap / 2 : 0), z: (i % 2 ? -1 : 1) * Math.min(1, list.length - 1) * 45 };
      this.beside[x] = dir;
    });
    side(left, -1); side(right, 1);
    goal[id] = { x: 0, y: 0, z: 40 };
    this.setState({ pick: id, focus: id, only: null, extra, find: '' });
    this.go(goal, 0, -0.06, 1);
  }
  wide() {
    this.beside = {};
    this.setState({ focus: null, pick: null, only: null });
    this.go(this.home, ...(this.whole || FRONT));
  }
  // moves once to a new place, then stays still
  go(goal, turn, tilt, zoom) {
    let d = (this.turn - turn) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2;
    this.trip = { t0: this.calm ? -1e9 : performance.now(), from: Object.fromEntries(this.ids.map((id) => [id, { ...this.pos[id] }])), goal: Object.fromEntries(this.ids.map((id) => [id, { ...goal[id] }])), a: [turn + d, this.tilt, this.zoom], b: [turn, tilt, zoom] };
  }
  travel() {
    const p = this.trip;
    if (!p) return;
    const k = Math.min(1, (performance.now() - p.t0) / 650), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(2 - 2 * k, 3) / 2, mix = (a, b) => a + (b - a) * e;
    Object.keys(p.goal).forEach((id) => { const a = p.from[id], b = p.goal[id]; this.pos[id] = { x: mix(a.x, b.x), y: mix(a.y, b.y), z: mix(a.z, b.z) }; });
    this.turn = mix(p.a[0], p.b[0]); this.tilt = mix(p.a[1], p.b[1]); this.zoom = mix(p.a[2], p.b[2]);
    if (k === 1) this.trip = null;
  }
  showGraph() {
    const el = this.stageEl;
    if (!el || !el.getBoundingClientRect) return;
    const b = el.getBoundingClientRect(), seen = Math.min(b.bottom, window.innerHeight) - Math.max(b.top, 0);
    if (seen < b.height * 0.6) el.scrollIntoView({ behavior: this.calm ? 'auto' : 'smooth', block: 'center' });
  }
  renderVals() {
    const empty = { blank: true, any: false, balls: [], columns: [], views: [], options: [], found: [], pick: {}, about: {} };
    if (!GRAPHS.length) return empty;
    const K = this.K, { focus, marked, view, folds, only, all, find } = this.state, mark = new Set(marked), now = K.judge(mark), node = (id) => K.nodes.get(id), name = (id) => node(id).label;
    this.now = K.means ? now : null;
    const wordOf = (id) => K.means ? now[id].word : node(id).status ? String(node(id).status) : '', shapeOf = (t) => { const i = K.types.indexOf(t); return t === K.out ? 1 : K.out && i <= K.types.indexOf(K.out) && i % 5 === 1 ? 0 : i % 5; };
    const tint = (n) => K.means ? SKIN[now[n.id].word].c : TINTS[K.types.indexOf(n.type) % 5], isStart = (id) => id === K.start && now[id].word === 'holds';
    const look = (id) => ({ round: ['50%', '4px', '50% 50% 50% 2px', '50% 3px', '3px 3px 50% 50%'][shapeOf(node(id).type)], skin: isStart(id) ? '#0b2f55' : ball(tint(node(id)), shapeOf(node(id).type) === 1) });
    const shown = focus || K.start, S = shown && now[shown], sel = shown && node(shown), direct = focus ? new Set([focus, ...K.near.get(focus).filter((w) => all || !w.quiet).flatMap((w) => [w.a, w.b])]) : null;
    const counted = [...K.nodes.values()].filter((n) => K.out ? n.type === K.out : K.core.includes(n.id) && n.id !== K.start), by = (w) => counted.filter((n) => now[n.id].word === w), a = K.means ? by('broke').length : 0, b = K.means ? by('needs a person').length : 0, thing = K.out || 'node';
    this.keep = direct || (!only ? null : new Set(only.kind === 'link' ? K.ways.filter((w) => w.type === only.v).flatMap((w) => [w.a, w.b]) : [...K.nodes.values()].filter((n) => only.kind === 'type' ? n.type === only.v : counted.includes(n) && now[n.id].word === only.v).map((n) => n.id)));
    const lit = (kind, v) => { const on = !!only && only.kind === kind && only.v === v; return { on, bg: on ? '#dce9f5' : 'transparent', go: () => { this.setState({ only: on ? null : { kind, v } }); this.showGraph(); } }; };
    const flip = (at, open) => this.setState({ folds: { ...folds, [at]: open } }), col = (title, n, more) => ({ title, count: n === null ? '' : String(n), json: false, lines: [], facts: [], picks: [], quiet: [], links: [], foot: '', ...more });
    const code = (title, n, value, id) => { const big = Array.isArray(value) && value.length > 80; return col(title, n, { json: true, lines: lines(big ? value.slice(0, 80) : value, folds, K.id + shown + id, flip), foot: big ? 'the first 80 of ' + value.length : '' }); };
    const raw = (n) => { const { known, ...rest } = n; return rest; }, say = (id) => isStart(id) ? 'the new fact' : wordOf(id);
    let columns, about;
    if (focus) {
      const ties = K.links.filter((e) => e.from === focus || e.to === focus), ids = [...new Set(ties.map((e) => e.from === focus ? e.to : e.from))].filter((x) => x !== focus), n = node(focus), LONG = 30;
      about = { title: name(focus), note: n.known ? 'everything saved about this ' + n.type : 'a link points here, but the node itself was not sent' };
      const flat = Object.entries(isBox(n.data) ? n.data : none(n.data) ? {} : { data: n.data }).concat(n.text ? [['text', n.text]] : []).map(([k, v]) => ({ k: nice(k), v: none(v) ? 'empty' : Array.isArray(v) && !v.some(isBox) ? v.join(', ') : typeof v === 'boolean' ? (v ? 'yes' : 'no') : isBox(v) ? clip(show(v), 400) : clip(v, 900) }));
      columns = view === 'json' ? [code('details', null, raw(n), 'n'), code('connected nodes', ids.length, ids.map((x) => raw(node(x))), 'c'), code('relationships', ties.length, ties, 'r')] : [
        col('details', null, { facts: flat.filter((f) => f.v.length > 60).concat([{ k: 'node type', v: n.type }, { k: 'id', v: n.id }], K.means ? [{ k: 'status now', v: cap(now[focus].word) }] : [], none(n.status) ? [] : [{ k: 'saved status', v: String(n.status) }], flat.filter((f) => f.v !== n.id && f.v.length <= 60)) }),
        col('connected nodes', ids.length, { picks: ids.slice(0, LONG).map((x) => ({ ...look(x), name: name(x), note: [node(x).type, say(x)].filter(Boolean).join(', '), n: '', on: false, bg: 'transparent', go: () => { this.choose(x); this.showGraph(); } })), foot: ids.length > LONG ? 'and ' + (ids.length - LONG) + ' more. see them all in JSON' : ids.length ? '' : 'nothing is linked to it' }),
        col('relationships', ties.length, { links: ties.slice(0, LONG).map((e) => { const bad = K.G.meanings && K.G.meanings[e.type] && K.G.meanings[e.type].means === 'breaks', out = e.from === focus; return { a: out ? 'this node' : name(e.from), b: e.to === focus ? 'this node' : name(e.to), boldA: out ? 600 : 400, boldB: e.to === focus ? 600 : 400, type: e.type, chip: bad ? '#fdeceb' : '#e6f0fa', ink: bad ? '#a3211a' : '#0b2f55', extra: Object.entries(isBox(e.data) ? e.data : {}).map(([k, v]) => nice(k) + ': ' + (isBox(v) ? show(v) : v)).join(', ') }; }), foot: ties.length > LONG ? 'and ' + (ties.length - LONG) + ' more. see them all in JSON' : '' })
      ];
    } else {
      const N = [...K.nodes.values()], hidden = N.filter((n) => !this.on.has(n.id)), kinds = [...new Set(K.links.map((e) => e.type))], M = K.G.meanings || {};
      about = { title: 'what is in this graph', note: only ? 'press the same line again to see everything' : 'click a node to see its details here, or press a line to light it up' };
      columns = view === 'json' ? [code('nodes', N.length, N.map(raw), 'N'), code('relationships', K.links.length, K.links, 'R')] : [
        col('nodes', N.length, { picks: K.types.map((t) => { const s = shapeOf(t), c = K.means ? SKIN.holds.c : TINTS[K.types.indexOf(t) % 5], list = N.filter((n) => n.type === t); return { ...lit('type', t), round: ['50%', '4px', '50% 50% 50% 2px', '50% 3px', '3px 3px 50% 50%'][s], skin: ball(c, s === 1), name: t, note: !list.some((n) => this.on.has(n.id)) ? 'not drawn now' : SHAPE_WORD[s] + ' in the graph', n: list.length }; }) }),
        col('relationships', K.links.length, { picks: kinds.map((t) => ({ ...lit('link', t), round: '2px', skin: M[t] && M[t].means === 'breaks' ? '#f4512c' : '#8fb6dd', name: t, note: !M[t] ? '' : M[t].means === 'breaks' ? 'the first shows the second is wrong' : 'the first needs the second', n: K.links.filter((e) => e.type === t).length })), foot: kinds.length ? '' : 'no links were sent' }),
        ...(K.means ? [col('what happened to each ' + thing, counted.length, { picks: [['broke', 'nothing it stood on is left, or it was proven false'], ['needs a person', 'part of what it stood on is gone'], ['holds', 'nothing under it changed']].map(([w, note]) => ({ ...lit('word', w), round: '4px', skin: ball(SKIN[w].c, true), name: w, note, n: by(w).length })) })] : [])
      ];
      this.hiddenCount = hidden.length;
    }
    const total = K.nodes.size, away = total - this.ids.length, few = K.core.length < total, ask = find.toLowerCase().trim();
    const found = !ask ? [] : [...K.nodes.values()].filter((n) => (n.label + ' ' + n.id + ' ' + n.type).toLowerCase().includes(ask)).slice(0, 8).map((n) => ({ name: n.label, note: [n.type, say(n.id)].filter(Boolean).join(', '), go: () => this.choose(n.id) }));
    const at = this.K.at, G = K.G, why = !S ? '' : !K.means ? '' : isStart(shown) ? 'this is where it starts. it shows that ' + many(K.near.get(shown).filter((w) => w.a === shown && w.breaks).length, 'other node') + ' can’t be trusted.'
      : S.by === 'you' ? 'you marked this as false to see what happens.' : S.by === 'proof' ? 'shown to be wrong by: ' + S.from.map(name).join(', ') + '.' : S.by === 'all' ? (S.of === 1 ? 'the only thing it stood on broke.' : 'all ' + S.of + ' things it stood on broke.') : S.by === 'part' ? S.from.length + ' of the ' + S.of + ' things it stood on ' + (S.from.length === 1 ? 'is' : 'are') + ' no longer solid. a person should look again.' : K.into(shown, 'needs').length ? 'everything it stands on still holds.' : 'nothing here shows it is false.';
    const chip = !sel ? {} : isStart(shown) ? { chip: '#0b2f55', text: '#ffffff', edge: '#0b2f55' } : K.means ? SKIN[now[shown].word] : { chip: '#eef2f6', text: '#41586f', edge: '#c3d0dc' };
    return {
      any: true, blank: false, stage: this.stage, ink: this.ink, lower: this.lower,
      from: [G.agent, when(G.started_at)].filter(Boolean).join(', ') || 'one run', asked: clip(G.question || '', 110), several: GRAPHS.length > 1, chooseWord: this.state.choose ? 'close the list' : 'change run', choosing: this.state.choose, toggleList: () => this.setState({ choose: !this.state.choose }),
      options: GRAPHS.map((x) => ({ name: clip(x.question || x.id, 90), note: [x.agent, when(x.started_at), many((x.nodes || []).length, 'node')].filter(Boolean).join(', '), bg: x.id === at ? '#e6f0fa' : 'transparent', go: () => this.open(x.id) })),
      headline: !total ? 'this graph is empty' : !K.means ? many(total, 'node') + ', ' + many(K.links.length, 'relationship') : a + b === 0 ? 'every ' + thing + ' still holds' : (marked.length ? 'with your what if: ' : K.start ? 'one new fact: ' : '') + [a ? many(a, thing) + ' broke' : '', b ? (a ? b : many(b, thing)) + ' ' + verbS(b, 'need') + ' a person' : ''].filter(Boolean).join(', '),
      find, type: (e) => this.setState({ find: e.target.value }), finding: !!ask, found, nofound: !!ask && !found.length, clear: () => this.setState({ find: '' }),
      help: 'click a node to bring it to the centre. drag to turn or move.' + (away ? ' showing ' + this.ids.length + ' of ' + total + ' nodes.' : ''), focused: !!focus || !!only, wide: () => this.wide(),
      canAll: few, allWord: all ? 'show only what matters' : 'show every node', flipAll: () => { this.beside = {}; this.load(at, !all, []); this.setState({ all: !all, extra: [], focus: null, pick: null, only: null }); },
      balls: this.ids.map((id) => {
        const n = node(id), s = shapeOf(n.type), start = isStart(id), w = wordOf(id), p = this.look(this.pos[id]), on = focus === id, size = on ? 58 : start ? 46 : (s === 1 ? 32 : 28) * (direct && direct.has(id) ? 1.3 : 1), beside = !on && direct && direct.has(id) && this.beside ? this.beside[id] || 0 : 0;
        return { id, at: p.at, z: p.order, seen: this.keep && !this.keep.has(id) ? 0.14 : 1, on, half: -size / 2, size, nameX: beside > 0 ? size / 2 + 12 : beside < 0 ? -size / 2 - 162 : -75, nameTo: beside > 0 ? 'left' : beside < 0 ? 'right' : 'center', drop: beside ? (n.label.length > 22 ? -25 : -17) : size / 2 + 6,
          round: SHAPES[s], skin: start ? SOURCE : ball(tint(n), s === 1), rim: on || start ? '3px solid #ffffff' : '0 solid #ffffff', glow: !K.means || w === 'holds' ? '0 6px 16px rgba(4,28,60,.35)' : w === 'broke' ? '0 0 22px rgba(255,96,54,.75)' : '0 0 18px rgba(255,176,102,.6)',
          name: clip(n.label, 46), word: start ? 'the new fact' : w || n.type, wordInk: start ? '#ffffff' : K.means ? SKIN[w].ink : '#d5e6f6', aria: [n.type, n.label, start ? 'the new fact' : w].filter(Boolean).join(', ') };
      }),
      card: !!sel, hint: !sel, pick: !sel ? {} : { kind: sel.type + (sel.id !== sel.label && sel.id.length < 12 ? ' ' + sel.id : ''), name: sel.label, tagged: !!say(shown), word: say(shown), chip: chip.chip, ink: chip.text, edge: chip.edge, why: why || many(K.near.get(shown).length, 'relationship') + ' with other nodes.', says: says(sel) },
      means: K.means, doubt: () => this.setState({ marked: mark.has(shown) ? marked.filter((x) => x !== shown) : marked.concat(shown) }), doubtWord: mark.has(shown) ? 'take that back' : 'what if this is false?', changed: marked.length > 0, undo: () => this.setState({ marked: [] }),
      about, columns, seeAll: () => { if (this.lowerEl) this.lowerEl.scrollIntoView({ behavior: this.calm ? 'auto' : 'smooth', block: 'start' }); if (!focus) this.choose(shown); },
      views: ['simple', 'json'].map((id) => ({ label: id, on: view === id, bg: view === id ? '#0b2f55' : 'transparent', fg: view === id ? '#ffffff' : '#0b2f55', go: () => this.setState({ view: id }) })),
      closer: () => this.nearer(1.15), away: () => this.nearer(0.87),
      reset: () => { this.beside = {}; this.home = place(K, this.ids); this.whole = null; this.setState({ pick: null, focus: null, only: null }); this.go(this.home, ...FRONT); }
    };
  }
  render() { return <GraphView v={this.renderVals()} />; }
}
