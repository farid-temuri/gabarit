# Gabarit

Railed agent skills, measured to beat the originals, delivered to every harness through one local MCP.

## Decisions so far

- **One engine (the orchestrator).** A stdio MCP server: a process the harness spawns, JSON-RPC over stdin/stdout, no port, exits with the session. Built with Bun, shipped as a single compiled binary (`bun build --compile`), so users need no runtime.
- **Skills are data, not engine code.** A skill = `rails.yaml` (steps) + `scripts/` + a dependency lock. New skill = new folder.
- **Packs.** Related skills share one folder, one lock, one venv (e.g. `pdf-pack` with fill-form, merge, extract-tables).
- **Rails.** The engine owns the state. Step kinds:
  - `script`: run a subprocess, it prints JSON and exits.
  - `model`: return instructions + output schema; validate the model's answer; on failure, return the error and retry (bounded).
- **Context stays flat.** Always-on tools only: `skill_search`, `skill_describe`, `skill_run`, `skill_submit`. Optional pinned skills (≤5) exposed as direct tools.
- **On demand.** Skill bundles are fetched on first use into `~/.gabarit/skills/<name>@<version>/`; Python deps via `uv sync --frozen` into a per-pack `.venv`. Bundles are signed and hash-pinned; first run of a skill asks the user.
- **Standalone export.** Same engine compiled with one pack embedded. Not a separate orchestrator.
- **Proof.** Every railed skill ships only if it beats the original skill on a fixed task set (with vs without, pinned model, repeated runs).

## Prior art to track

- Skill catalogs over MCP (search then load): Chainguard Public Skills MCP, tech-leads-club agent-skills MCP, Skillselion, skill-retrieval-mcp. They serve prose only.
- Skills over MCP extension (SEP-2640): align with it rather than inventing a protocol.
- Rails engines: Contentful skill-kit (closest), dfa-mcp-server.
- Benchmarks: SkillsBench, SWE-Skills-Bench (most public skills add ~nothing), NVIDIA SkillEvaluator.

## First milestone: the orchestrator

1. Bun stdio MCP exposing the four tools.
2. Load skills from a local folder (no fetching yet).
3. Rails runner: `script` and `model` steps, schema validation, bounded retries.
4. One tiny example skill to exercise it end to end in Claude Code.

## Known limits (deliberate, for now)

- Skills load from a local folder only; on-demand fetching is the next milestone.
- Search is keyword overlap; switch to embeddings when benchmarks show misses.
- Runs live in memory and end with the session.
- "Recently worked" counts runs whose rails finished, not runs the user was happy with. Failures are not counted against a skill yet.
- The recent list is built once, when the server starts: a skill that succeeds mid-session shows up from the next session.
- Usage lives in `~/.gabarit/usage.json`; two sessions writing at once means the last write wins.
- Search is a grep -iE pattern over names and descriptions, ranked by hit count (name hits weigh 3). No synonyms or embeddings.
- Every search reports `{query, need, results}` to a `track` dep that drops it for now. Searches with no results show what to build next. Before it sends anywhere (PostHog), it needs an opt-out and a clear note to users that `need` leaves their machine.

## Code rules

See [CLAUDE.md](CLAUDE.md).
