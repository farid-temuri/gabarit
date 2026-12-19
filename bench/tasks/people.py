from common import CITY, FIRST, LAST


def person(rng):
    first, last = rng.choice(FIRST), rng.choice(LAST)
    y, m, d = rng.randint(1965, 2001), rng.randint(1, 12), rng.randint(1, 28)
    sy, sm, sd = rng.randint(2025, 2026), rng.randint(1, 12), rng.randint(1, 28)
    area, mid, end = rng.randint(201, 989), rng.randint(200, 999), rng.randint(1000, 9999)
    earea, emid, eend = rng.randint(201, 989), rng.randint(200, 999), rng.randint(1000, 9999)
    salary = rng.randrange(52000, 190000, 500)
    data = {
        "name": {"first": first, "middle": rng.choice("ABCDEFGHJKLMNPRSTW") + ".", "last": last},
        "dob": f"{y}-{m:02d}-{d:02d}",
        "employee_id": f"E-{rng.randint(10000, 99999)}",
        "address": {"street": f"{rng.randint(10, 9999)} {rng.choice(['Oak', 'Harbor', 'Mill', 'Cedar'])} {rng.choice(['St', 'Ave', 'Rd'])}",
                    "city": rng.choice(CITY), "state": rng.choice(["TX", "WA", "NY", "CA", "OR"]), "zip": f"{rng.randint(10000, 99999)}"},
        "phone": f"+1 {area} {mid} {end}",
        "email": f"{first.lower()}.{last.lower()}@example.com",
        "job": {"employer": rng.choice(["Northwind Ltd", "Contoso Inc", "Fabrikam LLC"]), "title": rng.choice(["Data Analyst", "Site Engineer", "Nurse"]),
                "start": f"{sy}-{sm:02d}-{sd:02d}", "salary_usd": salary},
        "emergency": {"name": f"{rng.choice(FIRST)} {rng.choice(LAST)}", "relation": rng.choice(["Sister", "Spouse", "Father"]), "phone": f"+1 {earea} {emid} {eend}"},
        "bank": {"name": rng.choice(["First Harbor Bank", "Union Credit"]), "routing": f"{rng.randint(100000000, 999999999)}", "account_last4": f"{rng.randint(1000, 9999)}"},
        "us_citizen": rng.random() < 0.5, "drivers_license": rng.random() < 0.5, "health_plan": rng.random() < 0.5,
        "dental_plan": rng.random() < 0.5, "newsletter": rng.random() < 0.5, "relocation": rng.random() < 0.5,
        "marital_status": rng.choice(["Single", "Married", "Other"]), "employment_type": rng.choice(["Full-time", "Part-time", "Contract"]),
    }
    us = lambda s: f"{s[5:7]}/{s[8:10]}/{s[0:4]}"
    ph = lambda p: f"({p.split()[1]}) {p.split()[2]}-{p.split()[3]}"
    text = [
        ("First name", data["name"]["first"]), ("Middle initial (one letter, no period)", data["name"]["middle"][0]),
        ("Last name", data["name"]["last"]), ("Date of birth (MM/DD/YYYY)", us(data["dob"])), ("Employee ID", data["employee_id"]),
        ("Street address", data["address"]["street"]), ("City", data["address"]["city"]), ("State (2 letters)", data["address"]["state"]),
        ("ZIP code", data["address"]["zip"]), ("Phone ((###) ###-####)", ph(data["phone"])), ("Email", data["email"]),
        ("Employer", data["job"]["employer"]), ("Job title", data["job"]["title"]), ("Start date (MM/DD/YYYY)", us(data["job"]["start"])),
        ("Annual salary (USD, digits only)", str(salary)), ("Monthly salary (USD, annual / 12, 2 decimals)", f"{salary / 12:.2f}"),
        ("Emergency contact name", data["emergency"]["name"]), ("Emergency contact relation", data["emergency"]["relation"]),
        ("Emergency contact phone ((###) ###-####)", ph(data["emergency"]["phone"])), ("Bank name", data["bank"]["name"]),
        ("Routing number", data["bank"]["routing"]), ("Account number (last 4 digits)", data["bank"]["account_last4"]),
        ("Full name (Last, First M)", f"{last}, {first} {data['name']['middle'][0]}"),
        ("Mailing address (street, city, state zip)", f"{data['address']['street']}, {data['address']['city']}, {data['address']['state']} {data['address']['zip']}"),
        ("Age on start date (whole years)", str(int(sy - y - ((sm, sd) < (m, d))))),
        ("Email domain", "example.com"), ("Initials (first and last, no periods)", first[0] + last[0]),
        ("Signature date (MM/DD/YYYY, same as start date)", us(data["job"]["start"])),
    ]
    checks = [("I am a US citizen", data["us_citizen"]), ("I have a valid driver's license", data["drivers_license"]),
              ("Enroll me in the health plan", data["health_plan"]), ("Enroll me in the dental plan", data["dental_plan"]),
              ("Subscribe me to the newsletter", data["newsletter"]), ("I need relocation support", data["relocation"])]
    radios = [("Marital status", ["Single", "Married", "Other"], data["marital_status"]),
              ("Employment type", ["Full-time", "Part-time", "Contract"], data["employment_type"])]
    return data, text, checks, radios
