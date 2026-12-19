import json, math
from pptx import Presentation
from pptx.util import Inches, Pt
from common import cli

ITEMS = ["Revenue up 18% year over year", "Two new data centers opened", "Churn fell to 2.1%", "Hired 42 engineers",
         "Launched the mobile app", "SOC 2 Type II certified", "Support response under 1 hour", "Entered the Brazilian market",
         "Cut cloud costs by 23%", "NPS rose to 61", "Closed the Series C round", "Shipped offline mode", "Signed 3 Fortune 500 clients",
         "Opened the Lisbon office"]


def gen(rng, out):
    prs = Presentation()
    prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
    blank = prs.slide_layouts[6]
    s1 = prs.slides.add_slide(blank)
    tb = s1.shapes.add_textbox(Inches(1), Inches(3), Inches(11), Inches(1.5))
    tb.text_frame.text = "{{DECK_TITLE}}"
    tb.text_frame.paragraphs[0].runs[0].font.size = Pt(40)
    s2 = prs.slides.add_slide(blank)
    t = s2.shapes.add_textbox(Inches(0.7), Inches(0.4), Inches(12), Inches(1))
    t.text_frame.text = "{{SECTION_TITLE}}"
    t.text_frame.paragraphs[0].runs[0].font.size = Pt(32)
    for k in range(4):
        box = s2.shapes.add_textbox(Inches(0.7 + (k % 2) * 6.2), Inches(1.8 + (k // 2) * 2.6), Inches(5.8), Inches(2.2))
        box.text_frame.text = f"{{{{ITEM_{k + 1}}}}}"
        box.text_frame.paragraphs[0].runs[0].font.size = Pt(22)
    prs.save(out / "template.pptx")
    n = rng.randint(5, 14)
    items = rng.sample(ITEMS, n)
    title = rng.choice(["2026 Annual Review", "Board Update: Q4", "Year in Review"])
    (out / "content.json").write_text(json.dumps({"deck_title": title, "section_title": "Highlights", "items": items}, indent=2))
    (out / "TASK.md").write_text(
        "Build deck.pptx from template.pptx and content.json. Slide 1 is the title slide. The second slide holds "
        "4 items: repeat that slide as many times as needed so every item appears once, in order, 4 per slide. "
        "Every items slide gets the section title. On the last slide, remove any slot you don't use, so no "
        "placeholder text or empty boxes are left. Save it as deck.pptx in this folder.\n"
    )
    return {"title": title, "section": "Highlights", "items": items, "slides": 1 + math.ceil(n / 4)}


def grade(work, exp):
    f = work / "deck.pptx"
    if not f.exists():
        return False, "no deck.pptx"
    try:
        prs = Presentation(f)
    except Exception as e:
        return False, f"unreadable: {e}"
    slides = list(prs.slides)
    if len(slides) != exp["slides"]:
        return False, f"{len(slides)} slides, want {exp['slides']}"
    texts = lambda s: [sh.text_frame.text.strip() for sh in sorted(s.shapes, key=lambda x: (x.top or 0, x.left or 0)) if sh.has_text_frame]
    all_text = [t for s in slides for t in texts(s)]
    if any("{{" in t for t in all_text):
        return False, "leftover placeholder text"
    empty = sum(1 for s in slides for sh in s.shapes if sh.has_text_frame and not sh.text_frame.text.strip())
    if empty:
        return False, f"{empty} empty text boxes left"
    if exp["title"] not in texts(slides[0]):
        return False, "title slide missing deck title"
    order = []
    for s in slides[1:]:
        ts = texts(s)
        if not ts or ts[0] != exp["section"]:
            return False, f"items slide without section title: {ts[:1]}"
        order += ts[1:]
    if order != exp["items"]:
        return False, f"items wrong or out of order: got {len(order)}, first diff {next(((a, b) for a, b in zip(order, exp['items']) if a != b), None)}"
    return True, f"{len(slides)} slides, {len(order)} items exact"


if __name__ == "__main__":
    cli(gen, grade)
