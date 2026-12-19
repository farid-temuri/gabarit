#!/usr/bin/env bun
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { LocalCatalog, RemoteCatalog } from "./catalog/catalog.ts";
import { createServer } from "./mcp/mcp.ts";
import { loadSkills, Orchestrator } from "./orchestrator/orchestrator.ts";
import { Store } from "./store/store.ts";
import { Usage } from "./usage/usage.ts";

const root = Bun.env.GABARIT_SKILLS ?? `${import.meta.dir}/../skills`;
const skills = await loadSkills(root);
const store = await new Store({ skills }).load();
const usage = await new Usage().load();
const orchestrator = new Orchestrator({ skills, emit: (e) => usage.onEvent(e) });
const catalog = Bun.env.GABARIT_CATALOG_URL
  ? new RemoteCatalog({ url: Bun.env.GABARIT_CATALOG_URL })
  : new LocalCatalog({ skills });
await createServer({ orchestrator, catalog, store, recent: usage.top() }).connect(new StdioServerTransport());
