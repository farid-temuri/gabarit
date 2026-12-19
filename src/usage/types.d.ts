// Per skill: how many runs finished successfully, and when the last one did (ms since epoch).
// "Successfully" means the rails reached the end: every schema and script check passed.
export type SkillUsage = { runs: number; last: number };
export type Store = { [skill: string]: SkillUsage };

export type Recent = { name: string; runs: number };

// What the usage part needs from the outside. Tests swap in memory and a fixed clock.
export type Deps = {
  read?: () => Promise<Store>; // default: the JSON file under the home folder, {} if missing or broken
  write?: (store: Store) => Promise<void>; // default: that same file
  now?: () => number; // default: Date.now
};
