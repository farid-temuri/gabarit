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
};

export type Row = Metrics & {
  task: string;
  seed: number;
  pass: boolean;
  detail: string;
  context_k: number; // thousands of tokens of earlier conversation the run started with
  arm: "skill" | "noskill"; // whether the task's Anthropic skill was installed
};
