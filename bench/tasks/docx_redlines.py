import zipfile
from docx import Document
from lxml import etree
from common import cli

W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
SENTENCES = [
    "The Supplier shall deliver the Goods to the Purchaser within thirty days of the order date.",
    "Payment is due within forty-five days after receipt of a valid invoice.",
    "Either party may terminate this Agreement by giving ninety days written notice to the other party.",
    "The Supplier warrants that the Goods will be free from material defects for twelve months.",
    "All intellectual property created under this Agreement remains the property of the Supplier.",
    "The Purchaser shall not assign this Agreement without the prior written consent of the Supplier.",
    "Liability of either party is limited to the total fees paid in the preceding twelve months.",
    "This Agreement is governed by the laws of the State of Delaware.",
    "Any dispute shall be resolved by binding arbitration in Wilmington, Delaware.",
    "Confidential Information must be protected using at least reasonable care.",
    "The Supplier may subcontract any part of its obligations without notice.",
    "Notices must be sent by registered mail to the addresses listed above.",
]
EDITS = [
    ("thirty days", "fifteen business days"), ("forty-five days", "thirty days"), ("ninety days", "sixty days"),
    ("twelve months", "twenty-four months"), ("remains the property of the Supplier", "is assigned to the Purchaser"),
    ("prior written consent", "prior consent"), ("the total fees paid", "twice the total fees paid"),
    ("State of Delaware", "State of New York"), ("Wilmington, Delaware", "New York, New York"),
    ("at least reasonable care", "at least the care it uses for its own information"),
    ("without notice", "only with the Purchaser's written approval"), ("registered mail", "email and registered mail"),
    ("material defects", "defects"), ("binding ", ""), ("valid ", ""), ("written notice", "notice"),
]


def gen(rng, out):
    doc = Document()
    doc.add_heading("Supply Agreement", 1)
    for s in SENTENCES:
        p = doc.add_paragraph()
        words = s.split(" ")
        i = 0
        while i < len(words):
            n = rng.randint(1, 3)
            run = p.add_run(" ".join(words[i : i + n]) + (" " if i + n < len(words) else ""))
            run.bold = rng.random() < 0.25
            run.italic = rng.random() < 0.15
            i += n
    doc.save(out / "contract.docx")
    original = ["Supply Agreement"] + SENTENCES
    unique = [e for e in EDITS if sum(s.count(e[0]) for s in original) == 1]
    rng.shuffle(unique)
    edits, spans = [], []
    for a, b in unique:
        i = next(k for k, s in enumerate(original) if a in s)
        lo = original[i].index(a)
        if any(j == i and lo < hi2 and lo2 < lo + len(a) for j, lo2, hi2 in spans):
            continue
        spans.append((i, lo, lo + len(a)))
        edits.append((a, b))
        if len(edits) == 12:
            break
    accepted = []
    for i, s in enumerate(original):
        mine = sorted(((lo, hi, b) for (j, lo, hi), (a, b) in zip(spans, edits) if j == i), reverse=True)
        for lo, hi, b in mine:
            s = s[:lo] + b + s[hi:]
        accepted.append(s)
    lines = "\n".join(f'{i+1}. Replace "{a}" with "{b}"' if b else f'{i+1}. Delete "{a.strip()}" (and its trailing space)' for i, (a, b) in enumerate(edits))
    (out / "TASK.md").write_text(
        "Our lawyer wants these changes made to contract.docx as tracked changes (redlines), "
        'author "Reviewer", so the other side can accept or reject each one. Change nothing else. '
        "Save the result as contract_redlined.docx in this folder.\n\n" + lines + "\n"
    )
    return {"original": original, "accepted": accepted}


def para_texts(xml, mode):
    out = []
    for p in xml.iter(W + "p"):
        parts = []
        for el in p.iter(W + "t", W + "delText"):
            anc = [a.tag for a in el.iterancestors()]
            in_ins, in_del = W + "ins" in anc, W + "del" in anc
            if mode == "accept" and el.tag == W + "t" and not in_del:
                parts.append(el.text or "")
            if mode == "reject" and not in_ins and (el.tag == W + "delText" or not in_del):
                parts.append(el.text or "")
        t = "".join(parts).strip()
        if t:
            out.append(" ".join(t.split()))
    return out


def grade(work, exp):
    f = work / "contract_redlined.docx"
    if not f.exists():
        return False, "no contract_redlined.docx"
    try:
        xml = etree.fromstring(zipfile.ZipFile(f).read("word/document.xml"))
    except Exception as e:
        return False, f"unreadable: {e}"
    acc, rej = para_texts(xml, "accept"), para_texts(xml, "reject")
    norm = lambda xs: [" ".join(x.split()) for x in xs]
    if acc != norm(exp["accepted"]):
        bad = [(a, b) for a, b in zip(acc, norm(exp["accepted"])) if a != b][:2]
        return False, f"accept-all text differs: {bad or (len(acc), len(exp['accepted']))}"
    if rej != norm(exp["original"]):
        bad = [(a, b) for a, b in zip(rej, norm(exp["original"])) if a != b][:2]
        return False, f"reject-all text differs (changes not tracked?): {bad or (len(rej), len(exp['original']))}"
    return True, "accept and reject both exact"


if __name__ == "__main__":
    cli(gen, grade)
