import { useCallback, useEffect, useState, type PointerEvent, type SetStateAction } from 'react'
import { reshape, useGenerator } from './App.tsx'
import { distinct, fit, journey, keyOf, land, neighbours, type Control, type Params, type Session, type Step, type Value } from './glider.ts'
import { Stage } from './Stage.tsx'

const show = (v: Value) => (typeof v === 'boolean' ? (v ? 'on' : 'off') : String(v))

interface Props { s: Session; saved: boolean; set: (f: SetStateAction<Session>) => void; onHome: () => void }

export function Flight({ s, saved, set, onHome }: Props) {
  const g = s.gliders[s.version]
  const here = s.steps[s.current]
  const [readouts, setReadouts] = useState<Record<string, string>>({})
  const [broken, setBroken] = useState('')
  const [restarts, setRestarts] = useState(0)
  const [near, setNear] = useState<Params[]>([])
  const [reach, setReach] = useState(0.25)
  const [want, setWant] = useState('')
  const [ending, setEnding] = useState(false)
  const gen = useGenerator()

  // A stop is recorded when movement pauses, so dragging a slider is one gesture, not fifty.
  useEffect(() => {
    const t = setTimeout(() => set(land), 350)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.params, s.version])
  useEffect(() => { setBroken(''); setNear([]); setReadouts({}) }, [s.version])

  const put = (id: string, v: Value) => set((x) => ({ ...x, params: { ...x.params, [id]: v } }))
  const move = (params: Params) => { set((x) => land({ ...land(x), params })); setNear([]) }
  const goTo = (i: number) => {
    set((x) => { const y = land(x); const t = y.steps[i]; return { ...y, current: i, version: t.version, params: t.params } })
    setNear([])
  }
  const edit = (f: Partial<Step>) => set((x) => ({ ...x, updated: Date.now(), steps: x.steps.map((t) => (t.id === x.current ? { ...t, ...f } : t)) }))
  const look = () => {
    const n = neighbours(g, s.params, s.locks, reach)
    setNear(n)
    set((x) => { const y = land(x); return { ...y, glimpsed: [...new Set([...y.glimpsed, ...n.map((p) => keyOf(g, s.version, p))])] } })
  }
  const ask = async (change: string) => {
    const made = await gen.run({ prompt: s.prompt, previous: g, change })
    if (made) { set((x) => reshape(land(x), made)); setWant('') }
  }
  const save = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([JSON.stringify(land(s), null, 1)], { type: 'application/json' }))
    a.download = `${g.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-trail.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  const onError = useCallback((m: string) => setBroken(m), [])
  const landed = new Set(s.steps.map((t) => keyOf(s.gliders[t.version], t.version, t.params)))
  const onlySeen = s.glimpsed.filter((k) => !landed.has(k)).length

  return (
    <main className="flight">
      <header>
        <button onClick={onHome}>All trails</button>
        <div><h1>{g.title}</h1><p>{g.question}</p></div>
        <p className="count"><b>{distinct(s)}</b> visited<br /><span>{onlySeen} more glimpsed</span></p>
        <button onClick={save}>Save trail file</button>
        <button className="primary" onClick={() => { set(land); setEnding(!ending) }}>{ending ? 'Keep gliding' : 'Land'}</button>
      </header>

      <aside>
        {g.controls.map((c) => (
          <Knob key={c.id} c={c} v={s.params[c.id]} put={(v) => put(c.id, v)} locked={s.locks.includes(c.id)}
            toggle={() => set((x) => ({ ...x, locks: x.locks.includes(c.id) ? x.locks.filter((l) => l !== c.id) : [...x.locks, c.id] }))} />
        ))}
        <Pad key={s.version} s={s} move={(p) => set((x) => ({ ...x, params: { ...x.params, ...p } }))} />
        <details><summary>What this instrument leaves out</summary><ul>{g.blindSpots.map((b, i) => <li key={i}>{b}</li>)}</ul></details>
        <details><summary>How it works (code)</summary><pre>{g.code}</pre></details>
        <form className="reshape" onSubmit={(e) => { e.preventDefault(); void ask(want) }}>
          <label htmlFor="w">Missing a control?</label>
          <textarea id="w" rows={2} maxLength={2000} value={want} onChange={(e) => setWant(e.target.value)} placeholder="Let me vary the amount of shade" />
          <button disabled={gen.busy || !want.trim()}>{gen.busy ? 'Reshaping…' : 'Reshape the instrument'}</button>
          {gen.busy && <button type="button" onClick={gen.cancel}>Cancel</button>}
          {gen.error && <p className="error" role="alert">{gen.error}</p>}
        </form>
      </aside>

      <section className="view">
        {ending ? <Landing s={s} set={set} /> : (
          <>
            <div className="stage">
              <Stage key={`${s.version}-${restarts}`} code={g.code} params={s.params} title={g.title} onReadouts={setReadouts} onError={onError} />
              {broken && (
                <div className="broken" role="alert">
                  <p><b>The instrument broke:</b> {broken}</p>
                  <button disabled={gen.busy} onClick={() => ask(`It fails with this error, fix it without changing its controls: ${broken}. Settings at the time: ${JSON.stringify(s.params)}`)}>{gen.busy ? 'Repairing…' : 'Ask for a repair'}</button>
                  <button onClick={() => { setBroken(''); setRestarts(restarts + 1) }}>Restart here</button>
                  {here.parent !== null && <button onClick={() => { setBroken(''); setRestarts(restarts + 1); goTo(here.parent!) }}>Go back one stop</button>}
                </div>
              )}
            </div>
            <dl className="readouts">{Object.entries(readouts).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            <div className="around">
              <button onClick={look} disabled={s.locks.length >= g.controls.length}>{near.length ? 'Look again' : 'Look around'}</button>
              <label>Near <input type="range" min={0.08} max={0.9} step={0.02} value={reach} onChange={(e) => setReach(+e.target.value)} aria-label="How far to look" /> far</label>
              {near.length > 0 && <button onClick={() => setNear([])}>Close</button>}
            </div>
            {near.length > 0 && (
              <div className="near">
                {near.map((p) => {
                  const diff = g.controls.filter((c) => p[c.id] !== s.params[c.id]).map((c) => `${c.label} ${show(s.params[c.id])} → ${show(p[c.id])}`).join(', ')
                  return <div className="thumb" key={keyOf(g, s.version, p)}><Stage code={g.code} params={p} still title="Nearby variant" /><button onClick={() => move(p)}>{diff}</button></div>
                })}
              </div>
            )}
          </>
        )}
      </section>

      <footer>
        <Trail s={s} goTo={goTo} />
        <div className="stop">
          <button disabled={here.parent === null} onClick={() => goTo(here.parent!)}>Back</button>
          <button aria-pressed={here.pinned} onClick={() => edit({ pinned: !here.pinned })}>{here.pinned ? 'Unpin' : 'Pin'}</button>
          <input aria-label="Note on this stop" placeholder="What do you notice here?" maxLength={300} value={here.note} onChange={(e) => edit({ note: e.target.value })} />
          <span className="quiet">Stop {s.current + 1} of {s.steps.length}{saved ? '' : ' · not saved, browser storage is full or off'}</span>
        </div>
      </footer>
    </main>
  )
}

function Knob({ c, v, put, locked, toggle }: { c: Control; v: Value; put: (v: Value) => void; locked: boolean; toggle: () => void }) {
  const id = 'k-' + c.id
  return (
    <div className="knob">
      <div className="knob-top">
        <label htmlFor={id}>{c.label}</label>
        <output>{show(v)}</output>
        <button className="small" aria-pressed={locked} title="Keep this fixed when looking around" onClick={toggle}>{locked ? 'Held' : 'Hold'}</button>
      </div>
      {c.kind === 'slider' && <input id={id} type="range" min={c.min} max={c.max} step={c.step} value={Number(v)} onChange={(e) => put(fit(c, e.target.value))} />}
      {c.kind === 'choice' && <select id={id} value={String(v)} onChange={(e) => put(e.target.value)}>{c.options.map((x) => <option key={x}>{x}</option>)}</select>}
      {c.kind === 'toggle' && <input id={id} type="checkbox" checked={v === true} onChange={(e) => put(e.target.checked)} />}
      {c.kind === 'color' && <input id={id} type="color" value={String(v)} onChange={(e) => put(e.target.value)} />}
      <p>{c.why}</p>
    </div>
  )
}

/** Two dimensions at once, with everywhere you have been. Empty areas are the point. */
function Pad({ s, move }: { s: Session; move: (p: Params) => void }) {
  const sliders = s.gliders[s.version].controls.filter((c) => c.kind === 'slider')
  const [xi, setX] = useState(sliders[0]?.id)
  const [yi, setY] = useState(sliders[1]?.id)
  const cx = sliders.find((c) => c.id === xi)
  const cy = sliders.find((c) => c.id === yi)
  if (!cx || !cy) return null
  const at = (p: Params) => [(Number(p[cx.id]) - cx.min) / (cx.max - cx.min) * 100, 100 - (Number(p[cy.id]) - cy.min) / (cy.max - cy.min) * 100]
  const drag = (e: PointerEvent<SVGSVGElement>) => {
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId)
    else if (!e.buttons) return
    const r = e.currentTarget.getBoundingClientRect()
    move({
      [cx.id]: fit(cx, cx.min + (e.clientX - r.left) / r.width * (cx.max - cx.min)),
      [cy.id]: fit(cy, cy.max - (e.clientY - r.top) / r.height * (cy.max - cy.min)),
    })
  }
  const [x, y] = at(s.params)
  const pick = (val: string, setV: (v: string) => void, other: string, name: string) => (
    <label>{name} <select value={val} onChange={(e) => setV(e.target.value)}>{sliders.filter((c) => c.id !== other).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
  )
  return (
    <div className="pad">
      <h2>Where you have been</h2>
      <svg viewBox="0 0 100 100" onPointerDown={drag} onPointerMove={drag} role="img" aria-label="Map of visited settings. Drag to move; the sliders above do the same.">
        {s.steps.filter((t) => t.version === s.version).map((t) => { const [a, b] = at(t.params); return <circle key={t.id} cx={a} cy={b} r={t.pinned ? 2.4 : 1.4} className={t.pinned ? 'pin' : 'dot'} /> })}
        <circle cx={x} cy={y} r="3.2" className="now" />
      </svg>
      <div className="row">{pick(cx.id, setX, cy.id, 'Across')}{pick(cy.id, setY, cx.id, 'Up')}</div>
    </div>
  )
}

/** Returning to an old stop and moving starts a branch, so no path is overwritten. */
function Trail({ s, goTo }: { s: Session; goTo: (i: number) => void }) {
  const lane: number[] = []
  const continued = new Set<number>()
  let lanes = 0
  s.steps.forEach((t) => {
    if (t.parent !== null && !continued.has(t.parent)) { lane[t.id] = lane[t.parent]; continued.add(t.parent) } else lane[t.id] = lanes++
  })
  const X = (i: number) => 14 + i * 18
  const Y = (i: number) => 14 + lane[i] * 16
  return (
    <div className="trail" ref={(el) => { const c = el?.querySelector('.cur'); if (el && c) { const x = X(s.current); if (x < el.scrollLeft || x > el.scrollLeft + el.clientWidth - 20) el.scrollLeft = x - el.clientWidth / 2; const y = Y(s.current); if (y < el.scrollTop + 8 || y > el.scrollTop + el.clientHeight - 14) el.scrollTop = y - el.clientHeight / 2 } }}>
      <svg width={X(s.steps.length)} height={14 + lanes * 16}>
        {s.steps.map((t) => t.parent !== null && <path key={t.id} d={`M${X(t.parent)} ${Y(t.parent)}V${Y(t.id)}H${X(t.id)}`} />)}
        {s.steps.map((t) => (
          <g key={t.id} role="button" tabIndex={0} aria-label={`Stop ${t.id + 1}${t.pinned ? ', pinned' : ''}${t.note ? ': ' + t.note : ''}`}
            className={(t.id === s.current ? 'cur ' : '') + (t.pinned ? 'pin' : '')}
            onClick={() => goTo(t.id)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); goTo(t.id) } }}>
            <title>{`Stop ${t.id + 1}${t.note ? ': ' + t.note : ''}`}</title>
            <circle cx={X(t.id)} cy={Y(t.id)} r="9" className="hit" />
            <circle cx={X(t.id)} cy={Y(t.id)} r={t.pinned || t.id === s.current ? 6 : 4} />
            {t.note && <circle cx={X(t.id) + 6} cy={Y(t.id) - 6} r="2" className="noted" />}
          </g>
        ))}
      </svg>
    </div>
  )
}

function Landing({ s, set }: Pick<Props, 's' | 'set'>) {
  const { rows, forks } = journey(s)
  const pins = s.steps.filter((t) => t.pinned)
  return (
    <div className="landing">
      <h2>Where you started</h2>
      <p>{s.hunch ? `“${s.hunch}”` : 'You did not write a hunch.'}</p>
      <h2>Where you have been</h2>
      <p>{distinct(s)} variants visited, {forks} {forks === 1 ? 'fork' : 'forks'} in the trail, {s.gliders.length - 1} {s.gliders.length === 2 ? 'reshape' : 'reshapes'}. These are counts of movement, not a grade.</p>
      <table>
        <thead><tr><th>Control</th><th>Start</th><th>Now</th><th>Range you tried</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.label}><td>{r.label}</td><td>{r.from === undefined ? '' : show(r.from)}</td><td>{show(r.to)}</td>
            <td>{r.used === null ? `${r.tried} ${r.tried === 1 ? 'color' : 'colors'}` : <><meter min={0} max={1} value={r.used} /> {r.used === 0 ? 'untouched' : Math.round(r.used * 100) + '%'}</>}</td></tr>
        ))}</tbody>
      </table>
      {pins.length > 0 && <><h2>What you kept</h2><ul>{pins.map((t) => <li key={t.id}>Stop {t.id + 1}{t.note && `: ${t.note}`}</li>)}</ul></>}
      <label htmlFor="r"><h2>What do you know now that you did not before?</h2></label>
      <textarea id="r" rows={4} value={s.reflection} onChange={(e) => set((x) => ({ ...x, reflection: e.target.value, updated: Date.now() }))} placeholder="Did your hunch survive? What surprised you?" />
    </div>
  )
}
