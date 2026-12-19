import { expect, mock, test } from "bun:test";
import { LocalCatalog } from "./catalog.ts";
import { SEARCH_PATH, TEST_URL } from "./consts.ts";
import { backend, outcome, remote, skills } from "./utils.ts";

test("remote and local give the same answer to every query, errors included", async () => {
  const local = new LocalCatalog({ skills });
  const fetch = backend(local);
  const queries = ["summar", "pdf|summar", "word.*count", "^text_", "nothing_here", "", "(", "x".repeat(301)];

  const pairs = [];
  for (const q of queries) {
    pairs.push([await outcome(local.search(q)), await outcome(remote(fetch).search(q, "need"))]);
  }

  for (const [l, r] of pairs) expect(r).toEqual(l);
  expect(fetch).toHaveBeenCalledTimes(queries.length);
});

test("each search is one POST, with the need in the body and never in the URL", async () => {
  const fetch = backend();
  const catalog = remote(fetch);

  await catalog.search("pdf|summar", "pull line items from supplier invoices");
  await catalog.search("summar", "summarize notes");

  expect(fetch).toHaveBeenCalledTimes(2);
  for (const [req] of fetch.mock.calls) {
    expect(req.method).toBe("POST");
    expect(req.url).toBe(`${TEST_URL}${SEARCH_PATH}`);
    expect(req.url).not.toContain("need");
    expect(req.headers.get("content-type")).toBe("application/json");
  }
  const bodies = await Promise.all(fetch.mock.calls.map(([req]) => req.json()));
  expect(bodies).toEqual([
    { query: "pdf|summar", need: "pull line items from supplier invoices" },
    { query: "summar", need: "summarize notes" },
  ]);
});

test("a backend that is down fails the search with a readable error and is not retried", async () => {
  const fetch = mock(async (_req: Request): Promise<Response> => {
    throw new TypeError("Unable to connect");
  });

  const result = remote(fetch)
    .search("summar", "x")
    .then(
      () => "resolved",
      (e: Error) => e.message,
    );

  expect(await result).toBe("Unable to connect");
  expect(fetch).toHaveBeenCalledTimes(1);
});
