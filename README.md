# Mind Glider

Ask an LLM for an instrument, not a result. It writes a small interactive environment for your question, and you explore with it. React, TypeScript, Claude (`claude-opus-5-5`).

![Exploring the jazz poster instrument, with nearby variants and a branching trail](docs/explore.jpg)

```mermaid
flowchart TB
  A[Prompt and optional hunch] --> B[Claude writes an instrument]
  B --> C[Sandboxed frame]
  C --> D[Glide: controls, map, nearby variants]
  D --> E[Branching trail]
  E -->|return and branch| D
  D -->|missing control| F[Reshape]
  F --> B
  D --> G[Land: compare with hunch and reflect]
```

| Ask | Simulate | Land |
|---|---|---|
| ![Prompt and hunch form](docs/home.jpg) | ![Flock simulation with a map of visited settings](docs/flock.jpg) | ![Landing page comparing the hunch with the journey](docs/landing.jpg) |

Screenshots show bundled examples, driven by a script. Claude Code wrote these examples during development; the app did not generate them at runtime.

## Status

A prototype built with AI assistance (Claude Code). The generate and reshape path has been tested against a fake Claude endpoint, not yet a real model.

| Automated session | Moves | Distinct variants | Forks | Crashes detected |
|---|---|---|---|---|
| Jazz poster | 120 | 121 | 7 | 0 |
| Flock | 120 | 119 | 7 | 0 |
| Thesis week | 120 | 114 | 7 | 0 |

These were seeded random moves through the UI on the bundled examples, run once. They show capacity, not human use or benefit. The poster's title-size range was narrowed afterwards to stop clipping.

## Run

    npm install
    npm run dev

The three bundled examples were written by Claude Code during development and need no key. To generate instruments, copy `.env.example` to `.env`, add an Anthropic API key, and restart. Generation runs in the Vite dev server so the key stays out of the browser; a deployed build would need its own server.

## Design choices

| Concern | Choice |
|---|---|
| Cognitive offloading | Optional hunch before exploring. The landing page shows it beside where you ended up and asks what you learned. No model summarizes it for you. |
| Slop | The prompt forbids presetting a favourite or labelling a best option. Every control states the trade-off it exposes. |
| Oversight | Generated code is readable. Each instrument lists what it leaves out. |
| Agency | "Look around" shows nearby variants with the exact changes, unranked. Hold a control to keep it fixed. |
| Changing your mind | Moving from an old stop makes a branch, so no path is overwritten. Trails can be annotated, saved and reopened. |
| Evolving tool | Reshape adds dimensions mid-session. Surviving settings carry over and old versions stay on the trail. |

## How variants are counted

A variant is one distinct combination of settings in one version of an instrument, recorded when movement pauses for 350 ms. Revisits do not count again. Thumbnails you saw but did not land on are counted separately as "glimpsed".

## Safety of generated code

It runs in a sandboxed iframe with an opaque origin and a CSP that blocked a test `fetch`. The prompt forbids navigation, but nothing stops the frame navigating itself, which could leak settings. Thumbnails have no hang detection. The frame is removed if it stops answering for 8 seconds.

## Limits

- The hunch is sent to the model, which is asked to leave room to challenge it, so it is not an uncontaminated baseline.
- Blind spots are written by the same model that builds the instrument.
- The thesis example uses invented formulas, and counts work past midnight that its drawing cuts off.
- The flock does not measure grouping, and a revisited stop does not restore its exact simulation state.
- After a reshape, the landing page compares against that version's start, not the session's.
- A declined request may fall back to another model, and the app does not yet say which.
- There are no automated tests in the repo.

Generated instruments can be wrong or misleading, and nothing checks their models of the world. Whether gliding helps people think better is untested here; that needs a study.

## Possible safety fixes and improvements

Proposed work, roughly in priority order within each group. None of this is implemented yet.

### Safety fixes

| Gap today | Possible fix | How to check it |
|---|---|---|
| Frame can navigate itself and leak settings | Run generated code in a worker that emits a restricted drawing format, with no DOM; as an interim step, restrict frame destinations with a host-page CSP | Try links, forms, `location` and meta refresh; confirm no request leaves |
| The host checks which frame sent a message, but not its contents | Validate type, size and rate on the host; treat all readouts and errors as untrusted | Send malformed and flooding messages from a test instrument |
| Thumbnails have no hang detection | Give every frame a time limit and limit how many run at once | Put an endless loop in a thumbnail |
| Opening an imported trail runs the code inside it | Show the code and ask before running an imported trail | Import a trail with hostile code; confirm nothing runs before consent |
| Hunch is sent to the model without notice | Keep it local by default, with a clear opt-in to share | Inspect the request with sharing off and on |
| Fallback model is not disclosed | Record and show which model built each version | Simulate a fallback response |
| Generation has no rate or spending limit | Add a rate limit and budget; require sign-in before any deployment | Send requests past each limit |

### Honesty and evaluation

- **Independent checks:** have a separate reviewer, human or model, look for hidden assumptions, steering defaults and missing dimensions. A model reviewer can share the same blind spots.
- **Test the controls:** vary each control and flag those with no visible effect or with one end that always wins.
- **Provenance:** mark numbers and formulas as sourced, user-supplied or invented.
- **Real-model evaluation:** run a fixed prompt set, including adversarial prompts, and report every failure: crashes, dead controls, misleading models and refusals.
- **User study:** compare with a chat answer and a static tool. Measure the number and diversity of options considered, reasons for changing course, decision quality, and later performance without the tool. Variant count alone does not show better thinking.
- **Automated tests:** cover sandbox escapes, counting, branching, import and reshape in CI.

### Example and interface improvements

- Fix the thesis example's work past midnight, and replace its invented formulas or let people edit them.
- Measure grouping in the flock, and save simulation state so a stop restores exactly.
- Compare the landing page against the session's start, including after a reshape.
- Run a keyboard and screen-reader audit. Sandboxed drawings need text descriptions.

### Risks these would not remove

A convincing instrument can still frame the problem wrongly, and choosing which controls exist shapes what people consider. A sandbox limits what code can do; it does not make the instrument's model of the world true.

Code: `server/api.ts` (prompt and API call), `src/glider.ts` (schema, variants, trail), `src/Stage.tsx` (sandbox), `src/Flight.tsx` (exploration UI), `src/examples.ts`.
