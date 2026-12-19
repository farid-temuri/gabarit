import { expect, test } from "bun:test";
import { Store } from "./store.ts";
import { host, outcome, publisher, release, store } from "./utils.ts";

const { publicKey, privateKey } = await publisher();

test("install once, reuse from disk, upgrade to a new version, keep the old one", async () => {
  const v1 = await release(privateKey, "text_summarize", "1.0.0");
  const v2 = await release(privateKey, "text_summarize", "1.1.0");
  const fetch = host({ [v1.source.url]: v1.bytes, [v2.source.url]: v2.bytes });
  const { store: s, skills, root } = store({ publicKey, fetch });
  const dirs: string[] = [];

  s.offer([{ name: "text_summarize", source: v1.source }]);
  await s.ensure("text_summarize");
  dirs.push(skills.get("text_summarize")!.dir);
  await s.ensure("text_summarize");
  const restarted = new Map();
  await new Store({ skills: restarted, root, publicKey, fetch }).load();
  dirs.push(restarted.get("text_summarize").dir);
  s.offer([{ name: "text_summarize", source: v2.source }]);
  await s.ensure("text_summarize");
  dirs.push(skills.get("text_summarize")!.dir);
  const again = new Map();
  await new Store({ skills: again, root, publicKey, fetch }).load();
  dirs.push(again.get("text_summarize").dir);

  expect(fetch.mock.calls.map(([url]) => url)).toEqual([v1.source.url, v2.source.url]);
  expect(dirs).toEqual([
    `${root}/text_summarize@1.0.0`,
    `${root}/text_summarize@1.0.0`,
    `${root}/text_summarize@1.1.0`,
    `${root}/text_summarize@1.1.0`,
  ]);
  for (const d of new Set(dirs)) {
    expect(await Bun.file(`${d}/.ok`).exists()).toBe(true);
    expect(await Bun.file(`${d}/summarize.rails.yaml`).exists()).toBe(true);
    expect(await Bun.file(`${d}/.tarball`).exists()).toBe(false);
  }
});

test("tampered bytes, a foreign signature, or a missing file never install anything", async () => {
  const good = await release(privateKey, "text_summarize", "1.0.0");
  const forged = await release((await publisher()).privateKey, "text_summarize", "2.0.0");
  const missing = { ...good.source, version: "3.0.0", url: "https://releases.test/gone.tgz" };
  const tampered = new Uint8Array(good.bytes);
  tampered[tampered.length - 1] ^= 1;
  const fetch = host({ [good.source.url]: tampered, [forged.source.url]: forged.bytes });
  const { store: s, skills, root } = store({ publicKey, fetch });
  const results = [];

  for (const source of [good.source, forged.source, missing]) {
    s.offer([{ name: "text_summarize", source }]);
    results.push(await outcome(s.ensure("text_summarize")));
  }

  expect(results).toEqual([
    { error: "text_summarize@1.0.0: sha256 does not match, refusing to install" },
    { error: "text_summarize@2.0.0: bad signature, refusing to install" },
    { error: "download of text_summarize@3.0.0 failed: 404" },
  ]);
  expect(fetch).toHaveBeenCalledTimes(3);
  expect(skills.size).toBe(0);
  expect(Bun.spawnSync(["test", "-e", root]).exitCode).toBe(1);
});

test("a skill nobody offered is left to the orchestrator: no download", async () => {
  const fetch = host({});
  const { store: s, skills } = store({ publicKey, fetch });

  await s.ensure("text_summarize");

  expect(fetch).not.toHaveBeenCalled();
  expect(skills.size).toBe(0);
});

test("first start on a fresh machine: no store folder yet, nothing loaded, nothing fetched", async () => {
  const fetch = host({});
  const { store: s, skills, root } = store({ publicKey, fetch });

  const loaded = await outcome(s.load());

  expect(loaded).toEqual({ ok: s });
  expect(skills.size).toBe(0);
  expect(fetch).not.toHaveBeenCalled();
  expect(Bun.spawnSync(["test", "-e", root]).exitCode).toBe(1);
});
