import { useEffect, useState } from 'react';

// the headline. one key word rolls to the next, like a counter. nothing else moves, and two words never overlap.
// only things loosebrick really shows belong in this list, and each must fit "see every … your ai agent makes"
const WORDS = ['tool call', 'decision', 'model call', 'handoff'], STAY = 3000, ROLL = 600, LINE = 1.12;

export default function HomeTitle({ moving }) {
  const [now, setNow] = useState(0), last = now === WORDS.length;
  useEffect(() => {
    if (!moving) return undefined;
    // after the last word comes a copy of the first. then it goes back to the start without being seen
    const timer = last ? setTimeout(() => setNow(0), ROLL + 60) : setTimeout(() => setNow(now + 1), STAY);
    return () => clearTimeout(timer);
  }, [moving, now, last]);
  return (
    <h1 className="lb-title" style={{ lineHeight: LINE }}>
      <span className="lb-hidden">See every move your AI agent makes</span>
      <span aria-hidden="true">
        See every{' '}
        <span style={{ display: 'inline-block', height: LINE + 'em', overflow: 'hidden', verticalAlign: 'bottom' }}>
          <span style={{ display: 'block', transform: 'translateY(' + -now * LINE + 'em)', transition: now ? 'transform ' + ROLL + 'ms cubic-bezier(.7,0,.2,1)' : 'none' }}>
            {[...WORDS, WORDS[0]].map((word, i) => <span key={i} style={{ display: 'block', height: LINE + 'em', whiteSpace: 'nowrap' }}>{word}</span>)}
          </span>
        </span>
        <br />your AI agent makes
      </span>
    </h1>
  );
}
