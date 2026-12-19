import json
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas
from common import cli
from pdf_form import grade as _grade
from people_hard import application


def gen(rng, out):
    data, sections, checks, radios = application(rng)
    n_text = sum(len(f) for _, f in sections)
    ids = list(range(1, n_text + 1)); rng.shuffle(ids)
    cids = list(range(1, len(checks) + 1)); rng.shuffle(cids)
    rids = list(range(1, len(radios) + 1)); rng.shuffle(rids)
    c = canvas.Canvas(str(out / "application_form.pdf"), pagesize=letter)
    expected, y, t = {}, 740, 0
    c.setFont("Helvetica-Bold", 14); c.drawString(50, 760, "Employment Application")

    def room(h):
        nonlocal y
        if y - h < 50:
            c.showPage(); y = 750

    for title, fields in sections:
        room(22 + 20 * len(fields))
        c.setFont("Helvetica-Bold", 10); c.drawString(50, y, title); y -= 20
        for lbl, v in fields:
            name = f"Text{ids[t]}"; t += 1
            c.setFont("Helvetica", 8.5); c.drawString(60, y + 4, lbl)
            c.acroForm.textfield(name=name, x=300, y=y, width=260, height=15, fontSize=8, borderWidth=1)
            expected[name] = {"kind": "text", "value": v}
            y -= 20
        y -= 6
    room(30 + 20 * len(checks)); c.setFont("Helvetica-Bold", 10); c.drawString(50, y, "Preferences (tick all that apply)"); y -= 20
    for k, (lbl, v) in enumerate(checks):
        name = f"Check{cids[k]}"
        c.setFont("Helvetica", 8.5); c.drawString(60, y + 3, lbl)
        c.acroForm.checkbox(name=name, x=300, y=y, size=12, checked=False, buttonStyle="check")
        expected[name] = {"kind": "check", "value": v}; y -= 20
    room(30 + 24 * len(radios)); y -= 6
    for k, (lbl, opts, chosen) in enumerate(radios):
        name = f"Radio{rids[k]}"
        c.setFont("Helvetica", 8.5); c.drawString(60, y + 3, lbl)
        for i, o in enumerate(opts):
            c.acroForm.radio(name=name, value=f"Choice{i + 1}", x=300 + i * 90, y=y, size=11, selected=False, buttonStyle="circle")
            c.drawString(315 + i * 90, y + 3, o)
        expected[name] = {"kind": "radio", "value": f"Choice{opts.index(chosen) + 1}"}; y -= 24
    c.save()
    (out / "applicant.json").write_text(json.dumps(data, indent=2))
    (out / "TASK.md").write_text(
        "Fill in application_form.pdf for this applicant using applicant.json. Fill every field that applies, leave unused "
        "rows blank, follow the format written in each field label and the order each section asks for, and set every "
        "checkbox and option. Save it as filled_application.pdf in this folder.\n")
    expected["__file__"] = "filled_application.pdf"
    return expected


def grade(work, exp):
    exp = dict(exp); f = exp.pop("__file__")
    target = work / "filled_form.pdf"
    if (work / f).exists():
        target.write_bytes((work / f).read_bytes())
    elif target.exists():
        target.unlink()
    return _grade(work, exp)


if __name__ == "__main__":
    cli(gen, grade)
