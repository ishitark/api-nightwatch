import { execFile } from "node:child_process";
import { realpath, stat } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

export type ContractAuditReport = {
  operationsChecked: number;
  responsesChecked: number;
  findings: Array<{
    method: string;
    operationPath: string;
    requestPath: string;
    fieldPath: string;
    kind: string;
    message: string;
    status?: number;
    instance?: string;
  }>;
};

export type TargetContext = { root: string; external: boolean };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredString(value: unknown, name: string): string {
  if (typeof value !== "string" || value.length === 0) {
    throw new Error(`Contract audit report has an invalid ${name}.`);
  }
  return value.slice(0, 1200);
}

export function parseContractAuditReport(stdout: string): ContractAuditReport {
  let value: unknown;
  try {
    value = JSON.parse(stdout);
  } catch {
    throw new Error("Target contract audit did not return valid JSON.");
  }
  if (!isRecord(value) || !Number.isInteger(value.operationsChecked) || !Number.isInteger(value.responsesChecked) || !Array.isArray(value.findings)) {
    throw new Error("Target contract audit returned an invalid report shape.");
  }
  const findings = value.findings.map((finding, index) => {
    if (!isRecord(finding)) throw new Error(`Contract audit finding ${index} is invalid.`);
    const normalized: ContractAuditReport["findings"][number] = {
      method: requiredString(finding.method, `findings[${index}].method`),
      operationPath: requiredString(finding.operationPath, `findings[${index}].operationPath`),
      requestPath: requiredString(finding.requestPath, `findings[${index}].requestPath`),
      fieldPath: requiredString(finding.fieldPath, `findings[${index}].fieldPath`),
      kind: requiredString(finding.kind, `findings[${index}].kind`),
      message: requiredString(finding.message, `findings[${index}].message`)
    };
    if (typeof finding.status === "number" && Number.isFinite(finding.status)) normalized.status = finding.status;
    if (typeof finding.instance === "string") normalized.instance = finding.instance.slice(0, 240);
    return normalized;
  });
  return {
    operationsChecked: value.operationsChecked as number,
    responsesChecked: value.responsesChecked as number,
    findings
  };
}

export async function resolveTargetContext(projectRoot: string, configuredTarget?: string): Promise<TargetContext> {
  const project = await realpath(projectRoot);
  const requested = configuredTarget?.trim();
  const candidate = requested
    ? await realpath(isAbsolute(requested) ? requested : resolve(project, requested))
    : project;
  const info = await stat(candidate);
  if (!info.isDirectory()) throw new Error("NIGHTWATCH_TARGET_DIR must point to a directory.");

  let gitRoot: string;
  try {
    const result = await execFileAsync("git", ["rev-parse", "--show-toplevel"], {
      cwd: candidate,
      timeout: 10_000,
      maxBuffer: 64 * 1024
    });
    gitRoot = await realpath(result.stdout.trim());
  } catch {
    throw new Error("NIGHTWATCH_TARGET_DIR must point to an existing Git repository.");
  }
  if (gitRoot !== candidate) throw new Error("NIGHTWATCH_TARGET_DIR must point to a Git repository root.");
  return { root: candidate, external: candidate !== project };
}

export function isAnalysisCurrent(analysisRevision: string, localRevision: string, sourceTreeClean: boolean): boolean {
  return analysisRevision.length > 0 && analysisRevision === localRevision && sourceTreeClean;
}

export function isPullRequestGateCurrent(gateStatus: string, analysisRevision: string, localRevision: string, sourceTreeClean: boolean): boolean {
  return gateStatus === "OK" && isAnalysisCurrent(analysisRevision, localRevision, sourceTreeClean);
}

export function sonarIssueSearchScope(pullRequestNumber?: string): { pullRequest: string } | { branch: "main" } {
  const number = pullRequestNumber?.trim();
  return number ? { pullRequest: number } : { branch: "main" };
}

export function allowedRepairFiles(targetFile: string, externalTarget = false): string[] | undefined {
  if (externalTarget && targetFile === "src/auditor.ts") {
    return [targetFile, "src/auditor.test.ts"];
  }
  if (targetFile === "src/api.ts") {
    return [targetFile, "src/api.test.ts", "src/auditor.test.ts", "tests/api.test.ts", "tests/contract-audit.test.ts"];
  }
  if (targetFile === "src/contract-audit.ts") {
    return [targetFile, "src/contract-audit.test.ts", "src/auditor.test.ts", "tests/contract-audit.test.ts", "tests/api.test.ts"];
  }
  return undefined;
}

export function repairChangesOutsideAllowlist(changedPaths: string[], allowedFiles: string[]): string[] {
  return [...new Set(changedPaths)].filter((path) => !allowedFiles.includes(path));
}
