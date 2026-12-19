import { expect, test } from "bun:test";
import { disk, fail, succeed } from "./utils.ts";

test("successful runs are remembered across sessions", async () => {
  const d = disk();

  const first = await d.session(async (o) => {
    await succeed(o);
    await succeed(o);
  });
  const second = await d.session(async () => {});

  expect(first.top()).toEqual([{ name: "text_summarize", runs: 2 }]);
  expect(second.top()).toEqual(first.top());
  expect(d.read).toHaveBeenCalledTimes(2);
  expect(d.write).toHaveBeenCalledTimes(2);
  expect(d.saved()).toEqual({ text_summarize: { runs: 2, last: 2 } });
});

test("failed runs are not counted and write nothing", async () => {
  const d = disk();

  const usage = await d.session(async (o) => {
    await fail(o);
    await fail(o);
  });

  expect(usage.top()).toEqual([]);
  expect(d.write).not.toHaveBeenCalled();
  expect(d.saved()).toEqual({});
});

test("a new session adds to what earlier sessions saved", async () => {
  const d = disk({ text_summarize: { runs: 10, last: 0 }, pdf_merge: { runs: 3, last: 0 } });

  const usage = await d.session(async (o) => {
    await succeed(o);
    await fail(o);
  });

  expect(usage.top()).toEqual([
    { name: "text_summarize", runs: 11 },
    { name: "pdf_merge", runs: 3 },
  ]);
  expect(d.saved().pdf_merge).toEqual({ runs: 3, last: 0 });
});

test("every write saves a store whose run counts only ever go up", async () => {
  const d = disk();

  await d.session(async (o) => {
    for (let i = 0; i < 5; i++) await succeed(o);
  });

  const counts = d.write.mock.calls.map(([s]) => s.text_summarize.runs);
  expect(counts).toEqual([1, 2, 3, 4, 5]);
  const times = d.write.mock.calls.map(([s]) => s.text_summarize.last);
  expect(times.every((t, i) => i === 0 || t > times[i - 1])).toBe(true);
});
