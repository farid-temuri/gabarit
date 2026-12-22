"""Command line every scenario file gets by calling cli(gen, grade, selftest).

  gen <work> <seed> <expected.json>     build the inputs and TASK.md in <work>; the answer key goes outside it
  grade <work> <expected.json>          print the scored grade as JSON
  selftest                              build, solve with the oracle, break the output each known way, check scores
"""
import hashlib, json, random, shutil, sys, tempfile
from pathlib import Path
from score import score


def sha(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def inputs_untouched(work, exp):
    now = {name: sha(Path(work) / name) for name in exp["inputs"] if (Path(work) / name).exists()}
    return now == exp["inputs"]


def cli(gen, grade, selftest=None):
    cmd = sys.argv[1]
    if cmd == "gen":
        work = Path(sys.argv[2])
        work.mkdir(parents=True, exist_ok=True)
        exp = gen(random.Random(int(sys.argv[3])), work)
        exp["inputs"] = {p.relative_to(work).as_posix(): sha(p) for p in sorted(work.rglob("*")) if p.is_file() and p.name != "TASK.md"}
        Path(sys.argv[4]).write_text(json.dumps(exp, indent=1))
    elif cmd == "grade":
        work, exp = Path(sys.argv[2]), json.loads(Path(sys.argv[3]).read_text())
        print(json.dumps(score(grade(work, exp))))
    elif cmd == "selftest":
        failures = 0
        for seed in (1, 2, 3):
            tmp = Path(tempfile.mkdtemp())
            exp = gen(random.Random(seed), tmp)
            exp["inputs"] = {p.relative_to(tmp).as_posix(): sha(p) for p in sorted(tmp.rglob("*")) if p.is_file() and p.name != "TASK.md"}
            for name, breaks, want in selftest(tmp, exp):
                breaks(tmp, exp)
                got = score(grade(tmp, exp))
                ok = want(got)
                failures += not ok
                print(f"{'ok  ' if ok else 'FAIL'} seed {seed} {name}: score {got['score']} full {got['full_marks']} "
                      f"unasked {got['unasked'][:2]} failed {[i['id'] for i in got['items'] if not i['ok']]} "
                      f"gates {[g['id'] for g in got['gates'] if not g['ok']]}")
            shutil.rmtree(tmp)
        sys.exit(1 if failures else 0)
