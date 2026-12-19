import copy, json, shutil, sys, tempfile, zipfile
from pathlib import Path
from lxml import etree
from selftest import W, grade, run

N = f"{{{W}}}"


def run_el(parent, text, tag="t"):
    r = etree.SubElement(parent, N + "r"); t = etree.SubElement(r, N + tag); t.text = text
    t.set("{http://www.w3.org/XML/1998/namespace}space", "preserve")


def oracle_docx(work, exp):
    e = json.loads(exp.read_text())
    z = zipfile.ZipFile(work / "agreement.docx"); files = {n: z.read(n) for n in z.namelist()}
    xml = etree.fromstring(files["word/document.xml"]); body = xml.find(N + "body")
    paras = [p for p in body.findall(N + "p") if "".join(t.text or "" for t in p.iter(N + "t")).strip()]
    it, last, nid = iter(paras), None, 1
    for row in e["rows"]:
        if row["orig"] is None:
            p = etree.Element(N + "p"); last.addnext(p)
        else:
            p = next(it)
            for r in list(p):
                if r.tag != N + "pPr":
                    p.remove(r)
        if row["orig"] and row["acc"] == row["orig"]:
            run_el(p, row["orig"])
        else:
            if row["orig"]:
                d = etree.SubElement(p, N + "del", {N + "id": str(nid), N + "author": "Counsel"}); nid += 1; run_el(d, row["orig"], "delText")
            if row["acc"]:
                i = etree.SubElement(p, N + "ins", {N + "id": str(nid), N + "author": "Counsel"}); nid += 1; run_el(i, row["acc"])
        last = p
    files["word/document.xml"] = etree.tostring(xml, xml_declaration=True, encoding="UTF-8", standalone=True)
    with zipfile.ZipFile(work / "agreement_redlined.docx", "w") as out:
        for n, b in files.items():
            out.writestr(n, b)


def oracle_form(work, exp):
    from pypdf import PdfReader, PdfWriter
    from pypdf.generic import NameObject, TextStringObject
    e = json.loads(exp.read_text()); e.pop("__file__")
    w = PdfWriter(clone_from=PdfReader(work / "application_form.pdf"))
    for page in w.pages:
        for a in page.get("/Annots", []):
            a = a.get_object(); name = a.get("/T") or a.get("/Parent", {}).get("/T"); spec = e.get(str(name))
            if not spec:
                continue
            if spec["kind"] == "text":
                a[NameObject("/V")] = TextStringObject(spec["value"])
            elif spec["kind"] == "check":
                v = NameObject("/Yes" if spec["value"] else "/Off"); a[NameObject("/V")] = v; a[NameObject("/AS")] = v
            else:
                a["/Parent"].get_object()[NameObject("/V")] = NameObject("/" + spec["value"])
                on = [k for k in a["/AP"]["/N"].keys() if k != "/Off"][0]
                a[NameObject("/AS")] = NameObject(on if on == "/" + spec["value"] else "/Off")
    w.write(work / "filled_application.pdf")


def oracle_flat(work, exp):
    from pypdf import PdfReader, PdfWriter
    from reportlab.pdfbase.pdfmetrics import stringWidth
    from reportlab.pdfgen import canvas
    e = json.loads(exp.read_text()); w = PdfWriter(clone_from=PdfReader(work / "application.pdf"))
    for i, page in enumerate(w.pages):
        c = canvas.Canvas(str(work / f"ov{i}.pdf"), pagesize=(612, 792))
        for b in [b for b in e if b["page"] == i and b["value"]]:
            x0, top, x1, bottom = b["rect"]; size = 9
            while stringWidth(b["value"], "Helvetica", size) > (x1 - x0) - 6:
                size -= 0.25
            c.setFont("Helvetica", size); c.drawString(x0 + 3, 792 - bottom + 4, b["value"])
        c.save(); page.merge_page(PdfReader(work / f"ov{i}.pdf").pages[0])
    w.write(work / "filled.pdf")


def oracle_pptx(work, exp):
    from pptx import Presentation
    e = json.loads(exp.read_text()); prs = Presentation(work / "template.pptx"); tmpl = prs.slides[1]
    s0 = sorted(prs.slides[0].shapes, key=lambda x: x.top)
    s0[0].text_frame.paragraphs[0].runs[0].text = e["title"]; s0[1].text_frame.paragraphs[0].runs[0].text = e["subtitle"]
    for spec in e["slides"]:
        s = prs.slides.add_slide(tmpl.slide_layout)
        for sh in tmpl.shapes:
            s.shapes._spTree.append(copy.deepcopy(sh._element))
        shapes = sorted(s.shapes, key=lambda x: (x.top, x.left))
        shapes[0].text_frame.paragraphs[0].runs[0].text = spec["category"]
        rest = shapes[1:]
        titles = sorted([x for x in rest if "TITLE_" in x.text_frame.text], key=lambda x: (x.top, x.left))
        for k, t in enumerate(titles):
            det = next(x for x in rest if "DETAIL_" in x.text_frame.text and abs(x.left - t.left) < 20000 and x.top > t.top and x.top - t.top < 1000000)
            if k < len(spec["items"]):
                t.text_frame.paragraphs[0].runs[0].text = spec["items"][k]["title"]
                det.text_frame.paragraphs[0].runs[0].text = spec["items"][k]["detail"]
            else:
                for x in (t, det):
                    x._element.getparent().remove(x._element)
    sldIdLst = prs.slides._sldIdLst; sldIdLst.remove(sldIdLst[1])
    prs.save(work / "deck.pptx")


def oracle_xlsx(work, exp):
    from openpyxl import load_workbook
    e = json.loads(exp.read_text()); wb = load_workbook(work / "model.xlsx")
    for key, v in e["inputs"].items():
        s, c = key.split("|"); wb[s][c] = v
    wb.save(work / "model_updated.xlsx")


CASES = {"docx_redlines_hard": (oracle_docx, "agreement.docx", "agreement_redlined.docx"),
         "pdf_form_hard": (oracle_form, "application_form.pdf", "filled_application.pdf"),
         "pdf_flat_form_hard": (oracle_flat, "application.pdf", "filled.pdf"),
         "pptx_template_hard": (oracle_pptx, "template.pptx", "deck.pptx"),
         "xlsx_inputs_hard": (oracle_xlsx, "model.xlsx", "model_updated.xlsx")}
ok = True
for task, (oracle, src, dst) in CASES.items():
    for seed in (1, 2, 3):
        tmp = Path(tempfile.mkdtemp()); work, exp = tmp / "work", tmp / "expected.json"
        run(task, "gen", work, seed, exp)
        missing = grade(task, work, exp)
        shutil.copy(work / src, work / dst); untouched = grade(task, work, exp); (work / dst).unlink()
        oracle(work, exp); right = grade(task, work, exp)
        good = not missing["pass"] and not untouched["pass"] and right["pass"]; ok &= good
        print(f"{'OK ' if good else 'BAD'} {task} seed {seed}: oracle={right['pass']} | {right['detail'][:110]}")
        shutil.rmtree(tmp)
sys.exit(0 if ok else 1)
