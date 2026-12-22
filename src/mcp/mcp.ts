import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { INSTRUCTIONS, NEXT_STEP, RECENT_HEADER, SERVER_INFO, TOOLS } from "./consts.ts";
import type { Deps, ToolArgs } from "./types";

export async function callTool(
  { orchestrator, catalog, store, track = () => {} }: Deps,
  tool: string,
  a: ToolArgs,
): Promise<unknown> {
  switch (tool) {
    case "skill_search": {
      const query = String(a.query ?? "");
      const need = String(a.need ?? "");
      try {
        const found = await catalog.search(query, need);
        track({ type: "search", query, need, results: found.map((s) => s.name) });
        store?.offer(found);
        return found.map(({ name, description, input }) => ({ name, description, ...(input && { input }) }));
      } catch (e) {
        track({ type: "search", query, need, results: [], error: (e as Error).message });
        throw e;
      }
    }
    case "skill_describe": {
      await store?.ensure(a.name);
      const s = orchestrator.skills.get(a.name);
      if (!s) throw new Error(`unknown skill: ${a.name}`);
      return {
        name: s.name,
        description: s.description,
        input: s.input,
        steps: s.steps.map((x) => `${x.id} (${x.kind})`),
      };
    }
    case "skill_run":
      await store?.ensure(a.name);
      return withNext(await orchestrator.start(a.name, a.input));
    case "skill_submit":
      return withNext(await orchestrator.submit(a.run_id, a.output));
    default:
      throw new Error(`unknown tool: ${tool}`);
  }
}

const withNext = (reply: object) => ("step" in reply ? { ...reply, next: NEXT_STEP } : reply);

export function instructions({ orchestrator, recent = [] }: Pick<Deps, "orchestrator" | "recent">): string {
  const known = recent.filter((r) => orchestrator.skills.has(r.name));
  if (!known.length) return INSTRUCTIONS;
  const lines = known.map((r) => `- ${r.name} (${r.runs}): ${orchestrator.skills.get(r.name)!.description}`);
  return [INSTRUCTIONS, "", RECENT_HEADER, ...lines].join("\n");
}

export function createServer(deps: Deps): Server {
  const server = new Server(SERVER_INFO, { capabilities: { tools: {} }, instructions: instructions(deps) });
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));
  server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
    try {
      const result = await callTool(deps, params.name, params.arguments ?? {});
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    } catch (e) {
      return { content: [{ type: "text", text: (e as Error).message }], isError: true };
    }
  });
  return server;
}
