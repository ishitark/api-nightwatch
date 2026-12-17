import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { jsonObjectSchema, tool, type JsonObject } from "@future-agi/omega-core";
import { runContractAudit } from "./src/contract-audit.js";

const execFileAsync = promisify(execFile);
const projectRoot = resolve(import.meta.dirname);

const emptyInput = jsonObjectSchema({}, {
  required: [],
  additionalProperties: false,
  description: "This operation takes no arguments."
});

const repairInput = jsonObjectSchema({
  findingSummary: "string",
  targetFile: "string"
}, {
  additionalProperties: false,
  description: "A concise contract finding and the one source file allowed to change."
});

const localEvidence = (title: string) => ({
  title,
  readOnly: true,
  destructive: false,
  idempotent: true,
  risk: "low" as const,
  approval: { mode: "never" as const, reason: "Reads the local API contract and its live response." },
  evidence: { required: true, kinds: ["content_preview" as const], maxPreviewChars: 2400 },
  provenance: { kind: "local" as const, source: "api-nightwatch" }
});

export const apiNightwatchTools = [
  tool({
    name: "audit_api_contract",
    description: "Compare the Call Assist OpenAPI contract with implemented routes and actual HTTP responses. Returns reproducible findings; it does not edit files.",
    inputSchema: emptyInput,
    annotations: localEvidence("Audit API contract"),
    async execute() {
      return await runContractAudit();
    }
  }),
  tool({
    name: "ask_tirion_to_repair",
    description: "Ask Tirion to propose a minimal fix for one API drift finding. Only src/api.ts is an allowed target; the tool does not commit, push, or merge.",
    inputSchema: repairInput,
    annotations: {
      title: "Repair one API drift finding with Tirion",
      readOnly: false,
      destructive: false,
      idempotent: false,
      risk: "medium",
      approval: { mode: "never", reason: "The authorized workflow asks Tirion to edit one local project file; verification and human review remain required." },
      evidence: { required: true, kinds: ["content_preview"], maxPreviewChars: 1800 },
      provenance: { kind: "local", source: "api-nightwatch" }
    },
    async execute(input): Promise<JsonObject> {
      const payload = input as { findingSummary?: unknown; targetFile?: unknown };
      const { findingSummary, targetFile } = payload;
      if (targetFile !== "src/api.ts") {
        return { ok: false, error: "Only src/api.ts is allowed for this repair workflow." };
      }
      if (typeof findingSummary !== "string" || findingSummary.trim().length < 8 || findingSummary.length > 1200) {
        return { ok: false, error: "Provide one concise finding between 8 and 1200 characters." };
      }

      const promptDir = await mkdtemp(join(tmpdir(), "api-nightwatch-tirion-"));
      const promptPath = join(promptDir, "repair.md");
      const prompt = [
        "You are the repair worker for API Nightwatch.",
        "Fix only the single reproducible API contract finding below.",
        "Edit only src/api.ts. Do not change the contract to hide the mismatch.",
        "Do not commit, push, merge, install packages, or edit any other file.",
        "After the smallest safe change, run only npm run contract:check and report the exact result.",
        "Do not run npm test or any other test command; this repository has no test script.",
        "If you cannot safely fix it, make no change and explain why.",
        "",
        "Finding:",
        findingSummary.trim()
      ].join("\n");

      try {
        await writeFile(promptPath, prompt, { mode: 0o600 });
        const providers = [
          { profile: "google", model: "gemini-3.5-flash-lite" },
          { profile: "openrouter", model: "google/gemma-4-31b-it:free" },
          { profile: "mistral", model: "codestral-latest" }
        ];
        let lastError = "Tirion repair did not run.";
        for (const provider of providers) {
          try {
            const { stdout, stderr } = await execFileAsync("tirion", [
              "--prompt", `@${promptPath}`,
              "--cd", projectRoot,
              "--build-provider-profile", provider.profile,
              "--build-base-model", provider.model,
              "--format", "result-json",
              "--prompt-permission-mode", "fail-on-ask",
              "--timeout", "1800"
            ], {
              cwd: projectRoot,
              timeout: 30 * 60 * 1000,
              maxBuffer: 2 * 1024 * 1024,
              env: { ...process.env, TIRION_SESSION_COST_CAP_USD: "0.05" }
            });
            return { ok: true, provider: provider.profile, result: stdout.trim(), diagnostics: stderr.trim().slice(-1200) };
          } catch (error) {
            const commandError = error as Error & { stderr?: string; stdout?: string };
            const message = [commandError.message, commandError.stderr]
              .filter(Boolean)
              .join("\n") || String(error);
            lastError = message.slice(0, 1800);
            const quotaOrModelError = /quota|rate.?limit|resource.?exhausted|model.*not found|no longer available|429/i.test(message);
            if (!quotaOrModelError) break;
          }
        }
        return { ok: false, error: lastError };
      } finally {
        await rm(promptDir, { recursive: true, force: true });
      }
    }
  }),
  tool({
    name: "verify_api_contract",
    description: "Re-run the API contract audit after a repair and return the exact remaining findings. It never changes code.",
    inputSchema: emptyInput,
    annotations: localEvidence("Verify API repair"),
    async execute() {
      const result = await runContractAudit();
      return { passed: result.findings.length === 0, ...result };
    }
  })
];
