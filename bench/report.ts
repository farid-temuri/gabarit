import { metrics } from "./metrics.ts";
import type { Row } from "./types";

const root = `${import.meta.dir}/runs`;
const rows: Row[] = [];
for await (const rel of new Bun.Glob("*/results.json").scan({ cwd: root })) {
  const runDir = `${root}/${rel.split("/")[0]}`;
  for (const r of await Bun.file(`${root}/${rel}`).json()) {
    const name = r.context_k === undefined ? `${r.task}-${r.seed}` : `${r.task}-${r.seed}-c${r.context_k}-${r.arm}`;
    const t = Bun.file(`${runDir}/${name}/transcript.jsonl`);
    if (!(await t.exists())) continue;
    rows.push({ ...r, context_k: r.context_k ?? 0, arm: r.arm ?? "skill", ...metrics(await t.text()) });
  }
}

const median = (xs: number[]) => {
  const s = xs.toSorted((a, b) => a - b);
  if (!s.length) return 0;
  const mid = Math.floor((s.length - 1) / 2);
  return (s[mid] + s[s.length - 1 - mid]) / 2;
};
const p90 = (xs: number[]) => xs.toSorted((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * 0.9))] ?? 0;
const k = (n: number) => `${(n / 1000).toFixed(0)}k`;

const header =
  "| Group | Runs | Pass | Tokens total (median) | Fresh in | Out | Turns | Tool calls | Wall s (median / p90) | Model s | Cost (median / total) |\n" +
  "|---|---|---|---|---|---|---|---|---|---|---|";
const line = (name: string, g: Row[]) =>
  `| ${name} | ${g.length} | ${g.filter((r) => r.pass).length}/${g.length} | ${k(median(g.map((r) => r.tokens_total)))} | ` +
  `${k(median(g.map((r) => r.tokens_in)))} | ${k(median(g.map((r) => r.tokens_out)))} | ${median(g.map((r) => r.turns))} | ` +
  `${median(g.map((r) => r.tool_calls))} | ${median(g.map((r) => r.wall_s)).toFixed(0)} / ${p90(g.map((r) => r.wall_s)).toFixed(0)} | ` +
  `${median(g.map((r) => r.api_s)).toFixed(0)} | $${median(g.map((r) => r.cost_usd)).toFixed(2)} / $${g.reduce((a, r) => a + r.cost_usd, 0).toFixed(2)} |`;

const tasks = [...new Set(rows.map((r) => r.task))].toSorted();
const compare = tasks.flatMap((t) => {
  const g = rows.filter((r) => r.task === t);
  const yes = g.filter((r) => r.skill_used);
  const no = g.filter((r) => !r.skill_used);
  return yes.length && no.length ? [line(`${t}: skill`, yes), line(`${t}: no skill`, no)] : [];
});
const loaded = rows.filter((r) => r.context_k > 0 || r.arm === "noskill");
const cells = [...new Set(loaded.map((r) => `${r.task}|${r.context_k}|${r.arm}`))].toSorted();
const byContext = cells.map((c) => {
  const [t, ctx, arm] = c.split("|");
  return line(
    `${t} @ ${ctx}k, ${arm === "skill" ? "skill installed" : "no skill"}`,
    loaded.filter((r) => `${r.task}|${r.context_k}|${r.arm}` === c),
  );
});
const out = [
  "# Benchmark report",
  "",
  `${rows.length} runs. Tokens total = fresh input + cached input + output: everything the model processed.`,
  "",
  "## By task",
  "",
  header,
  ...tasks.map((t) =>
    line(
      t,
      rows.filter((r) => r.task === t),
    ),
  ),
  line("**all**", rows),
  "",
  "## Skill loaded vs not (same tasks)",
  "",
  header,
  ...compare,
  line(
    "**all: skill**",
    rows.filter((r) => r.skill_used),
  ),
  line(
    "**all: no skill**",
    rows.filter((r) => !r.skill_used),
  ),
  "",
  "## Starting context and skill installed (controlled)",
  "",
  header,
  ...byContext,
  "",
].join("\n");
await Bun.write(`${import.meta.dir}/REPORT.md`, out);
console.log(out);
