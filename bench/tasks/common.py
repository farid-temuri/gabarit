import json, random, sys
from pathlib import Path

FIRST = ["Amira", "Jonas", "Leila", "Marcus", "Noor", "Pavel", "Rosa", "Tomas", "Yuki", "Zainab"]
LAST = ["Okafor", "Lindqvist", "Haddad", "Brennan", "Sato", "Novak", "Ferreira", "Kowalski", "Rahimov", "Dubois"]
CITY = ["Lisbon", "Tallinn", "Austin", "Osaka", "Dushanbe", "Leeds", "Porto", "Krakow"]


def cli(gen, grade):
    # gen <workdir> <seed> <expected.json>   (expected goes OUTSIDE the workdir, the model must not see it)
    # grade <workdir> <expected.json>
    cmd, a, b = sys.argv[1], Path(sys.argv[2]), sys.argv[3]
    if cmd == "gen":
        a.mkdir(parents=True, exist_ok=True)
        expected = gen(random.Random(int(b)), a)
        Path(sys.argv[4]).write_text(json.dumps(expected, indent=1))
    else:
        expected = json.loads(Path(b).read_text())
        ok, detail = grade(a, expected)
        print(json.dumps({"pass": ok, "detail": detail}))
