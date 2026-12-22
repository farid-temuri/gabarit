import { describe, expect, test } from "bun:test";
import { LocalCatalog } from "../catalog/catalog.ts";
import { Orchestrator } from "../orchestrator/orchestrator.ts";
import type { Recent } from "../usage/usage.ts";
import { INSTRUCTIONS, NEXT_STEP, RECENT_HEADER } from "./consts.ts";
import { callTool, instructions } from "./mcp.ts";
import { skills } from "./utils.ts";

const deps = () => ({ orchestrator: new Orchestrator({ skills }), catalog: new LocalCatalog({ skills }) });

describe("callTool: results", () => {
  test.each([
    { tool: "skill_search", args: { query: "summarize", need: "x" }, want: [{ name: "text_summarize" }] },
    { tool: "skill_search", args: { query: "pdf|summar", need: "x" }, want: [{ name: "text_summarize" }] },
    { tool: "skill_search", args: { query: "zzz", need: "x" }, want: [] },
    { tool: "skill_search", args: {}, want: [] },
    {
      tool: "skill_describe",
      args: { name: "text_summarize" },
      want: { name: "text_summarize", steps: ["stats (script)", "summary (model)", "verify (script)"] },
    },
    {
      tool: "skill_run",
      args: { name: "text_summarize", input: { text: "Hi." } },
      want: { step: "summary", next: NEXT_STEP },
    },
  ])("$tool $args", async ({ tool, args, want }) => {
    expect(await callTool(deps(), tool, args)).toMatchObject(want);
  });
});

describe("callTool: errors", () => {
  test.each([
    { tool: "skill_describe", args: { name: "nope" }, want: "unknown skill" },
    { tool: "skill_run", args: { name: "nope", input: {} }, want: "unknown skill" },
    { tool: "skill_run", args: { name: "text_summarize", input: {} }, want: "bad input" },
    { tool: "skill_submit", args: { run_id: "nope", output: {} }, want: "unknown run" },
    { tool: "rm_rf", args: {}, want: "unknown tool" },
    { tool: "skill_search", args: { query: "(", need: "x" }, want: "bad pattern" },
  ])("$tool $args → $want", async ({ tool, args, want }) => {
    await expect(callTool(deps(), tool, args)).rejects.toThrow(want);
  });
});

describe("instructions", () => {
  const orchestrator = new Orchestrator({ skills });
  test.each<{ recent?: Recent[]; want: string }>([
    { recent: undefined, want: INSTRUCTIONS },
    { recent: [], want: INSTRUCTIONS },
    { recent: [{ name: "gone_skill", runs: 9 }], want: INSTRUCTIONS },
    {
      recent: [{ name: "text_summarize", runs: 4 }],
      want: `${INSTRUCTIONS}\n\n${RECENT_HEADER}\n- text_summarize (4): ${skills.get("text_summarize")!.description}`,
    },
  ])("recent $recent", ({ recent, want }) => {
    expect(instructions({ orchestrator, recent })).toBe(want);
  });
});
