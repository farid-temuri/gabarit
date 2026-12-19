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
