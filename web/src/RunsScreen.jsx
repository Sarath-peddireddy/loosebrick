import React from 'react';
import RunsView from './RunsView.jsx';
import { show, lines } from './json.js';
import { MONO, clip, plural, nice, none, span, when, plain, words, build, SANS, PAGE } from './runLogic.js';

const CHIP = {
  running: { chip: '#0b2f55', ink: '#ffffff', edge: '#0b2f55' },
  finished: { chip: '#ffffff', ink: '#0b2f55', edge: '#9db4ca' },
  'needs a person': { chip: '#ffe6d6', ink: '#86340a', edge: '#ffb48a' },
  failed: { chip: '#fdeceb', ink: '#a3211a', edge: '#e5a19c' }
};
const OTHER = { chip: '#eef2f6', ink: '#41586f', edge: '#c3d0dc' };
// the runs on screen. running first, then the newest
let RUNS = [], BY = {}, built = new Map();
export function setRuns(raw) {
  const next = new Map();
  RUNS = raw.slice().sort((a, b) => (b.status === 'running') - (a.status === 'running') || (Date.parse(b.started_at) || 0) - (Date.parse(a.started_at) || 0)).map((run) => {
    // a run that did not change is not worked out again
    const old = built.get(run.id), R = old && old.run === run ? old : { id: run.id, run, status: run.status || 'finished', agent: run.agent || 'no name', ...build(run) };
    next.set(run.id, R);
    return R;
  });
  built = next; BY = Object.fromEntries(RUNS.map((r) => [r.id, r]));
}
const took = (run) => { const a = Date.parse(run.started_at), b = run.status === 'running' ? Date.now() : Date.parse(run.ended_at); return a && b ? Math.max(0, (b - a) / 1000) : (run.steps || []).some((s) => s.seconds) && run.status !== 'running' ? run.steps.reduce((t, s) => t + (s.seconds || 0), 0) : null; };
export default class RunsScreen extends React.Component {
  constructor(p) {
    super(p);
    const live = RUNS.find((r) => r.status === 'running');
    this.state = { open: live ? live.id : null, path: [], pin: null, view: 'simple', side: '', folds: {}, copied: '', only: 'all', find: '', shown: PAGE };
    this.memo = {};
    this.box = (el) => { this.el = el; };
    this.panel = (el) => { this.panelEl = el; };
    this.scroller = (el) => { if (el && el !== this.scrollEl) { this.scrollEl = el; ['wheel', 'touchstart', 'pointerdown'].forEach((k) => el.addEventListener(k, () => cancelAnimationFrame(this.gliding), { passive: true })); } };
  }
  componentDidMount() {
    this.still = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    // keeps the clock of a live run moving
    this.timer = setInterval(() => { if (RUNS.some((r) => r.status === 'running')) this.forceUpdate(); }, 1000);
    this.toEnd();
  }
  componentWillUnmount() { clearInterval(this.timer); cancelAnimationFrame(this.gliding); }
  // a running or broken run opens at the step that matters
  toEnd(follow) {
    const R = BY[this.state.open];
    if (!this.el || !R) return;
    const n = R.nodes[R.nodes.length - 1];
    this.el.scrollLeft = !this.state.path.length && (follow || R.status === 'failed' || R.status === 'running') ? Math.max(0, n.x + n.w + 30 - this.el.clientWidth) : 0;
    this.leftAt = this.el.scrollLeft;
  }
  // the clicked row never jumps: it stays under the mouse, then glides to the top with its flow below it
  openRow(id, stayAt) {
    const open = this.state.open === id ? null : id;
    this.keepRow = { id, open, at: stayAt === undefined ? this.topOf(id) : stayAt, glide: open !== null };
    this.setState({ open, path: [], pin: null, side: '', copied: '' });
  }
  topOf(id) {
    const row = this.scrollEl && [...this.scrollEl.querySelectorAll('[data-run]')].find((r) => r.getAttribute('data-run') === String(id));
    return row ? row.getBoundingClientRect().top - this.scrollEl.getBoundingClientRect().top : null;
  }
  componentDidUpdate(before) {
    // new steps arrived for the run on screen: follow them to the answer, unless a step was picked or the flow was scrolled by hand
    const now = BY[this.state.open], live = !!now && now.status === 'running';
    const mine = this.state.pin || this.state.path.length || (this.el && Math.abs(this.el.scrollLeft - this.leftAt) > 4);
    if (before.tick !== this.props.tick && (live || (now && this.wasLive === now.id)) && !this.keepRow && !mine) this.toEnd(true);
    this.wasLive = live ? now.id : null;
    const k = this.keepRow;
    if (!k || k.open !== this.state.open) return;
    this.keepRow = null;
    const top = this.topOf(k.id), box = this.scrollEl;
    if (top === null || !box) return;
    if (k.at !== null) box.scrollTop += top - k.at;
    this.toEnd();
    if (k.glide) this.glide(box.scrollTop + this.topOf(k.id));
  }
  glide(to) {
    const box = this.scrollEl;
    if (!box) return;
    cancelAnimationFrame(this.gliding);
    const from = box.scrollTop, goal = Math.max(0, Math.min(to, box.scrollHeight - box.clientHeight));
    if (this.still || Math.abs(goal - from) < 2) { box.scrollTop = goal; return; }
    const t0 = performance.now();
    const step = (now) => { const k = Math.min(1, (now - t0) / 420); box.scrollTop = from + (goal - from) * (1 - Math.pow(1 - k, 3)); if (k < 1) this.gliding = requestAnimationFrame(step); };
    this.gliding = requestAnimationFrame(step);
  }
  // brings the white panel into sight, but only as far as needed
  reveal() {
    setTimeout(() => {
      const box = this.scrollEl, p = this.panelEl;
      if (!box || !p) return;
      const a = box.getBoundingClientRect(), b = p.getBoundingClientRect(), need = Math.min(b.bottom + 12 - a.bottom, b.top - a.bottom + 300);
      if (need > 0) this.glide(box.scrollTop + need);
    }, 50);
  }
  copy(value, side) {
    const done = (word) => this.setState({ copied: side + word });
    try { navigator.clipboard.writeText(JSON.stringify(value, null, 2)).then(() => done('copied'), () => done('could not copy here')); } catch (e) { done('could not copy here'); }
  }
  // the run on screen, or the agent inside it that was opened
  level(R, path) {
    if (!path.length) return { run: R.run, flow: R };
    const key = R.id + '/' + path.join('/');
    if (this.memoTick !== this.props.tick) { this.memo = {}; this.memoTick = this.props.tick; }
    if (!this.memo[key]) {
      let run = R.run;
      path.forEach((i) => { const s = (run.steps || [])[i] || {}; run = { agent: s.label || nice(s.name || 'agent'), question: s.input, answer: s.output, error: s.error, status: s.status === 'running' ? 'running' : s.status === 'failed' ? 'failed' : 'finished', tools: { ...(run.tools || {}), ...(s.tools || {}) }, instructions: s.instructions, steps: s.steps }; });
      this.memo[key] = { run, flow: build(run) };
    }
    return this.memo[key];
  }
  rowOf(R) {
    const open = this.state.open === R.id, running = R.status === 'running', c = CHIP[R.status] || OTHER;
    return { ...c, id: R.id, open, running, status: R.status, asked: R.asked, answer: running ? R.say : R.answer, agent: R.agent, tools: R.tools, took: span(took(R.run)) || 'not sent', when: when(R.run.started_at) || 'not sent',
      bg: open ? '#e6f0fa' : '#ffffff', word: open ? 'close' : running ? 'watch' : 'see flow', aria: (open ? 'close' : 'see') + ' the flow of: ' + clip(R.asked, 60),
      go: () => this.openRow(R.id), press: (e) => { e.stopPropagation(); this.openRow(R.id); } };
  }
  flow(R) {
    const { view, side, folds, copied, pin, path } = this.state, { run, flow } = this.level(R, path), by = {};
    flow.nodes.forEach((n) => { by[n.id] = n; });
    const last = flow.nodes[flow.nodes.length - 1], cur = flow.nodes.filter((n) => n.st === 'running').pop() || last.kind === 'group' && flow.nodes[0] || last, sel = by[pin] || cur, L = (n) => n.st === 'running';
    const openJson = (id, sd) => { this.setState({ pin: id, view: 'json', side: sd, copied: '' }); this.reveal(); };
    const enter = (i) => this.setState({ path: path.concat(i), pin: null, side: '' }, () => { if (this.el) this.el.scrollLeft = 0; });
    const look = flow.nodes.map((n) => {
      const wait = n.st === 'waiting', bad = n.kind === 'broke' || n.st === 'failed', on = sel.id === n.id, D = flow.data[n.id] || {};
      return { ...n, live: L(n), font: n.mono || n.kind === 'broke' ? MONO : SANS, size: n.big ? 26 : 16, line: wait ? 'dashed' : 'solid', lx: n.x - 16, ly: n.y + 97,
        border: bad ? '#b3261e' : L(n) || n.warn ? '#ff7a3b' : on ? (n.kind === 'think' ? '#ffa36e' : '#0b2f55') : wait ? '#41586f' : '#ffffff', bg: wait ? '#dce9f5' : '#ffffff',
        wordColor: bad ? '#b3261e' : L(n) || n.warn ? '#a83f0c' : '#0b2f55', shadow: L(n) || bad || n.kind === 'end' ? '0 10px 30px rgba(6,35,70,.38)' : '0 4px 14px rgba(6,35,70,.22)', aria: (n.kind === 'think' ? 'model' : n.title) + ', ' + n.word,
        links: [n.inside !== null && n.inside !== undefined ? ['open', 'inside'] : null, 'in' in D ? ['input', 'in'] : null, 'out' in D ? ['output', 'out'] : null].filter(Boolean).filter((l, i, all) => all.length < 3 || l[1] !== 'in').map(([label, sd]) => {
          const at = view === 'json' && on && side === sd;
          return { label, aria: sd === 'inside' ? 'open the steps of ' + n.title : label + ' of ' + n.title + ', as JSON', color: n.kind === 'think' ? (at ? '#ffc9a6' : '#ffffff') : at ? '#a83f0c' : '#0b2f55', weight: at ? 600 : 500, go: () => sd === 'inside' ? enter(n.inside) : openJson(n.id, sd) };
        }),
        pick: () => { this.setState({ pin: n.id, side: '', copied: '' }); this.reveal(); } };
    });
    const wires = flow.nodes.flatMap((n) => n.from.map((f) => {
      const a = by[f], x1 = a.x + a.w, y1 = a.y + a.h / 2, x2 = n.x, y2 = n.y + n.h / 2, mx = (x1 + x2) / 2;
      return { d: `M ${x1} ${y1} C ${mx} ${y1} ${mx} ${y2} ${x2} ${y2}`, color: L(n) ? '#ffa36e' : '#ffffff', width: L(n) ? 4 : 3, dash: L(n) ? '10 8' : n.st === 'waiting' ? '3 9' : 'none', cls: L(n) ? 'lb-run' : '' };
    }));
    const flip = (at, open) => this.setState({ folds: { ...folds, [at]: open } }), isTool = sel.type === 'tool', base = R.id + '/' + path.join('/') + sel.id;
    const pane = (sd, head, text) => {
      const D = flow.data[sel.id] || {}, has = sd in D, json = view === 'json' && has, parts = view === 'json' ? null : sd === 'in' ? sel.partsIn : sel.st === 'running' ? null : sel.partsOut;
      return { head, json, rich: !!parts, parts: (parts || []).map((p) => ({ title: '', text: '', note: '', calls: [], ...p, hasCalls: !!p.calls })), plain: !json && !parts, text: view === 'json' && !has && text !== 'Sent to the agent' && sel.st !== 'running' && sel.st !== 'waiting' && sel.kind !== 'end' && sel.kind !== 'broke' ? 'The agent did not send this' : sel.kind === 'think' && sel.st === 'running' ? 'Nothing yet, still working…' : text,
        foot: sd === 'in' && sel.rebuilt ? 'put together from the earlier steps, because the agent did not send this part itself' : '', rows: json ? lines(D[sd], folds, base + sd, flip) : [], edge: side === sd ? '#ff7a3b' : '#dce9f5', canCopy: json, copy: () => this.copy(D[sd], sd), copyWord: copied.startsWith(sd) && copied.length > 3 ? copied.slice(sd.length) : 'copy' };
    };
    const status = path.length ? run.status : R.status, time = path.length ? '' : span(took(run));
    const names = [R.agent]; { let r = R.run; path.forEach((i) => { const s = r.steps[i]; names.push(s.label || nice(s.name || 'agent')); r = s; }); }
    return {
      W: flow.W, H: flow.H, vb: '0 0 ' + flow.W + ' ' + flow.H, box: this.box, panel: this.panel, wires, thinks: look.filter((n) => n.kind === 'think'), cards: look.filter((n) => n.kind !== 'think' && n.kind !== 'group'), groups: look.filter((n) => n.kind === 'group'),
      status: [status === 'running' ? 'live now' : status, time, flow.bad && status !== 'failed' ? plural(flow.bad, 'step') + ' failed on the way' : '', flow.broken].filter(Boolean).join(', '), saying: flow.say,
      graphLink: R.run.graph && !path.length ? '#/graph/' + encodeURIComponent(R.id) : '', within: path.length > 0, trail: names.map((name, i) => ({ name, here: i === names.length - 1, sep: i < names.length - 1, line: i === names.length - 1 ? 'none' : 'underline', go: () => this.setState({ path: path.slice(0, i), pin: null, side: '' }) })),
      pinned: !!by[pin] && status === 'running', unpin: () => this.setState({ pin: null }), sel: { title: sel.panel, meta: sel.meta },
      leftWide: sel.kind === 'think' && view === 'json' ? 1.6 : 1, left: pane('in', isTool ? 'arguments passed' : 'what went in', sel.input), right: pane('out', sel.st === 'failed' ? 'what went wrong' : isTool ? 'what came back' : 'what came out', sel.output),
      views: ['simple', 'json'].map((id) => ({ label: id, on: view === id, bg: view === id ? '#0b2f55' : 'transparent', fg: view === id ? '#ffffff' : '#0b2f55', go: () => this.setState({ view: id, side: '', copied: '' }) }))
    };
  }
  renderVals() {
    const { open, only, find, shown } = this.state, ask = find.toLowerCase().split(/\s+/).filter(Boolean), running = RUNS.filter((r) => r.status === 'running').length;
    const hit = RUNS.filter((r) => (only === 'all' || r.status === only) && ask.every((w) => [r.asked, r.answer, r.agent, r.status].join(' ').toLowerCase().includes(w))), at = hit.findIndex((r) => r.id === open), R = at >= 0 ? BY[open] : null;
    const list = hit.slice(0, Math.max(shown, at + 1)).map((r) => this.rowOf(r)), cutAt = at >= 0 ? at + 1 : list.length, words = [...new Set(['finished', 'needs a person', 'failed', ...RUNS.map((r) => r.status)])];
    const step = (n) => { const r = hit[at + n]; if (r) this.openRow(r.id, this.topOf(open)); }, blank = !RUNS.length;
    return {
      ...(R ? this.flow(R) : { W: 0, H: 0, vb: '0 0 1 1', wires: [], thinks: [], cards: [], groups: [], trail: [], views: [], sel: {}, left: { rows: [], parts: [] }, right: { rows: [], parts: [] } }),
      isOpen: !!R, scroller: this.scroller, blank, any: !blank, above: list.slice(0, cutAt), below: list.slice(cutAt), hasAbove: cutAt > 0, hasBelow: cutAt < list.length, nothing: !blank && !hit.length,
      before: () => step(-1), beforeOn: at > 0 ? 1 : 0.7, after: () => step(1), afterOn: at >= 0 && at < hit.length - 1 ? 1 : 0.7,
      more: hit.length > list.length, moreWord: 'show ' + Math.min(PAGE, hit.length - list.length) + ' more of ' + (hit.length - list.length), showMore: () => this.setState({ shown: shown + PAGE }),
      find, finding: !!find, type: (e) => this.setState({ find: e.target.value, shown: PAGE }), clear: () => this.setState({ find: '' }),
      headline: running ? plural(running, 'agent') + (running === 1 ? ' is' : ' are') + ' running now' : blank ? '' : plural(RUNS.length, 'run'),
      filters: blank ? [] : ['all', ...words.filter((w) => w === only || RUNS.some((r) => r.status === w))].map((id) => ({ label: id + ' ' + (id === 'all' ? RUNS.length : RUNS.filter((r) => r.status === id).length), on: only === id, bg: only === id ? '#ffffff' : 'transparent', fg: only === id ? '#0b2f55' : '#ffffff', go: () => this.setState({ only: id, shown: PAGE }) }))
    };
  }
  render() { return <RunsView v={this.renderVals()} />; }
}
