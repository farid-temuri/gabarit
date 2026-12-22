import { PDFDocument, degrees } from "pdf-lib";
import { addImagePage, layout, setOutline } from "./utils.ts";
import type { Ctx } from "./types";

try {
  const { input }: Ctx = await Bun.stdin.json();
  const plan = await layout(input);
  const info = new Map(plan.inputs.map((f) => [f.file, f]));
  const out = await PDFDocument.create();
  const docs = new Map<string, PDFDocument>();
  for (const p of plan.pages) {
    const f = info.get(p.file)!;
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
  if (input.title) out.setTitle(input.title, { showInWindowTitleBar: true });
  setOutline(out, plan.bookmarks);
  await Bun.write(input.output, await out.save());
  console.log(JSON.stringify(plan));
} catch (e) {
  console.error((e as Error).message);
  process.exit(1);
}
