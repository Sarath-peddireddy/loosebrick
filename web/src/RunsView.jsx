import { Fragment } from 'react';
import Header from './Header.jsx';
import { cap, sentences } from './words.js';

// only the look. every value comes in through v
export default function RunsView({ v }) {
  return (
    <div style={{ height: '100vh', minHeight: '560px', boxSizing: 'border-box', background: 'linear-gradient(172deg, #0a4685 0%, #14589f 28%, #2a70b5 54%, #5c9bd3 72%, #b9cfe8 84%, #fdc79a 93%, #fd7a3b 100%)', color: '#fff', fontFamily: '\'Geist Variable\', system-ui, sans-serif', fontSize: '16px', lineHeight: '1.5', display: 'flex', flexDirection: 'column' }}>
      <Header page="runs"><h1 style={{ margin: 0, fontSize: '17px', fontWeight: '500' }}>{cap(v.headline)}</h1></Header>
      {v.any ? (
        <>
          <div style={{ flex: 'none', padding: '6px 48px 16px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px 24px' }}>
              <div style={{ flex: '0 1 380px', minWidth: '240px', position: 'relative' }}>
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" style={{ position: 'absolute', left: '14px', top: '13px', fill: 'none', stroke: '#41586f', strokeWidth: '1.8', strokeLinecap: 'round', pointerEvents: 'none' }}>
                  <circle cx="7.5" cy="7.5" r="5" />
                  <path d="M 11.5 11.5 L 16 16" />
                </svg>
                <input type="text" value={v.find} onChange={v.type} aria-label="Search runs" placeholder="Search question, answer or agent" style={{ width: '100%', height: '44px', boxSizing: 'border-box', padding: '0 64px 0 42px', border: '0', borderRadius: '6px', background: '#fff', color: '#0b2f55', font: 'inherit', fontSize: '15px' }} />
                {v.finding ? (
                  <>
                    <button onClick={v.clear} style={{ position: 'absolute', right: '6px', top: '6px', height: '32px', padding: '0 8px', border: '0', background: 'transparent', color: '#0b2f55', font: 'inherit', fontSize: '14px', textDecoration: 'underline', textUnderlineOffset: '3px', cursor: 'pointer' }}>Clear</button>
                  </>
                ) : null}
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginLeft: 'auto' }}>
                {v.filters.map((p, i) => (
                  <Fragment key={p.id ?? i}>
                    <button onClick={p.go} aria-pressed={p.on} style={{ minHeight: '44px', padding: '0 16px', borderRadius: '6px', border: '1px solid #ffffff', font: 'inherit', fontSize: '15px', cursor: 'pointer', background: p.bg, color: p.fg }}>{cap(p.label)}</button>
                  </Fragment>
                ))}
              </div>
            </div>
          </div>
        </>
      ) : null}
      <div ref={v.scroller} className="lb-scroll" style={{ flex: '1 1 0', minHeight: '0', overflowY: 'scroll', padding: '0 36px 40px 48px' }}>
        {v.blank ? (
          <>
            <div style={{ maxWidth: '620px', margin: '72px auto 0', padding: '36px 40px', borderRadius: '10px', background: '#fff', color: '#0b2f55' }}>
              <h2 style={{ margin: '0', fontSize: '26px', lineHeight: '1.3', fontWeight: '600' }}>No runs yet</h2>
              <p style={{ margin: '10px 0 0', fontSize: '16px' }}>Connect your agent and run it once. Each run shows up here by itself, while it is still working.</p>
            <a href="#/docs" style={{ display: 'inline-flex', alignItems: 'center', minHeight: '44px', marginTop: '18px', padding: '0 18px', borderRadius: '8px', background: '#0b2f55', color: '#ffffff', fontWeight: '500', textDecoration: 'none' }}>See how to connect it</a>
            </div>
          </>
        ) : null}
        {v.hasAbove ? (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table className="lb-t" aria-label="Agent runs" style={{ width: '100%', minWidth: '1000px', tableLayout: 'fixed', borderRadius: '10px', background: '#fff', color: '#0b2f55' }}>
                <thead>
                  <tr>
                    <th scope="col" style={{ width: '13%', padding: '12px 12px 12px 20px', textAlign: 'left', fontSize: '14px', fontWeight: '600', color: '#ffffff', background: '#0b2f55', borderBottom: '0', whiteSpace: 'nowrap' }}>Status</th>
                    <th scope="col" style={{ width: '27%', padding: '12px', textAlign: 'left', fontSize: '14px', fontWeight: '600', color: '#ffffff', background: '#0b2f55', borderBottom: '0', whiteSpace: 'nowrap' }}>What it was asked</th>
                    <th scope="col" style={{ width: '21%', padding: '12px', textAlign: 'left', fontSize: '14px', fontWeight: '600', color: '#ffffff', background: '#0b2f55', borderBottom: '0', whiteSpace: 'nowrap' }}>Answer</th>
                    <th scope="col" style={{ width: '10%', padding: '12px', textAlign: 'left', fontSize: '14px', fontWeight: '600', color: '#ffffff', background: '#0b2f55', borderBottom: '0', whiteSpace: 'nowrap' }}>Agent</th>
                    <th scope="col" style={{ width: '6%', padding: '12px', textAlign: 'right', fontSize: '14px', fontWeight: '600', color: '#ffffff', background: '#0b2f55', borderBottom: '0', whiteSpace: 'nowrap' }}>Tools</th>
                    <th scope="col" style={{ width: '8%', padding: '12px', textAlign: 'right', fontSize: '14px', fontWeight: '600', color: '#ffffff', background: '#0b2f55', borderBottom: '0', whiteSpace: 'nowrap' }}>Time</th>
                    <th scope="col" style={{ width: '8%', padding: '12px', textAlign: 'right', fontSize: '14px', fontWeight: '600', color: '#ffffff', background: '#0b2f55', borderBottom: '0', whiteSpace: 'nowrap' }}>Started</th>
                    <th scope="col" style={{ width: '7%', padding: '12px 20px 12px 12px', textAlign: 'right', fontSize: '14px', fontWeight: '600', color: '#ffffff', background: '#0b2f55', borderBottom: '0', whiteSpace: 'nowrap' }}>
                      <br />
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {v.above.map((r, i) => (
                    <Fragment key={r.id ?? i}>
                      <tr data-run={r.id} onClick={r.go} style={{ cursor: 'pointer' }}>
                        <td style={{ width: '13%', padding: '14px 12px', verticalAlign: 'top', borderBottom: '1px solid #dbe5ef', background: r.bg, paddingLeft: '20px' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', padding: '3px 10px', borderRadius: '5px', border: `1px solid ${r.edge}`, background: r.chip, color: r.ink, fontSize: '14px', fontWeight: '500', whiteSpace: 'nowrap' }}>{r.running ? (
      <>
        <span className="lb-dot" aria-hidden="true" style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#ff8a4c' }} />
      </>
    ) : null}{cap(r.status)}</span>
                        </td>
                        <td style={{ width: '27%', padding: '14px 12px', verticalAlign: 'top', borderBottom: '1px solid #dbe5ef', background: r.bg }}>
                          <span className="lb-two" style={{ fontSize: '15px', lineHeight: '1.45' }}>{cap(r.asked)}</span>
                        </td>
                        <td style={{ width: '21%', padding: '14px 12px', verticalAlign: 'top', borderBottom: '1px solid #dbe5ef', background: r.bg }}>
                          <span className="lb-two" style={{ fontSize: '15px', lineHeight: '1.45', fontWeight: '600' }}>{cap(r.answer)}</span>
                        </td>
                        <td style={{ width: '10%', padding: '14px 12px', verticalAlign: 'top', borderBottom: '1px solid #dbe5ef', background: r.bg }}>
                          <span style={{ fontSize: '14px', color: '#41586f' }}>{cap(r.agent)}</span>
                        </td>
                        <td style={{ width: '6%', padding: '14px 12px', verticalAlign: 'top', borderBottom: '1px solid #dbe5ef', background: r.bg, textAlign: 'right' }}>
                          <span style={{ fontSize: '14px', color: '#41586f' }}>{r.tools}</span>
                        </td>
                        <td style={{ width: '8%', padding: '14px 12px', verticalAlign: 'top', borderBottom: '1px solid #dbe5ef', background: r.bg, textAlign: 'right' }}>
                          <span style={{ fontSize: '14px', color: '#41586f' }}>{cap(r.took)}</span>
                        </td>
                        <td style={{ width: '8%', padding: '14px 12px', verticalAlign: 'top', borderBottom: '1px solid #dbe5ef', background: r.bg, textAlign: 'right' }}>
                          <span style={{ fontSize: '14px', color: '#41586f' }}>{cap(r.when)}</span>
                        </td>
                        <td style={{ width: '7%', padding: '14px 12px', verticalAlign: 'top', borderBottom: '1px solid #dbe5ef', background: r.bg, textAlign: 'right', paddingRight: '20px' }}>
                          <button onClick={r.press} aria-expanded={r.open} aria-label={cap(r.aria)} style={{ minHeight: '32px', margin: '-5px 0', padding: '0', border: '0', background: 'transparent', color: '#0b2f55', font: 'inherit', fontSize: '14px', fontWeight: '500', textDecoration: 'underline', textUnderlineOffset: '3px', whiteSpace: 'nowrap', cursor: 'pointer' }}>{cap(r.word)}</button>
                        </td>
                      </tr>
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
        {v.nothing ? (
          <>
            <p style={{ margin: '20px 0 28px', fontSize: '18px' }}>No runs match. Try another word or clear the search.</p>
          </>
        ) : null}
        {v.isOpen ? (
          <>
            <section aria-label="What the agent did" style={{ padding: '16px 0 24px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: '12px 32px' }}>
                <div style={{ flex: '999 1 380px', minWidth: '0' }}>
                  <span style={{ fontSize: '15px', fontWeight: '500' }}>{cap(v.status)}</span>
                  <h2 style={{ margin: '0', fontSize: '26px', lineHeight: '1.25', fontWeight: '400' }}>{cap(v.saying)}</h2>
                </div>
                <div style={{ flex: '0 0 auto', display: 'flex', gap: '8px' }}>
                  {v.graphLink ? (
                    <>
                      <a href={v.graphLink} style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none', minHeight: '44px', padding: '0 14px', borderRadius: '6px', border: '1px solid #fff', background: 'transparent', color: '#fff', fontSize: '15px' }}>See context graph</a>
                    </>
                  ) : null}
                  {' '}
                  <button onClick={v.before} style={{ minHeight: '44px', padding: '0 14px', borderRadius: '6px', border: '1px solid #fff', background: 'transparent', color: '#fff', font: 'inherit', fontSize: '15px', cursor: 'pointer', opacity: v.beforeOn }}>Run above</button>
                  {' '}
                  <button onClick={v.after} style={{ minHeight: '44px', padding: '0 14px', borderRadius: '6px', border: '1px solid #fff', background: 'transparent', color: '#fff', font: 'inherit', fontSize: '15px', cursor: 'pointer', opacity: v.afterOn }}>Run below</button>
                </div>
              </div>
              {v.within ? (
                <>
                  <nav aria-label="Which agent you are looking at" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 10px', fontSize: '15px' }}>
                    {v.trail.map((b, i) => (
                      <Fragment key={b.id ?? i}>
                        <button onClick={b.go} style={{ minHeight: '36px', padding: '0', border: '0', background: 'transparent', color: '#fff', font: 'inherit', fontWeight: '500', textDecoration: b.line, textUnderlineOffset: '3px', cursor: 'pointer' }}>{cap(b.name)}</button>
                        {b.sep ? (
                          <>
                            <span aria-hidden="true">/</span>
                          </>
                        ) : null}
                      </Fragment>
                    ))}
                  </nav>
                </>
              ) : null}
              <div ref={v.box} className="lb-scroll" style={{ overflowX: 'auto', padding: '8px 0' }}>
                <div style={{ position: 'relative', width: `${v.W}px`, height: `${v.H}px` }}>
                  {v.wires.map((w, i) => (
                    <Fragment key={w.id ?? i}>
                      <svg aria-hidden="true" width={v.W} height={v.H} viewBox={v.vb} style={{ position: 'absolute', left: '0', top: '0', pointerEvents: 'none', fill: 'none' }}>
                        <path d={w.d} stroke={w.color} strokeWidth={w.width} strokeDasharray={w.dash} strokeLinecap="round" className={w.cls} />
                      </svg>
                    </Fragment>
                  ))}
                  {v.groups.map((n, i) => (
                    <Fragment key={n.id ?? i}>
                      <div style={{ position: 'absolute', left: `${n.x}px`, top: `${n.y}px`, width: `${n.w}px`, height: `${n.h}px`, boxSizing: 'border-box', padding: '6px 18px', borderRadius: '12px', border: '1px solid #ffffff', background: 'rgba(11,47,85,.45)', fontSize: '14px', fontWeight: '500' }}>{cap(n.title)}</div>
                    </Fragment>
                  ))}
                  {v.thinks.map((n, i) => (
                    <Fragment key={n.id ?? i}>
                      <button onClick={n.pick} aria-label={cap(n.aria)} style={{ position: 'absolute', left: `${n.x}px`, top: `${n.y}px`, width: '92px', height: '92px', boxSizing: 'border-box', padding: '0', borderRadius: '50%', border: `2px solid ${n.border}`, background: '#0b2f55', color: '#fff', font: 'inherit', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', boxShadow: n.shadow }}>
                        {n.live ? (
                          <>
                            <span className="lb-ring" aria-hidden="true" style={{ position: 'absolute', inset: '-8px', borderRadius: '50%', border: '4px solid transparent', borderTopColor: '#ff8a4c', borderRightColor: '#ff8a4c' }} />
                          </>
                        ) : null}
                        {' '}
                        <span style={{ fontSize: '15px', fontWeight: '500', lineHeight: '1.3' }}>{cap(n.title)}</span>
                        {' '}
                        <span style={{ fontSize: '13px', lineHeight: '1.3', color: '#d5e6f6' }}>{cap(n.word)}</span>
                      </button>
                    </Fragment>
                  ))}
                  {v.thinks.map((n, i) => (
                    <Fragment key={n.id ?? i}>
                      <div style={{ position: 'absolute', left: `${n.lx}px`, top: `${n.ly}px`, width: '124px', display: 'flex', justifyContent: 'center', gap: '4px' }}>
                        {n.links.map((l, i) => (
                          <Fragment key={l.id ?? i}>
                            <button onClick={l.go} aria-label={cap(l.aria)} style={{ minHeight: '28px', marginTop: '3px', padding: '0 7px', border: '0', borderRadius: '5px', background: 'rgba(11,47,85,.8)', color: l.color, font: 'inherit', fontSize: '13px', fontWeight: l.weight, textDecoration: 'underline', textUnderlineOffset: '3px', cursor: 'pointer' }}>{cap(l.label)}</button>
                          </Fragment>
                        ))}
                      </div>
                    </Fragment>
                  ))}
                  {v.cards.map((n, i) => (
                    <Fragment key={n.id ?? i}>
                      <div style={{ position: 'absolute', left: `${n.x}px`, top: `${n.y}px`, width: `${n.w}px`, height: `${n.h}px`, boxSizing: 'border-box', padding: '10px 14px 4px', borderRadius: '8px', border: `2px ${n.line} ${n.border}`, background: n.bg, color: '#0b2f55', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', boxShadow: n.shadow }}>
                        <button onClick={n.pick} aria-label={cap(n.aria)} style={{ position: 'absolute', inset: '0', padding: '0', border: '0', borderRadius: '6px', background: 'transparent', cursor: 'pointer' }} />
                        {' '}
                        <span style={{ fontSize: `${n.size}px`, fontWeight: '600', lineHeight: '1.3', pointerEvents: 'none', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{cap(n.title)}</span>
                        {' '}
                        <span style={{ fontFamily: n.font, fontSize: '13px', lineHeight: '1.4', color: '#41586f', overflowWrap: 'anywhere', pointerEvents: 'none', maxHeight: '73px', overflow: 'hidden', whiteSpace: n.mono ? 'nowrap' : 'normal', textOverflow: 'ellipsis' }}>{cap(n.sub)}</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '2px', minHeight: '34px', marginRight: '-6px' }}>
                          <span style={{ flex: '1 1 auto', fontSize: '14px', fontWeight: '500', lineHeight: '1.3', color: n.wordColor, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: '0', pointerEvents: 'none' }}>{cap(n.word)}</span>
                          {' '}
                          {n.links.map((l, i) => (
                            <Fragment key={l.id ?? i}>
                              <button onClick={l.go} aria-label={cap(l.aria)} style={{ position: 'relative', minHeight: '34px', padding: '0 6px', border: '0', background: 'transparent', color: l.color, font: 'inherit', fontSize: '13px', fontWeight: l.weight, textDecoration: 'underline', textUnderlineOffset: '3px', cursor: 'pointer' }}>{cap(l.label)}</button>
                            </Fragment>
                          ))}
                        </div>
                      </div>
                    </Fragment>
                  ))}
                </div>
              </div>
              <div ref={v.panel} style={{ background: '#fff', color: '#0b2f55', borderRadius: '10px', padding: '20px 26px 24px', minHeight: '260px', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 16px' }}>
                  <h3 style={{ margin: '0', fontSize: '19px', fontWeight: '600' }}>{cap(v.sel.title)}</h3>
                  <span style={{ fontSize: '14px', color: '#41586f' }}>{sentences(v.sel.meta)}</span>
                  <div style={{ marginLeft: 'auto', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 12px' }}>
                    {v.pinned ? (
                      <>
                        <button onClick={v.unpin} style={{ minHeight: '36px', padding: '0 6px', border: '0', background: 'transparent', color: '#0b2f55', font: 'inherit', fontSize: '14px', textDecoration: 'underline', textUnderlineOffset: '3px', cursor: 'pointer' }}>Follow the agent again</button>
                      </>
                    ) : null}
                    <div role="group" aria-label="How to show it" style={{ display: 'flex', padding: '3px', gap: '3px', borderRadius: '8px', background: '#dce9f5' }}>
                      {v.views.map((v, i) => (
                        <Fragment key={v.id ?? i}>
                          <button onClick={v.go} aria-pressed={v.on} style={{ minHeight: '34px', padding: '0 14px', border: '0', borderRadius: '6px', background: v.bg, color: v.fg, font: 'inherit', fontSize: '14px', fontWeight: '500', cursor: 'pointer' }}>{cap(v.label)}</button>
                        </Fragment>
                      ))}
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px 28px', alignItems: 'flex-start' }}>
                  <div style={{ flex: `${v.leftWide} 1 320px`, minWidth: '0', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: '32px' }}>
                      <h4 style={{ margin: '0', fontSize: '14px', fontWeight: '500', color: '#41586f' }}>{cap(v.left.head)}</h4>
                      {v.left.canCopy ? (
                        <>
                          <button onClick={v.left.copy} style={{ minHeight: '32px', padding: '0 6px', border: '0', background: 'transparent', color: '#0b2f55', font: 'inherit', fontSize: '13px', textDecoration: 'underline', textUnderlineOffset: '3px', cursor: 'pointer' }}>{cap(v.left.copyWord)}</button>
                        </>
                      ) : null}
                    </div>
                    {v.left.plain ? (
                      <>
                        <p style={{ margin: '0', fontSize: '15px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{v.left.text}</p>
                      </>
                    ) : null}
                    {v.left.rich ? (
                      <>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                          {v.left.parts.map((p, i) => (
                            <Fragment key={p.id ?? i}>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                {p.title ? (
                                  <>
                                    <h5 style={{ margin: '0', fontSize: '15px', fontWeight: '600' }}>{cap(p.title)}</h5>
                                  </>
                                ) : null}
                                {p.text ? (
                                  <>
                                    <p style={{ margin: '0', fontSize: '15px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{p.text}</p>
                                  </>
                                ) : null}
                                {p.note ? (
                                  <>
                                    <p style={{ margin: '0', fontSize: '13px', color: '#41586f' }}>{sentences(p.note)}</p>
                                  </>
                                ) : null}
                                {p.hasCalls ? (
                                  <>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'stretch' }}>
                                      {p.calls.map((c, i) => (
                                        <Fragment key={c.id ?? i}>
                                          <div style={{ flex: `1 1 ${c.wide}px`, minWidth: '0', boxSizing: 'border-box', borderRadius: '8px', border: '1px solid #0b2f55', background: '#f1f6fb', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                                            <div style={{ padding: '11px 14px 12px', background: '#0b2f55', color: '#fff', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 10px' }}>
                                                <span style={{ padding: '1px 8px', borderRadius: '4px', background: '#ffc9a6', color: '#5c2206', fontSize: '12.5px', fontWeight: '600', whiteSpace: 'nowrap' }}>Tool call</span>
                                                <span style={{ minWidth: '0', fontFamily: "'Geist Mono Variable', ui-monospace, monospace", fontSize: '15px', fontWeight: '500', overflowWrap: 'anywhere' }}>{c.name}</span>
                                              </div>
                                              <span style={{ fontSize: '13px', lineHeight: '1.4', color: '#d5e6f6' }}>{cap(c.does)}</span>
                                            </div>
                                            <div style={{ padding: '10px 14px 6px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                              <span style={{ fontSize: '13px', fontWeight: '600', color: '#41586f' }}>{cap(c.argWord)}</span>
                                              {c.args.map((a, i) => (
                                                <Fragment key={a.id ?? i}>
                                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 14px', padding: '8px 0', borderTop: '1px solid #dce9f5' }}>
                                                    <div style={{ flex: `0 0 ${c.nameWide}px`, minWidth: '0' }}>
                                                      <span style={{ display: 'block', fontFamily: "'Geist Mono Variable', ui-monospace, monospace", fontSize: '13.5px', overflowWrap: 'anywhere' }}>{a.name}</span>
                                                      <span style={{ display: 'block', fontSize: '13px', lineHeight: '1.4', color: '#41586f' }}>{cap(a.type)}</span>
                                                    </div>
                                                    <span style={{ flex: '1 1 120px', minWidth: '0', fontSize: '14px', lineHeight: '1.5', fontWeight: a.weight, color: a.color, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{a.value}</span>
                                                  </div>
                                                </Fragment>
                                              ))}
                                            </div>
                                          </div>
                                        </Fragment>
                                      ))}
                                    </div>
                                  </>
                                ) : null}
                              </div>
                            </Fragment>
                          ))}
                        </div>
                      </>
                    ) : null}
                    {v.left.foot ? (
                      <>
                        <p style={{ margin: '0', fontSize: '13px', color: '#41586f' }}>{sentences(v.left.foot)}</p>
                      </>
                    ) : null}
                    {v.left.json ? (
                      <>
                        <div style={{ boxSizing: 'border-box', padding: '12px 10px', borderRadius: '8px', border: `2px solid ${v.left.edge}`, background: '#f1f6fb', fontFamily: "'Geist Mono Variable', ui-monospace, monospace", fontSize: '13.5px', lineHeight: '1.65' }}>
                          {v.left.rows.map((r, i) => (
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
                  </div>
                  <div style={{ flex: '2 1 560px', minWidth: '0', display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', minHeight: '32px' }}>
                      <h4 style={{ margin: '0', fontSize: '14px', fontWeight: '500', color: '#41586f' }}>{cap(v.right.head)}</h4>
                      {v.right.canCopy ? (
                        <>
                          <button onClick={v.right.copy} style={{ minHeight: '32px', padding: '0 6px', border: '0', background: 'transparent', color: '#0b2f55', font: 'inherit', fontSize: '13px', textDecoration: 'underline', textUnderlineOffset: '3px', cursor: 'pointer' }}>{cap(v.right.copyWord)}</button>
                        </>
                      ) : null}
                    </div>
                    {v.right.plain ? (
                      <>
                        <p style={{ margin: '0', fontSize: '15px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{v.right.text}</p>
                      </>
                    ) : null}
                    {v.right.rich ? (
                      <>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                          {v.right.parts.map((p, i) => (
                            <Fragment key={p.id ?? i}>
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                {p.title ? (
                                  <>
                                    <h5 style={{ margin: '0', fontSize: '15px', fontWeight: '600' }}>{cap(p.title)}</h5>
                                  </>
                                ) : null}
                                {p.text ? (
                                  <>
                                    <p style={{ margin: '0', fontSize: '15px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{p.text}</p>
                                  </>
                                ) : null}
                                {p.note ? (
                                  <>
                                    <p style={{ margin: '0', fontSize: '13px', color: '#41586f' }}>{sentences(p.note)}</p>
                                  </>
                                ) : null}
                                {p.hasCalls ? (
                                  <>
                                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'stretch' }}>
                                      {p.calls.map((c, i) => (
                                        <Fragment key={c.id ?? i}>
                                          <div style={{ flex: `1 1 ${c.wide}px`, minWidth: '0', boxSizing: 'border-box', borderRadius: '8px', border: '1px solid #0b2f55', background: '#f1f6fb', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                                            <div style={{ padding: '11px 14px 12px', background: '#0b2f55', color: '#fff', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                                              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '4px 10px' }}>
                                                <span style={{ padding: '1px 8px', borderRadius: '4px', background: '#ffc9a6', color: '#5c2206', fontSize: '12.5px', fontWeight: '600', whiteSpace: 'nowrap' }}>Tool call</span>
                                                <span style={{ minWidth: '0', fontFamily: "'Geist Mono Variable', ui-monospace, monospace", fontSize: '15px', fontWeight: '500', overflowWrap: 'anywhere' }}>{c.name}</span>
                                              </div>
                                              <span style={{ fontSize: '13px', lineHeight: '1.4', color: '#d5e6f6' }}>{cap(c.does)}</span>
                                            </div>
                                            <div style={{ padding: '10px 14px 6px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                              <span style={{ fontSize: '13px', fontWeight: '600', color: '#41586f' }}>{cap(c.argWord)}</span>
                                              {c.args.map((a, i) => (
                                                <Fragment key={a.id ?? i}>
                                                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2px 14px', padding: '8px 0', borderTop: '1px solid #dce9f5' }}>
                                                    <div style={{ flex: `0 0 ${c.nameWide}px`, minWidth: '0' }}>
                                                      <span style={{ display: 'block', fontFamily: "'Geist Mono Variable', ui-monospace, monospace", fontSize: '13.5px', overflowWrap: 'anywhere' }}>{a.name}</span>
                                                      <span style={{ display: 'block', fontSize: '13px', lineHeight: '1.4', color: '#41586f' }}>{cap(a.type)}</span>
                                                    </div>
                                                    <span style={{ flex: '1 1 120px', minWidth: '0', fontSize: '14px', lineHeight: '1.5', fontWeight: a.weight, color: a.color, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{a.value}</span>
                                                  </div>
                                                </Fragment>
                                              ))}
                                            </div>
                                          </div>
                                        </Fragment>
                                      ))}
                                    </div>
                                  </>
                                ) : null}
                              </div>
                            </Fragment>
                          ))}
                        </div>
                      </>
                    ) : null}
                    {v.right.foot ? (
                      <>
                        <p style={{ margin: '0', fontSize: '13px', color: '#41586f' }}>{sentences(v.right.foot)}</p>
                      </>
                    ) : null}
                    {v.right.json ? (
                      <>
                        <div style={{ boxSizing: 'border-box', padding: '12px 10px', borderRadius: '8px', border: `2px solid ${v.right.edge}`, background: '#f1f6fb', fontFamily: "'Geist Mono Variable', ui-monospace, monospace", fontSize: '13.5px', lineHeight: '1.65' }}>
                          {v.right.rows.map((r, i) => (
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
                  </div>
                </div>
              </div>
            </section>
          </>
        ) : null}
        {v.hasBelow ? (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table className="lb-t" aria-label="More agent runs" style={{ width: '100%', minWidth: '1000px', tableLayout: 'fixed', borderRadius: '10px', background: '#fff', color: '#0b2f55' }}>
                <tbody>
                  {v.below.map((r, i) => (
                    <Fragment key={r.id ?? i}>
                      <tr data-run={r.id} onClick={r.go} style={{ cursor: 'pointer' }}>
                        <td style={{ width: '13%', padding: '14px 12px', verticalAlign: 'top', borderBottom: '1px solid #dbe5ef', background: r.bg, paddingLeft: '20px' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', padding: '3px 10px', borderRadius: '5px', border: `1px solid ${r.edge}`, background: r.chip, color: r.ink, fontSize: '14px', fontWeight: '500', whiteSpace: 'nowrap' }}>{r.running ? (
      <>
        <span className="lb-dot" aria-hidden="true" style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#ff8a4c' }} />
      </>
    ) : null}{cap(r.status)}</span>
                        </td>
                        <td style={{ width: '27%', padding: '14px 12px', verticalAlign: 'top', borderBottom: '1px solid #dbe5ef', background: r.bg }}>
                          <span className="lb-two" style={{ fontSize: '15px', lineHeight: '1.45' }}>{cap(r.asked)}</span>
                        </td>
                        <td style={{ width: '21%', padding: '14px 12px', verticalAlign: 'top', borderBottom: '1px solid #dbe5ef', background: r.bg }}>
                          <span className="lb-two" style={{ fontSize: '15px', lineHeight: '1.45', fontWeight: '600' }}>{cap(r.answer)}</span>
                        </td>
                        <td style={{ width: '10%', padding: '14px 12px', verticalAlign: 'top', borderBottom: '1px solid #dbe5ef', background: r.bg }}>
                          <span style={{ fontSize: '14px', color: '#41586f' }}>{cap(r.agent)}</span>
                        </td>
                        <td style={{ width: '6%', padding: '14px 12px', verticalAlign: 'top', borderBottom: '1px solid #dbe5ef', background: r.bg, textAlign: 'right' }}>
                          <span style={{ fontSize: '14px', color: '#41586f' }}>{r.tools}</span>
                        </td>
                        <td style={{ width: '8%', padding: '14px 12px', verticalAlign: 'top', borderBottom: '1px solid #dbe5ef', background: r.bg, textAlign: 'right' }}>
                          <span style={{ fontSize: '14px', color: '#41586f' }}>{cap(r.took)}</span>
                        </td>
                        <td style={{ width: '8%', padding: '14px 12px', verticalAlign: 'top', borderBottom: '1px solid #dbe5ef', background: r.bg, textAlign: 'right' }}>
                          <span style={{ fontSize: '14px', color: '#41586f' }}>{cap(r.when)}</span>
                        </td>
                        <td style={{ width: '7%', padding: '14px 12px', verticalAlign: 'top', borderBottom: '1px solid #dbe5ef', background: r.bg, textAlign: 'right', paddingRight: '20px' }}>
                          <button onClick={r.press} aria-expanded={r.open} aria-label={cap(r.aria)} style={{ minHeight: '32px', margin: '-5px 0', padding: '0', border: '0', background: 'transparent', color: '#0b2f55', font: 'inherit', fontSize: '14px', fontWeight: '500', textDecoration: 'underline', textUnderlineOffset: '3px', whiteSpace: 'nowrap', cursor: 'pointer' }}>{cap(r.word)}</button>
                        </td>
                      </tr>
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : null}
        {v.more ? (
          <>
            <button onClick={v.showMore} style={{ marginTop: '16px', minHeight: '44px', padding: '0 18px', borderRadius: '6px', border: '0', background: '#fff', color: '#0b2f55', font: 'inherit', fontSize: '15px', fontWeight: '500', cursor: 'pointer' }}>{cap(v.moreWord)}</button>
          </>
        ) : null}
      </div>
    </div>
  );
}
