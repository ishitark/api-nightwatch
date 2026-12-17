import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { jsonObjectSchema, tool, type JsonObject } from "@future-agi/omega-core";
import { runContractAudit } from "./src/contract-audit.js";

const execFileAsync = promisify(execFile);
const projectRoot = resolve(import.meta.dirname);
const sonarProjectKey = process.env.SONAR_PROJECT_KEY ?? "ishitark_api-nightwatch";
const sonarApiBase = "https://sonarcloud.io/api";

if (!/^[A-Za-z0-9_.:-]{1,200}$/.test(sonarProjectKey)) {
  throw new Error("SONAR_PROJECT_KEY contains unsupported characters.");
}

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

const sonarEvidence = (title: string) => ({
  title,
  readOnly: true,
  destructive: false,
  idempotent: true,
  risk: "low" as const,
  approval: { mode: "never" as const, reason: "Reads the public API Nightwatch SonarQube Cloud project." },
  evidence: { required: true, kinds: ["content_preview" as const], maxPreviewChars: 6000 },
  provenance: { kind: "remote" as const, source: "SonarQube Cloud Web API" }
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function fetchSonarJson(path: string, params: Record<string, string>): Promise<Record<string, unknown>> {
  const url = new URL(`${sonarApiBase}/${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`SonarQube Cloud returned HTTP ${response.status} for ${path}.`);
  const body: unknown = await response.json();
  if (!isRecord(body)) throw new Error(`SonarQube Cloud returned an invalid response for ${path}.`);
  return body;
}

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
    description: "Ask Tirion to propose a minimal fix for one evidenced API or Sonar finding. Only src/api.ts or src/contract-audit.ts is allowed; the tool does not commit, push, or merge.",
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
      if (process.env.NIGHTWATCH_REPAIR_ENABLED !== "1") {
        return { ok: false, error: "Repair is disabled for this run. Start an explicitly repair-enabled run after human review." };
      }
      const payload = input as { findingSummary?: unknown; targetFile?: unknown };
      const { findingSummary, targetFile } = payload;
      if (targetFile !== "src/api.ts" && targetFile !== "src/contract-audit.ts") {
        return { ok: false, error: "Only src/api.ts or src/contract-audit.ts is allowed for this repair workflow." };
      }
      if (typeof findingSummary !== "string" || findingSummary.trim().length < 8 || findingSummary.length > 1200) {
        return { ok: false, error: "Provide one concise finding between 8 and 1200 characters." };
      }
      const { stdout: targetStatus } = await execFileAsync("git", ["status", "--porcelain", "--", targetFile], { cwd: projectRoot });
      if (targetStatus.trim()) {
        return { ok: false, error: `Tirion was not run because ${targetFile} already has local changes. Verify the existing patch before delegating again.` };
      }

      const promptDir = await mkdtemp(join(tmpdir(), "api-nightwatch-tirion-"));
      const promptPath = join(promptDir, "repair.md");
      const prompt = [
        "You are the repair worker for API Nightwatch.",
        "Fix only the single reproducible API contract finding below.",
        `Edit only ${targetFile}. Do not change the contract or Sonar quality gate to hide the finding.`,
        "Do not commit, push, merge, install packages, or edit any other file.",
        "After the smallest safe change, run npm run typecheck, npm test, and npm run contract:check, and report exact results.",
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
  }),
  tool({
    name: "list_sonar_issues",
    description: "Read open issues from the public API Nightwatch SonarQube Cloud project. Returns real Sonar findings only; this tool never changes issue state or code.",
    inputSchema: emptyInput,
    annotations: sonarEvidence("Read open SonarQube issues"),
    async execute(): Promise<JsonObject> {
      try {
        const body = await fetchSonarJson("issues/search", {
          componentKeys: sonarProjectKey,
          branch: "main",
          resolved: "false",
          ps: "100"
        });
        const issues = Array.isArray(body.issues) ? body.issues : [];
        const normalized = issues.filter(isRecord).map((issue) => ({
          key: typeof issue.key === "string" ? issue.key : "",
          rule: typeof issue.rule === "string" ? issue.rule : "",
          severity: typeof issue.severity === "string" ? issue.severity : "",
          component: typeof issue.component === "string" ? issue.component : "",
          line: typeof issue.line === "number" ? issue.line : null,
          message: typeof issue.message === "string" ? issue.message.slice(0, 1200) : "",
          status: typeof issue.status === "string" ? issue.status : ""
        }));
        return {
          ok: true,
          projectKey: sonarProjectKey,
          total: typeof body.total === "number" ? body.total : normalized.length,
          issues: normalized
        };
      } catch (error) {
        return { ok: false, projectKey: sonarProjectKey, error: String(error).slice(0, 500) };
      }
    }
  }),
  tool({
    name: "verify_sonar_quality_gate",
    description: "Read the latest main-branch SonarQube Cloud gate and analysis revision. Passed is true only when the unchanged gate is OK for local HEAD and there are no source or configuration changes; run artifacts and the untracked Kiro report copy are excluded.",
    inputSchema: emptyInput,
    annotations: sonarEvidence("Verify Sonar main quality gate"),
    async execute(): Promise<JsonObject> {
      try {
        const [gate, analyses] = await Promise.all([
          fetchSonarJson("qualitygates/project_status", { projectKey: sonarProjectKey, branch: "main" }),
          fetchSonarJson("project_analyses/search", { project: sonarProjectKey, branch: "main", ps: "1" })
        ]);
        const projectStatus = isRecord(gate.projectStatus) ? gate.projectStatus : {};
        const latest = Array.isArray(analyses.analyses) && isRecord(analyses.analyses[0]) ? analyses.analyses[0] : {};
        const { stdout: head } = await execFileAsync("git", ["rev-parse", "HEAD"], { cwd: projectRoot });
        const { stdout: porcelain } = await execFileAsync("git", ["status", "--porcelain", "--untracked-files=all"], { cwd: projectRoot });
        const status = typeof projectStatus.status === "string" ? projectStatus.status : "NOT_COMPUTED";
        const revision = typeof latest.revision === "string" ? latest.revision : "";
        const changes = porcelain.split("\n").filter(Boolean).map((line) => line.slice(3).trim());
        const relevantChanges = changes.filter((path) => !path.startsWith("runs/") && !path.startsWith(".agents/"));
        const sourceTreeClean = relevantChanges.length === 0;
        const headRevision = head.trim();
        const currentRevision = revision.length > 0 && revision === headRevision;
        const conditions = Array.isArray(projectStatus.conditions) ? projectStatus.conditions.filter(isRecord).map((condition) => ({
          metricKey: typeof condition.metricKey === "string" ? condition.metricKey : "",
          status: typeof condition.status === "string" ? condition.status : ""
        })) : [];
        return {
          ok: true,
          projectKey: sonarProjectKey,
          branch: "main",
          gateStatus: status,
          passed: status === "OK" && currentRevision && sourceTreeClean,
          analyzedRevision: revision || null,
          localHead: headRevision,
          analysisDate: typeof latest.date === "string" ? latest.date : null,
          matchesCurrentHead: currentRevision,
          sourceTreeClean,
          ignoredPaths: ["runs/**", ".agents/**"],
          conditions
        };
      } catch (error) {
        return { ok: false, projectKey: sonarProjectKey, error: String(error).slice(0, 500), passed: false };
      }
    }
  })
];
