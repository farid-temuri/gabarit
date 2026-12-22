"""Checks shared by PDF scenarios. Every generated source page carries a footer marker `ref <DOC>-<NN>`, so any
output page can be traced to the source page it came from, whatever tool wrote it."""
import re, subprocess, tempfile
from pathlib import Path
from pypdf import PdfReader

MARKER = re.compile(r"ref ([A-Z0-9]{4}-\d{2})")
ALLOWED_META = {"/Producer", "/Creator", "/CreationDate", "/ModDate"}


def norm(text):
    return " ".join((text or "").split())


def pages(pdf):
    """[(marker or None, normalized text, width, height, rotation)] per page."""
    r = PdfReader(pdf)
    out = []
    for p in r.pages:
        t = norm(p.extract_text())
        m = MARKER.search(t)
        box = p.mediabox
        out.append({"ref": m.group(1) if m else None, "text": t, "w": round(float(box.width)), "h": round(float(box.height)),
                    "rot": (p.get("/Rotate") or 0) % 360})
    return out


def outline(pdf):
    r = PdfReader(pdf)
    out = []
    for o in r.outline:
        if isinstance(o, list):
            out.append(("<nested>", 0))
            continue
        try:
            out.append((norm(o.title), r.get_destination_page_number(o) + 1))
        except Exception:
            out.append((norm(o.title), 0))
    return out


def outline_nested(pdf):
    return any(isinstance(o, list) for o in PdfReader(pdf).outline)


def metadata(pdf):
    m = PdfReader(pdf).metadata or {}
    return {k: str(v) for k, v in m.items()}


def source_map(paths):
    """{ref: page facts} over all source PDFs, plus the metadata they carry: written into expected.json at gen."""
    src, meta = {}, {}
    for p in paths:
        for pg in pages(p):
            src[pg["ref"]] = pg
        meta.update(metadata(p))
    return {"src": src, "src_meta": meta}


def unasked(pdf, exp, asked_meta=(), outline_asked=False, size_asked=False, skip=()):
    """Everything in the output nobody asked for. skip: output page numbers (1-based) another check owns (photos)."""
    found = []
    out = pages(pdf)
    for n, pg in enumerate(out, 1):
        if n in skip:
            continue
        s = exp["src"].get(pg["ref"])
        if not s:
            found.append(f"page {n} comes from no input")
            continue
        if pg["text"] != s["text"]:
            found.append(f"page {n} text differs from its source {pg['ref']}")
        if not size_asked and (abs(pg["w"] - s["w"]) > 2 or abs(pg["h"] - s["h"]) > 2):
            found.append(f"page {n} resized from {s['w']}x{s['h']} to {pg['w']}x{pg['h']}")
        if pg["rot"] != s["rot"]:
            found.append(f"page {n} rotated {pg['rot']}")
    meta = metadata(pdf)
    for k, v in meta.items():
        if k in ALLOWED_META or k in asked_meta or exp["src_meta"].get(k) == v:
            continue
        found.append(f"metadata {k} set")
    if annotations(pdf):
        found.append(f"{annotations(pdf)} annotations added")
    if not outline_asked and PdfReader(pdf).outline:
        found.append("bookmarks added")
    return found


def annotations(pdf):
    return sum(len(p.get("/Annots") or []) for p in PdfReader(pdf).pages)


def render(pdf, page, dpi=30):
    """Page as a PIL image (poppler's pdftoppm), for checks on what a reader actually sees."""
    from PIL import Image
    with tempfile.TemporaryDirectory() as d:
        subprocess.run(["pdftoppm", "-f", str(page), "-l", str(page), "-r", str(dpi), "-png", str(pdf), f"{d}/p"],
                       check=True, capture_output=True)
        f = next(Path(d).glob("*.png"))
        return Image.open(f).convert("L").copy()


def opens(pdf):
    try:
        return len(PdfReader(pdf).pages) > 0, ""
    except Exception as e:
        return False, f"unreadable: {e}"
