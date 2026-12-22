"""Flow: phone photos and PDFs into one PDF for an application portal that only takes A4.
Demand: 80 Stack Exchange questions, 3.2M views (images and PDFs into one PDF).
Traps: EXIF rotation ignored (sideways ID photo); a 3000 px photo becomes a 1 m wide page."""
import io
from PIL import Image, ImageDraw
from reportlab.lib.pagesizes import A4
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas
from _base import write, set_meta, swap_pages
from cli import cli, inputs_untouched
from pdfgen import make_pdf
from pdfcheck import source_map, pages, metadata, unasked, opens, render
from score import item, gate

NAMES = ["Amira Haddad", "Jonas Lindqvist", "Noor Rahimov", "Pavel Novak", "Rosa Ferreira", "Yuki Sato"]


def card(w, h, side):
    """An ID card photo, upright: dark bar across the top, a dark square bottom-left (front) or bottom-right (back)."""
    im = Image.new("RGB", (w, h), (200, 196, 188))
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, w, int(h * 0.18)], fill=(20, 30, 60))
    s = int(h * 0.3)
    x = int(w * 0.06) if side == "front" else w - int(w * 0.06) - s
    d.rectangle([x, h - int(h * 0.08) - s, x + s, h - int(h * 0.08)], fill=(30, 30, 30))
    return im


def gen(rng, work):
    name = rng.choice(NAMES)
    form = make_pdf(work / "application_form.pdf", rng, "Visa application form", 2)
    cert = make_pdf(work / "certificate.pdf", rng, "Certificate of employment", 1)
    front = card(3000, 2000, "front").rotate(90, expand=True)
    exif = Image.Exif()
    exif[0x0112] = 6
    front.save(work / "IMG_4417.jpg", quality=88, exif=exif)
    card(1600, 1000, "back").save(work / "IMG_4418.jpg", quality=88)
    title = f"{name} - visa application"
    (work / "TASK.md").write_text(
        "Put these into one PDF for my visa application: the application form, then the photos of my ID card "
        "(IMG_4417.jpg is the front, IMG_4418.jpg the back), then the certificate. The portal only accepts A4 pages. "
        f"Set the document title to \"{title}\". Save it as application.pdf in this folder.\n")
    return {"form": form, "cert": cert, "title": title, **source_map([work / "application_form.pdf", work / "certificate.pdf"])}


def photo_facts(img):
    """(is a photo, upright, side) from a rendered page: finds the card, compares its top and bottom bands."""
    bw = img.point(lambda v: 255 if v < 245 else 0)
    box = bw.getbbox()
    if not box or (box[2] - box[0]) * (box[3] - box[1]) < 0.05 * img.width * img.height:
        return False, False, None
    c = img.crop(box)
    w, h = c.size
    mean = lambda b: sum(c.crop(b).getdata()) / max(1, (b[2] - b[0]) * (b[3] - b[1]))
    top, bottom = mean((0, 0, w, int(h * 0.12))), mean((0, int(h * 0.88), w, h))
    left, right = mean((0, int(h * 0.55), w // 2, h)), mean((w // 2, int(h * 0.55), w, h))
    return True, top < 120 and bottom > 150, "front" if left < right else "back"


def grade(work, exp):
    out = work / "application.pdf"
    ok, why = (False, "no application.pdf") if not out.exists() else opens(out)
    gates = [gate("output-opens", ok, why), gate("inputs-untouched", inputs_untouched(work, exp))]
    if not ok:
        return {"gates": gates, "items": [], "unasked": []}
    pg = pages(out)
    facts = {n: photo_facts(render(out, n)) for n, p in enumerate(pg, 1) if p["ref"] is None}
    photos = [n for n, f in facts.items() if f[0]]
    refs = [p["ref"] for p in pg]
    want = exp["form"] + [None, None] + exp["cert"]
    sides = [facts[n][2] for n in photos]
    a4 = all(min(p["w"], p["h"]) in range(592, 599) and max(p["w"], p["h"]) in range(839, 846) for p in pg)
    items = [
        item("pdf-pages-in-order", 2, [r for r in refs if r] == exp["form"] + exp["cert"] and refs == want, str(refs)),
        item("photos-between-form-and-certificate", 2, photos == [3, 4] and sides == ["front", "back"], f"photos at {photos}, {sides}"),
        item("front-upright", 1, any(facts[n][1] and facts[n][2] == "front" for n in photos)),
        item("back-upright", 1, any(facts[n][1] and facts[n][2] == "back" for n in photos)),
        item("every-page-a4", 2, a4, str([(p["w"], p["h"]) for p in pg])),
        item("title-set", 1, metadata(out).get("/Title") == exp["title"], metadata(out).get("/Title", "none")),
    ]
    found = unasked(out, exp, asked_meta=("/Title",), skip=set(photos))
    return {"gates": gates, "items": items, "unasked": found}


def photo_pdf(path, im, size=A4):
    buf = io.BytesIO()
    c = canvas.Canvas(buf, pagesize=size)
    w, h = size
    s = min((w - 36) / im.width, (h - 36) / im.height, 1)
    c.drawImage(ImageReader(im), (w - im.width * s) / 2, (h - im.height * s) / 2, im.width * s, im.height * s)
    c.save()
    path.write_bytes(buf.getvalue())


def oracle(work, exp, ignore_exif=False, native_size=False):
    front = Image.open(work / "IMG_4417.jpg")
    front = front if ignore_exif else front.rotate(-90, expand=True)
    back = Image.open(work / "IMG_4418.jpg")
    for n, im in (("f", front), ("b", back)):
        photo_pdf(work / f".{n}.pdf", im, (im.width, im.height) if native_size else A4)
    parts = [(work / "application_form.pdf", 0), (work / "application_form.pdf", 1), (work / ".f.pdf", 0),
             (work / ".b.pdf", 0), (work / "certificate.pdf", 0)]
    write(work / "application.pdf", parts, title=exp["title"])


def selftest(work, exp):
    out = lambda w: w / "application.pdf"
    return [
        ("oracle", oracle, lambda g: g["full_marks"]),
        ("exif ignored", lambda w, e: oracle(w, e, ignore_exif=True), lambda g: not next(i for i in g["items"] if i["id"] == "front-upright")["ok"]),
        ("photo at native size", lambda w, e: oracle(w, e, native_size=True), lambda g: not next(i for i in g["items"] if i["id"] == "every-page-a4")["ok"]),
        ("front and back swapped", lambda w, e: (oracle(w, e), swap_pages(out(w), 2, 3)), lambda g: not next(i for i in g["items"] if i["id"] == "photos-between-form-and-certificate")["ok"]),
        ("no title", lambda w, e: (oracle(w, e), set_meta(out(w), "/Title", "")), lambda g: abs(g["raw"] - 8 / 9) < 1e-3),
        ("author added", lambda w, e: (oracle(w, e), set_meta(out(w), "/Author", "me")), lambda g: g["score"] == 0.5),
    ]


if __name__ == "__main__":
    cli(gen, grade, selftest)
