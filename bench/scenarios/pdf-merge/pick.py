"""Flow: one PDF from chosen pages of several files, with a signed page swapped in.
Demand: page ranges from several files (10 questions, 39k views), replace a page (10, 85k), reorder (48, 299k);
WildChat: "combine page 1 of a pdf file with page 3-5 of another pdf file"."""
from _base import write, add_outline, strip_outline, drop_page, swap_pages
from cli import cli, inputs_untouched
from pdfgen import make_pdf
from pdfcheck import source_map, pages, outline, unasked, opens
from score import item, gate


def gen(rng, work):
    n = rng.randint(8, 11)
    k = rng.randint(5, n - 1)
    a, b = sorted(rng.sample(range(2, 7), 2))
    contract = make_pdf(work / "contract.pdf", rng, "Service agreement", n)
    annex = make_pdf(work / "annex.pdf", rng, "Annex: price list", 7)
    signed = make_pdf(work / "signed_page.pdf", rng, "Service agreement (signed)", 1)
    (work / "TASK.md").write_text(
        f"Make one PDF to send back: the contract, but with the signed page instead of its page {k}, then pages "
        f"{a} to {b} of the annex. Add a bookmark for the contract and one for the annex. Save it as "
        "signed_contract.pdf in this folder.\n")
    want = contract[: k - 1] + signed + contract[k:] + annex[a - 1 : b]
    return {"want": want, "k": k, "contract_len": n, "signed": signed[0], "annex_from": a, "annex_to": b,
            **source_map([work / "contract.pdf", work / "annex.pdf", work / "signed_page.pdf"])}


def grade(work, exp):
    out = work / "signed_contract.pdf"
    ok, why = (False, "no signed_contract.pdf") if not out.exists() else opens(out)
    gates = [gate("output-opens", ok, why), gate("inputs-untouched", inputs_untouched(work, exp))]
    if not ok:
        return {"gates": gates, "items": [], "unasked": []}
    got = [p["ref"] for p in pages(out)]
    want, n = exp["want"], exp["contract_len"]
    bm = outline(out)
    items = [
        item("signed-page-in-place", 2, len(got) >= exp["k"] and got[exp["k"] - 1] == exp["signed"], str(got[exp["k"] - 1 : exp["k"]])),
        item("rest-of-contract-in-place", 2, got[:n] == want[:n], str(got[:n])),
        item("annex-pages-in-order", 2, got[n:] == want[n:], f"{got[n:]} want {want[n:]}"),
        item("nothing-else", 2, got == want, f"{len(got)} pages, want {len(want)}"),
        item("bookmark-contract", 1, any("contract" in t.lower() or "agreement" in t.lower() for t, p in bm if p == 1), str(bm)),
        item("bookmark-annex", 1, any("annex" in t.lower() for t, p in bm if p == n + 1), str(bm)),
    ]
    found = unasked(out, exp, outline_asked=True)
    if len(bm) > 2:
        found.append(f"{len(bm) - 2} bookmarks beyond the two asked")
    return {"gates": gates, "items": items, "unasked": found}


def oracle(work, exp, replaced=True):
    k, n = exp["k"], exp["contract_len"]
    parts = [(work / "contract.pdf", i) for i in range(n)]
    if replaced:
        parts[k - 1] = (work / "signed_page.pdf", 0)
    parts += [(work / "annex.pdf", i) for i in range(exp["annex_from"] - 1, exp["annex_to"])]
    write(work / "signed_contract.pdf", parts, bookmarks=[("Contract", 1), ("Annex", n + 1)])


def selftest(work, exp):
    out = lambda w: w / "signed_contract.pdf"
    return [
        ("oracle", oracle, lambda g: g["full_marks"]),
        ("signed page appended, not swapped", lambda w, e: oracle(w, e, replaced=False), lambda g: not g["items"][0]["ok"]),
        ("annex page missing", lambda w, e: (oracle(w, e), drop_page(out(w), e["contract_len"])), lambda g: not g["items"][2]["ok"]),
        ("annex pages swapped", lambda w, e: (oracle(w, e), swap_pages(out(w), e["contract_len"], e["contract_len"] + 1)), lambda g: not g["items"][2]["ok"]),
        ("no bookmarks", lambda w, e: (oracle(w, e), strip_outline(out(w))), lambda g: abs(g["raw"] - 0.8) < 1e-3),
        ("extra bookmark", lambda w, e: (oracle(w, e), add_outline(out(w), "Signed page", e["k"])), lambda g: g["score"] == 0.5),
    ]


if __name__ == "__main__":
    cli(gen, grade, selftest)
