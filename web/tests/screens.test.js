// draws every step of every sample run, and looks for broken words and cards on top of each other
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { createServer } from 'vite';

const read = (name) => JSON.parse(readFileSync(new URL('../../examples/' + name, import.meta.url), 'utf8'));
const SAMPLES = { 'sample runs': read('sample_runs.json'), 'almost empty': [{ id: 'x' }, { id: 'y', status: 'running', steps: [{}] }, { id: 'z', steps: null, answer: null, graph: { nodes: [{ id: 1 }] } }], 'no runs': [] };
// what the first real agent sent: many failures in a row, and an answer with parts inside parts
const busy = (name, seconds) => ({ kind: 'model', name, seconds, status: 'failed', error: "ServerError: 503 UNAVAILABLE. {'error': {'code': 503, 'message': 'This model is busy. Try again later.'}}" });
const REPORT = { report: { verdict: 'BUG', for_client: { summary: 'The upload worked, but one value was missing.', cause: 'A value was missing.' }, proof: [{ id: 1 }, { id: 2 }] }, trace_path: 'x.json' };
SAMPLES['real life'] = [
  { id: 'r1', agent: 'investigate', question: 'Why is it pending?', status: 'finished', answer: REPORT, steps: [{ kind: 'tool', name: 'read_file', status: 'done', output: { found: true, path: 'a.py' } }, busy('m-6', 30), busy('m-6', 29), busy('m-7', 19), { kind: 'model', name: 'm-5', status: 'done', seconds: 21, output: JSON.stringify(REPORT.report) }] },
  { id: 'r2', agent: 'investigate', question: 'Why?', status: 'failed', error: 'All models are busy', answer: REPORT, steps: [{ kind: 'tool', name: 'read', status: 'failed', error: 'timeout' }, { kind: 'tool', name: 'read', status: 'failed', error: 'timeout' }, { kind: 'tool', name: 'other', status: 'failed', error: 'no' }] },
  { id: 'r3', agent: 'investigate', question: 'Why?', status: 'running', steps: [busy('m-6', 30), busy('m-6', 29), { kind: 'model', name: 'm-7', status: 'running' }] }
];
const BROKEN = /undefined|\[object|NaN/;

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
test.after(() => vite.close());
const { default: RunsScreen, setRuns } = await vite.ssrLoadModule('/src/RunsScreen.jsx');
const { default: GraphScreen, setGraphs } = await vite.ssrLoadModule('/src/GraphScreen.jsx');
const { default: HomeScreen } = await vite.ssrLoadModule('/src/HomeScreen.jsx');
const { default: DocsScreen } = await vite.ssrLoadModule('/src/DocsScreen.jsx');
const { build } = await vite.ssrLoadModule('/src/runLogic.js');

const draw = (screen, where) => {
  const html = renderToString(screen.render());
  assert.doesNotMatch(html, BROKEN, where);
  return html;
};

test('home', () => { assert.match(renderToString(createElement(HomeScreen)), /your AI agent makes/); });

test('docs', () => { assert.match(renderToString(createElement(DocsScreen)), /Set up Loosebrick/); });

for (const [name, runs] of Object.entries(SAMPLES)) {
  test('runs: ' + name, () => {
    setRuns(runs);
    const screen = new RunsScreen({ tick: 1 });
    screen.state = { ...screen.state };
    draw(screen, 'list');
    const walk = (R, path) => {
      Object.assign(screen.state, { open: R.id, path });
      const { flow, run } = screen.level(R, path);
      for (const node of [null, ...flow.nodes]) for (const view of ['simple', 'json']) {
        Object.assign(screen.state, { pin: node && node.id, view });
        draw(screen, [R.id, path, node && node.id, view].join(' '));
      }
      for (const a of flow.nodes) for (const b of flow.nodes) {
        if (a === b || a.kind === 'group' || b.kind === 'group') continue;
        assert.ok(!(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h), `${R.id}: ${a.id} is on top of ${b.id}`);
      }
      (run.steps || []).forEach((s, i) => { if ((s.steps || []).length) walk(R, [...path, i]); });
    };
    for (const run of runs) walk({ id: run.id, run, status: run.status || 'finished', agent: run.agent || 'no name', ...build(run) }, []);
  });

  test('graphs: ' + name, () => {
    const count = setGraphs(runs);
    const screen = new GraphScreen({ tick: 1 });
    draw(screen, 'graph');
    if (!count) return;
    for (const g of runs.filter((r) => r.graph)) assert.doesNotMatch(renderToString(createElement(GraphScreen, { start: g.id })), BROKEN, g.id);
  });
}

test('failures in a row are one card, and no failure is lost', () => {
  const [a, b, c] = SAMPLES['real life'].map(build);
  assert.deepEqual(a.nodes.map((n) => n.title), ['question', 'read file', 'model failed 3 times', 'model', 'answered']);
  assert.equal(a.nodes[2].output.split('\n').length, 3);
  assert.match(a.nodes[2].output, /1\. m-6: This model is busy\. Try again later \(30 sec\)/);
  assert.equal(a.bad, 3);
  assert.deepEqual(b.nodes.map((n) => n.title), ['question', 'read failed 2 times', 'other', 'run failed']);
  assert.match(b.answer, /All models are busy/);
  assert.deepEqual(c.nodes.map((n) => n.st), [undefined, 'failed', 'running']);
});

test('answers with parts inside parts are readable', () => {
  const a = build(SAMPLES['real life'][0]);
  assert.doesNotMatch(a.answer + a.nodes.at(-1).output + a.nodes[3].partsOut[0].text, /[{}]/);
  assert.match(a.answer, /BUG/);
});

test('what the model was told, and a check that broke', () => {
  const told = [{ role: 'system', content: 'be kind' }, { role: 'user', content: 'why?' }];
  const later = [...told, { role: 'assistant', content: ['let me look', { tool_call: 'read_logs', args: {} }] }, { role: 'tool', content: [{ tool_result: 'read_logs', output: { result: ['pool is full'] } }] }];
  const run = { id: 't', question: 'why?', answer: 'x', steps: [{ ...busy('a', 1), input: told }, { ...busy('b', 1), input: told }, { kind: 'model', name: 'b', status: 'done', input: later, output: 'done' }, { kind: 'check', name: 'verdict', label: 'verdict check', status: 'failed', error: 'busy' }] };
  const { nodes, broken } = build(run);
  assert.deepEqual(nodes[1].partsIn.slice(1).map((p) => p.text), ['be kind', 'why?']);
  assert.deepEqual(nodes[2].partsIn.slice(0, 2).map((p) => p.text), ['be kind', 'Read logs gave back: pool is full']);
  assert.equal(broken, 'verdict check did not work');
  assert.match(nodes.at(-1).meta, /verdict check did not work/);
});

test('checks are named, and never counted as results', () => {
  const check = (label) => ({ kind: 'check', name: 'c', label, status: 'done', output: { scores: { a: 1 }, ms: 3, tries: [{ n: 1 }], retry: 0 } });
  const { nodes } = build({ id: 'c', question: '{"case": "A1"}', answer: 'yes', steps: [check('safety check'), { kind: 'model', name: 'm', status: 'done', input: [{ role: 'user', content: '{"case": "A1", "found": ["x"], "b": 1, "c": 2}' }], output: 'yes' }, check('verdict check')] });
  assert.equal(nodes[1].word, 'done');
  assert.equal(nodes.at(-1).meta, 'checks that ran: safety check, verdict check');
  assert.doesNotMatch(nodes[2].partsIn[0].text, /[{}]/);
});

test('a shortened text says its true length', () => {
  const long = 'word '.repeat(643), json = JSON.stringify({ a: 1, b: 'x'.repeat(3000), c: 2, d: 3 });
  const { nodes } = build({ id: 'l', steps: [{ kind: 'model', name: 'm', status: 'done', input: [{ role: 'system', content: long }, { role: 'user', content: json }], output: 'ok' }] });
  assert.match(nodes[1].partsIn[0].note, /3,215/);
  assert.match(nodes[1].partsIn[1].note, new RegExp(json.length.toLocaleString('en-US')));
});
