from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font
from common import cli

INPUTS = [("Starting revenue (USD)", 1_000_000, "$#,##0"), ("Annual growth rate", 0.05, "0.0%"), ("Gross margin", 0.6, "0.0%"),
          ("Operating expenses, year 1 (USD)", 350_000, "$#,##0"), ("Opex growth rate", 0.03, "0.0%"), ("Tax rate", 0.25, "0.0%"),
          ("Discount rate", 0.1, "0.0%"), ("Capex per year (USD)", 50_000, "$#,##0"), ("Depreciation years", 5, "0"),
          ("Terminal growth rate", 0.02, "0.0%")]
SPEC = [("Starting revenue (USD)", "start at 1.25 million dollars", 1_250_000), ("Annual growth rate", "grow 7.5% a year", 0.075),
        ("Gross margin", "gross margin of 62 percent", 0.62), ("Operating expenses, year 1 (USD)", "opex of $410k in year one", 410_000),
        ("Opex growth rate", "opex growing 4% annually", 0.04), ("Tax rate", "21% tax", 0.21), ("Discount rate", "discount at 9.5%", 0.095),
        ("Capex per year (USD)", "capex of 65 thousand a year", 65_000), ("Depreciation years", "depreciate over 7 years", 7),
        ("Terminal growth rate", "terminal growth 2.5%", 0.025)]


def gen(rng, out):
    wb = Workbook()
    ws = wb.active
    ws.title = "Inputs"
    ws["A1"], ws["B1"] = "Assumption", "Value"
    for i, (lbl, v, fmt) in enumerate(INPUTS, start=2):
        ws[f"A{i}"] = lbl
        ws[f"B{i}"] = v
        ws[f"B{i}"].font = Font(color="0000FF")
        ws[f"B{i}"].number_format = fmt
    ws["A14"], ws["B14"] = "Note", "Blue cells are inputs. Everything else is calculated."
    m = wb.create_sheet("Model")
    cols = "BCDEFG"
    m["A1"] = "Year"
    for k, col in enumerate(cols):
        m[f"{col}1"] = 2026 + k
        prev = cols[k - 1] if k else None
        m[f"{col}2"] = "=Inputs!$B$2" if not prev else f"={prev}2*(1+Inputs!$B$3)"
        m[f"{col}3"] = f"={col}2*Inputs!$B$4"
        m[f"{col}4"] = "=Inputs!$B$5" if not prev else f"={prev}4*(1+Inputs!$B$6)"
        m[f"{col}5"] = "=Inputs!$B$9/Inputs!$B$10"
        m[f"{col}6"] = f"={col}3-{col}4-{col}5"
        m[f"{col}7"] = f"=MAX(0,{col}6)*Inputs!$B$7"
        m[f"{col}8"] = f"={col}6-{col}7+{col}5-Inputs!$B$9"
        m[f"{col}9"] = f"={col}8/(1+Inputs!$B$8)^{k + 1}"
    for r, lbl in enumerate(["Revenue", "Gross profit", "Opex", "Depreciation", "EBIT", "Tax", "Free cash flow", "PV of FCF"], start=2):
        m[f"A{r}"] = lbl
    m["A11"], m["B11"] = "NPV", "=SUM(B9:G9)"
    m["A12"], m["B12"] = "Terminal value", "=G8*(1+Inputs!$B$11)/(Inputs!$B$8-Inputs!$B$11)/(1+Inputs!$B$8)^6"
    m["A13"], m["B13"] = "Enterprise value", "=B11+B12"
    wb.save(out / "model.xlsx")
    spec = SPEC[:]
    rng.shuffle(spec)
    (out / "TASK.md").write_text(
        "Update the assumptions in model.xlsx for the new scenario below. Only change the input cells; "
        "every formula and every other cell must stay exactly as it is. Save it as model_updated.xlsx in this folder.\n\n"
        + "\n".join(f"- {s}" for _, s, _ in spec) + "\n"
    )
    orig = [[k[0], k[1], v] for k, v in snapshot(out / "model.xlsx").items()]
    return {"inputs": {f"B{i}": v for i, (lbl, _, _) in enumerate(INPUTS, start=2) for l2, _, v in SPEC if l2 == lbl}, "original": orig}


def snapshot(path):
    wb = load_workbook(path)
    return {(ws.title, c.coordinate): c.value for ws in wb for row in ws.iter_rows() for c in row if c.value is not None}


def grade(work, exp):
    f = work / "model_updated.xlsx"
    if not f.exists():
        return False, "no model_updated.xlsx"
    try:
        got = snapshot(f)
    except Exception as e:
        return False, f"unreadable: {e}"
    orig = {(s, c): v for s, c, v in exp["original"]}
    wrong = []
    for cell, v in exp["inputs"].items():
        g = got.get(("Inputs", cell))
        if not isinstance(g, (int, float)) or abs(g - v) > 1e-9 * max(1, abs(v)):
            wrong.append(f"Inputs!{cell}: got {g!r}, want {v!r}")
    for key, v in orig.items():
        if key[0] == "Inputs" and key[1] in exp["inputs"]:
            continue
        if got.get(key) != v:
            wrong.append(f"{key[0]}!{key[1]} changed: {v!r} -> {got.get(key)!r}")
    extra = [k for k in got if k not in orig]
    if extra:
        wrong.append(f"{len(extra)} new cells, e.g. {extra[0]}")
    return (not wrong), (f"{len(wrong)} problems: " + "; ".join(wrong[:4])) if wrong else "inputs exact, everything else untouched"


if __name__ == "__main__":
    cli(gen, grade)
