import { KEYCHAIN_SERVICE, TOKEN_MIN_LEFT_MS } from "./consts.ts";
import type { Arm } from "./types";

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const sh = async (cmd: string[], opts: { cwd?: string; env?: Record<string, string | undefined> } = {}) => {
  const p = Bun.spawn(cmd, { ...opts, stdout: "pipe", stderr: "pipe" });
  const [o, e, code] = await Promise.all([p.stdout.text(), p.stderr.text(), p.exited]);
  if (code !== 0) throw new Error(`${cmd.join(" ")} failed (${code}): ${e.slice(-800)}`);
  return o.trim();
};

export const sha256 = (data: string | Uint8Array) => new Bun.CryptoHasher("sha256").update(data).digest("hex");

export async function hashFiles(dir: string, pattern: string) {
  const files = [...new Bun.Glob(pattern).scanSync({ cwd: dir })].toSorted();
  const h = new Bun.CryptoHasher("sha256");
  for (const f of files) h.update(f).update(await Bun.file(`${dir}/${f}`).bytes());
  return h.digest("hex");
}

// Deterministic shuffle (mulberry32), so a plan's job order can be recomputed from its seed.
export function shuffle<T>(xs: T[], seed: number) {
  let a = seed >>> 0;
  const rnd = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// The current Claude Code OAuth access token from the Mac's Keychain, never the refresh token. If it would expire
// during a run, asks the Mac's own Claude Code to refresh it (a one-word Haiku call) and waits until it has.
export async function freshToken(): Promise<string> {
  for (let tries = 0; ; tries++) {
    const raw = await sh(["security", "find-generic-password", "-s", KEYCHAIN_SERVICE, "-w"]);
    const { accessToken, expiresAt } = JSON.parse(raw).claudeAiOauth;
    if (expiresAt - Date.now() > TOKEN_MIN_LEFT_MS) return accessToken;
    if (tries % 5 === 0) {
      const tmp = await sh(["mktemp", "-d"]);
      await sh(["claude", "-p", "--model", "haiku", "--setting-sources", "", "Reply ok"], { cwd: tmp }).catch(() => "");
    }
    console.log(`token expires in ${Math.round((expiresAt - Date.now()) / 60000)} min; waiting for a refresh`);
    await sleep(60_000);
  }
}

// Which strings of this machine must never leave it in a published run.
// Compared case-insensitively. The computer name is reachable from inside the sandbox (scutil talks to configd, which
// the network needs), so it and its words are listed here: a run that printed it cannot be published.
export async function privatePatterns() {
  const email = await sh(["git", "config", "user.email"]).catch(() => "");
  const names = await Promise.all(
    ["ComputerName", "LocalHostName"].map((k) => sh(["scutil", "--get", k]).catch(() => "")),
  );
  const words = names.flatMap((n) => n.split(/[^\p{L}\p{N}]+/u)).map((w) => w.replace(/s$/, ""));
  return [Bun.env.HOME, Bun.env.USER, email, ...names, ...words, "sk-ant-", "Documents/GitHub"]
    .filter((s): s is string => !!s && s.length > 3 && !/^(macbook|pro|air|imac|mini|local)$/i.test(s))
    .map((s) => s.toLowerCase());
}

// Whether the run reached for its arm's tool: the Gabarit tool through skill_run, or the competitor skill.
export function toolUsed(transcript: string, arm: Arm, tool: string) {
  if (arm === "plain") return false;
  const uses = transcript
    .split("\n")
    .filter(Boolean)
    .flatMap((l) => JSON.parse(l).message?.content ?? [])
    .filter((c: { type?: string }) => c.type === "tool_use");
  if (arm === "gabarit")
    return uses.some(
      (c: { name: string; input: { name?: string } }) => c.name.endsWith("skill_run") && c.input?.name === tool,
    );
  return uses.some(
    (c: { name: string; input: unknown }) => c.name === "Skill" || JSON.stringify(c.input).includes(".claude/skills/"),
  );
}

export const median = (xs: number[]) => {
  const s = xs.toSorted((a, b) => a - b);
  if (!s.length) return 0;
  const mid = Math.floor((s.length - 1) / 2);
  return (s[mid] + s[s.length - 1 - mid]) / 2;
};

export const p90 = (xs: number[]) =>
  xs.toSorted((a, b) => a - b)[Math.min(xs.length - 1, Math.floor(xs.length * 0.9))] ?? 0;
