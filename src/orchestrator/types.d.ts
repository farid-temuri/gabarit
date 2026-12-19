// Script contract: gets the run context ({ input, steps }) as JSON on stdin, prints JSON on stdout, exits 0.
// Printing {"retry": "why"} sends the run back to the last model step with that error.
export type ScriptStep = { id: string; kind: "script"; run: string[] };
export type ModelStep = { id: string; kind: "model"; instructions: string; schema: object };
export type Step = ScriptStep | ModelStep;

// Loaded from <root>/<pack>/<skill>.rails.yaml.
export type Skill = {
  name: string;
  description: string;
  input: object;
  steps: Step[];
  dir: string; // pack folder: scripts run from here
};

// Runs live in memory and end with the session; a session is as long as a run can live.
export type Run = {
  skill: Skill;
  at: number; // index of the step waiting for the model
  ctx: { input: unknown; steps: Record<string, unknown> };
  attempts: number; // at the model step at `asked`; schema and script rejections both count, reset on a new model step
  asked: number; // index of the model step last asked, -1 before any
};

// What the model gets back from run/submit.
export type Reply =
  | { run_id: string; step: string; instructions: string; schema: object; context: Run["ctx"]; error?: string }
  | { run_id: string; done: true; result: unknown }
  | { run_id: string; failed: string };

// Everything the orchestrator does, in order. Tests assert on this; later it feeds logs and benchmarks.
export type Event =
  | { type: "script"; run: string; step: string; out: unknown }
  | { type: "ask"; run: string; step: string; attempt: number; error?: string }
  | { type: "submit"; run: string; step: string; output: unknown }
  | { type: "done"; run: string; skill: string; result: unknown }
  | { type: "failed"; run: string; why: string };

// What the orchestrator needs from the outside. Tests swap any of these.
export type RunScript = (step: ScriptStep, ctx: Run["ctx"], dir: string) => Promise<unknown>;
export type Deps = {
  skills: Map<string, Skill>;
  runScript?: RunScript; // default: spawn the step's command with Bun
  emit?: (e: Event) => void; // default: drop events
};
