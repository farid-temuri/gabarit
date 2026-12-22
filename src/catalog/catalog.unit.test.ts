import { describe, expect, test } from "bun:test";
import { search } from "./catalog.ts";
import { answering, remote, skills } from "./utils.ts";

describe("search: grep -iE patterns", () => {
  test.each([
    { query: "summarize", want: ["text_summarize"] },
    { query: "SUMMAR", want: ["text_summarize"] },
    { query: "pdf|invoice|summar", want: ["text_summarize"] },
    { query: "word.*counts", want: ["text_summarize"] },
    { query: "^text_", want: ["text_summarize"] },
    { query: "summarize text", want: [] },
    { query: "pdf|invoice", want: [] },
    { query: "", want: [] },
    { query: "   ", want: [] },
  ])("$query → $want", ({ query, want }) => {
    expect(search(skills, query).map((s) => s.name)).toEqual([...want]);
  });
});

describe("search: ranking", () => {
  const base = skills.get("text_summarize")!;
  const catalog = new Map([
    ["joiner", { ...base, name: "joiner", description: "Join pdf files, pdf after pdf." }],
    ["pdf_merge", { ...base, name: "pdf_merge", description: "Merge documents." }],
    ["pdf_pdf", { ...base, name: "pdf_pdf", description: "Merge pdf documents." }],
  ]);
  test.each([
    { query: "pdf", want: ["pdf_pdf", "joiner", "pdf_merge"] },
    { query: "merge", want: ["pdf_merge", "pdf_pdf"] },
    { query: "join|merge", want: ["joiner", "pdf_merge", "pdf_pdf"] },
  ])("$query → $want", ({ query, want }) => {
    expect(search(catalog, query).map((s) => s.name)).toEqual([...want]);
  });
});

describe("search: bad patterns", () => {
  test.each<{ query: string }>([{ query: "(" }, { query: "[a-" }, { query: "x".repeat(301) }])(
    "$query",
    ({ query }) => {
      expect(() => search(skills, query)).toThrow("bad pattern");
    },
  );
});

describe("remote: backend answers", () => {
  test.each<{ status: number; body: string; want: { hits: string[] } | { error: string } }>([
    { status: 200, body: '[{"name":"a","description":"A."}]', want: { hits: ["a"] } },
    { status: 200, body: "[]", want: { hits: [] } },
    { status: 400, body: "bad pattern: Unterminated group", want: { error: "bad pattern: Unterminated group" } },
    { status: 500, body: "boom", want: { error: "catalog 500: boom" } },
    { status: 200, body: '{"name":"a"}', want: { error: "malformed" } },
    { status: 200, body: '[{"name":1,"description":"A."}]', want: { error: "malformed" } },
  ])("$status $body", async ({ status, body, want }) => {
    const r = remote(answering(status, body)).search("x", "y");
    if ("hits" in want) expect((await r).map((h) => h.name)).toEqual(want.hits);
    else await expect(r).rejects.toThrow(want.error);
  });
});

test.each([{ query: "summar" }, { query: "TEXT" }])("hits carry the input schema: $query", ({ query }) => {
  for (const h of search(skills, query)) expect(h.input).toEqual(skills.get(h.name)!.input);
});
