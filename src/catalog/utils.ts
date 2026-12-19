import { mock } from "bun:test";
import { loadSkills } from "../orchestrator/orchestrator.ts";
import { type Catalog, LocalCatalog, RemoteCatalog } from "./catalog.ts";
import { SEARCH_PATH, TEST_URL } from "./consts.ts";

export const skills = await loadSkills(`${import.meta.dir}/../../skills`);

// Test utils: a fake backend that answers the way the real one must, by running the local search.
// The spy keeps every Request, so tests can check method, path, and what went in the body.
export function backend(catalog: Catalog = new LocalCatalog({ skills })) {
  return mock(async (req: Request) => {
    if (req.method !== "POST" || new URL(req.url).pathname !== SEARCH_PATH)
      return new Response("not found", { status: 404 });
    const { query, need } = (await req.clone().json()) as { query: string; need: string };
    try {
      return Response.json(await catalog.search(query, need));
    } catch (e) {
      return new Response((e as Error).message, { status: 400 });
    }
  });
}

// A fake backend that always answers with this status and body.
export const answering = (status: number, body: string) =>
  mock(async (_req: Request) => new Response(body, { status, headers: { "content-type": "application/json" } }));

export const remote = (fetch: (req: Request) => Promise<Response>) => new RemoteCatalog({ url: TEST_URL, fetch });

// Settles a promise into { ok } or { error: message }, so success and failure can be compared with toEqual.
export const outcome = (p: Promise<unknown>) =>
  p.then(
    (v) => ({ ok: v }),
    (e: Error) => ({ error: e.message }),
  );
