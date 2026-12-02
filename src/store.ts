import { z } from 'zod'
import { fit, normalize, type Session } from './glider.ts'

const KEY = 'mind-glider-sessions'
const P = z.record(z.string(), z.union([z.number(), z.string(), z.boolean()]))
const Shape = z.object({
  id: z.string(), prompt: z.string(), hunch: z.string(), gliders: z.array(z.unknown()).min(1), version: z.number().int().min(0),
  params: P, locks: z.array(z.string()), current: z.number().int().min(0), glimpsed: z.array(z.string()), reflection: z.string(), updated: z.number(),
  steps: z.array(z.object({ id: z.number(), parent: z.number().nullable(), version: z.number().int().min(0), params: P, pinned: z.boolean(), note: z.string() })).min(1),
})

/** Validate a saved or imported trail before trusting its shape. */
export function parseSession(x: unknown): Session {
  const raw = Shape.parse(x)
  const s: Session = { ...raw, gliders: raw.gliders.map(normalize) }
  const ok = s.gliders[s.version] && s.steps[s.current] &&
    s.steps.every((t, i) => t.id === i && s.gliders[t.version] && (t.parent === null ? i === 0 : t.parent >= 0 && t.parent < i))
  if (!ok) throw new Error('That trail file is damaged.')
  const clean = (v: number, p: Session['params']) => Object.fromEntries(s.gliders[v].controls.map((c) => [c.id, fit(c, p[c.id] ?? c.initial)]))
  s.params = clean(s.version, s.params)
  s.steps.forEach((t) => { t.params = clean(t.version, t.params) })
  return s
}

export function loadAll(): Session[] {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? '[]') as unknown[]).flatMap((x) => { try { return [parseSession(x)] } catch { return [] } })
  } catch { return [] }
}
/** Returns false when the browser refuses (private mode, quota). */
export function saveAll(all: Session[]): boolean {
  try { localStorage.setItem(KEY, JSON.stringify(all)); return true } catch { return false }
}

export async function generate(body: object, onProgress: (chars: number) => void, signal: AbortSignal) {
  const res = await fetch('/api/glider', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal })
  if (!res.ok || !res.body) throw new Error('The generator is not running. Start the app with npm run dev.')
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buf = ''
  for (;;) {
    const { done, value } = await reader.read()
    buf += value ?? ''
    const lines = buf.split('\n')
    buf = lines.pop()!
    for (const line of lines) {
      const m = JSON.parse(line)
      if (m.type === 'progress') onProgress(m.chars)
      if (m.type === 'error') throw new Error(m.message)
      if (m.type === 'glider') return normalize(m.glider)
    }
    if (done) throw new Error('The connection ended before the instrument was finished.')
  }
}
