import { parseSkill } from "../src/orchestrator/orchestrator.ts";
import { checkSource, pack, sha256, sign, signed, type Source } from "../src/store/store.ts";

const [name, version, flag] = Bun.argv.slice(2);
if (!name || !version) throw new Error("usage: bun run release <skill-name> <version> [--dry]");
const dry = flag === "--dry";
const tag = `${name}@${version}`;

const sh = (cmd: string[]) => {
  const r = Bun.spawnSync(cmd, { stderr: "pipe" });
  if (r.exitCode !== 0) throw new Error(`${cmd.join(" ")}: ${r.stderr.toString().trim()}`);
  return r.stdout.toString().trim();
};

let dir = "";
let description = "";
let input: object = {};
for (const rel of new Bun.Glob("skills/*/*.rails.yaml").scanSync()) {
  const s = await parseSkill(rel, rel.slice(0, rel.lastIndexOf("/")));
  if (s.name === name) ({ dir, description, input } = s);
}
if (!dir) throw new Error(`no skill named ${name} under skills/`);
if (sh(["git", "status", "--porcelain", "--", dir])) throw new Error(`${dir} has uncommitted changes: commit first`);
if (sh(["git", "tag", "--list", tag])) throw new Error(`tag ${tag} already exists: versions never change`);

sh(["bun", "scripts/build-pack.ts", dir]);
const keyFile = Bun.env.GABARIT_PUBLISHER_KEY ?? `${Bun.env.HOME}/.gabarit/publisher.key`;
const bytes = await pack(dir);
const file = `${name}-${version}.tgz`;
await Bun.write(`dist/skills/${file}`, bytes);
const hash = sha256(bytes);
const repo = dry ? "OWNER/REPO" : sh(["gh", "repo", "view", "--json", "nameWithOwner", "-q", ".nameWithOwner"]);
const source: Source = {
  version,
  url: `https://github.com/${repo}/releases/download/${encodeURIComponent(tag)}/${file}`,
  sha256: hash,
  sig: await sign((await Bun.file(keyFile).text()).trim(), signed(name, { version, sha256: hash })),
};
const bad = checkSource(name, source);
if (bad) throw new Error(bad);
const body = { name, description, input, source };
if (dry) {
  console.log(JSON.stringify(body, null, 2));
  process.exit(0);
}

const backend = Bun.env.GABARIT_BACKEND_URL;
const token = Bun.env.GABARIT_ADMIN_TOKEN;
if (!backend || !token) throw new Error("set GABARIT_BACKEND_URL and GABARIT_ADMIN_TOKEN");

sh(["git", "tag", tag]);
sh(["git", "push", "origin", tag]);
sh(["gh", "release", "create", tag, `dist/skills/${file}`, "--title", tag, "--notes", description]);
const served = new Uint8Array(await (await fetch(source.url)).arrayBuffer());
if (sha256(served) !== hash) throw new Error(`GitHub serves other bytes at ${source.url}: not registering`);
const res = await fetch(`${backend}/releases`, {
  method: "POST",
  headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
  body: JSON.stringify(body),
});
if (!res.ok) throw new Error(`backend refused ${tag}: ${res.status} ${await res.text()}`);
console.log(`released ${tag}: ${source.url}`);
