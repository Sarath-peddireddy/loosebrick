import { useEffect, useState } from 'react';

// the example run on the home page. it plays like a real one. steps that have not happened yet are empty glass
const CARDS = [
  { at: 0, x: 0, y: 72, w: 216, h: 116, title: 'Question', text: 'Why is the site slow today?', done: 'Sent' },
  { at: 2, x: 446, y: 0, w: 252, h: 116, title: 'Search the logs', text: 'Words: timeout', done: '14 results' },
  { at: 3, x: 446, y: 144, w: 252, h: 116, title: 'Read the metrics', text: 'Service: database', done: 'Running slow', warn: true },
  { at: 5, x: 928, y: 55, w: 232, h: 150, title: 'Database is full', text: 'It relied on 2 records', done: 'Finished', big: true }
];
const MODELS = [{ at: 1, x: 281, took: '1.2 sec' }, { at: 4, x: 763, took: '2.4 sec' }];
const WIRES = [[1, 'M 216 130 H 281'], [2, 'M 381 130 C 414 130 414 58 446 58'], [3, 'M 381 130 C 414 130 414 202 446 202'], [4, 'M 698 58 C 731 58 731 130 763 130'], [4, 'M 698 202 C 731 202 731 130 763 130'], [5, 'M 863 130 H 928']];
const NOW = ['The agent got a question', 'The model is deciding what to do', 'Searching the logs', 'Reading the metrics', 'The model is reading the results', 'The agent gave its answer'];
const STAY = [1100, 1700, 1600, 1600, 1900, 6000], END = 5;

export const Pause = ({ moving, toggle, dark }) => (
  <button onClick={toggle} aria-label={(moving ? 'Pause' : 'Play') + ' the moving parts of this page'} className={dark ? 'lb-pause lb-pause-dark' : 'lb-pause'}>{moving ? 'Pause' : 'Play'}</button>
);

export default function HomeRun({ moving, toggle }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!moving) return undefined;
    const timer = setTimeout(() => setNow(now === END ? 0 : now + 1), STAY[now]);
    return () => clearTimeout(timer);
  }, [moving, now]);
  // paused means the whole run is there to read
  const step = moving ? now : END, live = step < END, state = (at) => step < at ? 'wait' : step === at && live && at ? 'run' : 'done';
  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, marginBottom: 22 }}>
        <span className="lb-now"><span aria-hidden="true" className={live ? 'lb-dot' : ''} style={{ background: live ? '#f4622a' : '#1f9d74' }} /><b>{live ? 'Running' : 'Finished'}</b>{NOW[step]}</span>
        <Pause moving={moving} toggle={toggle} />
      </div>
      <div style={{ overflowX: 'auto', padding: '6px 0 34px' }}>
        <div role="img" aria-label="An example run: a question, the model, two tools, the model again, and the answer" style={{ position: 'relative', width: 1160, height: 260 }}>
          <svg aria-hidden="true" width="1160" height="260" viewBox="0 0 1160 260" style={{ position: 'absolute', left: 0, top: 0, fill: 'none', strokeLinecap: 'round' }}>
            {WIRES.map(([at, d]) => { const s = state(at); return <path key={d} d={d} className={s === 'run' ? 'lb-run' : ''} stroke={s === 'run' ? '#ff6a2f' : '#fff'} strokeWidth={s === 'run' ? 2.5 : 1.5} strokeDasharray={s === 'run' ? '7 5' : 'none'} opacity={s === 'wait' ? 0.4 : 1} />; })}
          </svg>
          {CARDS.map((c) => {
            const s = state(c.at);
            return (
              <div key={c.title} className={'lb-card lb-' + s} style={{ left: c.x, top: c.y, width: c.w, height: c.h }}>
                <span style={{ fontSize: c.big ? 23 : 17, fontWeight: 500, letterSpacing: '-0.01em', lineHeight: 1.25 }}>{c.title}</span>
                <span style={{ color: '#41586f' }}>{c.text}</span>
                <span style={{ fontWeight: 500, color: s === 'run' || c.warn ? '#a83f0c' : '#0b2f55' }}>{s === 'run' ? 'Running now' : c.done}</span>
              </div>
            );
          })}
          {MODELS.map((m) => {
            const s = state(m.at);
            return (
              <div key={m.x} className={'lb-card lb-ball lb-' + s} style={{ left: m.x, top: 80, width: 100, height: 100 }}>
                <span style={{ fontSize: 16, fontWeight: 500 }}>Model</span>
                <span style={{ color: '#41586f' }}>{s === 'run' ? 'Thinking' : m.took}</span>
                {s === 'run' ? <i aria-hidden="true" className="lb-ring" /> : null}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
