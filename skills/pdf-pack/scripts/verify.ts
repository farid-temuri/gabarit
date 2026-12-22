import { PDFDocument } from "pdf-lib";
import { SIZE_TOLERANCE } from "./consts.ts";
import { inspectFile, readOutline } from "./utils.ts";
import type { Ctx } from "./types";

const name = (f: string) => f.slice(f.lastIndexOf("/") + 1);

try {
  const { input, steps }: Ctx = await Bun.stdin.json();
  const plan = steps.merge!;
  const info = new Map(plan.inputs.map((f) => [f.file, f]));
  const doc = await PDFDocument.load(await Bun.file(input.output).bytes());
  const got = (await inspectFile(input.output)).sizes;
  const problems: string[] = [];
  if (got.length !== plan.pages.length) problems.push(`output has ${got.length} pages, expected ${plan.pages.length}`);
  plan.pages.forEach((p, i) => {
    const [w, h, r] = info.get(p.file)!.sizes[p.page - 1];
    const [gw, gh, gr] = got[i] ?? [0, 0, 0];
    const want = (r + p.rotate) % 360;
    if (Math.abs(gw - w) > SIZE_TOLERANCE || Math.abs(gh - h) > SIZE_TOLERANCE || gr !== want)
      problems.push(`output page ${i + 1} is ${gw}x${gh}/${gr}°, its source is ${w}x${h}/${want}°`);
  });
  if ((doc.getTitle() ?? undefined) !== input.title) problems.push(`title reads back as ${doc.getTitle()}`);
  const outline = readOutline(doc);
  if (JSON.stringify(outline) !== JSON.stringify(plan.bookmarks))
    problems.push(`bookmarks read back as ${JSON.stringify(outline)}`);
  if (problems.length) throw new Error(`the merged file does not match the request: ${problems.join("; ")}`);
  console.log(
    JSON.stringify({
      output: input.output,
      pages: plan.pages.map((p) => `${name(p.file)}#${p.page}${p.rotate ? `↻${p.rotate}` : ""}`).join(" "),
      title: input.title ?? null,
      bookmarks: plan.bookmarks,
      checked: "page count, every page's size and rotation against its source, title and bookmarks read back",
    }),
  );
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
