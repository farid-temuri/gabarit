import json, math
from pptx import Presentation
from pptx.util import Inches, Pt
from common import cli

CATS = ["Growth", "Product", "People", "Operations", "Security", "Finance"]
WORDS = ["pipeline", "latency", "onboarding", "churn", "uptime", "hiring", "margin", "backlog", "audit", "pricing", "support", "API"]


def gen(rng, out):
    prs = Presentation()
    prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
    blank = prs.slide_layouts[6]
    s1 = prs.slides.add_slide(blank)
    for text, top, size in [("{{DECK_TITLE}}", 2.6, 40), ("{{SUBTITLE}}", 3.9, 22)]:
        tb = s1.shapes.add_textbox(Inches(1), Inches(top), Inches(11), Inches(1.2))
        tb.text_frame.text = text; tb.text_frame.paragraphs[0].runs[0].font.size = Pt(size)
    s2 = prs.slides.add_slide(blank)
    t = s2.shapes.add_textbox(Inches(0.7), Inches(0.35), Inches(12), Inches(0.9))
    t.text_frame.text = "{{CATEGORY}}"; t.text_frame.paragraphs[0].runs[0].font.size = Pt(30)
    for k in range(4):
        x, y = 0.7 + (k % 2) * 6.2, 1.6 + (k // 2) * 2.8
        a = s2.shapes.add_textbox(Inches(x), Inches(y), Inches(5.8), Inches(0.7))
        a.text_frame.text = f"{{{{TITLE_{k + 1}}}}}"; a.text_frame.paragraphs[0].runs[0].font.size = Pt(20)
        b = s2.shapes.add_textbox(Inches(x), Inches(y + 0.8), Inches(5.8), Inches(1.6))
        b.text_frame.text = f"{{{{DETAIL_{k + 1}}}}}"; b.text_frame.paragraphs[0].runs[0].font.size = Pt(14)
    prs.save(out / "template.pptx")
    cats = rng.sample(CATS, rng.randint(4, 6))
    items = []
    for cat in cats:
        for _ in range(rng.randint(3, 11)):
            w1, w2 = rng.sample(WORDS, 2)
            items.append({"category": cat, "title": f"{cat}: {w1} {rng.choice(['up', 'down', 'fixed', 'shipped'])} ({rng.randint(1, 99)}%)",
                          "detail": f"Driven by {w2} work across {rng.randint(2, 12)} teams; next review in Q{rng.randint(1, 4)}."})
    rng.shuffle(items)
    title = rng.choice(["2026 Annual Review", "Board Update: Q4", "Year in Review"])
    (out / "content.json").write_text(json.dumps({"deck_title": title, "subtitle": "Prepared for the board", "category_order": cats,
                                                  "items": items}, indent=2))
    (out / "TASK.md").write_text(
        "Build deck.pptx from template.pptx and content.json. Slide 1 is the title slide (title and subtitle). Then, for "
        "each category in category_order, add items slides made from the template's second slide: the slide title is the "
        "category name, and each slot takes one item's title and detail, 4 items per slide, in the order the items appear "
        "in content.json. Every category starts on a new slide. Remove unused slots (both boxes) on the last slide of each "
        "category, and don't keep the original template slide. No placeholder text or empty boxes may remain. "
        "Save it as deck.pptx in this folder.\n")
    plan = [[i for i in items if i["category"] == c] for c in cats]
    slides = [{"category": c, "items": group[k:k + 4]} for c, group in zip(cats, plan) for k in range(0, len(group), 4)]
    return {"title": title, "subtitle": "Prepared for the board", "slides": slides}


def grade(work, exp):
    f = work / "deck.pptx"
    if not f.exists():
        return False, "no deck.pptx"
    try:
        prs = Presentation(f)
    except Exception as e:
        return False, f"unreadable: {e}"
    slides = list(prs.slides)
    if len(slides) != 1 + len(exp["slides"]):
        return False, f"{len(slides)} slides, want {1 + len(exp['slides'])}"
    boxes = lambda s: sorted([sh for sh in s.shapes if sh.has_text_frame], key=lambda x: (x.top or 0, x.left or 0))
    alltext = [sh.text_frame.text.strip() for s in slides for sh in boxes(s)]
    if any("{{" in t for t in alltext):
        return False, "leftover placeholder text"
    if any(not t for t in alltext):
        return False, f"{sum(1 for t in alltext if not t)} empty text boxes"
    first = [sh.text_frame.text.strip() for sh in boxes(slides[0])]
    if first[:2] != [exp["title"], exp["subtitle"]]:
        return False, f"title slide wrong: {first[:2]}"
    for n, (s, want) in enumerate(zip(slides[1:], exp["slides"]), start=2):
        bs = boxes(s)
        texts = [b.text_frame.text.strip() for b in bs]
        if not texts or texts[0] != want["category"]:
            return False, f"slide {n}: title {texts[:1]}, want {want['category']!r}"
        titles = sorted([b for b in bs[1:] if b.text_frame.text.strip() in {i["title"] for i in want["items"]}], key=lambda b: (b.top, b.left))
        got_titles = [b.text_frame.text.strip() for b in titles]
        if got_titles != [i["title"] for i in want["items"]]:
            return False, f"slide {n}: item titles {got_titles}, want {[i['title'] for i in want['items']]}"
        for b, item in zip(titles, want["items"]):
            below = [x for x in bs[1:] if abs(x.left - b.left) < 20000 and x.top > b.top]
            below = min(below, key=lambda x: x.top) if below else None
            if not below or below.text_frame.text.strip() != item["detail"]:
                return False, f"slide {n}: detail under {item['title']!r} is {below.text_frame.text.strip() if below else None!r}"
        if len(bs) != 1 + 2 * len(want["items"]):
            return False, f"slide {n}: {len(bs)} text boxes, want {1 + 2 * len(want['items'])}"
    return True, f"{len(slides)} slides, {sum(len(s['items']) for s in exp['slides'])} items exact"


if __name__ == "__main__":
    cli(gen, grade)
