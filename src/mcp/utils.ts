import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { LocalCatalog } from "../catalog/catalog.ts";
import { loadSkills, Orchestrator } from "../orchestrator/orchestrator.ts";
import { createServer } from "./mcp.ts";
import type { Call, Deps, ToolArgs } from "./types";

// Tests use only the example skill, so adding real skills to skills/ never changes their expectations.
export const skills = new Map(
  [...(await loadSkills(`${import.meta.dir}/../../skills`))].filter(([name]) => name === "text_summarize"),
);

// Test utils: a real MCP client talks to the server over an in-memory pipe, the same protocol a harness speaks.
// `call` records every tool call so assertions can look at the whole conversation afterwards.
export async function story(
  play: (call: (tool: string, args?: ToolArgs) => Promise<Call>, client: Client) => Promise<unknown>,
  deps: Partial<Deps> = {},
) {
  const orchestrator = deps.orchestrator ?? new Orchestrator({ skills });
  const catalog = deps.catalog ?? new LocalCatalog({ skills: orchestrator.skills });
  const [serverSide, clientSide] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "0" });
  await Promise.all([createServer({ ...deps, orchestrator, catalog }).connect(serverSide), client.connect(clientSide)]);

  const calls: Call[] = [];
  const call = async (tool: string, args: ToolArgs = {}) => {
    const r: any = await client.callTool({ name: tool, arguments: args });
    const text: string = r.content[0].text;
    const c: Call = { tool, args, isError: !!r.isError, body: r.isError ? text : JSON.parse(text) };
    calls.push(c);
    return c;
  };

  await play(call, client);
  await client.close();
  return { calls, orchestrator, client };
}
