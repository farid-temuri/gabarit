import { BUDGET_USD_PER_RUN, EXTRA_PATH, MODEL, SKILLS_DIR, TASK_SKILL, TIMEOUT_MS, TOOLS } from "./consts.ts";
import { filler, withContext } from "./context.ts";
import { metrics } from "./metrics.ts";
import type { Row } from "./types";

const [
  tasksArg = Object.keys(TASK_SKILL).join(","),
  seedsArg = "1",
  parallelArg = "5",
  contextArg = "0",
  armsArg = "skill",
] = Bun.argv.slice(2);
const contexts = contextArg.split(",").map(Number);
const arms = armsArg.split(",") as Row["arm"][];
const tasks = tasksArg.split(",");
const seeds = seedsArg.includes("-")
  ? Array.from(
      { length: Number(seedsArg.split("-")[1]) - Number(seedsArg.split("-")[0]) + 1 },
      (_, i) => Number(seedsArg.split("-")[0]) + i,
    )
  : seedsArg.split(",").map(Number);
const out = `${import.meta.dir}/runs/${new Date().toISOString().replace(/[:.]/g, "-")}`;
const py = `${import.meta.dir}/.venv/bin/python`;
const env = { ...Bun.env, PATH: [...EXTRA_PATH, Bun.env.PATH].join(":") };

const sh = async (cmd: string[], cwd?: string) => {
  const p = Bun.spawn(cmd, { cwd, env, stdout: "pipe", stderr: "pipe" });
  const [o, e, code] = await Promise.all([p.stdout.text(), p.stderr.text(), p.exited]);
  if (code !== 0) throw new Error(`${cmd.join(" ")} failed: ${e.slice(-500)}`);
  return o;
};

async function one(task: string, seed: number, contextK: number, arm: Row["arm"]) {
  const dir = `${out}/${task}-${seed}-c${contextK}-${arm}`;
  const work = `${dir}/work`;
  const expected = `${dir}/expected.json`;
  const script = `${import.meta.dir}/tasks/${task}.py`;
  await sh([py, script, "gen", work, String(seed), expected]);
  await sh(["mkdir", "-p", `${work}/.claude/skills`]);
  if (arm === "skill" && !SKILLS_DIR) throw new Error("set GABARIT_BENCH_SKILLS to the folder with Anthropic's skills");
  if (arm === "skill") await sh(["cp", "-R", `${SKILLS_DIR}/${TASK_SKILL[task]}`, `${work}/.claude/skills/`]);
  const prompt = withContext(await filler(contextK), await Bun.file(`${work}/TASK.md`).text());
  const started = Date.now();
  const proc = Bun.spawn(
    [
      "claude",
      "-p",
      "--setting-sources",
      "project",
      "--model",
      MODEL,
      "--allowedTools",
      TOOLS,
      "--max-budget-usd",
      String(BUDGET_USD_PER_RUN),
      "--output-format",
      "stream-json",
      "--verbose",
    ],
    {
      cwd: work,
      env,
      stdin: new Blob([prompt]),
      stdout: Bun.file(`${dir}/transcript.jsonl`),
      stderr: Bun.file(`${dir}/stderr.txt`),
    },
  );
  const timer = setTimeout(() => proc.kill(), TIMEOUT_MS);
  await proc.exited;
  clearTimeout(timer);
  const m = metrics(await Bun.file(`${dir}/transcript.jsonl`).text());
  const graded = JSON.parse(await sh([py, script, "grade", work, expected]));
  const row: Row = {
    task,
    seed,
    pass: graded.pass,
    detail: graded.detail,
    context_k: contextK,
    arm,
    ...m,
    wall_s: m.wall_s || Math.round((Date.now() - started) / 1000),
  };
  console.log(
    `${row.pass ? "PASS" : "FAIL"} ${task}#${seed} c${contextK}k ${arm} ${(row.tokens_total / 1000).toFixed(0)}k tok ${row.turns}t ${row.wall_s}s $${row.cost_usd.toFixed(2)} skill=${row.skill_used} | ${row.detail.slice(0, 90)}`,
  );
  return row;
}

const jobs = tasks.flatMap((t) =>
  seeds.flatMap((s) => contexts.flatMap((c) => arms.map((a) => [t, s, c, a] as const))),
);
const rows: Row[] = [];
const workers = Array.from({ length: Number(parallelArg) }, async () => {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    try {
      rows.push(await one(job[0], job[1], job[2], job[3]));
    } catch (e) {
      console.log(`ERROR ${job[0]}#${job[1]} c${job[2]}k ${job[3]}: ${(e as Error).message.slice(0, 300)}`);
    }
  }
});
await Promise.all(workers);
await Bun.write(`${out}/results.json`, JSON.stringify(rows, null, 2));
console.log(`${rows.length} runs → ${out}\nbun report.ts for the summary`);
