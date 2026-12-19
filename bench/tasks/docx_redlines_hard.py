from docx import Document
from common import cli
from docx_redlines import grade as _grade, para_texts  # noqa: F401

PARTIES = ["Supplier", "Purchaser", "Licensor", "Licensee", "Contractor", "Client"]
VERBS = ["deliver", "invoice", "notify", "indemnify", "insure", "audit", "replace", "repair", "report to", "reimburse"]
OBJS = ["the Goods", "all Services", "each Deliverable", "the Software", "spare parts", "monthly usage", "any Defect",
        "the Equipment", "third-party claims", "travel costs"]
EVENTS = ["the order date", "acceptance", "written request", "the Effective Date", "each quarter end", "termination",
          "discovery of the issue", "the audit notice"]
NUMS = ["five", "seven", "ten", "fourteen", "twenty", "thirty", "forty-five", "sixty", "ninety", "one hundred twenty"]
QUAL = ["reasonable", "prompt", "commercially reasonable", "documented", "prior written", "independent", "certified"]


def clauses(rng, n):
    out, used = [], set()
    while len(out) < n:
        p, v, o, e, num, q = (rng.choice(x) for x in (PARTIES, VERBS, OBJS, EVENTS, NUMS, QUAL))
        key = (v, o)
        if key in used:
            continue
        used.add(key)
        out.append(f"{len(out) + 1}. The {p} shall {v} {o} within {num} days of {e}, subject to {q} evidence "
                   f"and the limits in clause {rng.randint(1, n)}.")
    return out


def gen(rng, out):
    paras = clauses(rng, 40)
    doc = Document()
    doc.add_heading("Master Services Agreement", 1)
    for s in paras:
        p = doc.add_paragraph()
        words = s.split(" ")
        i = 0
        while i < len(words):
            k = rng.randint(1, 2)
            r = p.add_run(" ".join(words[i : i + k]) + (" " if i + k < len(words) else ""))
            r.bold, r.italic = rng.random() < 0.3, rng.random() < 0.2
            i += k
    doc.save(out / "agreement.docx")

    rows = [{"orig": "Master Services Agreement", "acc": "Master Services Agreement"}] + [{"orig": s, "acc": s} for s in paras]
    instructions = []
    idx = list(range(1, 41))
    rng.shuffle(idx)
    deletes, inserts, edits = idx[:4], idx[4:7], idx[7:]
    for c in sorted(deletes):
        rows[c]["acc"] = None
        instructions.append(f"Delete clause {c} entirely.")
    for c in edits:
        s = rows[c]["orig"]
        num = next(n for n in sorted(NUMS, key=len, reverse=True) if f" {n} days" in s)
        new_num = rng.choice([n for n in NUMS if n != num])
        q = next(q for q in sorted(QUAL, key=len, reverse=True) if f"subject to {q} evidence" in s)
        kind = rng.random()
        if kind < 0.45:
            rows[c]["acc"] = s.replace(f" {num} days", f" {new_num} days", 1)
            instructions.append(f'In clause {c}, change "{num} days" to "{new_num} days".')
        elif kind < 0.75:
            rows[c]["acc"] = s.replace(f"subject to {q} evidence", "subject to evidence", 1)
            instructions.append(f'In clause {c}, delete the word(s) "{q}" before "evidence".')
        else:
            rows[c]["acc"] = s.replace(f"subject to {q} evidence", f"subject to {q} evidence and the Client's approval", 1)
            instructions.append(f'In clause {c}, insert " and the Client\'s approval" right after "{q} evidence".')
    new_rows = []
    for r_i, r in enumerate(rows):
        new_rows.append(r)
        if r_i in inserts:
            text = f"{r_i}A. Each party shall keep records of its obligations under clause {r_i} for six years."
            new_rows.append({"orig": None, "acc": text})
            instructions.append(f'Insert a new paragraph right after clause {r_i}: "{text}"')
    rng.shuffle(instructions)
    (out / "TASK.md").write_text(
        "Counsel's markup for agreement.docx is below. Make every change as a tracked change (redline), author "
        '"Counsel", so the other side can accept or reject each one. Clause numbers refer to the original numbering; '
        "do not renumber anything. Change nothing else. Save the result as agreement_redlined.docx in this folder.\n\n"
        + "\n".join(f"- {x}" for x in instructions) + "\n"
    )
    return {"original": [r["orig"] for r in new_rows if r["orig"]], "accepted": [r["acc"] for r in new_rows if r["acc"]],
            "file": "agreement_redlined.docx", "rows": new_rows}


def grade(work, exp):
    src = work / exp["file"]
    if src.exists():
        (work / "contract_redlined.docx").write_bytes(src.read_bytes())
    elif (work / "contract_redlined.docx").exists():
        (work / "contract_redlined.docx").unlink()
    return _grade(work, exp)


if __name__ == "__main__":
    cli(gen, grade)
