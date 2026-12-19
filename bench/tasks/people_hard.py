from common import CITY, FIRST, LAST

us = lambda s: f"{s[5:7]}/{s[8:10]}/{s[0:4]}"
ph = lambda p: f"({p[3:6]}) {p[7:10]}-{p[11:15]}"


def date(rng, y0, y1):
    return f"{rng.randint(y0, y1)}-{rng.randint(1, 12):02d}-{rng.randint(1, 28):02d}"


def phone(rng):
    return f"+1 {rng.randint(201, 989)} {rng.randint(200, 999)} {rng.randint(1000, 9999)}"


def address(rng):
    return {"street": f"{rng.randint(10, 9999)} {rng.choice(['Oak', 'Harbor', 'Mill', 'Cedar', 'Elm'])} {rng.choice(['St', 'Ave', 'Rd'])}",
            "city": rng.choice(CITY), "state": rng.choice(["TX", "WA", "NY", "CA", "OR"]), "zip": f"{rng.randint(10000, 99999)}"}


def application(rng):
    first, last = rng.choice(FIRST), rng.choice(LAST)
    jobs = []
    for k in range(3):
        start = date(rng, 2008 + 5 * k, 2010 + 5 * k)
        end = date(rng, 2012 + 5 * k, 2013 + 5 * k) if k < 2 else None
        jobs.append({"employer": rng.choice(["Northwind", "Contoso", "Fabrikam", "Tailspin", "Litware"]) + f" {['Ltd', 'Inc', 'LLC'][k]}",
                     "title": rng.choice(["Analyst", "Engineer", "Nurse", "Manager", "Designer"]), "start": start, "end": end,
                     "annual_salary_usd": rng.randrange(40000, 160000, 1000)})
    n_dep = rng.randint(1, 3)
    deps = [{"name": f"{rng.choice(FIRST)} {last}", "dob": date(rng, 2005, 2022), "relationship": rng.choice(["Son", "Daughter", "Spouse"]),
             "id_last4": f"{rng.randint(1000, 9999)}"} for _ in range(n_dep)]
    refs = [{"name": f"{rng.choice(FIRST)} {rng.choice(LAST)}", "phone": phone(rng), "email": f"ref{k + 1}@example.org"} for k in range(3)]
    data = {"applicant": {"first": first, "last": last, "dob": date(rng, 1970, 1999), "phone": phone(rng),
                          "email": f"{first.lower()}.{last.lower()}@example.com"},
            "addresses": {"previous": address(rng), "current": address(rng)},
            "employment_history_oldest_first": jobs, "dependents": deps, "references": refs,
            "preferences": {k: rng.random() < 0.5 for k in ["remote", "relocate", "night_shifts", "weekend_shifts", "travel",
                                                             "overtime", "union", "newsletter", "health", "dental", "vision", "pension"]},
            "contract_type": rng.choice(["Permanent", "Fixed term", "Contractor"]), "notice_period": rng.choice(["None", "1 month", "3 months"]),
            "pay_frequency": rng.choice(["Weekly", "Biweekly", "Monthly"]), "start_shift": rng.choice(["Morning", "Day", "Night"])}
    a = data["applicant"]
    sections = []
    sections.append(("Applicant", [("First name", a["first"]), ("Last name", a["last"]), ("Date of birth (MM/DD/YYYY)", us(a["dob"])),
                                   ("Phone ((###) ###-####)", ph(a["phone"])), ("Email", a["email"])]))
    for title, key in [("Current address", "current"), ("Previous address", "previous")]:
        ad = data["addresses"][key]
        sections.append((title, [("Street", ad["street"]), ("City", ad["city"]), ("State", ad["state"]), ("ZIP", ad["zip"])]))
    for k, j in enumerate(reversed(jobs)):
        sections.append((f"Employment {k + 1} (most recent first)", [
            ("Employer", j["employer"]), ("Job title", j["title"]), ("Start (MM/YYYY)", f"{j['start'][5:7]}/{j['start'][0:4]}"),
            ("End (MM/YYYY, or 'Present')", "Present" if j["end"] is None else f"{j['end'][5:7]}/{j['end'][0:4]}"),
            ("Monthly salary (USD, 2 decimals)", f"{j['annual_salary_usd'] / 12:.2f}")]))
    for k in range(4):
        d = deps[k] if k < len(deps) else None
        sections.append((f"Dependent {k + 1} (leave blank if none)", [
            ("Full name", d["name"] if d else ""), ("Date of birth (MM/DD/YYYY)", us(d["dob"]) if d else ""),
            ("Relationship", d["relationship"] if d else ""), ("ID (last 4)", d["id_last4"] if d else "")]))
    for k, r in enumerate(refs):
        sections.append((f"Reference {k + 1}", [("Name", r["name"]), ("Phone ((###) ###-####)", ph(r["phone"])), ("Email", r["email"])]))
    labels = {"remote": "Open to remote work", "relocate": "Willing to relocate", "night_shifts": "Available for night shifts",
              "weekend_shifts": "Available for weekend shifts", "travel": "Willing to travel", "overtime": "Open to overtime",
              "union": "Union member", "newsletter": "Subscribe to newsletter", "health": "Enroll in health plan",
              "dental": "Enroll in dental plan", "vision": "Enroll in vision plan", "pension": "Join the pension scheme"}
    checks = [(labels[k], v) for k, v in data["preferences"].items()]
    radios = [("Contract type", ["Permanent", "Fixed term", "Contractor"], data["contract_type"]),
              ("Notice period", ["None", "1 month", "3 months"], data["notice_period"]),
              ("Pay frequency", ["Weekly", "Biweekly", "Monthly"], data["pay_frequency"]),
              ("Preferred shift", ["Morning", "Day", "Night"], data["start_shift"])]
    return data, sections, checks, radios
