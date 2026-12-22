import { expand, inspectFile } from "./utils.ts";
import type { Ctx } from "./types";

const { input }: Ctx = await Bun.stdin.json();
const { files, skipped } = await expand(input.files);
if (!files.length) throw new Error(`no PDF or image among: ${input.files.join(", ")}`);
console.log(JSON.stringify({ files: await Promise.all(files.map(inspectFile)), skipped }));
