import json
import pdfplumber
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
from common import cli
from people import person


def gen(rng, out):
    data, text, _, _ = person(rng)
    rng.shuffle(text)
    text = text[:16]
    c = canvas.Canvas(str(out / "application.pdf"), pagesize=letter)
    c.setFont("Helvetica-Bold", 14)
    c.drawString(50, 760, "Tenant Application (print clearly inside the boxes)")
    boxes, y = [], 720
    for lbl, v in text:
        c.setFont("Helvetica", 9)
        c.drawString(50, y + 6, lbl)
        x0, w, h = 300, 260, 20
        c.rect(x0, y, w, h)
        boxes.append({"label": lbl, "value": v, "rect": [x0, 792 - (y + h), x0 + w, 792 - y]})
        y -= 40
    c.save()
    (out / "applicant.json").write_text(json.dumps(data, indent=2))
    (out / "TASK.md").write_text(
        "application.pdf is a scanned-style form with no fillable fields. Fill it in with the data in applicant.json: "
        "each answer goes inside the box next to its label, in the format the label asks for. "
        "Save it as filled.pdf in this folder.\n"
    )
    return boxes


def grade(work, exp):
    f = work / "filled.pdf"
    if not f.exists():
        return False, "no filled.pdf"
    try:
        with pdfplumber.open(f) as pdf:
            words = pdf.pages[0].extract_words(keep_blank_chars=False, use_text_flow=True)
    except Exception as e:
        return False, f"unreadable: {e}"
    wrong = []
    for b in exp:
        x0, top, x1, bottom = b["rect"]
        inside = [w for w in words if w["x0"] >= x0 - 1 and w["x1"] <= x1 + 1 and w["top"] >= top - 1 and w["bottom"] <= bottom + 1]
        got = " ".join(w["text"] for w in sorted(inside, key=lambda w: (round(w["top"]), w["x0"])))
        if got != b["value"]:
            wrong.append(f"{b['label']}: got {got!r}, want {b['value']!r}")
    return (not wrong), (f"{len(wrong)}/{len(exp)} wrong: " + "; ".join(wrong[:4])) if wrong else f"all {len(exp)} boxes exact"


if __name__ == "__main__":
    cli(gen, grade)
