import { useEffect, useState } from 'react';
import Header from './Header.jsx';
import HomeTitle from './HomeTitle.jsx';
import HomeRun from './HomeRun.jsx';
import HomeGraph from './HomeGraph.jsx';

export default function HomeScreen() {
  // people who asked their computer for less motion start with everything still
  const [moving, setMoving] = useState(true), toggle = () => setMoving(!moving);
  useEffect(() => { if (matchMedia('(prefers-reduced-motion: reduce)').matches) setMoving(false); }, []);
  return (
    <div className="lb-home">
      <div className="lb-hero">
        <Header page="home"><a href="#/docs" className="lb-start">Get started</a></Header>
        <div className="lb-wide lb-top">
          <HomeTitle moving={moving} />
          <p>Loosebrick turns every agent run into a live picture. See what your agent is doing now, what it did, and why it gave that answer.</p>
        </div>
        <section aria-label="An example run" className="lb-wide"><HomeRun moving={moving} toggle={toggle} /></section>
      </div>
      <main>
        <section className="lb-wide lb-pair">
          <div>
            <h2>Open any step to see what happened</h2>
            <p>Each step shows up while the agent is still running. Click one to see what was passed and what came back. If a step breaks, you see exactly where.</p>
          </div>
          <div className="lb-look" role="img" aria-label="An opened step: the tool search logs was given the words timeout and checkout, and it came back with two log lines">
            <div><b>Search the logs</b><span>Took 0.8 sec</span></div>
            <div><span>Arguments passed</span><p>Words: timeout checkout</p><p>Minutes: 30</p></div>
            <div><span>What came back</span><p>21:03, connection pool is full</p><p>21:04, too many retries</p></div>
          </div>
        </section>
        <section className="lb-deep">
          <div className="lb-wide">
            <div className="lb-top" style={{ padding: 0 }}>
              <h2>See what each decision stands on</h2>
              <p>If your agent uses a context graph, Loosebrick shows which facts led to which decision, and where it ended. When a fact changes, you can trace what it affects.</p>
            </div>
            <HomeGraph moving={moving} toggle={toggle} />
          </div>
        </section>
        <section className="lb-wide lb-pair">
          <h2>Made for PMs and people building their first agents</h2>
          <div>
            <p>You don’t need to know how to read a trace. Every step is in plain words, and the full JSON is one click away when you want it.</p>
            <p>We never use AI to describe what your agent did. What you see is what it sent.</p>
          </div>
        </section>
      </main>
      <footer className="lb-foot">
        <div className="lb-wide">
          <h2>Look at a run</h2>
          <div>
            <a href="#/runs" className="lb-go">Open agent runs</a>
            <a href="#/graph" className="lb-go lb-go-line">Open context graph</a>
          </div>
        </div>
        <svg aria-hidden="true" viewBox="0 0 1000 196" width="100%" style={{ display: 'block' }}>
          <defs><linearGradient id="lb-fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fff" stopOpacity=".8" /><stop offset="1" stopColor="#fff" stopOpacity=".06" /></linearGradient></defs>
          <text x="500" y="190" textAnchor="middle" textLength="956" lengthAdjust="spacingAndGlyphs" fill="url(#lb-fade)" style={{ fontSize: 212, fontWeight: 500 }}>Loosebrick</text>
        </svg>
      </footer>
    </div>
  );
}
