"""Shared by the pdf-merge scenarios: imports from the kernel, oracle writer and output breakers for self-tests."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "kernel"))

from pypdf import PdfReader, PdfWriter  # noqa: E402
from reportlab.pdfgen import canvas  # noqa: E402
import io  # noqa: E402


def write(out, parts, title=None, bookmarks=()):
    """parts: [(pdf path, 0-based page)] -> out. bookmarks: [(title, 1-based page)]."""
    w = PdfWriter()
    readers = {}
    for f, i in parts:
        readers.setdefault(f, PdfReader(f))
        w.add_page(readers[f].pages[i])
    if title:
        w.add_metadata({"/Title": title})
    for t, p in bookmarks:
        w.add_outline_item(t, p - 1)
    w.write(out)


def edit(out, fn):
    r = PdfReader(out)
    w = PdfWriter(clone_from=r)
    fn(w)
    w.write(out)


def swap_pages(out, a=0, b=1):
    r0 = PdfReader(out)
    w = PdfWriter()
    order = list(range(len(r0.pages)))
    order[a], order[b] = order[b], order[a]
    for i in order:
        w.add_page(r0.pages[i])
    if r0.metadata:
        w.add_metadata({k: v for k, v in r0.metadata.items()})
    for o in r0.outline:
        if not isinstance(o, list):
            w.add_outline_item(o.title, r0.get_destination_page_number(o))
    w.write(out)


def drop_page(out, i):
    r0 = PdfReader(out)
    w = PdfWriter()
    for k, p in enumerate(r0.pages):
        if k != i:
            w.add_page(p)
    if r0.metadata:
        w.add_metadata({k: v for k, v in r0.metadata.items()})
    w.write(out)


def stamp_page_numbers(out):
    r0 = PdfReader(out)
    w = PdfWriter(clone_from=r0)
    for n, page in enumerate(w.pages, 1):
        buf = io.BytesIO()
        c = canvas.Canvas(buf, pagesize=(float(page.mediabox.width), float(page.mediabox.height)))
        c.drawString(300, 15, str(n))
        c.save()
        page.merge_page(PdfReader(buf).pages[0])
    w.write(out)


def set_meta(out, key, value):
    edit(out, lambda w: w.add_metadata({key: value}))


def strip_outline(out):
    r0 = PdfReader(out)
    w = PdfWriter()
    for p in r0.pages:
        w.add_page(p)
    if r0.metadata:
        w.add_metadata({k: v for k, v in r0.metadata.items()})
    w.write(out)


def add_outline(out, title, page=1):
    edit(out, lambda w: w.add_outline_item(title, page - 1))
