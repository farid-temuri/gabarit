# Gabarit

Railed agent skills behind one local MCP server.

A normal skill is a page of advice the model may or may not follow. A Gabarit skill is a **rail**: a fixed list of steps. Scripts do the parts code does better (reading files, filling forms, checking the result). The model does only the parts that need judgement, and its answer is checked against a schema before the run moves on. If a check fails, the run goes back to the model with the reason, up to 3 times.

The point is fewer turns. In a long session every turn re-reads the whole context, so cost grows with turns × context. Measured on a hard PDF form task with Claude Sonnet at 500k tokens of starting context, Anthropic's PDF skill took a median of 22 turns and 10M tokens, against 8 turns and 3.8M tokens with no skill. A rail aims to beat both at the same pass rate. The benchmark harness is in [`bench/`](bench/).

> Status: early (0.0.x). The engine, the signed skill store and the MCP tools work. The public skill catalog is not live yet, so for now you get one demo skill (`text_summarize`).

## Install

Requires [Bun](https://bun.sh) 1.3 or later. Add the server to your harness's MCP config:

```json
{
  "mcpServers": {
    "gabarit": { "command": "bunx", "args": ["gabarit"] }
  }
}
```

That works for Claude Code (`.mcp.json`), Cursor (`.cursor/mcp.json`) and any other client that starts MCP servers over stdio.

## How it works

The model always sees the same 4 tools, however many skills exist:

| Tool             | What it does                                                                     |
| ---------------- | -------------------------------------------------------------------------------- |
| `skill_search`   | Finds skills with a `grep -iE` pattern, e.g. `invoice.*total`                    |
| `skill_describe` | Shows a skill's input and steps                                                  |
| `skill_run`      | Starts a run. Script steps run right away; the run stops at the first model step |
| `skill_submit`   | Hands in the model's answer for that step. It's checked, then the run continues  |

Skills that recently worked for you are listed in the server's instructions, so the model can skip the search.

### Skills are fetched on demand, and only if signed

Gabarit ships without skills. When a search hit comes from the catalog, the first `skill_run` downloads that skill's version, checks its SHA-256 and checks its Ed25519 signature against the publisher key built into Gabarit. Only then does it unpack the skill to `~/.gabarit/skills/<name>@<version>/`. Anything tampered with or signed by another key is refused, and nothing is written to disk. Later runs use the local copy with no network.

TypeScript skill scripts run on the Bun that runs Gabarit, so they need nothing else. Python skills call `uv run`, so for now `uv` must be installed.

## Writing a skill

A skill is a folder with a `*.rails.yaml` file and its scripts:

```yaml
name: text_summarize
description: Summarize plain text in one sentence of at most 120 characters.
input:
  type: object
  properties:
    text: { type: string, minLength: 1 }
  required: [text]
steps:
  - id: stats
    kind: script
    run: [bun, scripts/stats.ts]
  - id: summary
    kind: model
    instructions: Write a one-sentence summary of context.input.text, at most 120 characters.
    schema:
      type: object
      properties:
        summary: { type: string, minLength: 1 }
      required: [summary]
  - id: verify
    kind: script
    run: [bun, scripts/verify.ts]
```

Here `verify.ts` checks the 120-character limit and sends the run back to the model if the summary is too long.

A script gets the run so far (`{ input, steps }`) as JSON on stdin and prints JSON on stdout. Printing `{"retry": "why"}` sends the run back to the last model step with that reason.

To try your own skills locally, point Gabarit at their parent folder with `GABARIT_SKILLS=/path/to/skills`.

## Configuration

| Variable              | Default                                       | Meaning                                                     |
| --------------------- | --------------------------------------------- | ----------------------------------------------------------- |
| `GABARIT_SKILLS`      | none                                          | Folder of local skill packs; alone, switches search to them |
| `GABARIT_CATALOG_URL` | `https://gabarit-backend.kushats.workers.dev` | Catalog backend to search and fetch skills from             |

When a catalog URL is set, each search sends the pattern and a one-line description of the need to it. The tool asks the model never to include file contents, names or personal data in that description. With no catalog URL, nothing leaves your machine.

## Development

```bash
bun install
bun run check
```

Design notes, decisions and benchmark findings are in [DESIGN.md](DESIGN.md). Code rules are in [CLAUDE.md](CLAUDE.md).

## License

MIT
