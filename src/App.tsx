import { useEffect, useRef, useState, type SetStateAction } from 'react'
import { examples } from './examples.ts'
import { distinct, newSession, start, type Session } from './glider.ts'
import { generate, loadAll, parseSession, saveAll } from './store.ts'
import { Flight } from './Flight.tsx'

export function useGenerator() {
  const [busy, setBusy] = useState(false)
  const [chars, setChars] = useState(0)
  const [error, setError] = useState('')
  const ctl = useRef<AbortController | null>(null)
  useEffect(() => () => ctl.current?.abort(), [])
  const run = async (body: object) => {
    ctl.current?.abort()
    const mine = new AbortController()
    ctl.current = mine
    setBusy(true); setChars(0); setError('')
    try { return await generate(body, setChars, mine.signal) } catch (e) {
      if (!mine.signal.aborted) setError(e instanceof Error ? e.message : 'Something went wrong.')
      return null
    } finally { if (ctl.current === mine) setBusy(false) }
  }
  return { busy, chars, error, run, cancel: () => ctl.current?.abort() }
}

export default function App() {
  const [all, setAll] = useState<Session[]>(loadAll)
  const [openId, setOpenId] = useState<string | null>(null)
  const [prompt, setPrompt] = useState('')
  const [hunch, setHunch] = useState('')
  const [fileError, setFileError] = useState('')
  const [saved, setSaved] = useState(true)
  const gen = useGenerator()
  const open = all.find((s) => s.id === openId)

  useEffect(() => {
    const t = setTimeout(() => setSaved(saveAll(all)), 200)
    const now = () => { saveAll(all) }
    addEventListener('pagehide', now)
    return () => { clearTimeout(t); removeEventListener('pagehide', now) }
  }, [all])

  const add = (s: Session) => { setAll((a) => [s, ...a]); setOpenId(s.id) }
  const change = (id: string, f: SetStateAction<Session>) =>
    setAll((a) => a.map((s) => (s.id === id ? (typeof f === 'function' ? f(s) : f) : s)))

  if (open) {
    return <Flight key={open.id} s={open} saved={saved} set={(f) => change(open.id, f)} onHome={() => setOpenId(null)} />
  }

  return (
    <main className="home">
      <h1>Mind Glider</h1>
      <p className="lede">Ask for an instrument, then explore with it yourself. The AI builds the controls. You do the finding.</p>
      <form onSubmit={async (e) => {
        e.preventDefault()
        const g = await gen.run({ prompt, hunch })
        if (g) { add(newSession(prompt, hunch, g)); setPrompt(''); setHunch('') }
      }}>
        <label htmlFor="p">What do you want to explore?</label>
        <textarea id="p" rows={3} maxLength={4000} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="The layout of a tiny balcony garden" />
        <label htmlFor="h">What do you think you want? <span>Optional. You will compare this with where you land.</span></label>
        <textarea id="h" rows={2} maxLength={2000} value={hunch} onChange={(e) => setHunch(e.target.value)} placeholder="Lots of plants, as dense as possible" />
        <div className="row">
          <button className="primary" disabled={gen.busy || !prompt.trim()}>{gen.busy ? 'Building…' : 'Build the instrument'}</button>
          {gen.busy && <button type="button" onClick={gen.cancel}>Cancel</button>}
          <span role="status" className="quiet">{gen.busy && (gen.chars ? `${gen.chars.toLocaleString()} characters written` : 'Choosing the dimensions')}</span>
        </div>
        {gen.error && <p className="error" role="alert">{gen.error}</p>}
      </form>

      <section>
        <h2>Try one without a key</h2>
        <p className="quiet">Bundled examples, written with Claude Code rather than generated in this app. Your hunch above carries over.</p>
        <ul className="list">
          {examples.map((x) => (
            <li key={x.prompt}><button className="link" onClick={() => add(newSession(x.prompt, hunch, x.glider))}>{x.prompt}</button><span>{x.glider.question}</span></li>
          ))}
        </ul>
      </section>

      <section>
        <h2>Your trails</h2>
        {!all.length && <p className="quiet">Nothing saved yet. Trails are kept in this browser.</p>}
        <ul className="list">
          {[...all].sort((a, b) => b.updated - a.updated).map((s) => (
            <li key={s.id}>
              <button className="link" onClick={() => setOpenId(s.id)}>{s.prompt}</button>
              <span>{distinct(s)} variants · {new Date(s.updated).toLocaleDateString()}</span>
              <button className="small" aria-label={`Discard ${s.prompt}`} onClick={() => confirm('Discard this instrument and its trail? This cannot be undone.') && setAll((a) => a.filter((x) => x.id !== s.id))}>Discard</button>
            </li>
          ))}
        </ul>
        <label className="file">Open a trail file
          <input type="file" accept="application/json,.json" onChange={async (e) => {
            const el = e.currentTarget
            const f = el.files?.[0]
            setFileError('')
            try { if (f) add({ ...parseSession(JSON.parse(await f.text())), id: crypto.randomUUID() }) } catch { setFileError('That file is not a readable Mind Glider trail.') }
            el.value = ''
          }} />
        </label>
        {fileError && <p className="error" role="alert">{fileError}</p>}
      </section>
    </main>
  )
}

export const reshape = (s: Session, g: Session['gliders'][number]): Session => {
  const version = s.gliders.length
  const params = start(g, s.params)
  const id = s.steps.length
  return {
    ...s, gliders: [...s.gliders, g], version, params, current: id, updated: Date.now(),
    locks: s.locks.filter((l) => g.controls.some((c) => c.id === l)),
    steps: [...s.steps, { id, parent: s.current, version, params, pinned: false, note: 'Instrument reshaped' }],
  }
}
