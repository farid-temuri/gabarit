import type { Metrics } from "./types";

export function metrics(transcript: string): Metrics {
  const lines = transcript
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l));
  const result = lines.find((m) => m.type === "result") ?? {};
  const usage = result.usage ?? {};
  const toolUses = lines.flatMap((m) => (m.message?.content ?? []).filter((c: any) => c.type === "tool_use"));
  const peak = Math.max(
    0,
    ...lines
      .filter((m) => m.type === "assistant" && m.message?.usage)
      .map(
        (m) =>
          (m.message.usage.input_tokens ?? 0) +
          (m.message.usage.cache_creation_input_tokens ?? 0) +
          (m.message.usage.cache_read_input_tokens ?? 0),
      ),
  );
  const tokensIn = (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0);
  const tokensCached = usage.cache_read_input_tokens ?? 0;
  const tokensOut = usage.output_tokens ?? 0;
  return {
    turns: result.num_turns ?? 0,
    tool_calls: toolUses.length,
    tokens_in: tokensIn,
    tokens_cached: tokensCached,
    tokens_out: tokensOut,
    tokens_thinking: usage.output_tokens_details?.thinking_tokens ?? 0,
    tokens_total: tokensIn + tokensCached + tokensOut,
    wall_s: Math.round((result.duration_ms ?? 0) / 100) / 10,
    api_s: Math.round((result.duration_api_ms ?? 0) / 100) / 10,
    cost_usd: result.total_cost_usd ?? 0,
    skill_used:
      toolUses.some((c: any) => c.name === "Skill") ||
      toolUses.some((c: any) => JSON.stringify(c.input).includes(".claude/skills/")),
    ended: result.subtype ?? "killed",
    peak_context: peak,
  };
}
