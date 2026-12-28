import { Fragment } from 'react';
import Header from './Header.jsx';
import { cap, sentences } from './words.js';

// only the look. every value comes in through v
export default function GraphView({ v }) {
  return (
    <div style={{ minHeight: '100vh', boxSizing: 'border-box', padding: '0 48px 40px', background: 'linear-gradient(172deg, #0a4685 0%, #14589f 28%, #2a70b5 52%, #5c9bd3 68%, #b9cfe8 80%, #fdc79a 90%, #fd7a3b 100%)', color: '#fff', fontFamily: '\'Geist Variable\', system-ui, sans-serif', fontSize: '16px', lineHeight: '1.5' }}>
      <div style={{ margin: '0 -48px 6px' }}><Header page="graph" /></div>
      {v.blank ? (
        <>
          <div style={{ maxWidth: '620px', margin: '72px auto 0', padding: '36px 40px', borderRadius: '10px', background: '#fff', color: '#0b2f55' }}>
            <h2 style={{ margin: '0', fontSize: '26px', lineHeight: '1.3', fontWeight: '600' }}>No context graph yet</h2>
            <p style={{ margin: '10px 0 0', fontSize: '16px' }}>This page fills up when an agent sends a graph with its run. Agents without one work fine, they just show up in agent runs.</p>
          </div>
        </>
      ) : null}
      {v.any ? (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px 24px', padding: '6px 0 16px' }}>
            <div style={{ flex: '0 1 380px', minWidth: '240px', position: 'relative' }}>
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" style={{ position: 'absolute', left: '14px', top: '13px', fill: 'none', stroke: '#41586f', strokeWidth: '1.8', strokeLinecap: 'round', pointerEvents: 'none' }}>
                <circle cx="7.5" cy="7.5" r="5" />
                <path d="M 11.5 11.5 L 16 16" />
              </svg>
              <input type="text" value={v.find} onChange={v.type} aria-label="Find a node" placeholder="Find a node" style={{ width: '100%', height: '44px', boxSizing: 'border-box', padding: '0 14px 0 42px', border: '0', borderRadius: '6px', background: '#fff', color: '#0b2f55', font: 'inherit', fontSize: '15px' }} />
              {v.finding ? (
                <>
                  <div style={{ position: 'absolute', zIndex: '9000', top: '50px', left: '0', width: '460px', maxWidth: '86vw', maxHeight: '380px', overflowY: 'auto', boxSizing: 'border-box', padding: '8px', borderRadius: '8px', background: '#fff', boxShadow: '0 16px 40px rgba(4,24,52,.4)' }}>
                    {v.found.map((o, i) => (
                      <Fragment key={o.id ?? i}>
                        <button onClick={o.go} style={{ width: '100%', padding: '9px 12px', border: '0', borderRadius: '6px', background: o.bg, color: '#0b2f55', font: 'inherit', fontSize: '15px', lineHeight: '1.4', textAlign: 'left', cursor: 'pointer' }}>
                          <span style={{ display: 'block', fontWeight: '500', overflowWrap: 'anywhere' }}>{cap(o.name)}</span>
                          <span style={{ display: 'block', fontSize: '14px', color: '#41586f' }}>{cap(o.note)}</span>
                        </button>
                      </Fragment>
                    ))}
                    {v.nofound ? (
                      <>
                        <p style={{ margin: '0', padding: '9px 12px', color: '#0b2f55', fontSize: '15px' }}>No node matches</p>
                      </>
                    ) : null}
                  </div>
                </>
              ) : null}
            </div>
            <div style={{ flex: '1 1 380px', minWidth: '0', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '16px', position: 'relative' }}>
              <div style={{ minWidth: '0', textAlign: 'right', lineHeight: '1.4' }}>
                <span style={{ display: 'block', fontSize: '15px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{cap(v.asked)}</span>
                <span style={{ display: 'block', fontSize: '14px', color: '#d5e6f6' }}>{cap(v.from)}</span>
              </div>
              {v.several ? (
                <>
                  <button onClick={v.toggleList} aria-expanded={v.choosing} style={{ flex: 'none', minHeight: '44px', padding: '0 16px', borderRadius: '6px', font: 'inherit', fontSize: '15px', cursor: 'pointer', border: '1px solid #fff', background: 'transparent', color: '#fff' }}>{cap(v.chooseWord)}</button>
                </>
              ) : null}
              {v.choosing ? (
                <>
                  <div style={{ position: 'absolute', zIndex: '9000', top: '50px', right: '0', width: '460px', maxWidth: '86vw', maxHeight: '380px', overflowY: 'auto', boxSizing: 'border-box', padding: '8px', borderRadius: '8px', background: '#fff', boxShadow: '0 16px 40px rgba(4,24,52,.4)' }}>
                    {v.options.map((o, i) => (
                      <Fragment key={o.id ?? i}>
                        <button onClick={o.go} style={{ width: '100%', padding: '9px 12px', border: '0', borderRadius: '6px', background: o.bg, color: '#0b2f55', font: 'inherit', fontSize: '15px', lineHeight: '1.4', textAlign: 'left', cursor: 'pointer' }}>
                          <span style={{ display: 'block', fontWeight: '500', overflowWrap: 'anywhere' }}>{cap(o.name)}</span>
                          <span style={{ display: 'block', fontSize: '14px', color: '#41586f' }}>{cap(o.note)}</span>
                        </button>
                      </Fragment>
                    ))}
                  </div>
                </>
              ) : null}
            </div>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px 32px', padding: '0 0 10px' }}>
            <h1 style={{ flex: '999 1 560px', minWidth: '0', margin: '0', fontSize: '32px', lineHeight: '1.25', fontWeight: '400', letterSpacing: '-0.01em' }}>{cap(v.headline)}</h1>
            {v.changed ? (
              <>
                <button onClick={v.undo} style={{ minHeight: '44px', padding: '0 16px', borderRadius: '6px', font: 'inherit', fontSize: '15px', cursor: 'pointer', border: '1px solid #fff', background: 'transparent', color: '#fff' }}>Undo my what if</button>
              </>
            ) : null}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '24px', alignItems: 'stretch' }}>
            <div style={{ flex: '999 1 640px', minWidth: '0', position: 'relative' }}>
              <div ref={v.stage} className="lb-stage" style={{ position: 'relative', height: '540px', overflow: 'hidden' }}>
                <canvas aria-hidden="true" ref={v.ink} style={{ position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', pointerEvents: 'none' }} />
                {v.balls.map((n, i) => (
                  <Fragment key={n.id ?? i}>
                    <button data-n={n.id} aria-label={cap(n.aria)} aria-pressed={n.on} style={{ position: 'absolute', left: '0', top: '0', width: '0', height: '0', padding: '0', border: '0', background: 'none', color: '#fff', font: 'inherit', cursor: 'pointer', transform: n.at, opacity: n.seen, zIndex: n.z }}>
                      <span aria-hidden="true" style={{ position: 'absolute', left: `${n.half}px`, top: `${n.half}px`, width: `${n.size}px`, height: `${n.size}px`, boxSizing: 'border-box', borderRadius: n.round, background: n.skin, border: n.rim, boxShadow: n.glow }} />
                      {' '}
                      <span style={{ position: 'absolute', left: `${n.nameX}px`, top: `${n.drop}px`, width: '150px', textAlign: n.nameTo, fontSize: '13px', lineHeight: '1.25', fontWeight: '500', transition: 'opacity .18s', textShadow: '0 1px 4px #0a3a70, 0 0 2px #0a3a70' }}>{cap(n.name)}<br /><span style={{ fontWeight: '400', color: n.wordInk }}>{cap(n.word)}</span></span>
                    </button>
                  </Fragment>
                ))}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 20px', paddingTop: '10px' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  <button onClick={v.closer} aria-label="Move closer" style={{ minHeight: '44px', padding: '0 16px', borderRadius: '6px', font: 'inherit', fontSize: '15px', cursor: 'pointer', border: '1px solid #fff', background: '#14589f', color: '#fff', minWidth: '44px', padding: '0' }}>+</button>
                  {' '}
                  <button onClick={v.away} aria-label="Move away" style={{ minHeight: '44px', padding: '0 16px', borderRadius: '6px', font: 'inherit', fontSize: '15px', cursor: 'pointer', border: '1px solid #fff', background: '#14589f', color: '#fff', minWidth: '44px', padding: '0' }}>–</button>
                  {' '}
                  {v.focused ? (
                    <>
                      <button onClick={v.wide} style={{ minHeight: '44px', padding: '0 16px', borderRadius: '6px', font: 'inherit', fontSize: '15px', cursor: 'pointer', border: '0', background: '#fff', color: '#0b2f55', fontWeight: '500' }}>Show the whole graph</button>
                    </>
                  ) : null}
                  {' '}
                  <button onClick={v.reset} style={{ minHeight: '44px', padding: '0 16px', borderRadius: '6px', font: 'inherit', fontSize: '15px', cursor: 'pointer', border: '1px solid #fff', background: '#14589f', color: '#fff' }}>Reset view</button>
                  {' '}
                  {v.canAll ? (
                    <>
                      <button onClick={v.flipAll} style={{ minHeight: '44px', padding: '0 16px', borderRadius: '6px', font: 'inherit', fontSize: '15px', cursor: 'pointer', border: '1px solid #fff', background: '#14589f', color: '#fff' }}>{cap(v.allWord)}</button>
                    </>
                  ) : null}
                </div>
                <span style={{ fontSize: '14px' }}>{sentences(v.help)}</span>
              </div>
            </div>
            {v.card ? (
              <>
                <aside aria-label="The node you picked" style={{ flex: '1 1 340px', alignSelf: 'flex-start', boxSizing: 'border-box', minWidth: '0', padding: '22px 24px', borderRadius: '10px', background: '#fff', color: '#0b2f55', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <span style={{ fontSize: '14px', color: '#41586f' }}>{cap(v.pick.kind)}</span>
                    <h2 style={{ margin: '0', fontSize: '21px', lineHeight: '1.3', fontWeight: '600', overflowWrap: 'anywhere' }}>{cap(v.pick.name)}</h2>
                    {v.pick.tagged ? (
                      <>
                        <div>
                          <span style={{ display: 'inline-block', padding: '3px 10px', borderRadius: '5px', border: `1px solid ${v.pick.edge}`, background: v.pick.chip, color: v.pick.ink, fontSize: '14px', fontWeight: '500' }}>{cap(v.pick.word)}</span>
                        </div>
                      </>
                    ) : null}
                  </div>
                  <p style={{ margin: '0', fontSize: '15px' }}>{sentences(v.pick.why)}</p>
                  {v.pick.says ? (
                    <>
                      <p style={{ margin: '0', padding: '12px 14px', borderRadius: '8px', background: '#f1f6fb', fontSize: '15px', overflowWrap: 'anywhere' }}>{cap(v.pick.says)}</p>
                    </>
                  ) : null}
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 16px', paddingTop: '4px' }}>
                    {v.means ? (
                      <>
                        <button onClick={v.doubt} style={{ minHeight: '44px', padding: '0 16px', borderRadius: '6px', font: 'inherit', fontSize: '15px', cursor: 'pointer', border: '0', background: '#0b2f55', color: '#fff', fontWeight: '500' }}>{cap(v.doubtWord)}</button>
                      </>
                    ) : null}
                    {' '}
                    <button onClick={v.seeAll} style={{ minHeight: '44px', padding: '0', border: '0', background: 'transparent', color: '#0b2f55', font: 'inherit', fontSize: '15px', textDecoration: 'underline', textUnderlineOffset: '3px', cursor: 'pointer' }}>See all details</button>
                  </div>
                </aside>
              </>
            ) : null}
            {v.hint ? (
              <>
                <aside aria-label="Nothing picked yet" style={{ flex: '1 1 340px', alignSelf: 'flex-start', boxSizing: 'border-box', minWidth: '0', padding: '22px 24px', borderRadius: '10px', background: '#fff', color: '#0b2f55' }}>
                  <h2 style={{ margin: '0', fontSize: '21px', lineHeight: '1.3', fontWeight: '600' }}>Pick a node</h2>
                  <p style={{ margin: '8px 0 0', fontSize: '15px' }}>Click any node to see what it is and what it is linked to.</p>
                </aside>
              </>
            ) : null}
          </div>
          <section ref={v.lower} aria-label="Details" style={{ marginTop: '18px', padding: '20px 26px 26px', borderRadius: '10px', background: '#fff', color: '#0b2f55', display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 14px' }}>
              <h2 style={{ margin: '0', fontSize: '20px', fontWeight: '600', overflowWrap: 'anywhere' }}>{cap(v.about.title)}</h2>
              <span style={{ fontSize: '14px', color: '#41586f' }}>{sentences(v.about.note)}</span>
              <div role="group" aria-label="How to show it" style={{ marginLeft: 'auto', display: 'flex', padding: '3px', gap: '3px', borderRadius: '8px', background: '#dce9f5' }}>
                {v.views.map((v, i) => (
                  <Fragment key={v.id ?? i}>
                    <button onClick={v.go} aria-pressed={v.on} style={{ minHeight: '34px', padding: '0 14px', border: '0', borderRadius: '6px', background: v.bg, color: v.fg, font: 'inherit', fontSize: '14px', fontWeight: '500', cursor: 'pointer' }}>{cap(v.label)}</button>
                  </Fragment>
                ))}
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '24px 36px', alignItems: 'flex-start' }}>
              {v.columns.map((c, i) => (
                <Fragment key={c.id ?? i}>
                  <div style={{ flex: '1 1 300px', minWidth: '0', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <h3 style={{ margin: '0', paddingBottom: '8px', borderBottom: '1px solid #dbe5ef', fontSize: '16px', fontWeight: '600' }}>{cap(c.title)} <span style={{ fontWeight: '400', color: '#41586f' }}>{c.count}</span></h3>
                    {c.json ? (
                      <>
                        <div style={{ boxSizing: 'border-box', padding: '10px 8px', borderRadius: '8px', background: '#f1f6fb', fontFamily: "'Geist Mono Variable', ui-monospace, monospace", fontSize: '13px', lineHeight: '1.6' }}>
                          {c.lines.map((r, i) => (
                            <Fragment key={r.id ?? i}>
                              {r.fold ? (
                                <>
                                  <button onClick={r.flip} aria-expanded={r.open} style={{ width: '100%', boxSizing: 'border-box', display: 'flex', alignItems: 'baseline', padding: `1px 6px 1px ${r.pad}px`, border: '0', borderRadius: '4px', background: r.bg, color: '#0b2f55', font: 'inherit', textAlign: 'left', cursor: 'pointer' }}>
                                    <span aria-hidden="true" style={{ flex: '0 0 18px', fontWeight: '500', color: '#b0420d' }}>{r.mark}</span>
                                    <span style={{ flex: '0 0 auto', whiteSpace: 'pre', fontWeight: '500' }}>{r.key}</span>
                                    <span style={{ flex: '1 1 auto', minWidth: '0', color: r.color, whiteSpace: r.wrap, overflow: 'hidden', textOverflow: 'ellipsis', overflowWrap: 'anywhere' }}>{r.val}</span>
                                  </button>
                                </>
                              ) : null}
                              {r.leaf ? (
                                <>
                                  <div style={{ display: 'flex', alignItems: 'baseline', padding: `1px 6px 1px ${r.padLeaf}px` }}>
                                    <span style={{ flex: '0 0 auto', whiteSpace: 'pre', fontWeight: '500' }}>{r.key}</span>
                                    <span style={{ flex: '1 1 auto', minWidth: '0', color: r.color, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{r.val}</span>
                                  </div>
                                </>
                              ) : null}
                            </Fragment>
                          ))}
                        </div>
                      </>
                    ) : null}
                    {c.facts.map((x, i) => (
                      <Fragment key={x.id ?? i}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 14px', padding: '5px 0', fontSize: '15px' }}>
                          <span style={{ flex: '0 0 116px', color: '#41586f' }}>{cap(x.k)}</span>
                          <span style={{ flex: '1 1 150px', minWidth: '0', overflowWrap: 'anywhere' }}>{x.v}</span>
                        </div>
                      </Fragment>
                    ))}
                    {c.picks.map((x, i) => (
                      <Fragment key={x.id ?? i}>
                        <button onClick={x.go} aria-pressed={x.on} style={{ padding: '7px 10px', border: '0', borderRadius: '6px', font: 'inherit', fontSize: '15px', lineHeight: '1.4', textAlign: 'left', color: '#0b2f55', margin: '0 -10px', display: 'flex', gap: '10px', cursor: 'pointer', background: x.bg }}>
                          <span aria-hidden="true" style={{ flex: '0 0 14px', height: '14px', marginTop: '3px', borderRadius: x.round, background: x.skin, boxShadow: '0 0 0 1px rgba(11,47,85,.18)' }} />
                          {' '}
                          <span style={{ flex: '1 1 auto', minWidth: '0' }}>
                            <span style={{ fontWeight: '500', textDecoration: 'underline', textUnderlineOffset: '3px', overflowWrap: 'anywhere' }}>{cap(x.name)}</span>
                            <span style={{ display: 'block', fontSize: '14px', color: '#41586f' }}>{cap(x.note)}</span>
                          </span>
                          {' '}
                          <span style={{ fontSize: '15px', fontWeight: '500' }}>{x.n}</span>
                        </button>
                      </Fragment>
                    ))}
                    {c.quiet.map((x, i) => (
                      <Fragment key={x.id ?? i}>
                        <div style={{ padding: '7px 0 7px 24px', fontSize: '15px', lineHeight: '1.4', color: '#41586f' }}>
                          <span style={{ overflowWrap: 'anywhere' }}>{cap(x.name)}</span>
                          <span style={{ display: 'block', fontSize: '14px' }}>{cap(x.note)}</span>
                        </div>
                      </Fragment>
                    ))}
                    {c.links.map((x, i) => (
                      <Fragment key={x.id ?? i}>
                        <div style={{ padding: '8px 0', borderBottom: '1px solid #eaf1f8', fontSize: '15px', lineHeight: '1.75' }}>
                          <span style={{ fontWeight: x.boldA, overflowWrap: 'anywhere' }}>{cap(x.a)}</span>
                          {' '}
                          <span style={{ display: 'inline-block', margin: '0 4px', padding: '0 8px', borderRadius: '5px', background: x.chip, color: x.ink, fontSize: '13.5px', fontWeight: '500', whiteSpace: 'nowrap' }}>{cap(x.type)}</span>
                          {' '}
                          <span style={{ fontWeight: x.boldB, overflowWrap: 'anywhere' }}>{cap(x.b)}</span>
                          {' '}
                          {x.extra ? (
                            <>
                              <span style={{ display: 'block', fontSize: '14px', lineHeight: '1.4', color: '#41586f' }}>{cap(x.extra)}</span>
                            </>
                          ) : null}
                        </div>
                      </Fragment>
                    ))}
                    {c.foot ? (
                      <>
                        <p style={{ margin: '6px 0 0', fontSize: '14px', color: '#41586f' }}>{sentences(c.foot)}</p>
                      </>
                    ) : null}
                  </div>
                </Fragment>
              ))}
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
