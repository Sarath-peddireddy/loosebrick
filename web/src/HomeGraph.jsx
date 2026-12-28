import { useEffect, useRef } from 'react';
import { Pause } from './HomeRun.jsx';

// names sit above these, because arrows come in from below
const ABOVE = ['full', 'fine'];

// the moving graph on the home page. it sways slowly, and dots travel along each arrow to show which way it points
const KIND = {
  normal: { name: 'Normal node', note: 'a fact or a record', skin: ['#ffffff', '#b9d8f3', '#6fa3d3'], line: '185,216,243' },
  decision: { name: 'Decision node', note: 'where the agent chose', skin: ['#ffe3cf', '#ff9a5c', '#e0561a'], line: '255,154,92' },
  end: { name: 'End node', note: 'where it stopped', skin: ['#e2fbf3', '#6fd6b8', '#2b9a7c'], line: '111,214,184' }
};
const NODES = {
  spike: ['normal', 'Traffic spike', -430, -120, 60], logs: ['normal', 'Error logs', -430, 30, -110], metrics: ['normal', 'Database metrics', -400, 140, 60],
  network: ['normal', 'Network check', -170, -165, -90], limit: ['normal', 'Connection limit', -170, 140, -80],
  full: ['decision', 'Database is full', -110, 5, 40], fine: ['decision', 'Network is fine', 95, -150, 80],
  past: ['normal', 'Past incident', 60, 145, 70], fix: ['decision', 'Add more capacity', 205, 5, -40],
  done: ['end', 'Capacity added', 430, -95, 60], told: ['end', 'Team informed', 430, 75, -60]
};
const LINKS = [['spike', 'full', 'Caused'], ['logs', 'full', 'Supports'], ['metrics', 'limit', 'Reached'], ['limit', 'full', 'Proves'], ['network', 'fine', 'Proves'], ['full', 'fix', 'Led to'], ['fine', 'fix', 'Rules out'], ['past', 'full', 'Matches'], ['fix', 'done', 'Ended in'], ['fix', 'told', 'Ended in']];
const FONT = '"Geist Variable", system-ui, sans-serif';

function shape(g, kind, x, y, r) {
  g.beginPath();
  if (kind === 'decision') { const d = r * 1.28; g.moveTo(x, y - d); g.lineTo(x + d, y); g.lineTo(x, y + d); g.lineTo(x - d, y); g.closePath(); } else if (kind === 'end') g.roundRect(x - r, y - r, r * 2, r * 2, r * 0.32); else g.arc(x, y, r, 0, Math.PI * 2);
}

function draw(cv, turn, time) {
  const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1), g = cv.getContext('2d');
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
  g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  const c = Math.cos(turn), s = Math.sin(turn), fit = Math.min(1, w / 1060), at = {};
  Object.entries(NODES).forEach(([id, [kind, name, x, y, z]]) => {
    const X = x * c + z * s, Z = -x * s + z * c, f = 1200 / (1200 - Z) * fit;
    at[id] = { kind, name, up: ABOVE.includes(id), x: w / 2 + X * f, y: h / 2 - 12 + (y + Z * 0.08) * f, f, z: Z, r: 19 * f };
  });
  const reach = (k) => k.r * (k.kind === 'decision' ? 1.2 : 1.1);
  const tags = LINKS.map(([a, b, word], i) => {
    const A = at[a], B = at[b], dx = B.x - A.x, dy = B.y - A.y, len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, near = (A.f + B.f) / 2;
    const x1 = A.x + ux * (reach(A) + 3), y1 = A.y + uy * (reach(A) + 3), tip = reach(B) + 5, x2 = B.x - ux * tip, y2 = B.y - uy * tip, rgb = KIND[B.kind].line, head = 13 * near;
    g.strokeStyle = 'rgba(' + rgb + ',.6)'; g.lineWidth = 2 * near;
    g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2 - ux * head * 0.8, y2 - uy * head * 0.8); g.stroke();
    g.fillStyle = 'rgb(' + rgb + ')';
    g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 - ux * head - uy * head * 0.5, y2 - uy * head + ux * head * 0.5); g.lineTo(x2 - ux * head + uy * head * 0.5, y2 - uy * head - ux * head * 0.5); g.fill();
    // the dots always travel the way the arrow points
    const road = Math.hypot(x2 - x1, y2 - y1) - head;
    for (let n = 0; n < 2; n++) for (let t = 0; t < 4; t++) {
      const k = (time / 2600 + i * 0.37 + n / 2) % 1 * road - t * 5;
      if (k < 0) continue;
      g.fillStyle = 'rgba(255,255,255,' + (1 - t * 0.27) + ')'; g.beginPath(); g.arc(x1 + ux * k, y1 + uy * k, (3.4 - t * 0.6) * near, 0, Math.PI * 2); g.fill();
    }
    return [(x1 + x2) / 2, (y1 + y2) / 2, word];
  });
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '500 12px ' + FONT;
  tags.forEach(([x, y, word]) => { const wide = g.measureText(word).width + 12; g.fillStyle = '#0b2f55'; g.beginPath(); g.roundRect(x - wide / 2, y - 9, wide, 18, 5); g.fill(); g.fillStyle = '#d5e6f6'; g.fillText(word, x, y + 0.5); });
  Object.values(at).sort((a, b) => a.z - b.z).forEach((n) => {
    const [hi, mid, low] = KIND[n.kind].skin, skin = g.createRadialGradient(n.x - n.r * 0.35, n.y - n.r * 0.4, 0, n.x, n.y, n.r * 1.35);
    skin.addColorStop(0, hi); skin.addColorStop(0.5, mid); skin.addColorStop(1, low);
    g.shadowColor = 'rgba(' + KIND[n.kind].line + ',.45)'; g.shadowBlur = n.kind === 'normal' ? 0 : 18; g.fillStyle = skin; shape(g, n.kind, n.x, n.y, n.r); g.fill(); g.shadowBlur = 0;
    g.font = (n.kind === 'normal' ? '500 ' : '600 ') + Math.max(13, 14.5 * n.f).toFixed(1) + 'px ' + FONT;
    const line = n.y + (n.r * 1.3 + 13) * (n.up ? -1 : 1);
    g.lineWidth = 5; g.lineJoin = 'round'; g.strokeStyle = '#0b2f55'; g.strokeText(n.name, n.x, line); g.fillStyle = '#ffffff'; g.fillText(n.name, n.x, line);
  });
}

export default function HomeGraph({ moving, toggle }) {
  const ink = useRef(null), clock = useRef({ time: 0, hand: 0 });
  useEffect(() => {
    const cv = ink.current, k = clock.current, paint = () => draw(cv, 0.42 * Math.sin(k.time / 4200) + k.hand, k.time);
    let frame = 0, last = 0, seen = true;
    const loop = (t) => { k.time += last ? Math.min(50, t - last) : 0; last = t; paint(); frame = requestAnimationFrame(loop); };
    const start = () => { cancelAnimationFrame(frame); last = 0; if (moving && seen) frame = requestAnimationFrame(loop); else paint(); };
    // it rests while it is off the screen
    const eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting; start(); });
    eye.observe(cv);
    const size = new ResizeObserver(paint); size.observe(cv);
    document.fonts.ready.then(paint);
    let from = null;
    const down = (e) => { from = e.clientX; cv.setPointerCapture(e.pointerId); }, up = () => { from = null; };
    const drag = (e) => { if (from === null) return; k.hand = Math.max(-0.7, Math.min(0.7, k.hand + (e.clientX - from) * 0.005)); from = e.clientX; if (!moving) paint(); };
    cv.addEventListener('pointerdown', down); cv.addEventListener('pointermove', drag); cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    return () => { cancelAnimationFrame(frame); eye.disconnect(); size.disconnect(); cv.removeEventListener('pointerdown', down); cv.removeEventListener('pointermove', drag); cv.removeEventListener('pointerup', up); cv.removeEventListener('pointercancel', up); };
  }, [moving]);
  return (
    <>
      <div style={{ overflowX: 'auto', marginTop: 12 }}>
        <canvas ref={ink} role="img" aria-label="An example context graph: facts point to decisions, and the last decision points to two ends" style={{ display: 'block', width: '100%', minWidth: 760, height: 480, cursor: 'grab', touchAction: 'pan-x pan-y' }} />
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px 32px', marginTop: 8 }}>
        {Object.entries(KIND).map(([id, k]) => (
          <span key={id} style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontSize: 15 }}>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill={k.skin[1]}>{id === 'normal' ? <circle cx="10" cy="10" r="8" /> : id === 'end' ? <rect x="2" y="2" width="16" height="16" rx="3" /> : <path d="M 10 0 L 20 10 L 10 20 L 0 10 Z" />}</svg>
            <span><span style={{ fontWeight: 500 }}>{k.name}</span><span style={{ color: '#b9d8f3' }}>, {k.note}</span></span>
          </span>
        ))}
        <span style={{ marginLeft: 'auto' }}><Pause moving={moving} toggle={toggle} dark /></span>
      </div>
    </>
  );
}
