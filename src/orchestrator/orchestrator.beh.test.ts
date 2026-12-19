import { expect, mock, test } from "bun:test";
import { MAX_ATTEMPTS } from "./consts.ts";
import { spawnScript } from "./orchestrator.ts";
import { story } from "./utils.ts";

test("the model gets it wrong twice, then right", async () => {
  const { trace, orchestrator, of, count } = await story(async (e) => {
    const { run_id } = (await e.start("text_summarize", { text: "One two three. Four five." })) as any;
    await e.submit(run_id, { wrong: 1 });
    await e.submit(run_id, { summary: "x".repeat(200) });
    await e.submit(run_id, { summary: "Counting words." });
  });

  expect(count("script", "stats")).toBe(1);
  expect(count("script", "verify")).toBe(2);
  expect(of("script", "verify").map((v: any) => "retry" in v.out)).toEqual([true, false]);
  expect(count("submit")).toBe(3);
  expect(count("ask")).toBe(3);
  expect(of("ask").map((a) => a.attempt)).toEqual([1, 2, 3]);
  expect(of("ask").filter((a) => a.error).length).toBe(2);
  expect(count("done")).toBe(1);
  expect(count("failed")).toBe(0);
  expect(trace.at(-1)?.type).toBe("done");
  expect(orchestrator.runs.size).toBe(0);

  const stats = of("script", "stats")[0].out as any;
  expect(of("done")[0].result).toEqual({ summary: "Counting words.", ...stats });
});

test("the model never gets it right", async () => {
  const { trace, orchestrator, of, count } = await story(async (e) => {
    const { run_id } = (await e.start("text_summarize", { text: "Hi." })) as any;
    for (let i = 0; i < 10; i++) await e.submit(run_id, {}).catch(() => {});
  });

  expect(count("ask")).toBe(MAX_ATTEMPTS);
  expect(count("failed")).toBe(1);
  expect(of("failed")[0].why).toContain("gave up");
  expect(count("done")).toBe(0);
  expect(count("script", "verify")).toBe(0);
  expect(trace.at(-1)?.type).toBe("failed");
  expect(orchestrator.runs.size).toBe(0);
});

test("two runs at once do not leak into each other", async () => {
  const { of, orchestrator } = await story(async (e) => {
    const a = (await e.start("text_summarize", { text: "Alpha beta gamma delta." })) as any;
    const b = (await e.start("text_summarize", { text: "One." })) as any;
    await e.submit(b.run_id, { summary: "Short one." });
    await e.submit(a.run_id, { summary: "Four greek letters." });
  });

  const runs = of("done");
  expect(runs.length).toBe(2);
  for (const done of runs) {
    const stats = of("script", "stats").find((s) => s.run === done.run)!.out as any;
    expect(done.result).toMatchObject(stats);
  }
  expect(new Set(runs.map((r) => (r.result as any).words)).size).toBe(2);
  expect(orchestrator.runs.size).toBe(0);
});

test("invariants hold over every event of every story above", async () => {
  const { trace } = await story(async (e) => {
    const r1 = (await e.start("text_summarize", { text: "A b." })) as any;
    await e.submit(r1.run_id, { summary: "x".repeat(130) });
    await e.submit(r1.run_id, { summary: "Ab." });
    const r2 = (await e.start("text_summarize", { text: "C." })) as any;
    for (let i = 0; i < MAX_ATTEMPTS; i++) await e.submit(r2.run_id, {});
  });

  for (const run of new Set(trace.map((t) => t.run))) {
    const events = trace.filter((t) => t.run === run);
    const asks = events.filter((t) => t.type === "ask") as any[];
    expect(asks.every((a) => a.attempt >= 1 && a.attempt <= MAX_ATTEMPTS)).toBe(true);
    expect(events.filter((t) => t.type === "done" || t.type === "failed").length).toBe(1);
    expect(["done", "failed"]).toContain(events.at(-1)!.type);
    events.forEach((t, i) => {
      if (t.type === "submit") expect(events.slice(0, i).some((p) => p.type === "ask" && p.step === t.step)).toBe(true);
    });
  }
});

test("the model keeps passing the schema but failing verify", async () => {
  const { of, count, orchestrator } = await story(async (e) => {
    const { run_id } = (await e.start("text_summarize", { text: "Hi." })) as any;
    for (let i = 0; i < 10; i++) await e.submit(run_id, { summary: "x".repeat(200) }).catch(() => {});
  });

  expect(count("ask")).toBe(MAX_ATTEMPTS);
  expect(count("failed")).toBe(1);
  expect(of("failed")[0].why).toContain("limit is 120");
  expect(orchestrator.runs.size).toBe(0);
});

test("scripts are called exactly as often as the rails need them", async () => {
  const runScript = mock(spawnScript);

  await story(
    async (o) => {
      const { run_id } = (await o.start("text_summarize", { text: "One two." })) as any;
      await o.submit(run_id, {});
      await o.submit(run_id, { summary: "x".repeat(200) });
      await o.submit(run_id, { summary: "Two words." });
    },
    { runScript },
  );

  expect(runScript).toHaveBeenCalledTimes(3);
  expect(runScript.mock.calls.map(([step]) => step.id)).toEqual(["stats", "verify", "verify"]);
  for (const [step, ctx] of runScript.mock.calls)
    if (step.id === "verify") expect(ctx.steps.stats).toEqual({ words: 2, sentences: 1 });
});
