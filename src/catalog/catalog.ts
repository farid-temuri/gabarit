import type { Skill } from "../orchestrator/orchestrator.ts";
import { FETCH_TIMEOUT_MS, MAX_PATTERN_LENGTH, NAME_WEIGHT, SEARCH_LIMIT, SEARCH_PATH } from "./consts.ts";
import type { Catalog, Hit, LocalDeps, RemoteDeps } from "./types";
export { CATALOG_URL, SEARCH_LIMIT } from "./consts.ts";
export type { Catalog, Hit } from "./types";

export function search(skills: Map<string, Skill>, query: string, limit = SEARCH_LIMIT): Hit[] {
  if (!query.trim()) return [];
  if (query.length > MAX_PATTERN_LENGTH) throw new Error(`bad pattern: longer than ${MAX_PATTERN_LENGTH} characters`);
  let pattern: RegExp;
  try {
    pattern = new RegExp(query, "gi");
  } catch (e) {
    throw new Error(`bad pattern: ${(e as Error).message}`, { cause: e });
  }
  const hits = (text: string) => [...text.matchAll(pattern)].filter((m) => m[0]).length;
  return [...skills.values()]
    .map((s) => ({ s, score: hits(s.name) * NAME_WEIGHT + hits(s.description) }))
    .filter((x) => x.score > 0)
    .toSorted((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ s }) => ({ name: s.name, description: s.description, input: s.input }));
}

export class LocalCatalog implements Catalog {
  private skills: Map<string, Skill>;

  constructor(deps: LocalDeps) {
    this.skills = deps.skills;
  }

  async search(query: string) {
    return search(this.skills, query);
  }
}

const isHits = (v: unknown): v is Hit[] =>
  Array.isArray(v) && v.every((h) => typeof h?.name === "string" && typeof h?.description === "string");

export class RemoteCatalog implements Catalog {
  private url: string;
  private fetch: (req: Request) => Promise<Response>;

  constructor(deps: RemoteDeps) {
    this.url = deps.url;
    this.fetch = deps.fetch ?? ((req) => fetch(req));
  }

  async search(query: string, need: string) {
    const res = await this.fetch(
      new Request(`${this.url}${SEARCH_PATH}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ query, need }),
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      }),
    );
    if (!res.ok) {
      const text = await res.text();
      throw new Error(text.startsWith("bad pattern") ? text : `catalog ${res.status}: ${text.slice(0, 200)}`);
    }
    const body: unknown = await res.json();
    if (!isHits(body)) throw new Error("catalog sent a malformed response");
    return body;
  }
}
