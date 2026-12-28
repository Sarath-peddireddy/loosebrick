import { cap } from './words.js';
import { isBox, show, lines, TEXT } from './json.js';

const MONO = "'Geist Mono Variable', ui-monospace, monospace", SANS = 'inherit', PAGE = 50;
// ---------- words and numbers ----------
// very long encoded files are named, never printed
const tidy = (v) => typeof v === 'string' && /^data:[\w/+.-]+;base64,/.test(v) ? '(' + v.slice(5, v.indexOf(';')).split('/')[0] + ', ' + Math.round(v.length * 0.75 / 1024) + ' kb)' : Array.isArray(v) ? v.map(tidy) : isBox(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, tidy(x)])) : v;
const clip = (x, n) => { const v = String(x); return v.length > n ? v.slice(0, n).trimEnd() + '…' : v; };
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const nice = (k) => String(k).replace(/[_-]+/g, ' ');
const none = (v) => v === undefined || v === null || v === '';
function span(s) {
  if (none(s) || isNaN(s)) return '';
  if (s < 0.1) return Math.max(1, Math.round(s * 1000)) + ' ms';
  if (s < 60) return (s < 10 ? Number(s.toFixed(1)) : Math.round(s)) + ' sec';
  if (s < 3600) return Math.floor(s / 60) + ' min ' + Math.round(s % 60) + ' sec';
  return Math.floor(s / 3600) + ' h ' + Math.round(s % 3600 / 60) + ' min';
}
function when(x) {
  const d = new Date(x);
  if (none(x) || isNaN(d)) return '';
  const time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return d.toDateString() === new Date().toDateString() ? time : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ', ' + time;
}
const firstList = (o) => Array.isArray(o) ? o : isBox(o) ? Object.values(o).find(Array.isArray) : null;
function plain(v) {
  v = tidy(v);
  if (!isBox(v)) return none(v) ? 'Nothing' : clip(v, 900);
  if (Array.isArray(v)) return listed(v);
  return fields(v, 0).join('\n') || 'Nothing';
}
// a group inside a group is written under its name, one step to the right
function fields(v, depth) {
  return Object.keys(v).flatMap((k) => {
    const x = v[k], start = '    '.repeat(depth) + cap(nice(k)) + ': ';
    if (!isBox(x)) return [start + (none(x) ? 'empty' : clip(x, 500))];
    if (Array.isArray(x)) return [start + (!x.length ? 'empty' : x.some(isBox) ? plural(x.length, 'item') + ', see JSON' : clip(x.join(', '), 500))];
    return depth > 2 ? [start + 'more in JSON'] : [start.trimEnd(), ...fields(x, depth + 1)];
  });
}
// the first facts inside an answer that has many parts, for places with little room
const facts = (v) => fields(v, 0).filter((l) => !l.endsWith(':')).slice(0, 4).map((l) => l.trim().replace(/\.$/, '')).join('. ');
// some models answer with json written as text
const unpack = (x) => { if (typeof x === 'string' && /^\s*[{[]/.test(x)) { try { const v = JSON.parse(x); if (isBox(v)) return v; } catch (e) { /* it only looked like json */ } } return x; };
function listed(l) {
  if (!l.length) return 'Nothing found';
  if (l.length === 1 && isBox(l[0]) && !Array.isArray(l[0])) return plain(l[0]);
  const line = (x) => {
    if (!isBox(x)) return clip(x, 200);
    const flat = Object.keys(x).filter((k) => !isBox(x[k])), diff = flat.filter((k) => l.some((y) => !isBox(y) || y[k] !== x[k]));
    return clip((diff.length ? diff : flat).slice(0, 4).map((k) => x[k]).join(', ') || show(x), 200);
  };
  return l.slice(0, 6).map(line).join('\n') + (l.length > 6 ? '\nAnd ' + (l.length - 6) + ' more' : '');
}
// a list is the result itself only if there is little else around it
const found = (o) => Array.isArray(o) || isBox(o) && Object.keys(o).length < 4 ? firstList(o) : null;
const result = (o) => { o = tidy(o); const l = found(o); return l ? listed(l) : plain(o); };
// the useful end of a long error message
const reason = (x) => { const v = isBox(x) ? x.message || show(x) : String(x), m = v.match(/["']message["']: (["'])(.+?)\1\s*[,}]/); return m ? m[2].split(': ').pop() : v.replace(/^(stopped|error): /i, ''); };
// text out of whatever a model sent or read
const words = (c) => typeof c === 'string' ? c : Array.isArray(c) ? c.map((p) => typeof p === 'string' ? p : p.text || (p.data || p.url || p.image_url ? '(' + (p.type || 'file') + ')' : '')).filter(Boolean).join('\n') : isBox(c) ? c.text || c.content && words(c.content) || '' : none(c) ? '' : String(c);

// ---------- one tool call ----------
const typeOf = (v) => Array.isArray(v) ? 'list' + (typeof v[0] === 'string' ? ' of text' : '') : typeof v === 'string' ? 'text' : typeof v === 'boolean' ? 'yes or no' : v === null ? 'empty' : isBox(v) ? 'group' : typeof v;
function callCard(call, tools, label) {
  const S = tools[call.name] || {}, want = S.args || {}, got = isBox(call.args) ? tidy(call.args) : none(call.args) ? {} : { input: tidy(call.args) }, keys = [...new Set([...Object.keys(want), ...Object.keys(got)])];
  const rows = keys.map((k) => {
    const v = got[k], sent = k in got, type = want[k] || typeOf(v), optional = /optional/.test(type);
    return { name: k, type, value: sent ? (Array.isArray(v) && !v.some(isBox) ? v.join(', ') || 'Empty list' : isBox(v) ? show(v) : v === '' ? 'Empty text' : String(v)) : optional ? 'Not sent' : 'Missing', color: sent ? TEXT : optional ? '#52677c' : '#b3261e', weight: sent && String(v).length < 60 ? 500 : 400 };
  });
  return { name: call.name || 'no name', does: S.about || label || '', argWord: rows.length ? plural(rows.length, 'argument') : 'no arguments', args: rows, wide: rows.length > 2 ? 520 : 210, nameWide: rows.length > 2 ? 170 : 110 };
}
const callsOf = (o) => isBox(o) && Array.isArray(o.tool_calls) ? o.tool_calls.map((c) => { const f = c.function || c; let args = f.args !== undefined ? f.args : f.arguments !== undefined ? f.arguments : f.input; if (typeof args === 'string') { try { args = JSON.parse(args); } catch (e) { /* keep it as text */ } } return { name: f.name, args }; }) : [];
const ROLE = { system: 'system instructions', user: 'request', assistant: 'what the model said before', tool: 'tool result' };
// json written as text becomes lines, any other text stays whole
const readable = (text) => { const v = unpack(text); return isBox(v) ? result(v) : text; };
// a message can hold text, tool calls and tool results together
const message = (c) => Array.isArray(c) && c.some((p) => isBox(p) && (p.tool_call || p.tool_result)) ? c.map((p) => !isBox(p) ? String(p) : p.tool_call ? 'Asked for ' + nice(p.tool_call) : p.tool_result ? cap(nice(p.tool_result)) + ' gave back: ' + result(p.output).replace(/\n\s*/g, ', ') : words([p])).filter(Boolean).join('\n') : readable(words(tidy(c)) || plain(c));
function told(list) {
  const sys = list.find((m) => m.role === 'system'), talk = list.filter((m) => m.role !== 'system'), from = talk.map((m) => m.role).lastIndexOf('assistant');
  const parts = [...(sys ? [sys] : []), ...talk.slice(from + 1).slice(-4)].map((m) => short(ROLE[m.role] || m.role, message(m.content), typeof m.content === 'string' ? m.content.length : 0));
  if (list.length > parts.length) parts.push({ title: '', text: '', note: 'it read ' + plural(list.length, 'message') + ' in all. the rest are in JSON' });
  return parts;
}
const talkOf = (input) => Array.isArray(input) && input.length && input.every((m) => isBox(m) && m.role) ? input : null;
// all: how long it was before it was made readable
const short = (title, text, all = 0) => { const long = text.length > 420 || all > 900; return { title, text: clip(text, long ? (title === ROLE.system ? 130 : 420) : 420), note: long ? 'shortened. all ' + Math.max(all, text.length).toLocaleString('en-US') + ' characters are in JSON' : '' }; };

// ---------- one run, turned into a chain ----------
// it reads only loosebrick's own format: a question, steps, an answer. anything missing is allowed
const KIND = { search: 'search', agent: 'another agent', check: 'check', person: 'a person' };
const brokenCheck = (steps) => { const s = (steps || []).filter((x) => x.kind === 'check' && x.status === 'failed').pop(); return s ? s.label || nice(s.name || 'a check') : ''; };
const deep = (steps) => (steps || []).flatMap((s) => [s, ...deep(s.steps)]);
function build(run) {
  const S = run.steps || [], tools = run.tools || {}, GAP = 44, nodes = [], data = {}, groups = [];
  S.forEach((s, i) => {
    const last = groups[groups.length - 1], solo = s.kind === 'model' || s.turn === undefined;
    if (!solo && last && last.turn === s.turn) last.items.push([s, i]); else groups.push({ turn: solo ? undefined : s.turn, model: s.kind === 'model', items: [[s, i]] });
  });
  // the same thing failing again and again is one fact, so it is drawn as one card. every try is listed inside it
  const same = (a, b) => { const x = a.items[0][0], y = b.items[0][0]; return [a, b].every((g) => g.items.length === 1 && g.items[0][0].status === 'failed' && !(g.items[0][0].steps || []).length) && x.kind === y.kind && (x.kind === 'model' || x.name === y.name); };
  for (let i = 1; i < groups.length; i++) if (same({ items: [groups[i - 1].tries ? groups[i - 1].tries[0] : groups[i - 1].items[0]] }, groups[i])) { const g = groups[i - 1]; g.tries = [...(g.tries || g.items), groups[i].items[0]]; g.model = false; groups.splice(i--, 1); }
  const most = Math.max(1, ...groups.map((g) => Math.min(4, g.items.length))), wide = groups.some((g) => g.items.length > 4), H = Math.max(200, most * 126) + (wide ? 60 : 0), mid = H / 2;
  const q = words(run.question) || (none(run.question) ? '' : plain(run.question));
  nodes.push({ id: 'q', kind: 'ask', x: 0, y: mid - 68, w: 176, h: 136, from: [], title: 'question', sub: q ? clip(q, 46) : 'No question was sent', word: 'sent', panel: 'the question', meta: run.agent || '', input: q || 'No question was sent', output: 'Sent to the agent' });
  if (!none(run.question)) data.q = { in: run.instructions ? { instructions: run.instructions, question: run.question } : run.question };
  let x = 176 + GAP, prev = ['q'], fresh = [], seenModel = false;
  const read = [run.instructions ? { from: 'instructions', text: words(run.instructions) } : null, q ? { from: 'question', text: q } : null].filter(Boolean);
  groups.forEach((g, gi) => {
    const next = groups[gi + 1], ids = [], cols = Math.ceil(g.items.length / 4), many = cols > 1;
    // more than four at once sit together in one box, so the lines stay readable
    if (many) { nodes.push({ id: 'g' + gi, kind: 'group', x, y: mid - 285, w: cols * 240 + 12, h: 540, from: prev, word: '', title: plural(g.items.length, 'step') + ' at the same time' }); x += 18; }
    if (g.tries) {
      const [first, at] = g.tries[0], id = 's' + at, model = first.kind === 'model', times = g.tries.length, names = [...new Set(g.tries.map(([s]) => s.name).filter(Boolean))], took = span(g.tries.reduce((a, [s]) => a + (s.seconds || 0), 0)), who = model ? 'the model' : first.label || nice(first.name || 'step');
      const all = g.tries.map(([s]) => [model && names.length > 1 ? s.name : '', [(s.error ? reason(s.error) : 'the agent did not say why').replace(/\.$/, ''), span(s.seconds) && '(' + span(s.seconds) + ')'].filter(Boolean).join(' ')].filter(Boolean).join(': '));
      nodes.push({ id, kind: 'card', type: first.kind || 'step', x, y: mid - 52, w: 216, h: 104, from: prev, st: 'failed', title: clip(model ? 'model' : who, 14) + ' failed ' + times + ' times', sub: names.length > 1 ? plural(names.length, 'model') + ' tried' : names[0] || '', word: took || 'failed', panel: who + ' failed ' + times + ' times in a row', inside: null, meta: took && 'took ' + took + ' in all',
        input: model ? 'The model was asked ' + times + ' times' + (names.length > 1 ? ':\n' + names.map((n) => n + ', ' + plural(g.tries.filter(([s]) => s.name === n).length, 'time')).join('\n') : '') : none(first.input) ? 'The agent did not send this' : result(first.input), output: all.map((l, n) => n + 1 + '. ' + (model && names.length > 1 ? l : cap(l))).join('\n') });
      const card = nodes[nodes.length - 1], sent = model && talkOf(g.tries[g.tries.length - 1][0].input);
      // every try has its own input in the json. here the last one stands for all
      if (sent) card.partsIn = [{ title: '', text: card.input }, ...told(sent)];
      data[id] = { in: g.tries.map(([s]) => ({ name: s.name || null, input: s.input === undefined ? null : tidy(s.input) })), out: g.tries.map(([s]) => ({ name: s.name || null, seconds: s.seconds ?? null, error: s.error || null })) };
      fresh.push(cap(who) + ' failed ' + times + ' times'); x += 216 + GAP; prev = [id]; return;
    }
    g.items.forEach(([s, i], n) => {
      const id = 's' + i, st = s.status || 'done', took = span(s.seconds), slow = s.waited ? ', ' + span(s.waited) + ' of this was waiting' : '';
      if (g.model) {
        const calls = callsOf(s.output), wrote = unpack(words(s.output)), said = isBox(wrote) ? result(wrote) : wrote, think = isBox(s.output) && words(s.output.reasoning), final = !next && !none(run.answer) || next && next.items[0][0].kind === 'check';
        const real = s.input !== undefined, list = talkOf(s.input);
        let partsIn;
        if (list) {
          partsIn = told(list);
        } else if (real) partsIn = [short('what it read', words(tidy(s.input)) || plain(s.input))];
        else if (!seenModel) partsIn = read.length ? read.map((m) => short(m.from === 'instructions' ? ROLE.system : m.from === 'question' ? ROLE.user : 'from ' + m.from, m.text === undefined ? result(m.result) : m.text)) : [{ title: '', text: 'The agent did not send this' }];
        else partsIn = [{ title: 'same as before', text: run.instructions ? 'System instructions and request' : 'The request' }, { title: 'new since then', text: fresh.join('\n') || 'Nothing new' }];
        const partsOut = [think ? short('what it was thinking', think) : null, said ? short(calls.length ? 'what it wrote' : final ? 'its answer' : 'what it wrote', said) : null, calls.length ? { title: final && calls.length === 1 ? 'final answer, sent as a tool call' : plural(calls.length, 'tool call'), calls: calls.map((c) => callCard(c, tools)) } : null].filter(Boolean);
        nodes.push({ id, kind: 'think', x, y: mid - 46, w: 92, h: 92, from: prev, st, title: 'model', sub: s.name && s.name !== 'model turn' ? s.name : '', word: st === 'done' ? took || 'done' : st === 'running' ? 'thinking' : st, panel: st === 'running' ? 'the model is deciding what to do next' : st === 'failed' ? 'the model failed here' : 'the model decided what to do next',
          meta: [s.name && s.name !== 'model turn' ? s.name : '', took && 'took ' + took + slow, s.tokens_in ? s.tokens_in.toLocaleString('en-US') + ' tokens in' + (s.tokens_out ? ', ' + s.tokens_out.toLocaleString('en-US') + ' out' : '') : ''].filter(Boolean).join(', '),
          rebuilt: !real && seenModel, partsIn, partsOut: partsOut.length ? partsOut : null, input: '', output: s.error ? reason(s.error) : none(s.output) ? 'The agent did not send this' : result(s.output) });
        data[id] = { in: real ? tidy(s.input) : read.slice() };
        if (!none(s.output)) data[id].out = tidy(s.output); else if (s.error) data[id].out = s.error;
        read.push({ from: 'model', output: none(s.output) ? s.error || null : s.output }); fresh = []; seenModel = true; ids.push(id);
        x += 92 + GAP; return;
      }
      const c = Math.floor(n / 4), row = n % 4, inCol = Math.min(4, g.items.length - c * 4), title = s.label || nice(s.name || KIND[s.kind] || s.kind || 'step'), l = s.kind === 'check' ? null : found(s.output), inside = (s.steps || []).length;
      const word = st === 'running' ? (s.kind === 'agent' ? 'working' : 'running now') : st === 'waiting' ? (s.kind === 'person' ? 'waiting for them' : 'Waiting its turn') : st === 'failed' ? 'failed' : s.outcome || (inside ? plural(inside, 'step') : l ? (l.length ? plural(l.length, 'result') : 'Nothing found') : 'done');
      nodes.push({ id, kind: 'card', type: s.kind || 'step', x: x + c * (216 + 24), y: mid - (inCol * 126 - 22) / 2 + row * 126, w: 216, h: 104, from: many ? [] : prev, st, title: clip(title, 44), sub: s.kind === 'tool' ? s.name || '' : KIND[s.kind] || nice(s.kind || 'step'), mono: s.kind === 'tool', word, warn: s.kind === 'check' && !!s.outcome && !/^pass|^ok/i.test(s.outcome), panel: title, inside: inside ? i : null,
        meta: [s.kind === 'tool' ? s.name : KIND[s.kind] || nice(s.kind || 'step'), took && 'took ' + took + slow].filter(Boolean).join(', '),
        partsIn: s.kind === 'tool' ? [{ calls: [callCard({ name: s.name, args: s.input }, tools, s.label)] }] : null, input: none(s.input) ? 'The agent did not send this' : result(s.input),
        output: s.error ? reason(s.error) : st === 'running' ? 'Nothing yet, still working…' : st === 'waiting' ? (s.kind === 'person' ? 'Waiting for a person to decide' : 'Waiting its turn') : none(s.output) ? 'The agent did not send this' : result(s.output) });
      data[id] = {};
      if (!none(s.input)) data[id].in = tidy(s.input);
      if (!none(s.output)) data[id].out = tidy(s.output); else if (s.error) data[id].out = s.error;
      read.push({ from: s.kind || 'step', name: s.name || null, result: none(s.output) ? s.error || null : tidy(s.output) }); fresh.push(cap(title) + ': ' + (s.kind === 'check' && !none(s.output) ? clip(plain(s.output), 160) : word)); ids.push(id);
    });
    if (!g.model) x += cols * 216 + (cols - 1) * 24 + (many ? 18 : 0) + GAP;
    prev = many ? ['g' + gi] : ids;
  });
  const end = (n) => { nodes.push({ x, from: prev, meta: '', input: 'Everything above', ...n }); data[n.id] = n.json === undefined ? {} : { out: n.json }; x += n.w + GAP; };
  const asked = S.length && S[S.length - 1].kind === 'person' && S[S.length - 1].status === 'waiting', status = run.status || 'finished', said = none(run.answer) ? '' : isBox(run.answer) && !none(run.answer.answer) ? String(run.answer.answer) : words(run.answer);
  const brief = said && said.length < 24, about = said && !(isBox(run.answer) && !none(run.answer.answer)) ? said : isBox(run.answer) ? run.answer.explanation || plain(run.answer) : said, small = isBox(run.answer) && !run.answer.explanation && !said ? facts(run.answer) : about, rel = run.relied_on || [];
  // it only says which checks ran. what they mean for the answer is for a person to judge
  const ran = S.filter((s) => s.kind === 'check' && (s.status || 'done') === 'done').map((s) => s.label || nice(s.name || 'a check'));
  const lost = status === 'failed' && !none(run.answer), why = run.error ? reason(run.error) : 'the agent did not say why';
  if (lost) end({ id: 'end', kind: 'broke', y: mid - 84, w: 300, h: 168, title: 'run failed', sub: clip(cap(why), 120), word: 'gave an answer anyway', panel: 'the run failed', meta: 'the agent still gave an answer', output: 'Why it failed: ' + (run.error ? isBox(run.error) ? plain(run.error) : String(run.error) : why) + '\n\nWhat it answered anyway:\n' + clip(about, 1600), json: { error: run.error || null, answer: tidy(run.answer) } });
  else if (!none(run.answer)) end({ id: 'end', kind: 'end', y: mid - 80, w: 196, h: 160, title: brief ? said : 'answered', big: brief, sub: rel.length ? 'relied on ' + plural(rel.length, 'record') : brief ? '' : clip(small, 64), word: status, panel: brief ? 'the answer: ' + said : 'the answer', meta: run.checked || (brokenCheck(S) ? brokenCheck(S) + ' did not work. nobody has checked if this is right' : ran.length ? 'checks that ran: ' + ran.join(', ') : 'nobody has checked if it is right'), input: rel.length ? 'Relied on ' + plural(rel.length, 'record') + ':\n' + rel.map((r) => r.id + (r.label ? ' ' + r.label : '')).join('\n') : 'Everything above', output: clip(about, 1600), json: tidy(run.answer) });
  else if (status === 'failed') end({ id: 'end', kind: 'broke', y: mid - 84, w: 300, h: 168, title: 'run stopped', sub: run.error ? clip(reason(run.error), 120) : 'The agent did not say why', word: 'broke here', panel: 'the run stopped', meta: 'no answer was given', output: run.error ? isBox(run.error) ? plain(run.error) : String(run.error) : 'The agent did not say why', json: run.error });
  else if (status !== 'running' && !asked) end({ id: 'end', kind: 'end', y: mid - 80, w: 196, h: 160, title: 'no answer', sub: 'the agent did not send one', word: status, panel: 'No answer was sent', output: 'The agent did not send an answer' });
  const busy = nodes.filter((n) => n.st === 'running').pop() || (status === 'running' ? nodes[nodes.length - 1] : null), bad = deep(S).filter((s) => s.status === 'failed').length, broken = brokenCheck(S);
  const say = status === 'running' ? (!busy || busy.kind === 'ask' ? 'the agent has started' : busy.kind === 'think' ? 'the model is deciding what to do next' : busy.type === 'agent' ? busy.title + ' is working on its part' : busy.st === 'running' ? 'using a tool: ' + busy.title : 'working on the next step')
    : lost ? 'the run failed, but gave an answer' : none(run.answer) ? (status === 'failed' ? 'the run broke here. No answer was given' : asked ? 'Waiting for a person to decide' : 'this run has no answer') : brief ? 'the agent answered: ' + said : 'the agent gave its answer';
  return { broken: broken && status !== 'running' ? broken + ' did not work' : '', nodes, data, H, W: Math.max(1344, x - GAP), say, bad, answer: none(run.answer) ? (status === 'failed' ? 'No answer. ' + (run.error ? cap(reason(run.error)) : 'The agent did not say why') : asked ? 'waiting for a person' : status === 'running' ? '' : 'No answer was sent') : (lost ? 'Failed. ' + cap(clip(why, 120)) : clip(said || small, 300)), asked: q || 'No question was sent', tools: deep(S).filter((s) => s.kind === 'tool' || s.kind === 'search').length };
}

export { MONO, tidy, clip, plural, nice, none, span, when, firstList, plain, listed, result, reason, words, typeOf, callCard, callsOf, ROLE, short, KIND, deep, build, SANS, PAGE };
