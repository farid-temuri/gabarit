import { mock } from "bun:test";
import type { Skill } from "../orchestrator/orchestrator.ts";
import { pack, sha256, sign, signed, Store } from "./store.ts";
import { TEXT_PACK } from "./consts.ts";
import type { Deps, Source } from "./types";

const b64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b)));

// A throwaway publisher key pair, so tests sign with a key that is not the real one.
export async function publisher() {
  const k = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, [
    "sign",
    "verify",
  ])) as unknown as CryptoKeyPair;
  return {
    publicKey: b64(await crypto.subtle.exportKey("raw", k.publicKey)),
    privateKey: b64(await crypto.subtle.exportKey("pkcs8", k.privateKey)),
  };
}

// Packs a skill folder the way scripts/pack.ts does and signs it. `bytes` is what the fake host serves at `source.url`.
export async function release(privateKey: string, name: string, version: string, dir = TEXT_PACK) {
  const bytes = await pack(dir);
  const hash = sha256(bytes);
  const source: Source = {
    version,
    url: `https://releases.test/${name}-${version}.tgz`,
    sha256: hash,
    sig: await sign(privateKey, signed(name, { version, sha256: hash })),
  };
  return { bytes, source };
}

export const tempRoot = () => `${Bun.env.TMPDIR ?? "/tmp"}/gabarit-store-${Bun.randomUUIDv7()}`;

// A fake release host: serves the given bytes by URL, 404 otherwise. The spy counts downloads.
export const host = (files: Record<string, Uint8Array>) =>
  mock(async (url: string) => (files[url] ? new Response(files[url]) : new Response("not found", { status: 404 })));

// Builds a store over an empty temp folder. `skills` is the map the orchestrator would share.
export function store(deps: Partial<Deps> & Pick<Deps, "publicKey" | "fetch">) {
  const skills = new Map<string, Skill>();
  const root = deps.root ?? tempRoot();
  return { skills, root, store: new Store({ skills, root, ...deps }) };
}

// Settles a promise into { ok } or { error: message }.
export const outcome = (p: Promise<unknown>) =>
  p.then(
    (ok) => ({ ok }),
    (e: Error) => ({ error: e.message }),
  );
