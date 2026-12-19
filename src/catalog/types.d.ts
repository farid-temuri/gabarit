import type { Skill } from "../orchestrator/orchestrator.ts";
import type { Source } from "../store/store.ts";

// One search result: enough for the model to pick a skill, nothing more.
export type Hit = { name: string; description: string; source?: Source }; // source: only from a backend

// Where skill_search looks. Local today; a backend that also learns what people search for, later.
// Both throw an Error whose message starts with "bad pattern" when the query is not a valid pattern.
export type Catalog = { search(query: string, need: string): Promise<Hit[]> };

export type LocalDeps = { skills: Map<string, Skill> };

export type RemoteDeps = {
  url: string; // backend base URL, no trailing slash
  fetch?: (req: Request) => Promise<Response>; // default: global fetch
};
