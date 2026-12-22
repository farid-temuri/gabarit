import { PDFArray, PDFDocument, PDFHexString, PDFName, PDFNull, PDFDict, PDFRef, degrees } from "pdf-lib";
import { A4, EXIF_ROTATION, IMAGE_EXT, IMAGE_MARGIN, PDF_EXT } from "./consts.ts";
import type { Bookmark, Ctx, Input, OutPage, Part } from "./types";

export const naturalSort = (names: string[]) =>
  names.toSorted(new Intl.Collator("en", { numeric: true, sensitivity: "base" }).compare);

// Folders expand to their PDFs and images (top level only), in natural order. Anything else is skipped, not fatal.
export async function expand(paths: string[]) {
  const files: string[] = [];
  const skipped: string[] = [];
  for (const p of paths) {
    const isDir = await Bun.file(p)
      .stat()
      .then((s) => s.isDirectory())
      .catch(() => false);
    const names = isDir ? naturalSort([...new Bun.Glob("*").scanSync({ cwd: p })]).map((n) => `${p}/${n}`) : [p];
    for (const f of names) (PDF_EXT.test(f) || IMAGE_EXT.test(f) ? files : skipped).push(f);
  }
  return { files, skipped };
}

// Reads the EXIF orientation tag from a JPEG's APP1 segment; 1 (upright) when absent.
export function jpegOrientation(b: Uint8Array) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (v.getUint16(0) !== 0xffd8) return 1;
  for (let i = 2; i + 4 < b.length;) {
    const marker = v.getUint16(i);
    const len = v.getUint16(i + 2);
    if (marker === 0xffe1 && String.fromCharCode(...b.subarray(i + 4, i + 8)) === "Exif") {
      const t = i + 10;
      const le = v.getUint16(t) === 0x4949;
      const u16 = (o: number) => v.getUint16(t + o, le);
      const ifd = v.getUint32(t + 4, le);
      for (let k = 0; k < u16(ifd); k++) {
        const e = ifd + 2 + k * 12;
        if (u16(e) === 0x0112) return u16(e + 8);
      }
      return 1;
    }
    if ((marker & 0xff00) !== 0xff00 || marker === 0xffda) return 1;
    i += 2 + len;
  }
  return 1;
}

export async function inspectFile(file: string): Promise<Input> {
  const bytes = await Bun.file(file).bytes();
  if (IMAGE_EXT.test(file)) {
    const doc = await PDFDocument.create();
    const img = /\.png$/i.test(file) ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
    const rot = /\.png$/i.test(file) ? 0 : (EXIF_ROTATION[jpegOrientation(bytes)] ?? 0);
    return {
      file,
      kind: "image",
      pages: 1,
      sizes: [[A4[0], A4[1], 0]],
      image: { width: img.width, height: img.height, upright_rotation: rot },
    };
  }
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  const sizes = doc.getPages().map((p) => {
    const { width, height } = p.getSize();
    return [round(width), round(height), p.getRotation().angle] as [number, number, number];
  });
  return { file, kind: "pdf", pages: sizes.length, sizes };
}

const round = (n: number) => Math.round(n * 100) / 100;

// Draws an image upright on an A4 page: rotated by its EXIF orientation, scaled down to fit, centred.
export async function addImagePage(out: PDFDocument, file: string, rotation: number) {
  const bytes = await Bun.file(file).bytes();
  const img = /\.png$/i.test(file) ? await out.embedPng(bytes) : await out.embedJpg(bytes);
  const page = out.addPage(A4);
  const turned = rotation === 90 || rotation === 270;
  const [w, h] = turned ? [img.height, img.width] : [img.width, img.height];
  const scale = Math.min(1, (A4[0] - 2 * IMAGE_MARGIN) / w, (A4[1] - 2 * IMAGE_MARGIN) / h);
  const [dw, dh] = [w * scale, h * scale];
  const [x0, y0] = [(A4[0] - dw) / 2, (A4[1] - dh) / 2];
  const [iw, ih] = [img.width * scale, img.height * scale];
  const at: Record<number, [number, number]> = {
    0: [x0, y0],
    90: [x0, y0 + dh],
    180: [x0 + dw, y0 + dh],
    270: [x0 + dw, y0],
  };
  const [x, y] = at[rotation] ?? at[0];
  page.drawImage(img, { x, y, width: iw, height: ih, rotate: degrees(-rotation) });
  return page;
}

export function setOutline(out: PDFDocument, bookmarks: Bookmark[]) {
  if (!bookmarks.length) return;
  const pages = out.getPages();
  const root = out.context.nextRef();
  const refs = bookmarks.map(() => out.context.nextRef());
  bookmarks.forEach((b, i) => {
    const dict = out.context.obj({
      Title: PDFHexString.fromText(b.title),
      Parent: root,
      Dest: [pages[b.page - 1].ref, PDFName.of("XYZ"), PDFNull, PDFNull, PDFNull],
    }) as PDFDict;
    if (i > 0) dict.set(PDFName.of("Prev"), refs[i - 1]);
    if (i < refs.length - 1) dict.set(PDFName.of("Next"), refs[i + 1]);
    out.context.assign(refs[i], dict);
  });
  out.context.assign(
    root,
    out.context.obj({ Type: "Outlines", First: refs[0], Last: refs[refs.length - 1], Count: refs.length }),
  );
  out.catalog.set(PDFName.of("Outlines"), root);
}

// Reads the top-level outline back as {title, page}; page counted from 1, 0 when the target is not a page.
export function readOutline(doc: PDFDocument): Bookmark[] {
  const root = doc.catalog.lookupMaybe(PDFName.of("Outlines"), PDFDict);
  const pageRefs = doc.getPages().map((p) => p.ref.toString());
  const out: Bookmark[] = [];
  let item = root?.lookupMaybe(PDFName.of("First"), PDFDict);
  for (let guard = 0; item && guard < 10000; guard++) {
    const title = item.lookup(PDFName.of("Title"));
    const dest = item.lookupMaybe(PDFName.of("Dest"), PDFArray);
    const target = dest?.get(0);
    out.push({
      title: title instanceof PDFHexString || "decodeText" in (title ?? {}) ? (title as PDFHexString).decodeText() : "",
      page: target instanceof PDFRef ? pageRefs.indexOf(target.toString()) + 1 : 0,
    });
    item = item.lookupMaybe(PDFName.of("Next"), PDFDict);
  }
  return out;
}

// "1-3,5,8-z,z-1" over a file of n pages -> page numbers from 1, in the order written. z is the last page.
export function parseRange(spec: string | undefined, n: number) {
  if (!spec?.trim()) return Array.from({ length: n }, (_, i) => i + 1);
  const num = (t: string) => {
    const v = t.trim().toLowerCase() === "z" ? n : Number(t.trim());
    if (!Number.isInteger(v) || v < 1 || v > n)
      throw new Error(`page "${t.trim()}" is not between 1 and ${n} in "${spec}"`);
    return v;
  };
  return spec.split(",").flatMap((tok) => {
    const [a, b] = tok.split("-");
    if (b === undefined) return [num(a)];
    const [from, to] = [num(a), num(b)];
    const step = from <= to ? 1 : -1;
    return Array.from({ length: Math.abs(to - from) + 1 }, (_, i) => from + i * step);
  });
}

const stem = (file: string) => file.slice(file.lastIndexOf("/") + 1).replace(/\.[^.]+$/, "");

// Turns the request into the exact list of output pages and where each bookmark lands.
export async function layout(input: Ctx["input"]) {
  const parts: (Part & { info: Input; list: number[] })[] = [];
  for (const part of input.parts) {
    const { files } = await expand([part.file]);
    if (!files.length) throw new Error(`no PDF or image at ${part.file}`);
    for (const [i, file] of files.entries()) {
      const info = await inspectFile(file);
      parts.push({
        ...part,
        file,
        bookmark: i === 0 ? part.bookmark : undefined,
        info,
        list: parseRange(files.length > 1 ? undefined : part.pages, info.pages),
      });
    }
  }
  const pages: (OutPage & { part: number })[] = [];
  if (input.collate) {
    for (let k = 0; parts.some((p) => k < p.list.length); k++)
      parts.forEach(
        (p, i) => k < p.list.length && pages.push({ file: p.file, page: p.list[k], rotate: p.rotate ?? 0, part: i }),
      );
  } else
    parts.forEach((p, i) =>
      p.list.forEach((page) => pages.push({ file: p.file, page, rotate: p.rotate ?? 0, part: i })),
    );
  const first = (pred: (x: (typeof pages)[number]) => boolean) => pages.findIndex(pred) + 1;
  const bookmarks: Bookmark[] = parts.flatMap((p, i) =>
    p.bookmark ? [{ title: p.bookmark, page: first((x) => x.part === i) }] : [],
  );
  if (input.bookmark_files) {
    const seen = new Set<string>();
    for (const x of pages)
      if (!seen.has(x.file)) {
        seen.add(x.file);
        bookmarks.push({ title: stem(x.file), page: first((y) => y.file === x.file) });
      }
  }
  bookmarks.sort((a, b) => a.page - b.page);
  return {
    pages: pages.map((x) => ({ file: x.file, page: x.page, rotate: x.rotate })),
    bookmarks,
    inputs: [...new Map(parts.map((p) => [p.file, p.info])).values()],
  };
}
