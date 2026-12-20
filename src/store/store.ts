import { parseSkill, type Skill } from "../orchestrator/orchestrator.ts";
import { NAME_PATTERN, PUBLISHER_KEY, STORE_DIR, VERSION_PATTERN, FETCH_TIMEOUT_MS } from "./consts.ts";
import type { Deps, Offer, Source } from "./types";
export type { Offer, Source } from "./types";
export { PUBLISHER_KEY } from "./consts.ts";

const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const toB64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)));

export const signed = (name: string, s: Pick<Source, "version" | "sha256">) => `${name}@${s.version}\n${s.sha256}`;

export const sha256 = (bytes: Uint8Array) => new Bun.CryptoHasher("sha256").update(bytes).digest("hex");

export async function sign(privateKeyPkcs8: string, message: string) {
  const key = await crypto.subtle.importKey("pkcs8", b64(privateKeyPkcs8), { name: "Ed25519" }, false, ["sign"]);
  return toB64(await crypto.subtle.sign("Ed25519", key, new TextEncoder().encode(message)));
}

export async function verify(publicKey: string, message: string, sig: string) {
  const key = await crypto.subtle.importKey("raw", b64(publicKey), { name: "Ed25519" }, false, ["verify"]);
  return crypto.subtle.verify("Ed25519", key, b64(sig), new TextEncoder().encode(message)).catch(() => false);
}

export function checkSource(name: string, s: Source) {
  if (!NAME_PATTERN.test(name)) return `bad skill name: ${name}`;
  if (!VERSION_PATTERN.test(s?.version ?? "")) return `bad version for ${name}: ${s?.version}`;
  if (typeof s.url !== "string" || !s.url.startsWith("https://")) return `bad url for ${name}`;
  if (!/^[0-9a-f]{64}$/.test(s.sha256 ?? "")) return `bad sha256 for ${name}`;
  if (typeof s.sig !== "string") return `missing signature for ${name}`;
}

async function run(cmd: string[]) {
  const proc = Bun.spawn(cmd, { stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([proc.stdout.bytes(), proc.stderr.text(), proc.exited]);
  if (code !== 0) throw new Error(`${cmd[0]} exited ${code}: ${err.trim()}`);
  return out;
}

export const untar = async (tarball: string, dir: string) => void (await run(["tar", "-xzf", tarball, "-C", dir]));

export const pack = (dir: string) => run(["tar", "-czf", "-", "-C", dir, "."]);

export class Store {
  private offered = new Map<string, Source>();
  private installed = new Map<string, string>();
  private skills: Map<string, Skill>;
  private root: string;
  private publicKey: string;
  private fetch: (url: string) => Promise<Response>;
  private untar: (tarball: string, dir: string) => Promise<void>;

  constructor(deps: Deps) {
    this.skills = deps.skills;
    this.root = deps.root ?? `${Bun.env.HOME}/${STORE_DIR}`;
    this.publicKey = deps.publicKey ?? PUBLISHER_KEY;
    this.fetch = deps.fetch ?? ((url) => fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) }));
    this.untar = deps.untar ?? untar;
  }

  async load() {
    const found = new Map<string, { version: string; skill: Skill }>();
    if (Bun.spawnSync(["test", "-d", this.root]).exitCode !== 0) return this;
    for await (const rel of new Bun.Glob("*@*/*.rails.yaml").scan({ cwd: this.root })) {
      const folder = rel.split("/")[0];
      const version = folder.slice(folder.lastIndexOf("@") + 1);
      if (!VERSION_PATTERN.test(version) || !(await Bun.file(`${this.root}/${folder}/.ok`).exists())) continue;
      const skill = await parseSkill(`${this.root}/${rel}`, `${this.root}/${folder}`);
      const best = found.get(skill.name);
      if (!best || Bun.semver.order(version, best.version) > 0) found.set(skill.name, { version, skill });
    }
    for (const [name, { version, skill }] of found) {
      this.skills.set(name, skill);
      this.installed.set(name, version);
    }
    return this;
  }

  offer(hits: Offer[]) {
    for (const h of hits) if (h.source) this.offered.set(h.name, h.source);
  }

  async ensure(name: string) {
    const source = this.offered.get(name);
    if (!source || this.installed.get(name) === source.version) return;
    const bad = checkSource(name, source);
    if (bad) throw new Error(bad);
    const dir = `${this.root}/${name}@${source.version}`;
    if (!(await Bun.file(`${dir}/.ok`).exists())) await this.install(name, source, dir);
    for await (const f of new Bun.Glob("*.rails.yaml").scan({ cwd: dir })) {
      const skill = await parseSkill(`${dir}/${f}`, dir);
      if (skill.name !== name) continue;
      this.skills.set(name, skill);
      this.installed.set(name, source.version);
      return;
    }
    throw new Error(`${name}@${source.version} does not contain skill ${name}`);
  }

  private async install(name: string, s: Source, dir: string) {
    const res = await this.fetch(s.url);
    if (!res.ok) throw new Error(`download of ${name}@${s.version} failed: ${res.status}`);
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (sha256(bytes) !== s.sha256) throw new Error(`${name}@${s.version}: sha256 does not match, refusing to install`);
    if (!(await verify(this.publicKey, signed(name, s), s.sig)))
      throw new Error(`${name}@${s.version}: bad signature, refusing to install`);
    const tmp = `${dir}.tmp-${Bun.randomUUIDv7()}`;
    await Bun.write(`${tmp}/.tarball`, bytes);
    await this.untar(`${tmp}/.tarball`, tmp);
    await Bun.file(`${tmp}/.tarball`).delete();
    await Bun.write(`${tmp}/.ok`, `${s.sha256}\n`);
    if (await Bun.file(`${dir}/.ok`).exists()) await run(["rm", "-rf", tmp]);
    else await run(["mv", tmp, dir]);
  }
}
