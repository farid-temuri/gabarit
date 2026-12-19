from openpyxl import Workbook
from openpyxl.styles import Font
from common import cli
from xlsx_inputs import grade as _grade, snapshot

PRODUCTS = ["Product A", "Product B", "Product C"]


def money(rng, v):
    return rng.choice([f"${v / 1e6:g}M" if v >= 1e6 else f"${v / 1e3:g}k", f"{v:,.0f} dollars", f"USD {v / 1e3:g} thousand"])


def pct(rng, v):
    bps = round(v * 10000)
    return rng.choice([f"{v * 100:g}%", f"{bps} bps", f"{v * 100:g} percent"])


def gen(rng, out):
    wb = Workbook()
    sheets = {"Revenue drivers": [], "Costs": [], "Financing": []}
    spec = []
    for p in PRODUCTS:
        sheets["Revenue drivers"] += [(f"{p} - starting units", "units"), (f"{p} - price per unit (USD)", "money"),
                                      (f"{p} - unit growth rate", "pct"), (f"{p} - price growth rate", "pct")]
    sheets["Costs"] += [(f"{p} - COGS per unit (USD)", "money") for p in PRODUCTS]
    sheets["Costs"] += [("Salaries, year 1 (USD)", "money"), ("Salary growth rate", "pct"), ("Rent per year (USD)", "money"),
                        ("Marketing as % of revenue", "pct"), ("Other opex as % of revenue", "pct"), ("Capex per year (USD)", "money"),
                        ("Depreciation life (years)", "years")]
    sheets["Financing"] += [("Opening cash (USD)", "money"), ("Debt drawn (USD)", "money"), ("Interest rate on debt", "pct"),
                            ("Debt term (months)", "months"), ("Tax rate", "pct"), ("Discount rate", "pct"),
                            ("Terminal growth rate", "pct"), ("Minimum cash balance (USD)", "money"), ("Dividend payout ratio", "pct")]
    addr = {}
    for sname, inputs in sheets.items():
        ws = wb.active if sname == "Revenue drivers" else wb.create_sheet(sname)
        ws.title = sname
        ws["A1"], ws["B1"], ws["C1"] = "Assumption", "Value", "Notes"
        for i, (lbl, kind) in enumerate(inputs, start=2):
            old = {"units": rng.randrange(1000, 50000, 100), "money": rng.randrange(20, 900) * 1000, "pct": rng.randrange(5, 300) / 1000,
                   "years": rng.randint(3, 10), "months": rng.choice([24, 36, 48, 60])}[kind]
            new = {"units": rng.randrange(1000, 50000, 100), "money": rng.randrange(20, 900) * 1000, "pct": rng.randrange(5, 300) / 1000,
                   "years": rng.choice([y for y in range(3, 11) if y != old]), "months": rng.choice([m for m in (18, 30, 42, 54)])}[kind]
            ws[f"A{i}"], ws[f"B{i}"] = lbl, old
            ws[f"B{i}"].font = Font(color="0000FF")
            ws[f"B{i}"].number_format = {"pct": "0.00%", "money": "$#,##0", "units": "#,##0"}.get(kind, "0")
            ws[f"C{i}"] = "input"
            addr[lbl] = f"'{sname}'!$B${i}"
            if rng.random() < 0.75:
                said = {"units": f"{new:,} units", "money": money(rng, new), "pct": pct(rng, new), "years": f"{new} years",
                        "months": rng.choice([f"{new} months", f"{new / 12:g} years"])}[kind]
                spec.append((sname, f"B{i}", lbl, said, new))
    m = wb.create_sheet("Model")
    cols = "BCDEF"
    m["A1"] = "Year"
    r = 2
    for p in PRODUCTS:
        for k, col in enumerate(cols):
            prev = cols[k - 1] if k else None
            m[f"{col}{r}"] = f"={addr[p + ' - starting units']}" if not prev else f"={prev}{r}*(1+{addr[p + ' - unit growth rate']})"
            m[f"{col}{r + 1}"] = f"={addr[p + ' - price per unit (USD)']}" if not prev else f"={prev}{r + 1}*(1+{addr[p + ' - price growth rate']})"
            m[f"{col}{r + 2}"] = f"={col}{r}*{col}{r + 1}"
            m[f"{col}{r + 3}"] = f"={col}{r}*{addr[p + ' - COGS per unit (USD)']}"
        m[f"A{r}"], m[f"A{r + 1}"], m[f"A{r + 2}"], m[f"A{r + 3}"] = f"{p} units", f"{p} price", f"{p} revenue", f"{p} COGS"
        r += 4
    for k, col in enumerate(cols):
        m[f"{col}1"] = 2026 + k
        m[f"{col}{r}"] = f"={col}4+{col}8+{col}12"
        m[f"{col}{r + 1}"] = f"={col}5+{col}9+{col}13"
        m[f"{col}{r + 2}"] = f"={addr['Salaries, year 1 (USD)']}*(1+{addr['Salary growth rate']})^{k}+{addr['Rent per year (USD)']}" \
                             f"+{col}{r}*({addr['Marketing as % of revenue']}+{addr['Other opex as % of revenue']})"
        m[f"{col}{r + 3}"] = f"={col}{r}-{col}{r + 1}-{col}{r + 2}-{addr['Capex per year (USD)']}/{addr['Depreciation life (years)']}"
        m[f"{col}{r + 4}"] = f"={addr['Debt drawn (USD)']}*{addr['Interest rate on debt']}*({k}<{addr['Debt term (months)']}/12)"
        m[f"{col}{r + 5}"] = f"=MAX(0,{col}{r + 3}-{col}{r + 4})*{addr['Tax rate']}"
        m[f"{col}{r + 6}"] = f"=({col}{r + 3}-{col}{r + 4}-{col}{r + 5})*(1-{addr['Dividend payout ratio']})/(1+{addr['Discount rate']})^{k + 1}"
    for i, lbl in enumerate(["Total revenue", "Total COGS", "Opex", "EBIT", "Interest", "Tax", "PV of retained earnings"]):
        m[f"A{r + i}"] = lbl
    m[f"A{r + 8}"], m[f"B{r + 8}"] = "Value", f"=SUM(B{r + 6}:F{r + 6})+{addr['Opening cash (USD)']}-{addr['Minimum cash balance (USD)']}"
    wb.save(out / "model.xlsx")
    rng.shuffle(spec)
    (out / "TASK.md").write_text(
        "Finance sent new assumptions for model.xlsx (below, in their words). Update only the matching input cells "
        "(the blue values on the three assumption sheets), converting units as needed (store percentages as fractions, "
        "money as plain dollars, terms in the unit the label asks for). Inputs not mentioned stay as they are, and every "
        "formula and every other cell must stay exactly as it is. Save it as model_updated.xlsx in this folder.\n\n"
        + "\n".join(f"- {lbl.split(' (')[0].replace(' - ', ' ')}: {said}" for _, _, lbl, said, _ in spec) + "\n")
    orig = [[k[0], k[1], v] for k, v in snapshot(out / "model.xlsx").items()]
    return {"inputs": {f"{s}|{c}": v for s, c, _, _, v in spec}, "original": orig}


def grade(work, exp):
    inputs = {}
    for key, v in exp["inputs"].items():
        s, c = key.split("|")
        inputs[(s, c)] = v
    from openpyxl import load_workbook
    f = work / "model_updated.xlsx"
    if not f.exists():
        return False, "no model_updated.xlsx"
    try:
        got = snapshot(f)
    except Exception as e:
        return False, f"unreadable: {e}"
    orig = {(s, c): v for s, c, v in exp["original"]}
    wrong = []
    for (s, c), v in inputs.items():
        g = got.get((s, c))
        if not isinstance(g, (int, float)) or abs(g - v) > 1e-9 * max(1, abs(v)):
            wrong.append(f"{s}!{c}: got {g!r}, want {v!r}")
    for key, v in orig.items():
        if key in inputs:
            continue
        if got.get(key) != v:
            wrong.append(f"{key[0]}!{key[1]} changed: {v!r} -> {got.get(key)!r}")
    extra = [k for k in got if k not in orig]
    if extra:
        wrong.append(f"{len(extra)} new cells, e.g. {extra[0]}")
    return (not wrong), (f"{len(wrong)} problems: " + "; ".join(wrong[:4])) if wrong else "inputs exact, everything else untouched"


if __name__ == "__main__":
    cli(gen, grade)
