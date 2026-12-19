import Ajv from "ajv";
import { MAX_ATTEMPTS } from "./consts.ts";
export type { Event, Skill } from "./types";
import type { Deps, Event, ModelStep, Reply, Run, RunScript, Skill } from "./types";
const ajv = new Ajv({ allErrors: true });

export async function parseSkill(file: string, dir: string): Promise<Skill> {
  const s = Bun.YAML.parse(await Bun.file(file).text()) as Skill;
  if (!s?.name || !s.description || !Array.isArray(s.steps)) throw new Error(`bad rails file: ${file}`);
  return { ...s, input: s.input ?? { type: "object" }, dir };
}

export async function loadSkills(root: string): Promise<Map<string, Skill>> {
  const skills = new Map<string, Skill>();
  for await (const rel of new Bun.Glob("*/*.rails.yaml").scan({ cwd: root, followSymlinks: true })) {
    const s = await parseSkill(`${root}/${rel}`, `${root}/${rel.split("/")[0]}`);
    skills.set(s.name, s);
  }
  return skills;
}

const errorsText = (v: { errors?: unknown }) => ajv.errorsText(v.errors as never);

export class Orchestrator {
  runs = new Map<string, Run>();
  skills: Map<string, Skill>;
  private runScript: RunScript;
  private emit: (e: Event) => void;

  constructor(deps: Deps) {
    this.skills = deps.skills;
    this.runScript = deps.runScript ?? spawnScript;
    this.emit = deps.emit ?? (() => {});
  }

  async start(name: string, input: unknown): Promise<Reply> {
    const skill = this.skills.get(name);
    if (!skill) throw new Error(`unknown skill: ${name}`);
    const check = ajv.compile(skill.input);
    if (!check(input)) throw new Error(`bad input: ${errorsText(check)}`);
    const id = Bun.randomUUIDv7();
    const run: Run = { skill, at: 0, ctx: { input, steps: {} }, attempts: 0, asked: -1 };
    this.runs.set(id, run);
    return this.advance(id, run);
  }

  async submit(id: string, output: unknown): Promise<Reply> {
    const run = this.runs.get(id);
    if (!run) throw new Error(`unknown run: ${id}`);
    const step = run.skill.steps[run.at] as ModelStep;
    this.emit({ type: "submit", run: id, step: step.id, output });
    const check = ajv.compile(step.schema);
    if (!check(output)) return this.retry(id, run, `output does not match schema: ${errorsText(check)}`);
    run.ctx.steps[step.id] = output;
    run.at++;
    return this.advance(id, run);
  }

  private async advance(id: string, run: Run): Promise<Reply> {
    const steps = run.skill.steps;
    while (run.at < steps.length) {
      const step = steps[run.at];
      if (step.kind === "model") {
        if (run.at !== run.asked) run.attempts = 0;
        return this.ask(id, run);
      }
      let out: unknown;
      try {
        out = await this.runScript(step, run.ctx, run.skill.dir);
      } catch (e) {
        return this.fail(id, (e as Error).message);
      }
      this.emit({ type: "script", run: id, step: step.id, out });
      if (out && typeof out === "object" && "retry" in out) {
        const back = steps.slice(0, run.at).findLastIndex((s) => s.kind === "model");
        if (back < 0) return this.fail(id, `step ${step.id} asked to retry but no model step precedes it`);
        run.at = back;
        return this.retry(id, run, String((out as { retry: unknown }).retry));
      }
      run.ctx.steps[step.id] = out;
      run.at++;
    }
    this.runs.delete(id);
    const result = run.ctx.steps[steps[steps.length - 1].id];
    this.emit({ type: "done", run: id, skill: run.skill.name, result });
    return { run_id: id, done: true, result };
  }

  private retry(id: string, run: Run, error: string): Reply {
    if (++run.attempts >= MAX_ATTEMPTS) return this.fail(id, `gave up after ${MAX_ATTEMPTS} attempts: ${error}`);
    return this.ask(id, run, error);
  }

  private ask(id: string, run: Run, error?: string): Reply {
    const step = run.skill.steps[run.at] as ModelStep;
    run.asked = run.at;
    this.emit({ type: "ask", run: id, step: step.id, attempt: run.attempts + 1, ...(error && { error }) });
    return {
      run_id: id,
      step: step.id,
      instructions: step.instructions,
      schema: step.schema,
      context: run.ctx,
      ...(error && { error }),
    };
  }

  private fail(id: string, why: string): Reply {
    this.runs.delete(id);
    this.emit({ type: "failed", run: id, why });
    return { run_id: id, failed: why };
  }
}

export const spawnScript: RunScript = async (step, ctx, dir) => {
  const [cmd, ...args] = step.run;
  const proc = Bun.spawn(cmd === "bun" ? [process.execPath, ...args] : step.run, {
    cwd: dir,
    env: { ...Bun.env, BUN_BE_BUN: "1" },
    stdin: new Blob([JSON.stringify(ctx)]),
    stdout: "pipe",
    stderr: "pipe",
  });
  const [out, err, code] = await Promise.all([proc.stdout.text(), proc.stderr.text(), proc.exited]);
  if (code !== 0) throw new Error(`script step ${step.id} exited ${code}: ${err.trim()}`);
  try {
    return JSON.parse(out);
  } catch {
    throw new Error(`script step ${step.id} printed non-JSON: ${out.slice(0, 200)}`);
  }
};
