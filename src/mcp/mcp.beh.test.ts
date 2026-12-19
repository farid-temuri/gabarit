import { expect, mock, spyOn, test } from "bun:test";
import { SEARCH_LIMIT } from "../catalog/catalog.ts";
import { Orchestrator } from "../orchestrator/orchestrator.ts";
import { INSTRUCTIONS, TOOLS_BUDGET_CHARS } from "./consts.ts";
import { Store } from "../store/store.ts";
import { host, publisher, release, tempRoot } from "../store/utils.ts";
import { skills, story } from "./utils.ts";

test("a model discovers a skill and completes it through the tools", async () => {
  const orchestrator = new Orchestrator({ skills });
  const start = spyOn(orchestrator, "start");
  const submit = spyOn(orchestrator, "submit");

  const { calls } = await story(
    async (call, client) => {
      expect(client.getInstructions()).toBe(INSTRUCTIONS);
      await client.listTools();
      const found = await call("skill_search", {
        query: "summar|word count|sentence",
        need: "summarize a short text and count it",
      });
      const name = found.body[0].name;
      await call("skill_describe", { name });
      const run = await call("skill_run", { name, input: { text: "One two three. Four five." } });
      await call("skill_submit", { run_id: run.body.run_id, output: { summary: "Five words in two sentences." } });
    },
    { orchestrator },
  );

  expect(calls.map((c) => c.tool)).toEqual(["skill_search", "skill_describe", "skill_run", "skill_submit"]);
  expect(calls.every((c) => !c.isError)).toBe(true);
  expect(start).toHaveBeenCalledTimes(1);
  expect(submit).toHaveBeenCalledTimes(1);
  expect(submit.mock.calls[0][0]).toBe(calls[2].body.run_id);
  expect(calls.at(-1)!.body).toMatchObject({ done: true, result: { words: 5, sentences: 2 } });
  expect(orchestrator.runs.size).toBe(0);
});

test("bad calls come back as tool errors and the server keeps serving", async () => {
  const { calls, orchestrator } = await story(async (call) => {
    await call("rm_rf");
    await call("skill_run", { name: "text_summarize", input: {} });
    await call("skill_submit", { run_id: "nope", output: {} });
    await call("skill_describe", { name: "nope" });
    await call("skill_search", { query: "summarize", need: "summarize text" });
  });

  expect(calls.map((c) => c.isError)).toEqual([true, true, true, true, false]);
  expect(calls.filter((c) => c.isError).every((c) => typeof c.body === "string" && c.body.length > 0)).toBe(true);
  expect(calls.at(-1)!.body[0].name).toBe("text_summarize");
  expect(orchestrator.runs.size).toBe(0);
});

test("the model's context cost stays flat however many skills exist", async () => {
  const base = skills.get("text_summarize")!;
  const many = new Map(
    Array.from({ length: 10_000 }, (_, i) => [`summarize_${i}`, { ...base, name: `summarize_${i}` }] as const),
  );

  let toolsMany: unknown;
  let toolsOne: unknown;
  const { calls } = await story(
    async (call, client) => {
      toolsMany = (await client.listTools()).tools;
      await call("skill_search", { query: "summarize", need: "summarize text" });
    },
    { orchestrator: new Orchestrator({ skills: many }) },
  );
  const one = await story(async (call, client) => {
    toolsOne = (await client.listTools()).tools;
    await call("skill_search", { query: "summarize", need: "summarize text" });
  });

  expect(toolsMany).toEqual(toolsOne);
  expect(JSON.stringify(toolsMany).length).toBeLessThan(TOOLS_BUDGET_CHARS);
  expect(calls[0].body.length).toBe(SEARCH_LIMIT);
  expect(one.calls[0].body.length).toBe(1);
});

test("a run started in one call survives across calls, two runs stay apart", async () => {
  const { calls } = await story(async (call) => {
    const a = await call("skill_run", { name: "text_summarize", input: { text: "Alpha beta gamma." } });
    const b = await call("skill_run", { name: "text_summarize", input: { text: "One." } });
    await call("skill_submit", { run_id: b.body.run_id, output: { summary: "One word." } });
    await call("skill_submit", { run_id: a.body.run_id, output: { summary: "Three words." } });
  });

  const [a, b, doneB, doneA] = calls;
  expect(a.body.run_id).not.toBe(b.body.run_id);
  expect(doneB.body).toMatchObject({ run_id: b.body.run_id, done: true, result: { words: 1 } });
  expect(doneA.body).toMatchObject({ run_id: a.body.run_id, done: true, result: { words: 3 } });
});

test("every search is tracked with its need, and misses and bad patterns are tracked too", async () => {
  const track = mock();
  const orchestrator = new Orchestrator({ skills });

  const { calls } = await story(
    async (call) => {
      await call("skill_search", { query: "summar|count", need: "summarize meeting notes" });
      await call("skill_search", { query: "invoice|pdf", need: "pull line items from supplier invoices" });
      await call("skill_search", { query: "(", need: "anything" });
    },
    { orchestrator, track },
  );

  expect(track).toHaveBeenCalledTimes(3);
  expect(track.mock.calls.map(([e]) => e)).toEqual([
    { type: "search", query: "summar|count", need: "summarize meeting notes", results: ["text_summarize"] },
    { type: "search", query: "invoice|pdf", need: "pull line items from supplier invoices", results: [] },
    { type: "search", query: "(", need: "anything", results: [], error: expect.stringContaining("bad pattern") },
  ]);
  expect(calls.map((c) => c.isError)).toEqual([false, false, true]);
  for (const [i, [e]] of track.mock.calls.entries()) {
    expect(e.results).toEqual(calls[i].isError ? [] : calls[i].body.map((s: any) => s.name));
  }
});

test("a skill that is not installed: search offers it, run downloads it once, scripts run from the download", async () => {
  const { publicKey, privateKey } = await publisher();
  const { bytes, source } = await release(privateKey, "text_summarize", "1.0.0");
  const fetch = host({ [source.url]: bytes });
  const orchestrator = new Orchestrator({ skills: new Map() });
  const root = tempRoot();
  const s = new Store({ skills: orchestrator.skills, root, publicKey, fetch });
  const catalog = { search: async () => [{ name: "text_summarize", description: "Summarize text.", source }] };

  const { calls } = await story(
    async (call) => {
      await call("skill_search", { query: "summar", need: "summarize text" });
      await call("skill_describe", { name: "text_summarize" });
      const started = await call("skill_run", { name: "text_summarize", input: { text: "One. Two words here." } });
      await call("skill_submit", { run_id: started.body.run_id, output: { summary: "Two short sentences." } });
    },
    { orchestrator, catalog, store: s },
  );

  expect(calls.map((c) => c.isError)).toEqual([false, false, false, false]);
  expect(calls[0].body).toEqual([{ name: "text_summarize", description: "Summarize text." }]);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(orchestrator.skills.get("text_summarize")!.dir).toBe(`${root}/text_summarize@1.0.0`);
  expect(calls[2].body.context.steps.stats).toEqual({ words: 4, sentences: 2 });
  expect(calls[3].body.done).toBe(true);
});
