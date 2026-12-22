"""Source documents for PDF scenarios: plausible text pages, each with a footer marker `ref <DOC>-<NN>`."""
from reportlab.lib.pagesizes import A4
from reportlab.pdfgen import canvas

WORDS = ("the agreement party shall provide notice within days of receipt any amendment must be made in writing "
         "payment terms are net thirty from the invoice date confidential information excludes public records "
         "this section survives termination schedule annex appendix summary results method scope review").split()


def code(rng):
    return "".join(rng.choice("ABCDEFGHJKLMNPQRSTUVWXYZ23456789") for _ in range(4))


def make_pdf(path, rng, title, n_pages, size=A4, doc=None, page_labels=None):
    """Writes n_pages; returns the page refs in order. page_labels (optional) prints "Page X of Y" per page."""
    doc = doc or code(rng)
    c = canvas.Canvas(str(path), pagesize=size)
    c.setTitle("")
    c.setAuthor("")
    c.setSubject("")
    c.setCreator("")
    refs = []
    for i in range(n_pages):
        w, h = size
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
        if page_labels:
            c.drawRightString(w - 56, 30, page_labels[i])
        c.showPage()
    c.save()
    return refs
