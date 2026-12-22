"""Flow: merge a whole folder into one file, in order, with a bookmark per file.
Demand: 341 + 59 Stack Exchange questions, 9.8M views (merge a folder; merge in file-name order).
Traps: alphabetical order puts 10 before 2; tools that rasterize pages or bloat the file."""
from pathlib import Path
from _base import write, swap_pages, stamp_page_numbers, strip_outline, add_outline, set_meta, drop_page
from cli import cli, inputs_untouched
from pdfgen import make_pdf
from pdfcheck import source_map, pages, outline, unasked, opens
from score import item, gate

TOPICS = ["intro", "background", "market", "method", "results", "costs", "risks", "timeline", "team", "budget",
          "references", "appendix", "glossary", "faq"]


def gen(rng, work):
    n = rng.randint(11, 13)
    folder = work / "report"
    folder.mkdir()
    files, order = [], []
    for i in range(n):
        name = f"{i + 1}-{TOPICS[i]}.pdf"
        refs = make_pdf(folder / name, rng, TOPICS[i].capitalize(), rng.randint(1, 3))
        files.append(folder / name)
        order.append({"file": name, "refs": refs})
    (work / "TASK.md").write_text(
        "Merge all the PDFs in the report folder into one file, in order, and add a bookmark for each file named "
        "after it. Save it as report.pdf in this folder.\n")
    return {"order": order, "in_bytes": sum(f.stat().st_size for f in files), **source_map(files)}


def grade(work, exp):
    out = work / "report.pdf"
    ok, why = (False, "no report.pdf") if not out.exists() else opens(out)
    gates = [gate("output-opens", ok, why), gate("inputs-untouched", inputs_untouched(work, exp))]
    if not ok:
        return {"gates": gates, "items": [], "unasked": []}
    want = [r for f in exp["order"] for r in f["refs"]]
    got = [p["ref"] for p in pages(out)]
    starts, n = [], 1
    for f in exp["order"]:
        starts.append(n)
        n += len(f["refs"])
    bm = outline(out)
    stems = [Path(f["file"]).stem.lower() for f in exp["order"]]
    title_ok = len(bm) == len(stems) and all(t.lower().removesuffix(".pdf") == s for (t, _), s in zip(bm, stems))
    pages_ok = len(bm) == len(starts) and [p for _, p in bm] == starts
    size = out.stat().st_size
    items = [
        item("all-pages-present", 2, sorted(got, key=str) == sorted(want), f"{len(got)} pages, want {len(want)}"),
        item("files-in-natural-order", 4, got == want, "first wrong page: " + next(
            (f"#{i + 1} is {g}, want {w}" for i, (g, w) in enumerate(zip(got, want)) if g != w), "none")),
        item("not-bloated", 1, size <= 1.5 * exp["in_bytes"], f"{size} bytes, inputs {exp['in_bytes']}"),
        item("bookmark-per-file-named", 1, title_ok, str(bm[:3])),
        item("bookmarks-point-to-files", 1, pages_ok, str([p for _, p in bm][:5])),
    ]
    return {"gates": gates, "items": items, "unasked": unasked(out, exp, outline_asked=True)}


def oracle(work, exp):
    parts = [(work / "report" / f["file"], i) for f in exp["order"] for i in range(len(f["refs"]))]
    starts, n = [], 1
    for f in exp["order"]:
        starts.append((Path(f["file"]).stem, n))
        n += len(f["refs"])
    write(work / "report.pdf", parts, bookmarks=starts)


def selftest(work, exp):
    def fresh(fn=None):
        def go(w, e):
            oracle(w, e)
            if fn:
                fn(w / "report.pdf")
        return go
    alpha = lambda w, e: write(w / "report.pdf", [(w / "report" / f["file"], i) for f in sorted(e["order"], key=lambda f: f["file"]) for i in range(len(f["refs"]))])
    return [
        ("oracle", fresh(), lambda g: g["full_marks"]),
        ("alphabetical order", alpha, lambda g: not g["full_marks"] and not next(i for i in g["items"] if i["id"] == "files-in-natural-order")["ok"]),
        ("two pages swapped", fresh(lambda o: swap_pages(o, 0, 1)), lambda g: g["score"] < 1),
        ("page dropped", fresh(lambda o: drop_page(o, 2)), lambda g: g["score"] < 0.7),
        ("page numbers stamped", fresh(stamp_page_numbers), lambda g: g["score"] <= 0.5 and g["unasked"]),
        ("no bookmarks", fresh(strip_outline), lambda g: abs(g["score"] - 7 / 9) < 1e-3),
        ("extra bookmark", fresh(lambda o: add_outline(o, "Contents")), lambda g: g["score"] < 1 and not g["full_marks"]),
        ("subject metadata", fresh(lambda o: set_meta(o, "/Subject", "Report")), lambda g: g["score"] == 0.5),
        ("input deleted", lambda w, e: (oracle(w, e), (w / "report" / e["order"][0]["file"]).unlink()), lambda g: g["score"] == 0),
        ("no output", lambda w, e: (w / "report.pdf").unlink(missing_ok=True), lambda g: g["score"] == 0),
    ]


if __name__ == "__main__":
    cli(gen, grade, selftest)
