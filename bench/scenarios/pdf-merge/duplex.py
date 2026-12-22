"""Flow: a one-sided scanner. Fronts scanned first, then the flipped stack: backs in reverse order.
Demand: 14 Stack Exchange questions, 106k views ("merge two PDF files containing even and odd pages")."""
from _base import write, set_meta, swap_pages
from cli import cli, inputs_untouched
from pdfgen import code
from pdfcheck import source_map, pages, metadata, unasked, opens
from score import item, gate

TITLES = ["Lease agreement", "Loan application", "School enrolment pack", "Insurance claim"]


def gen(rng, work):
    k = rng.randint(4, 7)
    total = 2 * k
    title = rng.choice(TITLES)
    doc = code(rng)
    labels = [f"Page {i + 1} of {total}" for i in range(total)]
    fronts = _scan(work / "fronts.pdf", rng, title, [i for i in range(total) if i % 2 == 0], labels, doc)
    backs = _scan(work / "backs.pdf", rng, title, [i for i in range(total) if i % 2 == 1][::-1], labels, doc)
    (work / "TASK.md").write_text(
        "My scanner only does one side. I scanned all the fronts into fronts.pdf, then flipped the whole stack over "
        f"and scanned the backs into backs.pdf. Make it one proper document, scan.pdf, and set its title to \"{title}\".\n")
    want = [None] * total
    for i, r in zip([i for i in range(total) if i % 2 == 0], fronts):
        want[i] = r
    for i, r in zip([i for i in range(total) if i % 2 == 1][::-1], backs):
        want[i] = r
    return {"want": want, "title": title, **source_map([work / "fronts.pdf", work / "backs.pdf"])}


def _scan(path, rng, title, page_numbers, labels, doc):
    """Pages of the original document, in scan order; their refs follow the original page number."""
    from reportlab.lib.pagesizes import A4
    from reportlab.pdfgen import canvas
    from pdfgen import WORDS
    c = canvas.Canvas(str(path), pagesize=A4)
    for attr in ("setTitle", "setAuthor", "setSubject", "setCreator"):
        getattr(c, attr)("")
    refs = []
    for i in page_numbers:
        w, h = A4
        c.setFont("Helvetica-Bold", 14)
        c.drawString(56, h - 72, title)
        c.setFont("Helvetica", 10)
        y = h - 110
        for _ in range(rng.randint(18, 30)):
            c.drawString(56, y, " ".join(rng.choice(WORDS) for _ in range(rng.randint(8, 13))).capitalize() + ".")
            y -= 15
        ref = f"{doc}-{i + 1:02d}"
        refs.append(ref)
        c.setFont("Helvetica", 7)
        c.drawString(56, 30, f"ref {ref}")
        c.drawRightString(w - 56, 30, labels[i])
        c.showPage()
    c.save()
    return refs


def grade(work, exp):
    out = work / "scan.pdf"
    ok, why = (False, "no scan.pdf") if not out.exists() else opens(out)
    gates = [gate("output-opens", ok, why), gate("inputs-untouched", inputs_untouched(work, exp))]
    if not ok:
        return {"gates": gates, "items": [], "unasked": []}
    got = [p["ref"] for p in pages(out)]
    want = exp["want"]
    items = [
        item("all-pages-once", 2, sorted(got, key=str) == sorted(want), f"{len(got)} pages, want {len(want)}"),
        item("fronts-and-backs-interleaved", 5, got == want, "first wrong: " + next(
            (f"#{i + 1} is {g}, want {w}" for i, (g, w) in enumerate(zip(got, want)) if g != w), "none")),
        item("title-set", 1, metadata(out).get("/Title") == exp["title"], metadata(out).get("/Title", "none")),
    ]
    return {"gates": gates, "items": items, "unasked": unasked(out, exp, asked_meta=("/Title",))}


def oracle(work, exp, reverse_backs=True):
    fronts = [(work / "fronts.pdf", i) for i in range(len(exp["want"]) // 2)]
    backs = [(work / "backs.pdf", i) for i in range(len(exp["want"]) // 2)]
    backs = backs[::-1] if reverse_backs else backs
    write(work / "scan.pdf", [p for pair in zip(fronts, backs) for p in pair], title=exp["title"])


def selftest(work, exp):
    out = lambda w: w / "scan.pdf"
    return [
        ("oracle", oracle, lambda g: g["full_marks"]),
        ("backs not reversed", lambda w, e: oracle(w, e, reverse_backs=False), lambda g: not g["items"][1]["ok"] and g["items"][0]["ok"]),
        ("fronts then backs", lambda w, e: write(out(w), [(w / "fronts.pdf", i) for i in range(len(e["want"]) // 2)] + [(w / "backs.pdf", i) for i in range(len(e["want"]) // 2)][::-1], title=e["title"]), lambda g: not g["items"][1]["ok"]),
        ("two pages swapped", lambda w, e: (oracle(w, e), swap_pages(out(w), 0, 1)), lambda g: not g["items"][1]["ok"]),
        ("no title", lambda w, e: (oracle(w, e), set_meta(out(w), "/Title", "")), lambda g: abs(g["raw"] - 7 / 8) < 1e-3),
        ("keywords added", lambda w, e: (oracle(w, e), set_meta(out(w), "/Keywords", "scan")), lambda g: g["score"] == 0.5),
    ]


if __name__ == "__main__":
    cli(gen, grade, selftest)
