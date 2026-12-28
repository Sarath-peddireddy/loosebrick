import React from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/geist';
import '@fontsource-variable/geist-mono';
import './style.css';
import DocsScreen from './DocsScreen.jsx';
import HomeScreen from './HomeScreen.jsx';
import RunsScreen, { setRuns } from './RunsScreen.jsx';
import GraphScreen, { setGraphs } from './GraphScreen.jsx';

const EVERY = 1000; // asks the server for changes once a second

class App extends React.Component {
  state = { tick: 0, ready: false, lost: false, graphs: 0, route: window.location.hash };
  runs = new Map();
  seq = 0;

  componentDidMount() {
    this.onRoute = () => this.setState({ route: window.location.hash });
    window.addEventListener('hashchange', this.onRoute);
    this.ask();
  }

  componentWillUnmount() { window.removeEventListener('hashchange', this.onRoute); clearTimeout(this.timer); }

  // only runs that changed since the last answer come back
  async ask() {
    try {
      const answer = await fetch('/api/runs?since=' + this.seq);
      if (!answer.ok) throw new Error('server said ' + answer.status);
      const { seq, runs } = await answer.json();
      // the server's data was cleared, so start again
      if (seq < this.seq) { this.seq = 0; this.runs.clear(); setRuns([]); setGraphs([]); this.setState((s) => ({ tick: s.tick + 1, graphs: 0 })); } else {
        this.seq = seq;
        runs.forEach((run) => this.runs.set(run.id, run));
        if (runs.length || !this.state.ready) {
          const all = [...this.runs.values()];
          setRuns(all);
          const graphs = setGraphs(all);
          this.setState((s) => ({ tick: s.tick + 1, ready: true, graphs }));
        }
      }
      if (this.state.lost) this.setState({ lost: false });
    } catch (e) {
      this.setState({ lost: true });
    }
    this.timer = setTimeout(() => this.ask(), EVERY);
  }

  screen() {
    const { route, tick, ready, graphs } = this.state, [, page, id] = route.split('/');
    if (page === 'home' || (!page && ready && !this.runs.size)) return <HomeScreen />;
    if (page === 'docs') return <DocsScreen section={id} />;
    if (!ready) return null;
    // no page asked for: people with runs go straight to them
    if (page === 'graph') return <GraphScreen key={(id || '') + (graphs > 0)} start={id && decodeURIComponent(id)} tick={tick} />;
    return <RunsScreen tick={tick} />;
  }

  render() {
    return (
      <>
        {this.screen()}
        {this.state.lost ? (
          <p role="status" style={{ position: 'fixed', left: '50%', bottom: 20, transform: 'translateX(-50%)', zIndex: 9999, margin: 0, padding: '10px 18px', borderRadius: 8, background: '#fdeceb', color: '#a3211a', font: "500 15px 'Geist Variable', system-ui, sans-serif" }}>Can’t reach the Loosebrick server. Trying again…</p>
        ) : null}
      </>
    );
  }
}

createRoot(document.getElementById('root')).render(<App />);
