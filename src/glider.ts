import { z } from 'zod'

// What the model must return. It is one flat control shape so the schema stays simple;
// fields that don't apply to a kind are ignored by normalize().
export const GliderSchema = z.object({
  title: z.string(),
  question: z.string().describe('The open question this instrument lets the person explore'),
  controls: z.array(z.object({
    id: z.string(),
    label: z.string(),
    kind: z.enum(['slider', 'choice', 'toggle', 'color']),
    why: z.string().describe('What tension or trade-off this dimension exposes'),
    min: z.number(),
    max: z.number(),
    step: z.number(),
    options: z.array(z.string()),
    initial: z.string().describe('Starting value written as text'),
  })),
  blindSpots: z.array(z.string()).describe('What this instrument leaves out or assumes'),
  code: z.string().describe('JavaScript function body'),
})
export type RawGlider = z.infer<typeof GliderSchema>
export type Control = RawGlider['controls'][number]
export type Glider = RawGlider
export type Value = number | string | boolean
export type Params = Record<string, Value>

export interface Step {
  id: number
  parent: number | null
  version: number
  params: Params
  pinned: boolean
  note: string
}
export interface Session {
  id: string
  prompt: string
  hunch: string
  gliders: Glider[]
  version: number
  params: Params
  locks: string[]
  steps: Step[]
  current: number
  glimpsed: string[]
  reflection: string
  updated: number
}

/** Coerce any value into one the control can actually hold. */
export function fit(c: Control, v: unknown): Value {
  if (c.kind === 'toggle') return v === true || v === 'true'
  if (c.kind === 'choice') return c.options.includes(String(v)) ? String(v) : c.options[0]
  if (c.kind === 'color') return /^#[0-9a-f]{6}$/i.test(String(v)) ? String(v) : '#3366aa'
  const n = Number(v)
  const x = Number.isFinite(n) ? n : (c.min + c.max) / 2
  const snapped = c.min + Math.round((Math.min(c.max, Math.max(c.min, x)) - c.min) / c.step) * c.step
  return Number(Math.min(c.max, snapped).toFixed(6))
}

export function normalize(input: unknown): Glider {
  const g = GliderSchema.parse(input)
  const seen = new Set<string>()
  g.controls = g.controls.filter((c) => {
    if (!c.id || seen.has(c.id)) return false
    if (c.kind === 'slider' && !(c.max > c.min)) return false
    if (c.kind === 'slider' && !(c.step > 0 && c.step <= c.max - c.min)) c.step = (c.max - c.min) / 50
    if (c.kind === 'choice' && c.options.length < 2) return false
    seen.add(c.id)
    return true
  }).slice(0, 9)
  if (!g.controls.length || !g.code.trim()) throw new Error('The instrument came back with no usable controls or code.')
  return g
}

export const start = (g: Glider, carry: Params = {}): Params =>
  Object.fromEntries(g.controls.map((c) => [c.id, fit(c, carry[c.id] ?? c.initial)]))

/** Identity of a variant: same instrument version + same settings = same variant. */
export const keyOf = (g: Glider, version: number, p: Params) =>
  version + '|' + g.controls.map((c) => String(p[c.id])).join('|')

export const distinct = (s: Session) =>
  new Set(s.steps.map((x) => keyOf(s.gliders[x.version], x.version, x.params))).size

export function newSession(prompt: string, hunch: string, g: Glider): Session {
  const params = start(g)
  return {
    id: crypto.randomUUID(), prompt, hunch, gliders: [g], version: 0, params, locks: [],
    steps: [{ id: 0, parent: null, version: 0, params, pinned: false, note: '' }],
    current: 0, glimpsed: [], reflection: '', updated: Date.now(),
  }
}

/** Record the live settings as a stop. Idempotent when nothing has moved. */
export function land(s: Session): Session {
  const here = s.steps[s.current]
  const g = s.gliders[s.version]
  if (here.version === s.version && keyOf(g, s.version, here.params) === keyOf(g, s.version, s.params)) return s
  const id = s.steps.length
  return {
    ...s, current: id, updated: Date.now(),
    steps: [...s.steps, { id, parent: s.current, version: s.version, params: s.params, pinned: false, note: '' }],
  }
}

export function neighbours(g: Glider, p: Params, locks: string[], reach: number, n = 6): Params[] {
  const free = g.controls.filter((c) => !locks.includes(c.id))
  if (!free.length) return []
  const out: Params[] = []
  const seen = new Set([keyOf(g, 0, p)])
  for (let tries = 0; out.length < n && tries < 80; tries++) {
    const q = { ...p }
    // Change few things at a time, so a difference can be traced to a cause.
    const pick = [...free].sort(() => Math.random() - 0.5).slice(0, reach > 0.4 ? 3 : 2)
    for (const c of pick) {
      if (c.kind === 'slider') q[c.id] = fit(c, Number(p[c.id]) + (Math.random() * 2 - 1) * reach * (c.max - c.min))
      else if (c.kind === 'toggle') q[c.id] = Math.random() < 0.5
      else if (c.kind === 'choice') q[c.id] = c.options[Math.floor(Math.random() * c.options.length)]
      else {
        const channels = [1, 3, 5].map((i) => parseInt(String(p[c.id]).slice(i, i + 2), 16))
        q[c.id] = '#' + channels.map((x) => Math.round(Math.max(0, Math.min(255, x + (Math.random() * 2 - 1) * reach * 255))).toString(16).padStart(2, '0')).join('')
      }
    }
    const k = keyOf(g, 0, q)
    if (!seen.has(k)) { seen.add(k); out.push(q) }
  }
  return out
}

/** Plain description of how the person moved. No scoring and no model involved. */
export function journey(s: Session) {
  const g = s.gliders[s.version]
  const rows = g.controls.map((c) => {
    const vals = s.steps.filter((x) => x.version === s.version).map((x) => x.params[c.id])
    const total = c.kind === 'slider' ? c.max - c.min : c.kind === 'choice' ? c.options.length : c.kind === 'toggle' ? 2 : 0
    const nums = vals.map(Number)
    const used = c.kind === 'slider' ? (Math.max(...nums) - Math.min(...nums)) / total : total ? new Set(vals).size / total : 0
    const tried = new Set(vals).size
    return { label: c.label, from: vals[0], to: s.params[c.id], tried, used: c.kind === 'color' ? null : tried < 2 ? 0 : Math.min(1, used) }
  })
  const kids = new Map<number, number>()
  s.steps.forEach((x) => x.parent !== null && kids.set(x.parent, (kids.get(x.parent) ?? 0) + 1))
  const forks = [...kids.values()].filter((n) => n > 1).length
  return { rows, forks }
}
