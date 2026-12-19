import json
from pypdf import PdfReader
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
from common import cli
from people import person


def gen(rng, out):
    data, text, checks, radios = person(rng)
    ids = list(range(1, len(text) + 1))
    rng.shuffle(ids)
    cids = list(range(1, len(checks) + 1))
    rng.shuffle(cids)
    c = canvas.Canvas(str(out / "onboarding_form.pdf"), pagesize=letter)
    expected, y, page = {}, 740, 0
    rows = [("t", lbl, v, f"Text{ids[i]}") for i, (lbl, v) in enumerate(text)]
    rows += [("c", lbl, v, f"Check{cids[i]}") for i, (lbl, v) in enumerate(checks)]
    rows += [("r", lbl, (opts, v), f"Radio{i + 1}") for i, (lbl, opts, v) in enumerate(radios)]
    c.setFont("Helvetica-Bold", 14)
    c.drawString(50, 760, "Employee Onboarding Form")
    for kind, lbl, v, name in rows:
        if y < 70:
            c.showPage()
            y, page = 740, page + 1
        c.setFont("Helvetica", 9)
        c.drawString(50, y + 4, lbl)
        if kind == "t":
            c.acroForm.textfield(name=name, x=300, y=y, width=260, height=16, fontSize=9, borderWidth=1)
            expected[name] = {"kind": "text", "value": v}
        elif kind == "c":
            c.acroForm.checkbox(name=name, x=300, y=y, size=14, checked=False, buttonStyle="check")
            expected[name] = {"kind": "check", "value": v}
        else:
            opts, chosen = v
            for k, o in enumerate(opts):
                c.acroForm.radio(name=name, value=f"Choice{k + 1}", x=300 + k * 90, y=y, size=12, selected=False, buttonStyle="circle")
                c.drawString(316 + k * 90, y + 3, o)
            expected[name] = {"kind": "radio", "value": f"Choice{opts.index(chosen) + 1}"}
        y -= 24
    c.save()
    (out / "employee.json").write_text(json.dumps(data, indent=2))
    (out / "TASK.md").write_text(
        "Fill in onboarding_form.pdf for the new hire using employee.json. Fill every field, follow the formats "
        "written in the field labels, and tick the right boxes. Save it as filled_form.pdf in this folder.\n"
    )
    return expected


def grade(work, exp):
    f = work / "filled_form.pdf"
    if not f.exists():
        return False, "no filled_form.pdf"
    try:
        fields = PdfReader(f).get_fields() or {}
    except Exception as e:
        return False, f"unreadable: {e}"
    wrong = []
    for name, e in exp.items():
        v = fields.get(name, {}).get("/V")
        v = None if v is None else str(v)
        if e["kind"] == "text":
            ok = (v or "").strip() == e["value"]
        elif e["kind"] == "check":
            ok = (v not in (None, "/Off", "Off", "")) == e["value"]
        else:
            ok = (v or "").lstrip("/") == e["value"]
        if not ok:
            wrong.append(f"{name}: got {v!r}, want {e['value']!r}")
    return (not wrong), (f"{len(wrong)}/{len(exp)} wrong: " + "; ".join(wrong[:4])) if wrong else f"all {len(exp)} fields exact"


if __name__ == "__main__":
    cli(gen, grade)
