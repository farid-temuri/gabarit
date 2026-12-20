// Installed skills live in ~/.gabarit/skills/<name>@<version>/, one folder per version, never changed after install.
export const STORE_DIR = ".gabarit/skills";

// Ed25519 public key of the skill publisher, raw 32 bytes, base64. Only tarballs signed by its private key install.
// The private key never ships: it signs releases (scripts/pack.ts) and stays with the publisher.
export const PUBLISHER_KEY = "LcsCQCHsBtq37ZXbvGigJajO9B+97KfrBr9B0sTTGeI=";

// Names and versions become folder names: no slashes, no dots-only, nothing a path could escape with.
export const NAME_PATTERN = /^[a-z0-9][a-z0-9_-]{0,63}$/;
export const VERSION_PATTERN = /^\d+\.\d+\.\d+(-[0-9a-z.]+)?$/;

// Test fixture: a real skill pack to release and install.
export const TEXT_PACK = `${import.meta.dir}/../../skills/text-pack`;

// A stalled download fails after this instead of hanging the agent.
export const FETCH_TIMEOUT_MS = 30_000;
