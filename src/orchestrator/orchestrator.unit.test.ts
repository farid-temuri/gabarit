import { describe, expect, test } from "bun:test";
import { Orchestrator } from "./orchestrator.ts";
import { skills } from "./utils.ts";

describe("skill_run input", () => {
  test.each([
    { input: { text: "Hi." }, want: "summary" },
    { input: {}, want: "bad input" },
    { input: { text: "" }, want: "bad input" },
    { input: { text: 5 }, want: "bad input" },
  ])("$input → $want", async ({ input, want }) => {
    const r = new Orchestrator({ skills }).start("text_summarize", input);
    if (want === "bad input") await expect(r).rejects.toThrow(want);
    else expect(((await r) as any).step).toBe(want);
  });

  test("unknown skill", async () => {
    await expect(new Orchestrator({ skills }).start("nope", {})).rejects.toThrow("unknown skill");
  });
});

describe("skill_submit output (first attempt)", () => {
  test.each([
    { output: { summary: "Short." }, want: { done: true } },
    { output: { summary: "x".repeat(120) }, want: { done: true } },
    { output: { summary: "x".repeat(121) }, want: { error: "limit is 120" } },
    { output: { summary: "" }, want: { error: "schema" } },
    { output: { summary: "ok", extra: 1 }, want: { error: "schema" } },
    { output: "ok", want: { error: "schema" } },
  ])("$output → $want", async ({ output, want }) => {
    const e = new Orchestrator({ skills });
    const { run_id } = (await e.start("text_summarize", { text: "One two. Three." })) as any;
    const r: any = await e.submit(run_id, output);
    if ("done" in want) expect(r.done).toBe(true);
    else expect(r.error).toContain(want.error);
  });
});
