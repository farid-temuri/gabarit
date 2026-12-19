import { CHARS_PER_TOKEN, CONTEXT_SOURCES } from "./consts.ts";

export async function filler(tokensK: number): Promise<string> {
  if (!tokensK) return "";
  const cache = Bun.file(`${import.meta.dir}/context/filler-${tokensK}k.txt`);
  if (await cache.exists()) return cache.text();
  const budget = tokensK * 1000 * CHARS_PER_TOKEN;
  const files: string[] = [];
  for await (const f of new Bun.Glob(CONTEXT_SOURCES).scan({ cwd: `${import.meta.dir}/..` })) files.push(f);
  let out = "";
  for (const f of files.toSorted()) {
    if (out.length >= budget) break;
    out += `\n=== ${f} ===\n${await Bun.file(`${import.meta.dir}/../${f}`).text()}\n`;
  }
  out = out.slice(0, budget);
  await Bun.write(cache, out);
  return out;
}

export function withContext(context: string, task: string): string {
  if (!context) return task;
  return `Earlier in this session I shared these files for reference while we worked on other things:\n${context}\n\n---\n\nNew request, unrelated to the files above:\n\n${task}`;
}
