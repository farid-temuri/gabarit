import type { Event } from "../orchestrator/orchestrator.ts";
import { RECENT_LIMIT, USAGE_FILE } from "./consts.ts";
import type { Deps, Recent, Store } from "./types";

const path = () => `${Bun.env.HOME}/${USAGE_FILE}`;

export type { Recent } from "./types";

export const readFile = async (): Promise<Store> => {
  try {
    return await Bun.file(path()).json();
  } catch {
    return {};
  }
};

export const writeFile = async (store: Store) => {
  await Bun.write(path(), JSON.stringify(store, null, 2));
};

export function top(store: Store, limit = RECENT_LIMIT): Recent[] {
  return Object.entries(store)
    .toSorted(([, a], [, b]) => b.runs - a.runs || b.last - a.last)
    .slice(0, limit)
    .map(([name, r]) => ({ name, runs: r.runs }));
}

export class Usage {
  store: Store = {};
  private read: () => Promise<Store>;
  private write: (store: Store) => Promise<void>;
  private now: () => number;
  private saving: Promise<void> = Promise.resolve();

  constructor(deps: Deps = {}) {
    this.read = deps.read ?? readFile;
    this.write = deps.write ?? writeFile;
    this.now = deps.now ?? Date.now;
  }

  async load() {
    this.store = await this.read();
    return this;
  }

  onEvent(e: Event) {
    if (e.type !== "done") return;
    const r = this.store[e.skill] ?? { runs: 0, last: 0 };
    this.store[e.skill] = { runs: r.runs + 1, last: this.now() };
    const snapshot = structuredClone(this.store);
    this.saving = this.saving.then(() => this.write(snapshot));
  }

  flushed() {
    return this.saving;
  }

  top(limit?: number) {
    return top(this.store, limit);
  }
}
