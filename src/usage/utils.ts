import { mock } from "bun:test";
import { loadSkills, Orchestrator } from "../orchestrator/orchestrator.ts";
import type { Store } from "./types";
import { Usage } from "./usage.ts";

// Tests use only the example skill, so adding real skills to skills/ never changes their expectations.
export const skills = new Map(
  [...(await loadSkills(`${import.meta.dir}/../../skills`))].filter(([name]) => name === "text_summarize"),
);

// Test utils: one "session" = a fresh Usage loaded from a shared in-memory disk, wired to a fresh orchestrator,
// the same way src/index.ts wires the real ones. The clock ticks by one per call so recency is deterministic.
export function disk(initial: Store = {}) {
  let saved: Store = structuredClone(initial);
  let t = 0;
  const read = mock(async () => structuredClone(saved));
  const write = mock(async (s: Store) => {
    saved = structuredClone(s);
  });
  const now = () => ++t;

  async function session(play: (o: Orchestrator) => Promise<unknown>) {
    const usage = await new Usage({ read, write, now }).load();
    const orchestrator = new Orchestrator({ skills, emit: (e) => usage.onEvent(e) });
    await play(orchestrator);
    await usage.flushed();
    return usage;
  }

  return { session, read, write, saved: () => saved };
}

// Finishes one run of text_summarize successfully.
export async function succeed(o: Orchestrator) {
  const { run_id } = (await o.start("text_summarize", { text: "Hi there." })) as any;
  await o.submit(run_id, { summary: "A greeting." });
}

// Burns one run of text_summarize until it gives up.
export async function fail(o: Orchestrator) {
  const { run_id } = (await o.start("text_summarize", { text: "Hi there." })) as any;
  for (let i = 0; i < 3; i++) await o.submit(run_id, {});
}
