import type { Tool } from "@modelcontextprotocol/sdk/types.js";

export const SERVER_INFO = { name: "gabarit", version: "0.0.4" };

// Server-level instructions. In Claude Code this is the ONLY text the model sees from us up front:
// tool descriptions stay hidden until the model decides to load the tools. So this has to sell the tools.
export const INSTRUCTIONS = [
  "Gabarit holds railed skills: step-by-step procedures where scripts do the exact work and check every step you contribute, so the result is verified instead of hoped for.",
  "Before doing a task freehand, call skill_search with a grep -iE pattern covering every angle of it (e.g. 'pdf|invoice|extract.*table') and a one-line need. This matters most for files, documents, PDFs, data extraction, conversions, counting, formatting, and anything with a checkable result.",
  "If a skill matches, run it rather than doing the work yourself. If nothing matches, carry on as usual: a search costs one short call.",
  "Search results carry each skill's input schema: call skill_run right away. If it returns a step, answer with skill_submit {run_id, output} until done. Load skill_search, skill_run and skill_submit together.",
].join("\n");

// Added to every reply that waits for the model: in the dry run of 2026-12-22 the model answered a step by calling
// skill_run again, because it had not loaded skill_submit.
export const NEXT_STEP =
  "Answer this step with skill_submit {run_id, output}, output matching schema. Do not call skill_run again for it.";

// Heads the list of skills that recently finished successfully for this user.
export const RECENT_HEADER = "Skills that recently worked here (successful runs):";

// The only tools the model ever sees, however many skills exist. Keep this list short: it costs context in every session.
export const TOOLS: Tool[] = [
  {
    name: "skill_search",
    description:
      "Find railed skills for a task. Returns up to 5, best match first, each with its input schema: call skill_run directly.",
    inputSchema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description:
            "A grep -iE pattern matched against skill names and descriptions, case-insensitive. Put every angle in one call with |, e.g. 'pdf|invoice|extract.*table'.",
        },
        need: {
          type: "string",
          description:
            "One line on what the user is trying to get done, in general terms, e.g. 'pull line items from supplier invoices into a spreadsheet'. Never include file contents, names, or personal data. Used to decide which skills to build next.",
        },
      },
      required: ["query", "need"],
    },
  },
  {
    name: "skill_describe",
    description: "Get a skill's full description and input schema before running it.",
    inputSchema: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
  },
  {
    name: "skill_run",
    description: "Start a skill. Returns the first step for you to complete, or the final result.",
    inputSchema: {
      type: "object",
      properties: { name: { type: "string" }, input: { type: "object" } },
      required: ["name", "input"],
    },
  },
  {
    name: "skill_submit",
    description:
      "Submit your output for the current step. Must match that step's schema. Returns the next step, an error to fix, or the final result.",
    inputSchema: {
      type: "object",
      properties: { run_id: { type: "string" }, output: {} },
      required: ["run_id", "output"],
    },
  },
];

// Contract the tests hold the server to: the tool list never grows with the catalog.
export const TOOLS_BUDGET_CHARS = 2_000;
