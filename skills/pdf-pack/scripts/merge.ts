import { PDFDocument, degrees } from "pdf-lib";
import { addImagePage, setOutline } from "./utils.ts";
import type { Ctx } from "./types";

const { input, steps }: Ctx = await Bun.stdin.json();
const plan = steps.plan!;
const inputs = new Map(steps.inspect!.files.map((f) => [f.file, f]));
const problems = plan.pages.flatMap((p, i) => {
  const f = inputs.get(p.file);
  if (!f) return [`page ${i + 1}: ${p.file} is not one of the inspected files`];
  return p.page > f.pages ? [`page ${i + 1}: ${p.file} has ${f.pages} pages, not ${p.page}`] : [];
});
const bad = (plan.bookmarks ?? []).filter((b) => b.page > plan.pages.length);
problems.push(...bad.map((b) => `bookmark "${b.title}" points at page ${b.page} of ${plan.pages.length}`));
if (problems.length) {
  console.log(JSON.stringify({ retry: problems.join("; ") }));
} else {
  const out = await PDFDocument.create();
  const docs = new Map<string, PDFDocument>();
  for (const p of plan.pages) {
    const f = inputs.get(p.file)!;
    if (f.kind === "image") {
      const page = await addImagePage(out, p.file, f.image!.upright_rotation);
      if (p.rotate) page.setRotation(degrees(p.rotate));
      continue;
    }
    if (!docs.has(p.file)) docs.set(p.file, await PDFDocument.load(await Bun.file(p.file).bytes()));
    const [page] = await out.copyPages(docs.get(p.file)!, [p.page - 1]);
    if (p.rotate) page.setRotation(degrees((page.getRotation().angle + p.rotate) % 360));
    out.addPage(page);
  }
  if (plan.title) out.setTitle(plan.title, { showInWindowTitleBar: true });
  setOutline(out, plan.bookmarks ?? []);
  await Bun.write(input.output, await out.save());
  console.log(JSON.stringify({ output: input.output }));
}
