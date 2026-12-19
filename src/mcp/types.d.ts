import type { Catalog } from "../catalog/catalog.ts";
import type { Orchestrator } from "../orchestrator/orchestrator.ts";
import type { Recent } from "../usage/usage.ts";

// What the MCP part needs from the outside. Tests pass a spied or prefilled orchestrator.
export type Deps = {
  orchestrator: Orchestrator;
  catalog: Catalog; // where skill_search looks: local skills, or the backend
  recent?: Recent[]; // skills that recently finished successfully, best first; advertised in the instructions
  track?: (e: SearchEvent) => void; // analytics sink (PostHog later); default: drop
};

// One skill_search call, as reported to analytics. A search with no results is a gap in the catalog:
// `need` says what the user wanted, which is what decides the next skills to build.
export type SearchEvent = {
  type: "search";
  query: string; // the grep -iE pattern the model wrote
  need: string; // the model's one-line description of the task, no user data (the tool description asks for that)
  results: string[]; // skill names returned, best first; [] is a miss
  error?: string; // set when the pattern was invalid
};

// Tool arguments as they arrive from the harness: untrusted, unvalidated.
export type ToolArgs = Record<string, any>;

// One tool call as seen by a test client: the parsed body and whether the server flagged it as an error.
export type Call = { tool: string; args: ToolArgs; isError: boolean; body: any };
