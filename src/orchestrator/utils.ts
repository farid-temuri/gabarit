// Test utils: play a story on a fresh orchestrator, get back everything it did.
import { loadSkills, Orchestrator } from "./orchestrator.ts";
import type { Deps, Event } from "./types";

// Tests use only the example skill, so adding real skills to skills/ never changes their expectations.
export const skills = new Map(
  [...(await loadSkills(`${import.meta.dir}/../../skills`))].filter(([name]) => name === "text_summarize"),
);

export async function story(play: (o: Orchestrator) => Promise<unknown>, deps: Partial<Deps> = {}) {
  const trace: Event[] = [];
  const orchestrator = new Orchestrator({ skills, emit: (e) => trace.push(e), ...deps });
  await play(orchestrator);
  const of = <T extends Event["type"]>(type: T, step?: string) =>
    trace.filter(
      (e): e is Extract<Event, { type: T }> => e.type === type && (!step || ("step" in e && e.step === step)),
    );
  return { trace, orchestrator, of, count: (type: Event["type"], step?: string) => of(type, step).length };
}
