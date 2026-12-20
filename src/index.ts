#!/usr/bin/env bun
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { CATALOG_URL, LocalCatalog, RemoteCatalog } from "./catalog/catalog.ts";
import { createServer } from "./mcp/mcp.ts";
import { loadSkills, Orchestrator } from "./orchestrator/orchestrator.ts";
import { Store } from "./store/store.ts";
import { Usage } from "./usage/usage.ts";

const local = Bun.env.GABARIT_SKILLS;
const skills = local ? await loadSkills(local) : new Map();
const store = await new Store({ skills }).load();
const usage = await new Usage().load();
const orchestrator = new Orchestrator({ skills, emit: (e) => usage.onEvent(e) });
const url = Bun.env.GABARIT_CATALOG_URL ?? (local ? "" : CATALOG_URL);
const catalog = url ? new RemoteCatalog({ url }) : new LocalCatalog({ skills });
await createServer({ orchestrator, catalog, store, recent: usage.top() }).connect(new StdioServerTransport());
