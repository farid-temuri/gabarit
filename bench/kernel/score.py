"""The one scoring rule every tool's scenarios share.

grade() of a scenario returns:
  gates:   [{id, ok, detail}]          any failed gate -> score 0
  items:   [{id, points, ok, detail}]  points earned when ok
  unasked: [str]                       anything the output has that nobody asked for -> score x 0.5 (once)
"""

UNASKED_FACTOR = 0.5


def item(id, points, ok, detail=""):
    return {"id": id, "points": points, "ok": bool(ok), "detail": detail}


def gate(id, ok, detail=""):
    return {"id": id, "ok": bool(ok), "detail": detail}


def score(g):
    max_points = sum(i["points"] for i in g["items"])
    earned = sum(i["points"] for i in g["items"] if i["ok"])
    raw = earned / max_points if max_points else 0
    gates_ok = all(x["ok"] for x in g["gates"])
    s = 0 if not gates_ok else raw * (UNASKED_FACTOR if g["unasked"] else 1)
    return {
        **g,
        "earned": earned,
        "max": max_points,
        "raw": round(raw, 4),
        "score": round(s, 4),
        "full_marks": gates_ok and raw == 1 and not g["unasked"],
    }
