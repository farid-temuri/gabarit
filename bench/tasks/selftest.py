import copy, json, random, shutil, subprocess, sys, tempfile, zipfile
from pathlib import Path
from lxml import etree

HERE = Path(__file__).parent
PY = sys.executable


def run(task, *args):
    r = subprocess.run([PY, str(HERE / f"{task}.py"), *map(str, args)], capture_output=True, text=True, cwd=HERE)
    if r.returncode:
        raise SystemExit(f"{task} {args[0]} crashed:\n{r.stderr}")
    return r.stdout


def grade(task, work, exp):
    return json.loads(run(task, "grade", work, exp))


W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"


def oracle_docx(work, exp):
    e = json.loads(exp.read_text())
    z = zipfile.ZipFile(work / "contract.docx")
    files = {n: z.read(n) for n in z.namelist()}
    xml = etree.fromstring(files["word/document.xml"])
    body = xml.find(f"{{{W}}}body")
    paras = [p for p in body.findall(f"{{{W}}}p") if "".join(t.text or "" for t in p.iter(f"{{{W}}}t")).strip()]
    for k, (p, orig, acc) in enumerate(zip(paras, e["original"], e["accepted"])):
        for r in list(p):
            if r.tag != f"{{{W}}}pPr":
                p.remove(r)
        if orig == acc:
            r = etree.SubElement(p, f"{{{W}}}r"); t = etree.SubElement(r, f"{{{W}}}t"); t.text = orig
            continue
        d = etree.SubElement(p, f"{{{W}}}del", {f"{{{W}}}id": str(2 * k + 1), f"{{{W}}}author": "Reviewer"})
        r = etree.SubElement(d, f"{{{W}}}r"); t = etree.SubElement(r, f"{{{W}}}delText"); t.text = orig
        i = etree.SubElement(p, f"{{{W}}}ins", {f"{{{W}}}id": str(2 * k + 2), f"{{{W}}}author": "Reviewer"})
        r = etree.SubElement(i, f"{{{W}}}r"); t = etree.SubElement(r, f"{{{W}}}t"); t.text = acc
    files["word/document.xml"] = etree.tostring(xml, xml_declaration=True, encoding="UTF-8", standalone=True)
    with zipfile.ZipFile(work / "contract_redlined.docx", "w") as out:
        for n, b in files.items():
            out.writestr(n, b)


def oracle_pdf_form(work, exp):
    from pypdf import PdfReader, PdfWriter
    from pypdf.generic import NameObject
    e = json.loads(exp.read_text())
    w = PdfWriter(clone_from=PdfReader(work / "onboarding_form.pdf"))
    for page in w.pages:
        for a in page.get("/Annots", []):
            a = a.get_object()
            name = a.get("/T") or a.get("/Parent", {}).get("/T")
            spec = e.get(str(name))
            if not spec:
                continue
            if spec["kind"] == "text":
                a[NameObject("/V")] = __import__("pypdf").generic.TextStringObject(spec["value"])
            elif spec["kind"] == "check":
                v = NameObject("/Yes" if spec["value"] else "/Off")
                a[NameObject("/V")] = v; a[NameObject("/AS")] = v
            else:
                parent = a["/Parent"].get_object()
                parent[NameObject("/V")] = NameObject("/" + spec["value"])
                on = [k for k in a["/AP"]["/N"].keys() if k != "/Off"][0]
                a[NameObject("/AS")] = NameObject(on if on == "/" + spec["value"] else "/Off")
    w.write(work / "filled_form.pdf")


def oracle_flat(work, exp):
    from pypdf import PdfReader, PdfWriter
    from reportlab.pdfgen import canvas
    e = json.loads(exp.read_text())
    c = canvas.Canvas(str(work / "overlay.pdf"), pagesize=(612, 792))
    c.setFont("Helvetica", 9)
    for b in e:
        x0, top, x1, bottom = b["rect"]
        c.drawString(x0 + 4, 792 - bottom + 6, b["value"])
    c.save()
    w = PdfWriter(clone_from=PdfReader(work / "application.pdf"))
    w.pages[0].merge_page(PdfReader(work / "overlay.pdf").pages[0])
    w.write(work / "filled.pdf")


def oracle_pptx(work, exp):
    from pptx import Presentation
    e = json.loads(exp.read_text())
    prs = Presentation(work / "template.pptx")
    tmpl = prs.slides[1]
    n_slides = e["slides"] - 1
    for _ in range(n_slides - 1):
        s = prs.slides.add_slide(tmpl.slide_layout)
        for sh in tmpl.shapes:
            s.shapes._spTree.append(copy.deepcopy(sh._element))
    prs.slides[0].shapes[0].text_frame.paragraphs[0].runs[0].text = e["title"]
    items = list(e["items"])
    for s in list(prs.slides)[1:]:
        shapes = sorted(s.shapes, key=lambda x: (x.top, x.left))
        shapes[0].text_frame.paragraphs[0].runs[0].text = e["section"]
        for sh in shapes[1:]:
            if items:
                sh.text_frame.paragraphs[0].runs[0].text = items.pop(0)
            else:
                sh._element.getparent().remove(sh._element)
    prs.save(work / "deck.pptx")


def oracle_xlsx(work, exp):
    from openpyxl import load_workbook
    e = json.loads(exp.read_text())
    wb = load_workbook(work / "model.xlsx")
    for cell, v in e["inputs"].items():
        wb["Inputs"][cell] = v
    wb.save(work / "model_updated.xlsx")


ORACLES = {"docx_redlines": oracle_docx, "pdf_form": oracle_pdf_form, "pdf_flat_form": oracle_flat,
           "pptx_template": oracle_pptx, "xlsx_inputs": oracle_xlsx}
OUTPUT = {"docx_redlines": ("contract.docx", "contract_redlined.docx"), "pdf_form": ("onboarding_form.pdf", "filled_form.pdf"),
          "pdf_flat_form": ("application.pdf", "filled.pdf"), "pptx_template": ("template.pptx", "deck.pptx"),
          "xlsx_inputs": ("model.xlsx", "model_updated.xlsx")}

if __name__ == "__main__":
    ok = True
    for task, oracle in ORACLES.items():
        for seed in (1, 2, 3):
            tmp = Path(tempfile.mkdtemp()); work = tmp / "work"; exp = tmp / "expected.json"
            run(task, "gen", work, seed, exp)
            assert not any(p.name.startswith(".") for p in work.iterdir()), "hidden file in workdir"
            missing = grade(task, work, exp)
            src, dst = OUTPUT[task]
            shutil.copy(work / src, work / dst)
            untouched = grade(task, work, exp)
            (work / dst).unlink()
            oracle(work, exp)
            right = grade(task, work, exp)
            good = (not missing["pass"]) and (not untouched["pass"]) and right["pass"]
            ok &= good
            print(f"{'OK ' if good else 'BAD'} {task} seed {seed}: missing={missing['pass']} untouched={untouched['pass']} oracle={right['pass']} | {right['detail'][:90]} | untouched: {untouched['detail'][:70]}")
            shutil.rmtree(tmp)
    sys.exit(0 if ok else 1)
