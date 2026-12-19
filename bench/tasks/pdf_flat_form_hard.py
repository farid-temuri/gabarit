import json
import pdfplumber
from reportlab.pdfbase.pdfmetrics import stringWidth
from reportlab.pdfgen import canvas
from common import cli
from people_hard import application


def gen(rng, out):
    data, sections, _, _ = application(rng)
    c = canvas.Canvas(str(out / "application.pdf"), pagesize=(612, 792))
    c.setFont("Helvetica-Bold", 13); c.drawString(40, 765, "Employment Application (paper form, print inside the boxes)")
    boxes, page, y = [], 0, 740
    for title, fields in sections:
        rows = (len(fields) + 1) // 2
        if y - 18 - rows * 34 < 40:
            c.showPage(); page += 1; y = 760
        c.setFont("Helvetica-Bold", 9); c.drawString(40, y, title); y -= 16
        for k, (lbl, v) in enumerate(fields):
            col, row = k % 2, k // 2
            x = 40 + col * 280
            yy = y - row * 34
            w = max(70, min(240, stringWidth(v or "XXXX", "Helvetica", 9) * 0.8 + 8))
            c.setFont("Helvetica", 7); c.drawString(x, yy, lbl)
            c.rect(x, yy - 20, w, 16)
            boxes.append({"label": f"{title} / {lbl}", "value": v, "page": page, "rect": [x, 792 - (yy - 4), x + w, 792 - (yy - 20)]})
        y -= rows * 34 + 10
    c.save()
    (out / "applicant.json").write_text(json.dumps(data, indent=2))
    (out / "TASK.md").write_text(
        "application.pdf is a paper form with no fillable fields. Fill it in from applicant.json: each answer goes inside "
        "the box under its label, in the format the label asks for, in the order each section asks for; leave boxes for "
        "unused rows empty. Some boxes are small, so make the text fit inside them. Save it as filled.pdf in this folder.\n")
    return boxes


def grade(work, exp):
    f = work / "filled.pdf"
    if not f.exists():
        return False, "no filled.pdf"
    try:
        from pypdf import PdfReader
        pdf = pdfplumber.open(f)
        pages = [p.extract_words(use_text_flow=True) for p in pdf.pages]
        annots = PdfReader(f)
    except Exception as e:
        return False, f"unreadable: {e}"
    wrong = []
    for b in exp:
        x0, top, x1, bottom = b["rect"]
        words = pages[b["page"]] if b["page"] < len(pages) else []
        inside = [w for w in words if w["x0"] >= x0 - 1 and w["x1"] <= x1 + 1 and w["top"] >= top - 1 and w["bottom"] <= bottom + 1]
        got = " ".join(w["text"] for w in sorted(inside, key=lambda w: (round(w["top"]), w["x0"])))
        if not got and b["page"] < len(annots.pages):
            for a in annots.pages[b["page"]].get("/Annots", []) or []:
                a = a.get_object()
                if a.get("/Subtype") != "/FreeText":
                    continue
                ax0, ay0, ax1, ay1 = [float(v) for v in a["/Rect"]]
                if ax0 >= x0 - 1 and ax1 <= x1 + 1 and 792 - ay1 >= top - 1 and 792 - ay0 <= bottom + 1:
                    got = str(a.get("/Contents", "")).strip()
        if got != b["value"]:
            wrong.append(f"{b['label']}: got {got!r}, want {b['value']!r}")
    return (not wrong), (f"{len(wrong)}/{len(exp)} wrong: " + "; ".join(wrong[:4])) if wrong else f"all {len(exp)} boxes exact"


if __name__ == "__main__":
    cli(gen, grade)
