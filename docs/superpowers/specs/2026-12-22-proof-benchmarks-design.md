# Proof benchmarks: scored, isolated, published

Date: 2026-12-22. Status: design, waiting for Farid's approval. Pilot: one tool, `pdf-merge`.

## 1. Intent

Every Gabarit tool page shows public proof: how it scored on checkable scenarios against plain Claude and the
best competing skill, how long it took, how much context and money it used, on which model, with every run's raw
files downloadable. The claim the page supports is relative: **same or better score, less time and context**.
Earlier runs (DESIGN.md findings, 2026-12-19) showed Sonnet passes hard document tasks without any skill, so a
tie on score with a large saving on tokens and time is a win and must read as one.

This has to scale to 100+ tools, so the harness is a kernel: adding a tool means adding scenarios, not code.

Nothing past the pilot is built until Farid approves its depth, its points and its page.

## 2. Goals, non-goals, anti-goals

Goals

- A points system where every point comes from a script check of the outcome.
- Three arms per scenario: Gabarit tool, plain Claude, best competitor (for PDF: Anthropic's `pdf` skill).
  10 runs per scenario per arm.
- Runs in an isolated environment that holds nothing personal and cannot be affected by the host's config.
- Every run's raw output kept, so scores can be recomputed when rules change, without new runs.
- Results published: summary on the tool page, every run's files downloadable.

Non-goals

- Scoring the process. Extra steps, retries, reading docs: all fine. Process is recorded, never scored.
- An LLM judge.
- More than one tool before approval.

Anti-goals (failure even if it works)

- Anything that lets the Gabarit arm win by setup rather than by the tool: a different prompt, different libraries,
  a warmer cache, a better time slot, hand-picked runs.
- Personal data (paths, username, CLAUDE.md, memory, plugins, tokens) in a run or in what was published, or able to
  influence a run.
- Scores that can only be reproduced on Farid's machine.

## 3. Objectivity rules

Each is enforced by the harness, not by discipline.

1. **Same everything except the arm.** One container image for all arms (same CLI version, Python libraries, system
   tools). Same TASK.md prompt, which never names a tool. The only difference: the Gabarit arm has the Gabarit MCP
   in `.mcp.json`; the competitor arm has its skill in `.claude/skills/`; plain has neither. Each arm must discover
   its tool itself; whether it did is recorded (`tool_used`).
2. **Pinned.** Exact model ID (`claude-sonnet-5-5`, not the `sonnet` alias), Claude Code version, image digest,
   competitor skill commit, Gabarit tool version, harness and grader git commit. All go into the published plan.
3. **Pre-registered.** Before any run, the harness writes `plan.json` (scenarios, seeds, arms, run count, all pins,
   rubric version and a hash of the grader code) and uploads it. Results attach to it. The page shows planned
   vs. completed; a run that crashed, timed out or was killed counts as score 0 and stays visible. No reruns of single
   runs; a new attempt is a new plan.
4. **Shuffled.** All jobs of a plan run in one shuffled order (seed in the plan), so every arm shares the same time
   windows and API load.
5. **Graders frozen and tested first.** Each scenario ships a self-test: a correct output must score 100%, and each
   known-bad output (wrong order, missing page, extra bookmark, stamped page, …) must lose exactly the points it should.
   The plan refuses to start if a self-test fails.
6. **The agent never sees the answer.** `expected.json` is written outside the container's mount; grading runs on the
   host after the container exits.
7. **Same seeds per arm.** Run i of every arm gets the same generated inputs.
8. **Report spread, not best.** Median and p90 for time, tokens, context, cost; full-marks count; mean score.

## 4. Isolation

Built 2026-12-22 as a macOS sandbox, not Docker: Docker Desktop on this Mac (20.10, 2023) had broken DNS and did not
come back after restarts. The sandbox gives the same guarantees for what matters here:

- `bench/sandbox/setup.sh` builds the toolchain outside the home folder, in `/private/tmp/gabarit-bench`: a copy of
  the pinned Claude Code binary, bun, a Python venv with the libraries Anthropic's `pdf` skill expects (pip freeze goes
  into the plan), the Gabarit source and skills, the competitor skill at its pinned commit.
- Each run gets its own folder `/private/tmp/gabarit-bench/jobs/<plan>-<job>/{work,home,tmp}` and runs under
  `sandbox-exec` with `bench/sandbox/profile.sb`: no reads or writes under `/Users`, none in other runs' folders, user
  and group names unresolvable (`ls -l` shows 501), `hostname` refused. `env -i`: only `HOME`, `TMPDIR`, `PATH`,
  `USER=bench`, `LANG` and the token.
- `claude -p --setting-sources project --strict-mcp-config`, so only the run's own MCP config loads.
- Known gap: the computer name stays reachable through `scutil` (configd, which the network needs). The publish guard
  blocks any plan whose files contain it or its words.
- **Catalog (my call):** the Gabarit arm searches a frozen snapshot of the whole public catalog, taken at plan time
  and baked into the image (its hash goes into the plan). Not a catalog holding only `pdf-merge` (finding it would be
  trivial), not the live one (results would depend on that day's catalog, and bench searches would pollute the
  production stats).
- **Libraries and network (my call):** the image carries what Anthropic's `pdf` skill expects (pypdf, pdfplumber,
  reportlab, qpdf, poppler-utils) for every arm. The network stays open, as in real use; installs made during a run
  are recorded as a diagnostic.
- **Limits (my call), pinned in the plan:** 15 minutes wall time and $5 per run, no turn cap. A run that hits a limit
  scores 0 and stays visible.
- Gabarit tool bundle and competitor skill are installed in the image ahead of time (both arms start warm), so
  download time is not measured for either.
- Auth: Farid's Claude subscription, no API key. Before each run the harness reads the current access token from the
  macOS Keychain item `Claude Code-credentials` and passes it to the container only as `CLAUDE_CODE_OAUTH_TOKEN`. It
  never prints it, never writes it to `/work` and never passes the refresh token, so the Mac's own login keeps
  refreshing normally. Tested 2026-12-22: `claude -p` from an empty `HOME` logs in this way. If the token has under
  20 minutes left, the harness pauses new runs until the Mac's Claude Code has refreshed it.
- Rate limits: when a run hits the plan's usage limit, the harness pauses and retries it later; it is not scored as a
  failure. Only runs that end for any other reason count.
- Cost on the page is labelled "API-equivalent cost": the `total_cost_usd` that `claude -p` reports. Nobody pays it
  on a subscription; it is a yardstick that is the same for all three arms.
- **Publish guard** (a check, not redaction): before upload, every file of the bundle is scanned, case-insensitively,
  for the home path, username, git email, computer name and its words, token prefixes. Any hit blocks the whole plan.

## 5. Points system

Each scenario's `grade(work, expected)` returns items:

```json
{ "id": "order-report-2-5", "points": 2, "ok": true, "detail": "pages 3–6 are report p2–p5" }
```

plus a list of **unasked changes** found (`["bookmark 'Contents' not asked", "page 4 text differs from source"]`)
and a **gate** (`deliverable opens`, `inputs untouched`).

Score, computed by one shared function for every tool:

- Gate failed → 0.
- `raw = earned / max`, where `max` = sum of all item points.
- Any unasked change → `score = raw × 0.5` (once, it does not stack).
- `full_marks` = raw is 1 and no unasked change.

The tool page's success rate is the full-marks rate. Mean score is shown next to it.

Unasked changes are found by comparing the deliverable with what the inputs plus the instructions predict, in the
spirit of `unchangedExcept` in lcp-frontend-monorepo `apps/cms-agent/eval/rubric.ts`. Scratch files the agent leaves
in `/work` are ignored; only the deliverable is judged.

**Rescore.** `bench rescore <plan>` reruns the current graders on stored outputs and publishes a new rubric version
next to the old one. Runs are never re-executed for a rule change. The page shows the latest rubric version and
links to earlier ones.

## 6. Metrics (recorded, never scored)

From the stream-json transcript: wall time, model time, turns, tool calls, fresh input, cached input, output and
thinking tokens, total tokens, **peak context** (largest input+cache of any single model call: "context used"),
cost in USD, how it ended, `tool_used`.

## 7. Pilot: `pdf-merge`

### The tool

A railed skill `pdf-merge` in `skills/pdf-pack/`:

1. `inspect` (script): per input file, page count, size, rotation, first text line, form fields, outline.
2. `plan` (model): the merge spec as JSON under a schema: ordered list of `{file, pages, rotate}`, optional
   `title`, `bookmarks: [{title, page}]`.
3. `merge` (script): writes the output.
4. `verify` (script): reads the output back and checks it against the spec (page count, each page's source by text,
   rotation, bookmarks, metadata). On a mismatch it returns `retry` with the difference.

Scripts are TypeScript bundled with `bun build` into self-contained files using `pdf-lib`, so the pack needs no
Python venv. The engine has no venv support yet; that stays a later milestone.

### Scenarios (3 × 10 runs × 3 arms = 90 runs, roughly $20–40)

Every source page carries a unique hidden marker text, so the grader identifies each output page's origin.

| Scenario           | What the task says                                                                                                                                                                                    | Items (points)                                                                                                                                                |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pdf-merge-order`  | Merge 4 PDFs in the order written in `order.txt` (not alphabetical). Set the document title to "<given>".                                                                                             | right page sequence 4, title exact 1                                                                                                                          |
| `pdf-merge-ranges` | Cover first, then only pages 2–5 of the report, then the appendix without its blank last page. One scanned page is sideways: make it upright. Add a bookmark per part with the given titles.          | cover first 1, report 2–5 in order 2, blank page dropped 1, rest in order 2, sideways page upright 1, bookmark titles 2, bookmarks point to the right pages 2 |
| `pdf-merge-forms`  | Merge two filled forms whose field names collide (both have `name`, `date`) and a Letter-size page among A4s. Keep both forms' values visible and editable; keep page sizes. Add a bookmark per form. | form A values intact 2, form B values intact 2, fields still editable 1, page sizes kept 1, bookmarks 2                                                       |

Unasked changes the PDF graders detect: extra or missing pages beyond the asked ones; any output page whose text,
size or rotation differs from its source page beyond what was asked (catches added page numbers, stamps, resizes);
bookmarks not asked for; metadata keys set beyond those asked (library defaults `Producer`, `Creator`,
`CreationDate`, `ModDate` allowed); added annotations or form fields. In `pdf-merge-forms`, renaming colliding fields is allowed (my call: keeping
both forms editable needs it); a field counts as unasked only if it is not one of the inputs' fields, renamed or not.

Gates: `merged.pdf` exists and opens; input files byte-identical to what `gen` wrote.

### The page

A "Proof" section on `/skills/pdf-merge`:

```
Proof · claude-sonnet-5-5 · 3 scenarios × 10 runs × 3 setups · rules v1 · plan 2026-12-2x
                     full marks  score  time (median)  peak context  tokens   cost
Gabarit pdf-merge    ..../30     ..%    ..s            ..k           ..k      $..
Anthropic pdf skill  ..../30     ..%    ..s            ..k           ..k      $..
Plain Claude         ..../30     ..%    ..s            ..k           ..k      $..
▸ by scenario   ▸ by rule item (how often each was earned)   ▸ all 90 runs
  each run: score, items, time, tokens · transcript.jsonl · grade.json · expected.json · inputs · merged.pdf
Method: same image, same prompt, shuffled order, plan published before runs, graders open source (link to commit).
```

## 8. Storage and publishing

- Run files go to a GitHub release of the public gabarit repo, one per plan: tag `proof-<plan id>`, prerelease, one
  asset per file named `<job>--<file>` (transcript.jsonl, result.json, expected.json, stderr.txt, work.zip without the
  copied competitor skill), plus plan.json and summary.json. Cloudflare R2 was the first choice; it is not enabled on
  the account (needs a dashboard click). The site's `/proofs/<plan>/<job>/<file>` route streams the asset inline.
- **D1** tables `proofs` and `proof_runs` hold the plan, summary and one row per run. `POST /proofs` with the admin
  token writes them; posting the same plan again (a rescore) replaces its summary and runs.
- The tool page shows the newest proof; `/proofs/<plan>` lists every run with links to its files.

## 9. Kernel layout (for 100 tools)

- `bench/` in gabarit: the runner (`plan`, `run`, `grade`, `rescore`, `publish`), the Docker image definition,
  the shared Python `score.py` (score, unasked, gate) and per-domain check helpers (`pdf.py` first).
- Per tool, next to its pack: `skills/<pack>/bench/<scenario>.py` with `gen`, `grade`, `selftest`, and a
  `competitor` entry (which skill or MCP, pinned commit).
- Helpers grow per domain only when a second tool of that domain needs them.

## 10. Naming (proposal, for approval with the pilot)

`<domain>-<verb>[-<qualifier>]`, kebab-case.

- Domains come from a closed list, one word per thing: `pdf`, `docx`, `xlsx`, `pptx`, `image`, `video`, `audio`,
  `csv`, `json`, `text`, `web`, `git`, … (`image`, never `photo`).
- Verbs are specific: `merge`, `split`, `fill`, `extract`, `redact`, `compress`, `ocr`, `sign`, `compare`, `edit`.
  No `manipulate` or `process`.
- Conversions: `<from>-to-<to>` (`docx-to-pdf`).
- Qualifier only when it is the real difference (`image-edit-no-genai`).
- `text_summarize` becomes `text-summarize` when it is next released.

## 11. Approaches considered

- **Chosen: extend the current bench into a kernel**, Python graders (the document libraries live there), TS
  runner. Storage in R2 + D1 behind the existing Worker.
- Declarative YAML scenarios with generic checkers: cheaper per scenario later, but the checker library becomes its own
  product before patterns are known. Revisit after ~10 tools.
- All-TypeScript: matches repo rules, but weak libraries for checking documents.
- Results in a git repo: auditable history, but transcripts make it heavy fast.

## 12. Left to the builder

Exact item weights within a scenario; the marker technique (invisible text vs. tiny white text); Dockerfile base
image; how `tool_used` is detected for the Gabarit arm (a `skill_run` call naming the tool); parallelism (default 5).

## 13. Decisions (Farid, 2026-12-22)

- Results may be published to production; no preview step.
- Scenarios are real user flows, worded as users word them, not invented puzzles. Flows are mined from public data:
  WildChat-1M (real assistant requests, ODC-BY) for wording and frequency, Super User / Stack Overflow and library issue
  trackers for pitfalls. Each flow carries its frequency and source links. Farid approves each domain's flow list once.
- Approving the published pilot page approves depth (~4 flows per tool), the points rule and the page for all tools.
- The list of 100 tools: drafted by domain, ordered by script-checkable results where plain Claude fails or wastes
  most; approved once.
- Win: mean score ≥ best other arm − 5 points AND median time or peak context ≤ 0.7× the best other arm's. A tool that
  does not win is not released; its results are published on a public "didn't make it" list.
- Competitor: the most-installed skill or MCP for the domain at plan time (skills.sh, MCP registry), pinned; none →
  two arms, stated on the page.
- Model: Sonnet 5.5 for all; Haiku 5.5 added later as a second row for promising tools. Fresh context only for now;
  long-session runs later, for winners only.
- Runs go around the clock, 3 in parallel, pausing on plan limits.
- Re-run a tool's proof on each of its releases; re-run all on a model change; old results stay browsable.
- Per-pack Python (uv) support is added to the engine when the first tool needs it.
- Claude may commit and push to main in both repos, apply D1 migrations, deploy the Worker, create the R2 bucket,
  release tools and start Docker, stopping only for the pilot page approval and each domain's flow list.
- Naming: `<domain>-<verb>[-<qualifier>]` from a closed vocabulary, as in section 10.
