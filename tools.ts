import { execFile } from "node:child_process";
import { access, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, delimiter, join, resolve } from "node:path";
import { promisify } from "node:util";
import { jsonObjectSchema, tool, type JsonObject } from "@future-agi/omega-core";
import { runContractAudit } from "./src/contract-audit.js";
import { allowedRepairFiles, isAnalysisCurrent, isPullRequestGateCurrent, parseContractAuditReport, repairChangesOutsideAllowlist, resolveTargetContext, sonarIssueSearchScope } from "./target.js";

const execFileAsync = promisify(execFile);
const projectRoot = resolve(import.meta.dirname);
const sonarProjectKey = process.env.SONAR_PROJECT_KEY ?? "ishitark_api-nightwatch";
const submissionPullRequestNumber = process.env.NIGHTWATCH_SUBMISSION_PULL_REQUEST?.trim();
const targetSonarProjectKey = process.env.NIGHTWATCH_TARGET_SONAR_PROJECT_KEY?.trim();
const targetPullRequestNumber = process.env.NIGHTWATCH_TARGET_PULL_REQUEST?.trim();
const configuredTargetDirectory = process.env.NIGHTWATCH_TARGET_DIR?.trim();
const sonarApiBase = "https://sonarcloud.io/api";

if (!/^[A-Za-z0-9_.:-]{1,200}$/.test(sonarProjectKey)) {
  throw new Error("SONAR_PROJECT_KEY contains unsupported characters.");
}
if (submissionPullRequestNumber && !/^\d{1,10}$/.test(submissionPullRequestNumber)) {
  throw new Error("NIGHTWATCH_SUBMISSION_PULL_REQUEST must be a decimal pull request number.");
}
if (targetSonarProjectKey && !/^[A-Za-z0-9_.:-]{1,200}$/.test(targetSonarProjectKey)) {
  throw new Error("NIGHTWATCH_TARGET_SONAR_PROJECT_KEY contains unsupported characters.");
}
if (targetPullRequestNumber && !/^\d{1,10}$/.test(targetPullRequestNumber)) {
  throw new Error("NIGHTWATCH_TARGET_PULL_REQUEST must be a decimal pull request number.");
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
  description: "A concise repair task with findings in one source file and the evidence needed to verify it."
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

async function getTargetContext() {
  return await resolveTargetContext(projectRoot, configuredTargetDirectory);
}

async function getChangedTargetFiles(repositoryRoot: string): Promise<string[]> {
  const [{ stdout: tracked }, { stdout: untracked }] = await Promise.all([
    execFileAsync("git", ["diff", "--name-only", "HEAD", "--"], { cwd: repositoryRoot, timeout: 10_000, maxBuffer: 1024 * 1024 }),
    execFileAsync("git", ["ls-files", "--others", "--exclude-standard", "-z"], { cwd: repositoryRoot, timeout: 10_000, maxBuffer: 1024 * 1024 })
  ]);
  return [...new Set([
    ...tracked.split(/\r?\n/),
    ...untracked.split("\0")
  ].map((path) => path.trim()).filter(Boolean))];
}

async function runConfiguredContractAudit() {
  const target = await getTargetContext();
  if (!target.external) return await runContractAudit();
  const { stdout } = await execFileAsync("npm", ["run", "--silent", "contract:audit"], {
    cwd: target.root,
    timeout: 90_000,
    maxBuffer: 1024 * 1024
  });
  return {
    ...parseContractAuditReport(stdout),
    checkedAt: new Date().toISOString(),
    targetName: basename(target.root),
    targetMode: "external"
  };
}

async function readGateEvidence(projectKey: string, repositoryRoot: string) {
  const [gate, analyses, headResult, statusResult] = await Promise.all([
    fetchSonarJson("qualitygates/project_status", { projectKey, branch: "main" }),
    fetchSonarJson("project_analyses/search", { project: projectKey, branch: "main", ps: "1" }),
    execFileAsync("git", ["rev-parse", "HEAD"], { cwd: repositoryRoot, timeout: 10_000, maxBuffer: 64 * 1024 }),
    execFileAsync("git", ["status", "--porcelain", "--untracked-files=all"], { cwd: repositoryRoot, timeout: 10_000, maxBuffer: 1024 * 1024 })
  ]);
  const projectStatus = isRecord(gate.projectStatus) ? gate.projectStatus : {};
  const latest = Array.isArray(analyses.analyses) && isRecord(analyses.analyses[0]) ? analyses.analyses[0] : {};
  const status = typeof projectStatus.status === "string" ? projectStatus.status : "NOT_COMPUTED";
  const revision = typeof latest.revision === "string" ? latest.revision : "";
  const changes = statusResult.stdout.split("\n").filter(Boolean).map((line) => line.slice(3).trim());
  const relevantChanges = changes.filter((path) => !path.startsWith("runs/") && !path.startsWith(".agents/"));
  const sourceTreeClean = relevantChanges.length === 0;
  const headRevision = headResult.stdout.trim();
  const currentRevision = isAnalysisCurrent(revision, headRevision, sourceTreeClean);
  const conditions = Array.isArray(projectStatus.conditions) ? projectStatus.conditions.filter(isRecord).map((condition) => ({
    metricKey: typeof condition.metricKey === "string" ? condition.metricKey : "",
    status: typeof condition.status === "string" ? condition.status : ""
  })) : [];
  return {
    projectKey,
    branch: "main",
    gateStatus: status,
    passed: status === "OK" && currentRevision,
    analyzedRevision: revision || null,
    localHead: headRevision,
    analysisDate: typeof latest.date === "string" ? latest.date : null,
    matchesCurrentHead: revision.length > 0 && revision === headRevision,
    sourceTreeClean,
    ignoredPaths: ["runs/**", ".agents/**"],
    conditions
  };
}

async function readPullRequestGateEvidence(projectKey: string, repositoryRoot: string, pullRequestNumber: string) {
  const [pullRequests, headResult, statusResult] = await Promise.all([
    fetchSonarJson("project_pull_requests/list", { project: projectKey }),
    execFileAsync("git", ["rev-parse", "HEAD"], { cwd: repositoryRoot, timeout: 10_000, maxBuffer: 64 * 1024 }),
    execFileAsync("git", ["status", "--porcelain", "--untracked-files=all"], { cwd: repositoryRoot, timeout: 10_000, maxBuffer: 1024 * 1024 })
  ]);
  const requests = Array.isArray(pullRequests.pullRequests) ? pullRequests.pullRequests.filter(isRecord) : [];
  const request = requests.find((item) => String(item.key ?? "") === pullRequestNumber);
  const status = request && isRecord(request.status) ? request.status : {};
  const commit = request && isRecord(request.commit) ? request.commit : {};
  const gateStatus = typeof status.qualityGateStatus === "string" ? status.qualityGateStatus : "NOT_COMPUTED";
  const revision = typeof commit.sha === "string" ? commit.sha : "";
  const changes = statusResult.stdout.split("\n").filter(Boolean).map((line) => line.slice(3).trim());
  const relevantChanges = changes.filter((path) => !path.startsWith("runs/") && !path.startsWith(".agents/"));
  const sourceTreeClean = relevantChanges.length === 0;
  const localHead = headResult.stdout.trim();
  return {
    projectKey,
    pullRequest: pullRequestNumber,
    branch: request && typeof request.branch === "string" ? request.branch : null,
    gateStatus,
    passed: isPullRequestGateCurrent(gateStatus, revision, localHead, sourceTreeClean),
    analyzedRevision: revision || null,
    localHead,
    analysisDate: request && typeof request.analysisDate === "string" ? request.analysisDate : null,
    matchesCurrentHead: revision.length > 0 && revision === localHead,
    sourceTreeClean,
    ignoredPaths: ["runs/**", ".agents/**"],
    conditions: [],
    error: request ? null : `SonarQube Cloud has no analysis for pull request ${pullRequestNumber}.`
  };
}

export const apiNightwatchTools = [
  tool({
    name: "audit_api_contract",
    description: "Compare the configured API target's OpenAPI contract with its implemented routes and actual HTTP responses. Returns reproducible findings; it does not edit files.",
    inputSchema: emptyInput,
    annotations: localEvidence("Audit API contract"),
    async execute() {
      return await runConfiguredContractAudit();
    }
  }),
  tool({
    name: "ask_tirion_to_repair",
    description: "Ask Tirion to propose a minimal fix for one evidenced API or Sonar finding. Only src/api.ts or src/contract-audit.ts and their known test files may change; the tool does not commit, push, or merge.",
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
      const target = await getTargetContext();
      const allowedFiles = allowedRepairFiles(String(targetFile), target.external);
      if (!allowedFiles) {
        return { ok: false, error: "Only src/api.ts or src/contract-audit.ts in the Nightwatch project, or src/auditor.ts in an external target, is allowed for this repair workflow." };
      }
      if (typeof findingSummary !== "string" || findingSummary.trim().length < 8 || findingSummary.length > 1200) {
        return { ok: false, error: "Provide concise repair evidence between 8 and 1200 characters." };
      }
      const preexistingChanges = await getChangedTargetFiles(target.root);
      if (preexistingChanges.length > 0) {
        return {
          ok: false,
          error: "Tirion was not run because the target repository is not clean. Review or commit its existing changes first.",
          changedFiles: preexistingChanges.slice(0, 20)
        };
      }
      const existingAllowedFiles = (await Promise.all(allowedFiles.map(async (file) => {
        try {
          await access(join(target.root, file));
          return file;
        } catch {
          return undefined;
        }
      }))).filter((file): file is string => file !== undefined);
      if (!existingAllowedFiles.includes(String(targetFile))) {
        return { ok: false, error: `The configured target does not contain ${String(targetFile)}.` };
      }
      const promptDir = await mkdtemp(join(tmpdir(), "api-nightwatch-tirion-"));
      const promptPath = join(promptDir, "repair.md");
      const prompt = [
        "You are the repair worker for API Nightwatch.",
        "Fix only the scoped repair task below. It may include multiple directly related findings in the one target source file, but must not expand to another implementation area.",
        `Edit only these existing files in the configured target repository ${basename(target.root)}: ${existingAllowedFiles.join(", ")}. Change supporting tests only when needed to assert the corrected behavior. Do not create files or change the OpenAPI contract or Sonar quality gate to hide the finding.`,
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
              "--cd", target.root,
              "--build-provider-profile", provider.profile,
              "--build-base-model", provider.model,
              "--format", "result-json",
              "--prompt-permission-mode", "fail-on-ask",
              "--timeout", "1800"
            ], {
              cwd: target.root,
              timeout: 30 * 60 * 1000,
              maxBuffer: 2 * 1024 * 1024,
              env: {
                ...process.env,
                PATH: [join(target.root, "node_modules", ".bin"), process.env.PATH ?? ""].filter(Boolean).join(delimiter),
                TIRION_SESSION_COST_CAP_USD: "0.10"
              }
            });
            const changedFiles = await getChangedTargetFiles(target.root);
            const unexpectedFiles = repairChangesOutsideAllowlist(changedFiles, existingAllowedFiles);
            if (unexpectedFiles.length > 0) {
              return {
                ok: false,
                provider: provider.profile,
                targetName: basename(target.root),
                error: "Tirion changed files outside the approved allowlist. No automatic rollback was performed; review the target worktree before continuing.",
                changedFiles: changedFiles.slice(0, 20),
                unexpectedFiles: unexpectedFiles.slice(0, 20)
              };
            }
            const checks: Record<string, boolean> = {};
            const commands: Array<[string, string[]]> = [
              ["typecheck", ["run", "--silent", "typecheck"]],
              ["tests", ["test", "--silent"]],
              ["contract", ["run", "--silent", "contract:check"]]
            ];
            for (const [name, args] of commands) {
              try {
                await execFileAsync("npm", args, { cwd: target.root, timeout: 180_000, maxBuffer: 2 * 1024 * 1024 });
                checks[name] = true;
              } catch {
                checks[name] = false;
              }
            }
            return {
              ok: Object.values(checks).every(Boolean),
              provider: provider.profile,
              targetName: basename(target.root),
              changedFiles: changedFiles.slice(0, 20),
              result: stdout.trim().slice(0, 4000),
              diagnostics: stderr.trim().slice(-1200),
              checks
            };
          } catch (error) {
            const changedFiles = await getChangedTargetFiles(target.root);
            if (changedFiles.length > 0) {
              return {
                ok: false,
                targetName: basename(target.root),
                error: "Tirion returned an error after changing the target. Provider fallback stopped so a second model cannot overwrite the partial repair.",
                changedFiles: changedFiles.slice(0, 20)
              };
            }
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
      const result = await runConfiguredContractAudit();
      return { passed: result.findings.length === 0, ...result };
    }
  }),
  tool({
    name: "list_sonar_issues",
    description: "Read open issues from the configured SonarQube Cloud target project. Returns real Sonar findings only; this tool never changes issue state or code.",
    inputSchema: emptyInput,
    annotations: sonarEvidence("Read open SonarQube issues"),
    async execute(): Promise<JsonObject> {
      try {
        const target = await getTargetContext();
        const issueProjectKey = target.external ? targetSonarProjectKey : sonarProjectKey;
        if (!issueProjectKey) {
          return { ok: false, error: "Set NIGHTWATCH_TARGET_SONAR_PROJECT_KEY when NIGHTWATCH_TARGET_DIR points to an external repository." };
        }
        const issuePullRequestNumber = target.external ? targetPullRequestNumber : submissionPullRequestNumber;
        const body = await fetchSonarJson("issues/search", {
          componentKeys: issueProjectKey,
          ...sonarIssueSearchScope(issuePullRequestNumber),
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
          projectKey: issueProjectKey,
          total: typeof body.total === "number" ? body.total : normalized.length,
          issues: normalized
        };
      } catch (error) {
        return { ok: false, error: String(error).slice(0, 500) };
      }
    }
  }),
  tool({
    name: "verify_sonar_quality_gate",
    description: "Verify the unchanged submission gate against this repository and, in external-target mode, verify the target gate against the target repository's exact revision and clean tree.",
    inputSchema: emptyInput,
    annotations: sonarEvidence("Verify Sonar main quality gate"),
    async execute(): Promise<JsonObject> {
      try {
        const target = await getTargetContext();
        const [submission, externalTarget] = await Promise.all([
          submissionPullRequestNumber
            ? readPullRequestGateEvidence(sonarProjectKey, projectRoot, submissionPullRequestNumber)
            : readGateEvidence(sonarProjectKey, projectRoot),
          target.external && targetSonarProjectKey
            ? targetPullRequestNumber
              ? readPullRequestGateEvidence(targetSonarProjectKey, target.root, targetPullRequestNumber)
              : readGateEvidence(targetSonarProjectKey, target.root)
            : Promise.resolve(undefined)
        ]);
        const targetGateRequired = target.external;
        const targetGatePassed = !targetGateRequired || externalTarget?.passed === true;
        return {
          ok: true,
          projectKey: sonarProjectKey,
          branch: "main",
          gateStatus: submission.gateStatus,
          passed: submission.passed && targetGatePassed,
          analyzedRevision: submission.analyzedRevision,
          localHead: submission.localHead,
          analysisDate: submission.analysisDate,
          matchesCurrentHead: submission.matchesCurrentHead,
          sourceTreeClean: submission.sourceTreeClean,
          conditions: submission.conditions,
          targetGateRequired,
          targetGate: externalTarget ?? null,
          targetGatePassed
        };
      } catch (error) {
        return { ok: false, projectKey: sonarProjectKey, error: String(error).slice(0, 500), passed: false };
      }
    }
  })
];
