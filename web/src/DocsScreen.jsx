import { Fragment, useEffect, useState } from 'react';
import Header from './Header.jsx';
import * as C from './docsCode.js';

const PARTS = [['quickstart', 'Quickstart'], ['watch', 'LangChain and LangGraph'], ['functions', 'Your own functions'], ['steps', 'Write steps by hand'], ['graph', 'Send a context graph'], ['languages', 'Not using Python?'], ['settings', 'Settings'], ['problems', 'Fix a problem'], ['data', 'Your data']];

function Code({ name, text }) {
  const [word, setWord] = useState('Copy');
  const copy = async () => {
    try { await navigator.clipboard.writeText(text.trimEnd()); setWord('Copied'); } catch (e) { setWord('Can’t copy'); }
    setTimeout(() => setWord('Copy'), 1800);
  };
  return (
    <div className="lb-code">
      <div><span>{name}</span><button onClick={copy} aria-label={'Copy: ' + name}><span aria-live="polite">{word}</span></button></div>
      <pre tabIndex={0}><code>{text.trimEnd().split('\n').map((line, i) => {
        // notes inside the code are a little quieter
        const at = line.search(/(^|\s)(#|\/\/)\s/);
        return <Fragment key={i}>{i ? '\n' : ''}{at < 0 ? line : <>{line.slice(0, at)}<i>{line.slice(at)}</i></>}</Fragment>;
      })}</code></pre>
    </div>
  );
}
const Step = ({ n, title, children }) => <div className="lb-step"><span className="lb-num" aria-hidden="true">{n}</span><div><h3>{title}</h3>{children}</div></div>;
const Fact = ({ name, children }) => <div><dt>{name}</dt><dd>{children}</dd></div>;

export default function DocsScreen({ section }) {
  const [os, setOs] = useState('windows'), [here, setHere] = useState('quickstart'), [kind, setKind] = useState('lang');
  useEffect(() => { if (!/win/i.test(navigator.userAgent)) setOs('mac'); }, []);
  useEffect(() => {
    const part = section && document.getElementById('docs-' + section);
    if (part) part.scrollIntoView(); else window.scrollTo(0, 0);
  }, [section]);
  // the list on the left follows what you are reading
  useEffect(() => {
    const look = () => {
      const end = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      const read = PARTS.filter(([id]) => document.getElementById('docs-' + id).getBoundingClientRect().top < 180);
      setHere(end ? PARTS[PARTS.length - 1][0] : read.length ? read[read.length - 1][0] : 'quickstart');
    };
    look();
    window.addEventListener('scroll', look, { passive: true });
    return () => window.removeEventListener('scroll', look);
  }, []);
  return (
    <div className="lb-docs">
      <Header page="docs" />
      <div className="lb-page">
        <nav className="lb-side" aria-label="On this page">
          {PARTS.map(([id, name]) => <a key={id} href={'#/docs/' + id} aria-current={here === id ? 'true' : undefined} onClick={() => { if (section === id) document.getElementById('docs-' + id).scrollIntoView(); }}>{name}</a>)}
        </nav>
        <main className="lb-text">
          <h1>Set up Loosebrick</h1>
          <p style={{ margin: '14px 0 22px', fontSize: 19 }}>Four steps to see your agent live. You need Python 3.10 or newer, and the Loosebrick folder on your computer.</p>
          <div className="lb-pick" role="group" aria-label="Your computer">
            {[['windows', 'Windows'], ['mac', 'Mac or Linux']].map(([id, name]) => <button key={id} aria-pressed={os === id} onClick={() => setOs(id)}>{name}</button>)}
          </div>

          <section id="docs-quickstart" style={{ paddingTop: 36 }}>
            <h2 style={{ marginBottom: 24 }}>Quickstart</h2>
            <Step n="1" title="Install it">
              <p>Open the terminal where you normally run your agent, so both use the same Python. Replace the path with your own Loosebrick folder.</p>
              <Code name="Terminal" text={C.INSTALL[os]} />
            </Step>
            <Step n="2" title="Start it">
              <Code name="Terminal" text={C.START} />
              <p className="lb-see">Your browser opens at <code>http://127.0.0.1:4100</code>. Keep this terminal open.</p>
            </Step>
            <Step n="3" title="Check that it works">
              <p>Before you touch your own agent, try this small one. It is only pretending, so it needs no API key. Save it as <code>try_loosebrick.py</code>.</p>
              <Code name="try_loosebrick.py" text={C.TRY} />
              <p>Open a second terminal in the same place and run it.</p>
              <Code name="Second terminal" text={C.TRY_RUN[os]} />
              <p className="lb-see">Open <a href="#/runs">Agent runs</a>. The run is at the top, marked Running, and its steps arrive one by one.</p>
            </Step>
            <Step n="4" title="Connect your agent">
              <p>Pick the one that matches how your agent is built.</p>
              <div className="lb-pick" role="group" aria-label="How your agent is built" style={{ marginBottom: 14 }}>
                {[['lang', 'LangChain or LangGraph'], ['gemini', 'Gemini'], ['plain', 'Other Python']].map(([id, name]) => <button key={id} aria-pressed={kind === id} onClick={() => setKind(id)}>{name}</button>)}
              </div>
              {kind === 'lang' ? <p>Add one line after you create your agent. Model calls, tools and searches are recorded for you.</p>
                : kind === 'gemini' ? <p>Watch the client, then put one line above each tool, and one above the function that answers a question.</p>
                  : <p>Put one line above each tool, and one above the function that answers a question. Your functions work as before.</p>}
              <Code name="Your agent" text={kind === 'lang' ? C.WATCH : kind === 'gemini' ? C.GEMINI : C.FUNCTIONS} />
              <p className="lb-see">Run your agent as usual. If Loosebrick is not running, your agent still works, it only prints one line.</p>
            </Step>
          </section>

          <section id="docs-watch">
            <h2>LangChain and LangGraph</h2>
            <p><code>loosebrick.watch()</code> gives your agent back with a listener on it. Use it the same way as before.</p>
            <Code name="Python" text={C.WATCH_LABELS} />
            <p>The name and labels are optional. Labels are the short names people see instead of the tool’s own name.</p>
            <dl className="lb-facts">
              <Fact name="When a person must decide">If your LangGraph agent calls <code>interrupt()</code>, the run says Needs a person. After the reply, the same run carries on.</Fact>
              <Fact name="What it can’t see">Your own Python code between the steps, and pauses made with <code>interrupt_before</code> or <code>interrupt_after</code>. Those runs show as finished.</Fact>
            </dl>
          </section>

          <section id="docs-functions">
            <h2>Your own functions</h2>
            <p>Each call of the function under <code>@loosebrick.agent</code> is one run. Each call of a function under <code>@loosebrick.tool</code> is one step in it. Both can take a few settings.</p>
            <Code name="Python" text={C.FUNCTIONS_MORE} />
            <dl className="lb-facts">
              <Fact name="A step that checks something">Use <code>@loosebrick.check</code> instead of <code>@loosebrick.tool</code>. If a check breaks, the run says so, even when the agent still answers.</Fact>
              <Fact name="When your agent catches its own error">Call <code>loosebrick.fail("reason")</code> inside it. Without that, the run shows as finished.</Fact>
              <Fact name="Which argument is the question">If there is one text argument, it is used. If there are more, name it with <code>question=</code>.</Fact>
              <Fact name="An agent that calls another agent">The second one becomes a step inside the first run. Open it to see its own steps.</Fact>
              <Fact name="Passwords and keys">Arguments with names like <code>api_key</code>, <code>token</code> or <code>password</code> are shown as hidden. Files and images are never sent, only their type and size. A secret with any other name is not hidden, so check a run before you share it.</Fact>
              <Fact name="What it can’t see yet">Gemini answers that stream, with <code>generate_content_stream</code>.</Fact>
            </dl>
          </section>

          <section id="docs-steps">
            <h2>Write steps by hand</h2>
            <p>Use this when you want to decide yourself what is recorded. Here nothing is hidden for you, so leave out passwords and keys.</p>
            <Code name="Your agent" text={C.CONNECT} />
            <p>A step has a kind and a name. The kind can be <code>model</code>, <code>tool</code>, <code>search</code>, <code>agent</code>, <code>check</code> or <code>person</code>. Time and errors are recorded for you.</p>
            <h3>A model call</h3>
            <Code name="Python" text={C.MODEL} />
            <h3>Tools used together</h3>
            <p>Give them the same turn number and they are drawn side by side.</p>
            <Code name="Python" text={C.TOGETHER} />
            <h3>An agent inside your agent</h3>
            <Code name="Python" text={C.INSIDE} />
            <h3>How a run ends</h3>
            <Code name="Python" text={C.ENDINGS} />
            <p>Want a friendlier name on screen? Add <code>label="Read the logs"</code> to any step.</p>
          </section>

          <section id="docs-graph">
            <h2>Send a context graph</h2>
            <p>This is optional. If your agent knows which facts its answer stands on, send them when the run ends. They show up in <a href="#/graph">Context graph</a>.</p>
            <Code name="Python" text={C.GRAPH} />
            <p>In <code>meanings</code>, <code>needs</code> says the first node can’t stand without the second. <code>breaks</code> says the first node shows that the second is wrong. Loosebrick uses this to work out what is affected when a fact changes.</p>
          </section>

          <section id="docs-languages">
            <h2>Not using Python?</h2>
            <p>Any language that can send JSON works. Send the whole run again, with the same <code>id</code>, each time something changes.</p>
            <Code name="JavaScript" text={C.FETCH} />
            <p>This works from Node. A web page on another address can’t send runs, so that other websites can’t write into your Loosebrick.</p>
          </section>

          <section id="docs-settings">
            <h2>Settings</h2>
            <p>To use another port, start Loosebrick with it, then tell your agent the new address in its own terminal.</p>
            <Code name="Terminal" text={C.PORT} />
            <Code name={os === 'windows' ? 'Agent’s terminal (PowerShell)' : 'Agent’s terminal'} text={C.URL_SET[os]} />
            <dl className="lb-facts">
              <Fact name="Don’t open the browser">Start with <code>loosebrick --no-browser</code>.</Fact>
              <Fact name="Keep runs in another file">Set <code>LOOSEBRICK_DB</code> to the full path of the file.</Fact>
            </dl>
          </section>

          <section id="docs-problems">
            <h2>Fix a problem</h2>
            <dl className="lb-facts">
              <Fact name="“loosebrick” is not recognized, or command not found">Start it with <code>{os === 'windows' ? 'python -m loosebrick' : 'python3 -m loosebrick'}</code> instead. It does the same thing.</Fact>
              <Fact name="No module named loosebrick">Your agent uses a different Python. Run step 1 again in the terminal where you start your agent.</Fact>
              <Fact name="Port 4100 is used by another program">Pick another port, as shown in <a href="#/docs/settings">Settings</a>.</Fact>
              <Fact name="My agent ran, but nothing shows up">Look for a line that starts with <code>loosebrick: could not send this run</code> in your agent’s terminal. It says why. Most often Loosebrick was not started first.</Fact>
              <Fact name="A run says the agent stopped before it finished">The program ended without <code>run.finish()</code>. Check that every way out of your agent calls <code>run.finish()</code> or <code>run.fail()</code>.</Fact>
              {os === 'mac' ? <Fact name="Externally managed environment">Your system protects its own Python. Make a separate one with <code>python3 -m venv .venv</code>, turn it on with <code>source .venv/bin/activate</code>, then repeat step 1.</Fact> : null}
            </dl>
          </section>

          <section id="docs-data">
            <h2>Your data</h2>
            <p>Runs are saved in one file on your computer: <code>.loosebrick/loosebrick.db</code> in your home folder. Loosebrick does not send them anywhere.</p>
            <p>There is no password. Only programs on your computer can open it, so don’t put it on a public server. A run holds whatever your agent sends, so leave out passwords and keys.</p>
          </section>
        </main>
      </div>
    </div>
  );
}
