// Which Anthropic skill is installed for each task. The run gets only that skill, as a project skill.
export const TASK_SKILL: Record<string, string> = {
  docx_redlines: "docx",
  pdf_form: "pdf",
  pdf_flat_form: "pdf",
  pptx_template: "pptx",
  xlsx_inputs: "xlsx",
  docx_redlines_hard: "docx",
  pdf_form_hard: "pdf",
  pdf_flat_form_hard: "pdf",
  pptx_template_hard: "pptx",
  xlsx_inputs_hard: "xlsx",
};

// Folder holding Anthropic's docx/pdf/pptx/xlsx skills, e.g. a checkout of github.com/anthropics/skills (skills/).
export const SKILLS_DIR = Bun.env.GABARIT_BENCH_SKILLS ?? "";

export const MODEL = "sonnet";
export const BUDGET_USD_PER_RUN = 10;
export const TIMEOUT_MS = 15 * 60 * 1000;
export const TOOLS = "Bash,Read,Write,Edit,Glob,Grep,Skill,TodoWrite";

// Extra binaries the skills call: the bench venv's python (pypdf, docx, pptx, openpyxl…) and LibreOffice.
export const EXTRA_PATH = [`${import.meta.dir}/.venv/bin`, "/Applications/LibreOffice.app/Contents/MacOS"];

// Prior-context filler: real code and docs from node_modules, like files read earlier in a working session.
export const CONTEXT_SOURCES = "node_modules/{typescript,@modelcontextprotocol,ajv,oxlint}/**/*.{d.ts,md}";

// Rough size of code text in tokens; the pilot checks the real count from the model's usage.
export const CHARS_PER_TOKEN = 3.4;

// Proof benchmarks (proof.ts).
export const PROOF_MODEL = "claude-sonnet-5-5";
export const PROOF_ARMS = ["gabarit", "competitor", "plain"] as const;
export const PROOF_RUNS_PER_ARM = 10;
export const PROOF_PARALLEL = 3;
export const PROOF_TIMEOUT_S = 15 * 60;
export const PROOF_BUDGET_USD = 5;
// Every run happens inside the macOS sandbox built by bench/sandbox/setup.sh: no access to /Users or other runs.
export const SANDBOX = "/private/tmp/gabarit-bench";
export const PROOF_DIR = `${import.meta.dir}/runs/proofs`;
// Same tool list for every arm; the gabarit tools only exist where the Gabarit MCP is configured.
export const PROOF_TOOLS = `${TOOLS},mcp__gabarit__skill_search,mcp__gabarit__skill_describe,mcp__gabarit__skill_run,mcp__gabarit__skill_submit`;
// Rubric version written with every grade. Bump it when a scenario's grade() or the kernel's scoring changes.
export const RUBRIC_VERSION = 1;

// The login of the Mac running the benchmark: its Claude Code keeps the OAuth access token fresh in the Keychain.
export const KEYCHAIN_SERVICE = "Claude Code-credentials";
// A run gets the token only if it stays valid this long: longer than the run's own time limit.
export const TOKEN_MIN_LEFT_MS = (PROOF_TIMEOUT_S + 60) * 1000;
// After a plan usage limit, wait this long before the next try.
export const LIMIT_BACKOFF_MS = 10 * 60 * 1000;
export const LIMIT_PATTERN = /usage limit|rate limit|429|limit reached|resets at/i;

export const ANTHROPIC_SKILLS = {
  repo: "https://github.com/anthropics/skills",
  commit: "c82f95bc9d46711013adb11f692bcd915f559ce0",
};

export const TOOLS_UNDER_TEST: Record<string, import("./types").ToolUnderTest> = {
  "pdf-merge": {
    pack: "skills/pdf-pack",
    scenarios: ["folder", "photos", "pick", "duplex"],
    competitor: { name: "Anthropic pdf skill", ...ANTHROPIC_SKILLS, path: "skills/pdf" },
  },
};
export const ROOT = `${import.meta.dir}/..`;
export const PY = `${import.meta.dir}/.venv/bin/python`;
// A tool arm's run counts only if it used its tool. Runs that did not are set aside (published, not scored) and the
// job is tried again, up to this many attempts in all.
export const PROOF_MAX_ATTEMPTS = 5;
