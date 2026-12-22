import type { Skill } from "../orchestrator/orchestrator.ts";
import type { Source } from "../store/store.ts";

// One search result: enough for the model to pick a skill and call skill_run right away, without skill_describe.
// input: the skill's input JSON schema (from a backend: when the release carried it). source: only from a backend.
export type Hit = { name: string; description: string; input?: object; source?: Source };

// Where skill_search looks. Local today; a backend that also learns what people search for, later.
// Both throw an Error whose message starts with "bad pattern" when the query is not a valid pattern.
export type Catalog = { search(query: string, need: string): Promise<Hit[]> };

export type LocalDeps = { skills: Map<string, Skill> };

export type RemoteDeps = {
  url: string; // backend base URL, no trailing slash
  fetch?: (req: Request) => Promise<Response>; // default: global fetch
};
