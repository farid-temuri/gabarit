import { PDFDocument } from "pdf-lib";
import { SIZE_TOLERANCE } from "./consts.ts";
import { inspectFile, readOutline } from "./utils.ts";
import type { Ctx } from "./types";

const { input, steps }: Ctx = await Bun.stdin.json();
const plan = steps.plan!;
const inputs = new Map(steps.inspect!.files.map((f) => [f.file, f]));
const doc = await PDFDocument.load(await Bun.file(input.output).bytes());
const got = (await inspectFile(input.output)).sizes;
const problems: string[] = [];
if (got.length !== plan.pages.length) problems.push(`output has ${got.length} pages, plan has ${plan.pages.length}`);
plan.pages.forEach((p, i) => {
  const [w, h, r] = inputs.get(p.file)!.sizes[p.page - 1];
  const [gw, gh, gr] = got[i] ?? [0, 0, 0];
  const want = (r + (p.rotate ?? 0)) % 360;
  if (Math.abs(gw - w) > SIZE_TOLERANCE || Math.abs(gh - h) > SIZE_TOLERANCE || gr !== want)
    problems.push(`output page ${i + 1} is ${gw}x${gh}/${gr}°, its source is ${w}x${h}/${want}°`);
});
if ((doc.getTitle() ?? undefined) !== plan.title) problems.push(`title is ${doc.getTitle()}, plan says ${plan.title}`);
const outline = readOutline(doc);
const want = plan.bookmarks ?? [];
if (JSON.stringify(outline) !== JSON.stringify(want.map((b) => ({ title: b.title, page: b.page }))))
  problems.push(`bookmarks read back as ${JSON.stringify(outline)}`);
if (problems.length)
  console.log(JSON.stringify({ retry: `the merged file does not match the plan: ${problems.join("; ")}` }));
else
  console.log(
    JSON.stringify({ output: input.output, pages: got.length, title: plan.title ?? null, bookmarks: outline.length }),
  );
