import {
  LIMIT_BACKOFF_MS,
  LIMIT_PATTERN,
  PROOF_ARMS,
  PROOF_BUDGET_USD,
  PROOF_DIR,
  PROOF_MAX_ATTEMPTS,
  PROOF_MODEL,
  PROOF_PARALLEL,
  PROOF_RUNS_PER_ARM,
  PROOF_TIMEOUT_S,
  PROOF_TOOLS,
  PY,
  ROOT,
  RUBRIC_VERSION,
  SANDBOX,
  TOOLS_UNDER_TEST,
} from "./consts.ts";
import { metrics } from "./metrics.ts";
import type { Arm, Grade, Job, JobResult, Plan } from "./types";
import { freshToken, hashFiles, median, p90, privatePatterns, sh, shuffle, sleep, toolUsed } from "./utils.ts";

const scenarioFile = (tool: string, name: string) => `${import.meta.dir}/scenarios/${tool}/${name}.py`;
const planDir = (id: string) => `${PROOF_DIR}/${id}`;
const jobDir = (plan: Plan, job: Job) => `${planDir(plan.id)}/${job.id}`;
const readPlan = async (id: string): Promise<Plan> => Bun.file(`${planDir(id)}/plan.json`).json();
const flag = (name: string) => Bun.argv.includes(`--${name}`);
const opt = (name: string, def: string) => {
  const i = Bun.argv.indexOf(`--${name}`);
  return i > 0 ? Bun.argv[i + 1] : def;
};

async function makePlan(tool: string) {
  const t = TOOLS_UNDER_TEST[tool];
  if (!t) throw new Error(`no tool ${tool} in TOOLS_UNDER_TEST`);
  const dirty = await sh(["git", "status", "--porcelain", "--", "bench", "skills", "src"], { cwd: ROOT });
  if (dirty && !flag("dirty")) throw new Error(`commit first, a plan pins a commit:\n${dirty}`);
  for (const s of t.scenarios) {
    const out = await sh([PY, scenarioFile(tool, s), "selftest"], { cwd: `${import.meta.dir}/scenarios/${tool}` });
    console.log(`selftest ${s}: ${out.split("\n").length} checks ok`);
  }
  await sh(["bun", "scripts/build-pack.ts", t.pack], { cwd: ROOT });
  console.log(await sh(["sh", "bench/sandbox/setup.sh"], { cwd: ROOT }));
  const freeze = await Bun.file(`${SANDBOX}/pip-freeze.txt`).text();
  const runs = Number(opt("runs", String(PROOF_RUNS_PER_ARM)));
  const arms = opt("arms", PROOF_ARMS.join(",")).split(",") as Arm[];
  const orderSeed = Math.floor(Math.random() * 2 ** 31);
  const jobs: Job[] = t.scenarios.flatMap((scenario) =>
    Array.from({ length: runs }, (_, i) => i + 1).flatMap((seed) =>
      arms.map((arm) => ({ id: `${scenario}-${seed}-${arm}`, scenario, seed, arm })),
    ),
  );
  const p: Plan = {
    id: `${new Date().toISOString().slice(0, 10)}-${tool}-${Bun.randomUUIDv7().slice(-8)}`,
    created_at: new Date().toISOString(),
    tool,
    tool_sha256: await hashFiles(`${ROOT}/${t.pack}`, "**/*.{yaml,ts,js}"),
    git_commit: (await sh(["git", "rev-parse", "HEAD"], { cwd: ROOT })) + (dirty ? "+dirty" : ""),
    model: PROOF_MODEL,
    claude_version: await sh([`${SANDBOX}/bin/claude`, "--version"]),
    runtime: {
      kind: "macos-sandbox",
      sha256: (await hashFiles(`${import.meta.dir}/sandbox`, "*")) + ":" + Bun.hash(freeze).toString(16),
      python: freeze.replaceAll("\n", " ").trim(),
    },
    competitor: t.competitor,
    arms,
    scenarios: await Promise.all(
      t.scenarios.map(async (name) => ({
        name,
        sha256: await hashFiles(`${import.meta.dir}/scenarios/${tool}`, `${name}.py`),
      })),
    ),
    kernel_sha256: await hashFiles(`${import.meta.dir}/kernel`, "*.py"),
    runs_per_arm: runs,
    limits: { timeout_s: PROOF_TIMEOUT_S, budget_usd: PROOF_BUDGET_USD },
    order_seed: orderSeed,
    jobs: shuffle(jobs, orderSeed),
  };
  await Bun.write(`${planDir(p.id)}/plan.json`, JSON.stringify(p, null, 2));
  console.log(`plan ${p.id}: ${p.jobs.length} jobs, ${p.claude_version}`);
}

async function grade(p: Plan, job: Job): Promise<Grade> {
  const dir = jobDir(p, job);
  const out = await sh([PY, scenarioFile(p.tool, job.scenario), "grade", `${dir}/work`, `${dir}/expected.json`], {
    cwd: `${import.meta.dir}/scenarios/${p.tool}`,
  });
  return JSON.parse(out);
}

async function one(p: Plan, job: Job): Promise<JobResult> {
  const dir = jobDir(p, job);
  await sh(["rm", "-rf", dir]);
  await sh([PY, scenarioFile(p.tool, job.scenario), "gen", `${dir}/work`, String(job.seed), `${dir}/expected.json`], {
    cwd: `${import.meta.dir}/scenarios/${p.tool}`,
  });
  const token = await freshToken();
  const box = `${SANDBOX}/jobs/${p.id}-${job.id}`;
  await sh(["rm", "-rf", box]);
  await sh(["mkdir", "-p", box]);
  await sh(["cp", "-R", `${dir}/work`, `${box}/work`]);
  const started = Date.now();
  const proc = Bun.spawn(
    [`${SANDBOX}/run.sh`, box, job.arm, p.model, PROOF_TOOLS, String(p.limits.budget_usd), p.competitor.path],
    {
      env: { CLAUDE_CODE_OAUTH_TOKEN: token },
      stdout: Bun.file(`${dir}/transcript.jsonl`),
      stderr: Bun.file(`${dir}/stderr.txt`),
    },
  );
  const timer = setTimeout(() => {
    proc.kill();
    Bun.spawn(["pkill", "-f", box]);
  }, p.limits.timeout_s * 1000);
  await proc.exited;
  clearTimeout(timer);
  await sh(["rm", "-rf", `${dir}/work`]);
  await sh(["cp", "-R", `${box}/work`, `${dir}/work`]);
  await sh(["rm", "-rf", box]);
  const transcript = await Bun.file(`${dir}/transcript.jsonl`).text();
  const stderr = await Bun.file(`${dir}/stderr.txt`).text();
  const resultLine = transcript.split("\n").find((l) => l.includes('"type":"result"')) ?? "";
  const limited = (resultLine.includes('"is_error":true') || !resultLine) && LIMIT_PATTERN.test(resultLine + stderr);
  const m = metrics(transcript || "{}");
  const result: JobResult = {
    ...job,
    status: limited ? "limited" : resultLine ? "done" : "error",
    ...(!resultLine && { error: stderr.slice(-500) || "no result" }),
    started_at: new Date(started).toISOString(),
    metrics: {
      ...m,
      wall_s: m.wall_s || Math.round((Date.now() - started) / 1000),
      tool_used: toolUsed(transcript, job.arm, p.tool),
    },
    rubric: RUBRIC_VERSION,
  };
  if (!limited) result.grade = await grade(p, job);
  await Bun.write(`${dir}/result.json`, JSON.stringify(result, null, 2));
  return result;
}

async function run(id: string) {
  const p = await readPlan(id);
  const done = async (j: Job) => {
    const f = Bun.file(`${jobDir(p, j)}/result.json`);
    if ((await f.exists()) && (await f.json()).status !== "limited") return true;
    return (await setAside(p, j)).length >= PROOF_MAX_ATTEMPTS;
  };
  const queue: Job[] = [];
  for (const j of p.jobs) if (!(await done(j))) queue.push(j);
  console.log(`${queue.length} of ${p.jobs.length} jobs to run`);
  let pauseUntil = 0;
  const workers = Array.from({ length: Number(opt("parallel", String(PROOF_PARALLEL))) }, async () => {
    for (let j = queue.shift(); j; j = queue.shift()) {
      while (Date.now() < pauseUntil) await sleep(10_000);
      const r = await one(p, j);
      if (r.status === "limited") {
        pauseUntil = Date.now() + LIMIT_BACKOFF_MS;
        queue.push(j);
        console.log(`LIMIT ${j.id}: pausing ${LIMIT_BACKOFF_MS / 60000} min`);
        continue;
      }
      if (r.status === "done" && j.arm !== "plain" && !r.metrics.tool_used) {
        const n = (await setAside(p, j)).length + 1;
        await sh(["mv", jobDir(p, j), `${jobDir(p, j)}-unused${n}`]);
        const f = `${jobDir(p, j)}-unused${n}/result.json`;
        await Bun.write(f, JSON.stringify({ ...r, id: `${j.id}-unused${n}`, status: "unused" }, null, 2));
        console.log(
          `UNUSED ${j.id}: attempt ${n} did not use its tool${n < PROOF_MAX_ATTEMPTS ? ", retrying" : ", giving up"}`,
        );
        if (n < PROOF_MAX_ATTEMPTS) queue.push(j);
        continue;
      }
      const g = r.grade;
      console.log(
        `${g?.full_marks ? "FULL" : (g?.score ?? 0).toFixed(2).padStart(4)} ${j.id.padEnd(22)} ${r.metrics.wall_s}s ` +
          `${Math.round(r.metrics.peak_context / 1000)}k peak ${Math.round(r.metrics.tokens_total / 1000)}k tok ` +
          `$${r.metrics.cost_usd.toFixed(2)} tool=${r.metrics.tool_used} | ${
            g?.unasked.slice(0, 1).join("") ||
            g?.items
              .filter((i) => !i.ok)
              .map((i) => i.id)
              .join(",") ||
            r.error ||
            ""
          }`,
      );
    }
  });
  await Promise.all(workers);
  await report(id);
}

async function regrade(id: string) {
  const p = await readPlan(id);
  for (const j of p.jobs) {
    const f = Bun.file(`${jobDir(p, j)}/result.json`);
    if (!(await f.exists())) continue;
    const r: JobResult = await f.json();
    if (r.status === "limited") continue;
    r.grade = await grade(p, j);
    r.rubric = RUBRIC_VERSION;
    await Bun.write(`${jobDir(p, j)}/result.json`, JSON.stringify(r, null, 2));
  }
  await report(id);
}

async function setAside(p: Plan, j: Job) {
  return [...new Bun.Glob(`${j.id}-unused*/result.json`).scanSync({ cwd: planDir(p.id) })];
}

async function results(p: Plan) {
  const rows: JobResult[] = [];
  for (const j of p.jobs) {
    const f = Bun.file(`${jobDir(p, j)}/result.json`);
    if (await f.exists()) rows.push(await f.json());
    for (const rel of await setAside(p, j)) rows.push(await Bun.file(`${planDir(p.id)}/${rel}`).json());
  }
  return rows;
}

const scored = (r: JobResult) => r.status === "done" || r.status === "error";

const group = (rs: JobResult[], planned: number, unused = 0) => ({
  planned,
  completed: rs.length,
  attempts: rs.length + unused,
  full_marks: rs.filter((r) => r.grade?.full_marks).length,
  mean_score: rs.length ? rs.reduce((a, r) => a + (r.grade?.score ?? 0), 0) / rs.length : 0,
  wall_s: { median: median(rs.map((r) => r.metrics.wall_s)), p90: p90(rs.map((r) => r.metrics.wall_s)) },
  peak_context: {
    median: median(rs.map((r) => r.metrics.peak_context)),
    p90: p90(rs.map((r) => r.metrics.peak_context)),
  },
  tokens_total: {
    median: median(rs.map((r) => r.metrics.tokens_total)),
    p90: p90(rs.map((r) => r.metrics.tokens_total)),
  },
  turns: median(rs.map((r) => r.metrics.turns)),
  cost_usd: {
    median: median(rs.map((r) => r.metrics.cost_usd)),
    total: rs.reduce((a, r) => a + r.metrics.cost_usd, 0),
  },
  tool_used: rs.filter((r) => r.metrics.tool_used).length,
  unasked: rs.filter((r) => r.grade?.unasked.length).length,
});

function summarize(p: Plan, rows: JobResult[]) {
  const n = p.scenarios.length * p.runs_per_arm;
  const done = rows.filter(scored);
  const unused = (pred: (r: JobResult) => boolean) => rows.filter((r) => r.status === "unused" && pred(r)).length;
  const items = [...new Set(done.flatMap((r) => (r.grade?.items ?? []).map((i) => `${r.scenario}/${i.id}`)))];
  return {
    plan: p.id,
    rubric: RUBRIC_VERSION,
    arms: Object.fromEntries(
      p.arms.map((a) => [
        a,
        group(
          done.filter((r) => r.arm === a),
          n,
        ),
      ]),
    ),
    scenarios: Object.fromEntries(
      p.scenarios.map((s) => [
        s.name,
        Object.fromEntries(
          p.arms.map((a) => [
            a,
            group(
              done.filter((r) => r.arm === a && r.scenario === s.name),
              p.runs_per_arm,
              unused((r) => r.arm === a && r.scenario === s.name),
            ),
          ]),
        ),
      ]),
    ),
    items: Object.fromEntries(
      items.map((key) => {
        const [scenario, id] = key.split("/");
        return [
          key,
          Object.fromEntries(
            p.arms.map((a) => {
              const rs = done.filter((r) => r.arm === a && r.scenario === scenario);
              return [a, rs.filter((r) => r.grade?.items.find((i) => i.id === id)?.ok).length / Math.max(1, rs.length)];
            }),
          ),
        ];
      }),
    ),
  };
}

const k = (x: number) => `${Math.round(x / 1000)}k`;

async function report(id: string) {
  const p = await readPlan(id);
  const s = summarize(p, await results(p));
  await Bun.write(`${planDir(id)}/summary.json`, JSON.stringify(s, null, 2));
  console.log(
    `\n${p.tool} · ${p.model} · ${p.scenarios.length} scenarios × ${p.runs_per_arm} runs · rubric v${s.rubric}`,
  );
  console.log("arm         done  full   score  time(med/p90)  peak ctx  tokens  turns  cost(med)  used/tries  unasked");
  for (const [a, g] of Object.entries(s.arms))
    console.log(
      `${a.padEnd(11)} ${String(g.completed).padStart(4)}  ${`${g.full_marks}/${g.completed}`.padStart(5)}  ${(g.mean_score * 100).toFixed(0).padStart(4)}%  ` +
        `${`${g.wall_s.median.toFixed(0)}/${g.wall_s.p90.toFixed(0)}s`.padStart(13)}  ${k(g.peak_context.median).padStart(8)}  ${k(g.tokens_total.median).padStart(6)}  ` +
        `${String(g.turns).padStart(5)}  ${`$${g.cost_usd.median.toFixed(2)}`.padStart(9)}  ${`${g.tool_used}/${g.attempts}`.padStart(10)}  ${String(g.unasked).padStart(7)}`,
    );
}

async function guard(id: string) {
  const patterns = await privatePatterns();
  const hits: string[] = [];
  for await (const rel of new Bun.Glob("**/*").scan({ cwd: planDir(id), dot: true })) {
    const text = await Bun.file(`${planDir(id)}/${rel}`).text();
    for (const pat of patterns)
      if (text.includes(pat)) hits.push(`${rel}: contains a private string (${pat.slice(0, 3)}…)`);
  }
  return hits;
}

async function publish(id: string) {
  const hits = await guard(id);
  if (hits.length) throw new Error(`not publishing, private strings found:\n${hits.join("\n")}`);
  const backend = Bun.env.GABARIT_BACKEND_URL;
  const token = Bun.env.GABARIT_ADMIN_TOKEN;
  if (!backend || !token) throw new Error("set GABARIT_BACKEND_URL and GABARIT_ADMIN_TOKEN");
  const p = await readPlan(id);
  const rows = (await results(p)).filter((r) => r.status !== "limited");
  await sh(["mkdir", "-p", `${planDir(id)}/assets`]);
  const assets: string[] = [];
  for (const r of rows) {
    const dir = jobDir(p, r);
    await sh(["rm", "-f", `${dir}/work.zip`]);
    await sh(["zip", "-qr", "../work.zip", ".", "-x", ".claude/*"], { cwd: `${dir}/work` });
    for (const f of ["transcript.jsonl", "result.json", "expected.json", "stderr.txt", "work.zip"]) {
      if (!(await Bun.file(`${dir}/${f}`).exists()) || Bun.file(`${dir}/${f}`).size === 0) continue;
      await sh(["cp", `${dir}/${f}`, `${planDir(id)}/assets/${r.id}--${f}`]);
      assets.push(`${planDir(id)}/assets/${r.id}--${f}`);
    }
  }
  await sh(["cp", `${planDir(id)}/plan.json`, `${planDir(id)}/summary.json`, `${planDir(id)}/assets/`]);
  assets.push(`${planDir(id)}/assets/plan.json`, `${planDir(id)}/assets/summary.json`);
  const tag = `proof-${id}`;
  const exists = await sh(["gh", "release", "view", tag], { cwd: ROOT }).then(
    () => true,
    () => false,
  );
  if (!exists)
    await sh(
      [
        "gh",
        "release",
        "create",
        tag,
        "--prerelease",
        "--target",
        p.git_commit.replace("+dirty", ""),
        "--title",
        tag,
        "--notes",
        `Proof benchmark of ${p.tool}: ${rows.length} runs. Page: https://gabarit-web.kushats.workers.dev/proofs/${id}`,
      ],
      { cwd: ROOT },
    );
  for (let i = 0; i < assets.length; i += 10)
    for (let attempt = 1; ; attempt++) {
      try {
        await sh(["gh", "release", "upload", tag, "--clobber", ...assets.slice(i, i + 10)], { cwd: ROOT });
        break;
      } catch (e) {
        if (attempt === 3) throw e;
        await sleep(5000 * attempt);
      }
    }
  console.log(`uploaded ${assets.length} files to release ${tag}`);
  const body = {
    plan: p,
    summary: summarize(p, rows),
    runs: rows.map((r) => ({
      job: r.id,
      scenario: r.scenario,
      seed: r.seed,
      arm: r.arm,
      status: r.status,
      score: r.grade?.score ?? 0,
      full_marks: !!r.grade?.full_marks,
      unasked: r.grade?.unasked.length ?? 0,
      wall_s: r.metrics.wall_s,
      peak_context: r.metrics.peak_context,
      tokens_total: r.metrics.tokens_total,
      turns: r.metrics.turns,
      cost_usd: r.metrics.cost_usd,
      tool_used: r.metrics.tool_used,
      grade: r.grade ?? null,
    })),
  };
  const res = await fetch(`${backend}/proofs`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`publish: ${res.status} ${await res.text()}`);
  console.log(`published ${id}: ${rows.length} runs`);
}

const [cmd, arg] = Bun.argv.slice(2);
if (cmd === "plan") await makePlan(arg);
else if (cmd === "run") await run(arg);
else if (cmd === "grade") await regrade(arg);
else if (cmd === "report") await report(arg);
else if (cmd === "publish") await publish(arg);
else if (cmd === "guard") {
  const hits = await guard(arg);
  console.log(hits.length ? hits.join("\n") : "clean: no private strings in any file");
  if (hits.length) process.exit(1);
} else
  console.log(
    "usage: bun bench/proof.ts plan <tool> [--runs N] [--arms a,b] [--dirty] | run <plan> | grade <plan> | report <plan> | guard <plan>",
  );
