import Anthropic from '@anthropic-ai/sdk'
import { z } from 'zod'
import type { Plugin } from 'vite'
import type { IncomingMessage } from 'node:http'
import { GliderSchema, normalize } from '../src/glider.ts'

const SYSTEM = `You build Mind Gliders: small interactive instruments for exploring a space of possibilities.
The person asks about something they want. Do not produce the result. Build the instrument with which they can find it, change their mind about it, or learn why it is hard.

Choosing controls
- 4 to 7 controls. Each is a meaningful dimension of THIS problem with a visible effect and a real tension. Avoid "quality" knobs with one obviously right end.
- Cover structure, not only appearance. Mix kinds when useful.
- Initial values sit in unremarkable middle ground; do not preset your favourite answer or name any option as best.
- "why" is one short sentence naming the trade-off. "blindSpots" lists 2 to 4 honest omissions or assumptions in your model. Label invented numbers as assumptions.
- Use fields that do not apply to a kind as: min 0, max 1, step 1, options []. Sliders should have about 20 to 100 stops. Colors are #rrggbb. Ids are camelCase.

Writing "code"
- It is the body of a JavaScript function called with (root), an empty div filling a sandboxed frame. Return { update(p), frame(t, dt) }. frame is optional and only for genuine simulations; t and dt are seconds.
- update(p) is called on load and whenever a control moves; p maps control ids to typed values (number, string, boolean). It must be fast and may return an object of up to 4 short readouts, such as { "Cost per seat": "$4.10" }, which show consequences rather than a score.
- Draw a complete, legible design or simulation with DOM, SVG or canvas. Adapt to root.clientWidth and clientHeight from 180x120 thumbnails up to 1000x700. Redraw on update without leaking nodes.
- Math.random is seeded and reset before every update, so identical settings give identical designs.
- Plain JavaScript, no imports, network, storage, external images, fonts, dialogs or navigation. Every loop must be bounded.
- The host draws all controls. Do not draw your own.`

const Body = z.object({
  prompt: z.string().min(1).max(4000),
  hunch: z.string().max(2000).optional(),
  previous: GliderSchema.optional(),
  change: z.string().max(4000).optional(),
})

async function readJson(req: IncomingMessage) {
  let text = ''
  for await (const chunk of req) {
    text += chunk
    if (text.length > 300_000) throw new Error('Request too large')
  }
  return JSON.parse(text)
}

function explain(e: unknown): string {
  if (e instanceof Anthropic.AuthenticationError) return 'The API key was rejected. Check ANTHROPIC_API_KEY in .env and restart.'
  if (e instanceof Anthropic.RateLimitError) return 'Rate limited. Wait a moment and try again.'
  if (e instanceof Anthropic.APIConnectionError) return 'Could not reach the Claude API.'
  if (e instanceof Anthropic.APIError) return `Claude API error ${e.status ?? ''}: ${e.message}`
  const m = e instanceof Error ? e.message : 'Unknown error'
  return /authentication method|apiKey/i.test(m) ? 'No API key yet. Copy .env.example to .env, add a key, and restart. The examples work without one.' : m
}

export function gliderApi(): Plugin {
  return {
    name: 'glider-api',
    configureServer(server) {
      server.middlewares.use('/api/glider', async (req, res) => {
        const origin = req.headers.origin
        const sameSite = !origin || new URL(origin).host === req.headers.host
        if (req.method !== 'POST' || !sameSite || !req.headers['content-type']?.startsWith('application/json')) {
          res.statusCode = 403
          return void res.end()
        }
        res.setHeader('Content-Type', 'application/x-ndjson')
        const send = (o: object) => res.write(JSON.stringify(o) + '\n')
        try {
          const body = Body.parse(await readJson(req))
          const content = body.previous
            ? `Original request: ${body.prompt}\n\nCurrent instrument:\n${JSON.stringify(body.previous)}\n\nReshape it: ${body.change}\n\nKeep the ids and meanings of controls that survive, so their trail stays valid. Return the whole instrument.`
            : `Build an instrument for: ${body.prompt}${body.hunch ? `\n\nThe person's hunch before exploring (make room to challenge it, do not just confirm it): ${body.hunch}` : ''}`
          const { $schema: _, ...schema } = z.toJSONSchema(GliderSchema) as Record<string, unknown>
          const stream = new Anthropic().beta.messages.stream({
            model: 'claude-opus-5-5',
            max_tokens: 64000,
            thinking: { type: 'adaptive' },
            output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
            betas: ['server-side-fallback-2026-07-01'],
            fallbacks: 'default',
            system: SYSTEM,
            messages: [{ role: 'user', content }],
          })
          res.on('close', () => { if (!res.writableEnded) stream.abort() })
          let chars = 0
          let told = 0
          stream.on('text', (t) => {
            chars += t.length
            if (chars - told > 200) send({ type: 'progress', chars: (told = chars) })
          })
          const msg = await stream.finalMessage()
          if (msg.stop_reason === 'refusal') throw new Error('The model declined this request.')
          if (msg.stop_reason === 'max_tokens') throw new Error('The instrument was too long and got cut off. Try a narrower request.')
          const text = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('')
          send({ type: 'glider', glider: normalize(JSON.parse(text)) })
        } catch (e) {
          send({ type: 'error', message: explain(e) })
        }
        res.end()
      })
    },
  }
}
