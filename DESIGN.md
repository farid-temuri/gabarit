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

- Proof runs use a macOS sandbox (bench/sandbox), so they only run on a Mac. The computer name stays reachable
  inside it; the publish guard blocks any plan that printed it.
- Proof run files are GitHub release assets (one release per plan, under 1000 assets): R2 is not enabled yet.

## Code rules

See [CLAUDE.md](CLAUDE.md).

## Findings

### 2026-12-19: Anthropic document skills baseline (bench/)

5 tasks × 8 seeds, Sonnet 5.5, Anthropic's own skill installed as a project skill, graded by scripts (graders self-tested
against correct and broken outputs). Result: 39/40 pass. The one failure was a grader false negative (answers stored as
FreeText annotations, which the grader did not read), so effectively 40/40. About $0.15–0.40 and 5–19 turns per run.
The model loaded the skill by itself in 38/40 runs.

| Task                                                         | Pass                            |
| ------------------------------------------------------------ | ------------------------------- |
| DOCX: 12 redlines as tracked changes, fragmented runs        | 8/8                             |
| PDF: 36-field fillable form, cryptic IDs, format conversions | 8/8                             |
| PDF: flat form, text inside 16 boxes                         | 8/8 (one grader false negative) |
| PPTX: template fill, 5–14 items, 4 per slide                 | 8/8                             |
| XLSX: change 10 inputs, everything else untouched            | 8/8                             |

Conclusion: at this difficulty, Sonnet plus Anthropic's skills already solves these tasks. Gaps visible when reading the
skills (prose rules, no read-back) did not turn into failures. No room for a 10x pass-rate gain here.

### 2026-12-19: hard versions, same setup (Sonnet 5.5, Anthropic skill installed)

| Task (hard)                                                                                              | Pass | Skill loaded |
| -------------------------------------------------------------------------------------------------------- | ---- | ------------ |
| DOCX: 40 clauses, ~33 inline redlines + 4 clause deletions + 3 inserted paragraphs, by clause number     | 8/8  | 7/8          |
| PDF: 69-field fillable form, 3 pages, repeated sections with identical labels, reverse order, blank rows | 8/8  | 4/8          |
| PDF: flat form, 53 boxes, 2 columns, 2 pages, boxes sized so text must shrink                            | 8/8  | 8/8          |
| PPTX: 25–34 items regrouped by category, two-box slots, per-category slides, template slide removed      | 8/8  | 8/8          |
| XLSX: 22 changes on 3 sheets in finance wording (bps, $k, "USD 850 thousand", years→months)              | 8/8  | 2/8          |

40/40 pass, $6.85 total. The model often did not load the skill at all and still passed (XLSX 2/8, PDF form 4/8):
for these formats Sonnet with code execution does not need the skill. Conclusion: document-format tasks are not where
a 10x pass-rate gain lives for frontier models. Next candidates need a knowledge or tooling gap, not a precision gap.

### 2026-12-19: starting context × skill installed (controlled), hard PDF form, Sonnet 5.5

Each run starts with 250k or 500k tokens of earlier "session" (real code and docs), then the task. Skill installed or not,
assigned, not chosen by the model. All 13 runs passed.

| Starting context | Setup           | Runs | Tokens processed (median) | Turns | Wall s | Cost (median) |
| ---------------- | --------------- | ---- | ------------------------- | ----- | ------ | ------------- |
| 250k             | no skill        | 3    | 1.93M                     | 7     | 26     | $1.64         |
| 250k             | Anthropic skill | 4    | 4.75M                     | 19    | 40     | $2.02         |
| 500k             | no skill        | 3    | 3.78M                     | 8     | 25     | $3.27         |
| 500k             | Anthropic skill | 3    | 9.98M                     | 22    | 49     | $3.99         |

- Tokens processed ≈ turns × context: they double from 250k to 500k, and the skill's extra turns multiply them by ~2.6x.
- The skill costs only ~20% more money: most of each run's cost is writing the starting context to the cache once,
  which in a real session would already be paid. The marginal cost of a skill call in a long session follows tokens.
- No fixed turn target: the model decides how many turns it takes. A railed skill can only shorten the path. The
  claim to measure is relative: same task, same starting context, same pass rate, fewer turns and tokens than both
  Anthropic's skill (22 turns, 10M at 500k) and no skill (8 turns, 3.8M).

### 2026-12-22: proof pipeline dry run, pdf-merge, 4 flows × 1 run × 3 setups (Sonnet 5.5)

All 12 runs scored full marks: plain Claude merges, interleaves duplex scans, fixes EXIF rotation and adds bookmarks in
8–23 s. Anthropic's pdf skill was never loaded. The Gabarit tool was used in 2 of 4 runs; in one the model loaded
skill_run but not skill_submit (Claude Code loads MCP tools on demand), answered the plan step through skill_run, got
"bad input" twice and finished with Python. Fixed: the server instructions name the whole cycle, and every reply that
waits for a step says to answer with skill_submit. The run also showed `ls -l` printing the host username: the sandbox
now blocks name lookups. Having the Gabarit MCP installed costs context even when unused (62k → 108k tokens on the
folder flow). Conclusion so far: at this depth Sonnet needs no tool for PDF merging; a win has to come from speed and
context, or from harder flows.

### 2026-12-22: pdf-merge pilot, published (4 flows × 10 runs × 3 setups, Sonnet 5.5)

https://gabarit-web.kushats.workers.dev/skills/pdf-merge. Full marks: Gabarit 39/40, Anthropic pdf skill 39/40, plain
Claude 40/40; the two misses were model calls that stalled until the 15-minute limit. Median time 16 s / 10 s / 11 s,
peak context 26k / 21k / 21k. The Gabarit tool was used in 40/40 runs, the Anthropic skill in 11/40. Nothing unasked
was added in any run. Verdict: did not make it. Every flow is solved by plain Sonnet in one short script; the rails add
about four round trips (search, describe, run, submit) and no score.
