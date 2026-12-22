# Gabarit: code rules

What the product is and why: [DESIGN.md](DESIGN.md). `src/orchestrator/` is the reference part: copy its shape.

Run `bun run check` before calling anything done. It runs oxfmt, oxlint, tsc and the tests. Rules marked **(lint)** fail it.

## Repos

Gabarit is two sibling repos under `~/Documents/GitHub/`. Work across both from either chat:

- `gabarit/` (https://github.com/farid-temuri/gabarit): the npm package, the stdio MCP client and orchestrator.
- `gabarit-backend/` (https://github.com/farid-temuri/gabarit-backend): the catalog Cloudflare Worker (`src/`, `migrations/`) and the Nuxt site (`web/`: public catalog and admin). Deployed at https://gabarit-backend.kushats.workers.dev.

## Runtime and tools

- Bun only. Use Bun APIs (`Bun.file`, `Bun.Glob`, `Bun.spawn`, `Bun.YAML`, `Bun.randomUUIDv7`…). No `node:` or Node builtin imports. **(lint: `gabarit/bun-only`)**
- Format with oxfmt, lint with oxlint. No Prettier or ESLint.
- New lint rules go in `lint/gabarit.plugin.ts` and `.oxlintrc.json`. That folder runs inside oxlint, so it is exempt from `bun-only`.

## One folder per part

Each part (service) lives in `src/<part>/`, with only these files:

```
src/<part>/
  <part>.ts              logic only
  consts.ts              constants
  types.d.ts             types
  utils.ts               helpers, including test helpers
  <part>.unit.test.ts    table tests
  <part>.beh.test.ts     behaviour tests
```

- Types live in `types.d.ts`. **(lint: `gabarit/types-in-dts`)**
- Top-level `SCREAMING_CASE` constants live in `consts.ts`. **(lint: `gabarit/consts-in-consts`)**
- Test helpers are utils: they go in `utils.ts`, not in a separate `*.story.ts` or `helpers.ts`.
- Parts talk to each other through imports of the other part's `<part>.ts`, never its internals. A part re-exports from its `<part>.ts` what others need (e.g. `SEARCH_LIMIT`).
- `src/index.ts` is the only entry point: it wires real deps into the parts and starts the process. No logic there.

## Dependency injection

- A part's class takes one `Deps` object (typed in its `types.d.ts`).
- Anything with side effects (spawning processes, network, clock, event sinks) is a dep, with the real one as the default.
- Tests swap deps: spies (`mock(realFn)`) to count calls, a listener to collect events.

## Comments

- No comments in code. **(lint: `gabarit/no-comments`)**
- Comments are allowed only in `utils.ts`, `consts.ts` and `*.d.ts`. Put contracts and invariants next to the type they describe.
- Deliberate simplifications and known limits go in DESIGN.md under "Known limits", not in code.

## Tests

Two kinds per part, next to the code:

- **Unit (`*.unit.test.ts`): tables.** `test.each([...rows])`, one input → one expected output. No story, no trace.
- **Behaviour (`*.beh.test.ts`): story, then assertions.**
  1. The story: play a realistic flow through the part (a `story()` helper from `utils.ts`).
  2. A blank line.
  3. Assertions on what happened along the way, not only the final result:
     - call counts and order (`toHaveBeenCalledTimes`, `mock.calls`)
     - event counts and order from the trace
     - invariants that must hold over every event (a value always equals or derives from another, every run ends exactly once, limits never exceeded)
- When a behaviour test fails, decide whether the test or the code is wrong before changing either. Reproduce a code bug with a failing story first, then fix.
