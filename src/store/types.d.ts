import type { Skill } from "../orchestrator/orchestrator.ts";

// Where one skill version comes from, as the backend sends it next to a search hit.
// `sig` signs signed(name, source): the name, version and sha256 together, so none can be swapped alone.
export type Source = {
  version: string;
  url: string; // the tarball: a .tar.gz of the pack folder, *.rails.yaml at its top level
  sha256: string; // hex, of the tarball bytes
  sig: string; // base64 Ed25519 signature
};

export type Offer = { name: string; source?: Source };

export type Deps = {
  skills: Map<string, Skill>; // the orchestrator's map: installed skills are added to it
  root?: string; // default: ~/.gabarit/skills
  publicKey?: string; // default: PUBLISHER_KEY
  fetch?: (url: string) => Promise<Response>; // default: global fetch
  untar?: (tarball: string, dir: string) => Promise<void>; // default: system tar
};
