import { describe, expect, test } from "bun:test";
import type { Store } from "./types";
import { top } from "./usage.ts";

describe("top", () => {
  test.each<{ store: Store; limit: number; want: string[] }>([
    { store: {}, limit: 5, want: [] },
    { store: { a: { runs: 1, last: 1 } }, limit: 5, want: ["a"] },
    { store: { a: { runs: 1, last: 1 }, b: { runs: 3, last: 1 } }, limit: 5, want: ["b", "a"] },
    { store: { a: { runs: 2, last: 1 }, b: { runs: 2, last: 9 } }, limit: 5, want: ["b", "a"] },
    {
      store: { a: { runs: 1, last: 1 }, b: { runs: 2, last: 1 }, c: { runs: 3, last: 1 } },
      limit: 2,
      want: ["c", "b"],
    },
  ])("$store limit $limit → $want", ({ store, limit, want }) => {
    expect(top(store, limit).map((r) => r.name)).toEqual(want);
  });
});
