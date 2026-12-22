// What one benchmark run cost and how it went, read from claude -p's stream-json transcript.
export type Metrics = {
  turns: number; // model round trips (num_turns)
  tool_calls: number;
  tokens_in: number; // fresh input: uncached + written to cache
  tokens_cached: number; // input read from cache (cheap, but still context the model processed)
  tokens_out: number; // output, thinking included
  tokens_thinking: number;
  tokens_total: number; // in + cached + out: everything the model processed
  wall_s: number; // whole run, tools included
  api_s: number; // time spent waiting on the model
  cost_usd: number;
  skill_used: boolean; // the run loaded the installed skill (Skill tool, or read a file under .claude/skills/)
  ended: string; // "success", an error subtype, or "killed"
  peak_context: number; // largest input (fresh + cached) of any single model call: the context the run needed
};

export type Row = Metrics & {
  task: string;
  seed: number;
  pass: boolean;
  detail: string;
  context_k: number; // thousands of tokens of earlier conversation the run started with
  arm: "skill" | "noskill"; // whether the task's Anthropic skill was installed
};

// Proof benchmarks (proof.ts). A plan is written and published before any run; results attach to it.
export type Arm = "gabarit" | "competitor" | "plain";

export type ToolUnderTest = {
  pack: string; // skills/<pack>, holds the tool's rails
  scenarios: string[]; // bench/scenarios/<tool>/<name>.py
  competitor: { name: string; repo: string; commit: string; path: string }; // path inside the repo, copied to .claude/skills/
};

export type Job = { id: string; scenario: string; seed: number; arm: Arm };

export type Plan = {
  id: string;
  created_at: string;
  tool: string;
  tool_sha256: string; // hash of the pack's files as tested
  git_commit: string;
  model: string;
  claude_version: string;
  runtime: { kind: "macos-sandbox"; sha256: string; python: string }; // hash of setup.sh, profile.sb, run.sh and pip freeze
  competitor: ToolUnderTest["competitor"];
  arms: Arm[];
  scenarios: { name: string; sha256: string }[];
  kernel_sha256: string;
  runs_per_arm: number;
  limits: { timeout_s: number; budget_usd: number };
  order_seed: number;
  jobs: Job[]; // in the order they run
};

// One scored item, gate or the whole grade, as bench/kernel/score.py prints it.
export type Grade = {
  gates: { id: string; ok: boolean; detail: string }[];
  items: { id: string; points: number; ok: boolean; detail: string }[];
  unasked: string[];
  earned: number;
  max: number;
  raw: number;
  score: number;
  full_marks: boolean;
};

export type JobResult = Job & {
  status: "done" | "limited" | "error" | "unused"; // unused: a tool arm run that never called its tool, set aside and retried
  error?: string;
  started_at: string;
  metrics: Metrics & { tool_used: boolean };
  grade?: Grade;
  rubric: number;
};
