import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";
import { allowedRepairFiles, isAnalysisCurrent, isPullRequestGateCurrent, parseContractAuditReport, repairChangesOutsideAllowlist, resolveTargetContext, sonarIssueSearchScope } from "../target.js";

const execFileAsync = promisify(execFile);

test("target mode parses a valid contract audit and preserves finding evidence", () => {
  const report = parseContractAuditReport(JSON.stringify({
    operationsChecked: 4,
    responsesChecked: 6,
    findings: [{
      method: "GET",
      operationPath: "/v1/calls",
      requestPath: "/v1/calls",
      fieldPath: "$.calls[2].nextAction",
      kind: "missing_required_property",
      message: "Required property is missing."
    }]
  }));

  assert.equal(report.operationsChecked, 4);
  assert.equal(report.responsesChecked, 6);
  assert.equal(report.findings[0]?.fieldPath, "$.calls[2].nextAction");
});

test("target mode rejects non-JSON and malformed report output", () => {
  assert.throws(() => parseContractAuditReport("npm error: failed"), /valid JSON/);
  assert.throws(() => parseContractAuditReport(JSON.stringify({ operationsChecked: 4, findings: [] })), /invalid report shape/);
  assert.throws(() => parseContractAuditReport(JSON.stringify({
    operationsChecked: 1,
    responsesChecked: 1,
    findings: [{ method: "GET" }]
  })), /invalid findings/);
});

test("target directory must be a Git repository root", async () => {
  const temporary = await mkdtemp(join(tmpdir(), "nightwatch-target-test-"));
  try {
    await assert.rejects(resolveTargetContext(temporary, join(temporary, "missing")), /ENOENT/);
    await assert.rejects(resolveTargetContext(temporary, temporary), /existing Git repository/);
    await execFileAsync("git", ["init", "--quiet"], { cwd: temporary });
    const context = await resolveTargetContext(temporary, temporary);
    assert.equal(context.external, false);
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
});

test("Sonar analysis must match the exact current target revision and clean tree", () => {
  assert.equal(isAnalysisCurrent("abc123", "abc123", true), true);
  assert.equal(isAnalysisCurrent("abc123", "def456", true), false);
  assert.equal(isAnalysisCurrent("abc123", "abc123", false), false);
  assert.equal(isAnalysisCurrent("", "abc123", true), false);
});

test("Sonar pull request gate passes only for the clean, exact PR revision", () => {
  assert.equal(isPullRequestGateCurrent("OK", "abc123", "abc123", true), true);
  assert.equal(isPullRequestGateCurrent("ERROR", "abc123", "abc123", true), false);
  assert.equal(isPullRequestGateCurrent("OK", "abc123", "def456", true), false);
  assert.equal(isPullRequestGateCurrent("OK", "abc123", "abc123", false), false);
});

test("Sonar issue queries use the configured PR scope instead of stale main findings", () => {
  assert.deepEqual(sonarIssueSearchScope("1"), { pullRequest: "1" });
  assert.deepEqual(sonarIssueSearchScope(undefined), { branch: "main" });
});

test("bounded repairs allow only the implementation and its known test files", () => {
  assert.deepEqual(allowedRepairFiles("src/api.ts"), ["src/api.ts", "src/api.test.ts", "src/auditor.test.ts", "tests/api.test.ts", "tests/contract-audit.test.ts"]);
  assert.deepEqual(allowedRepairFiles("src/contract-audit.ts"), ["src/contract-audit.ts", "src/contract-audit.test.ts", "src/auditor.test.ts", "tests/contract-audit.test.ts", "tests/api.test.ts"]);
  assert.equal(allowedRepairFiles("src/auditor.ts"), undefined);
  assert.deepEqual(allowedRepairFiles("src/auditor.ts", true), ["src/auditor.ts", "src/auditor.test.ts"]);
  assert.equal(allowedRepairFiles("package.json"), undefined);
});

test("Tirion repair results flag every file outside the approved allowlist", () => {
  assert.deepEqual(
    repairChangesOutsideAllowlist(["src/api.ts", "src/api.test.ts"], ["src/api.ts", "src/api.test.ts"]),
    []
  );
  assert.deepEqual(
    repairChangesOutsideAllowlist(["src/api.ts", "openapi.yaml", "README.md"], ["src/api.ts", "src/api.test.ts"]),
    ["openapi.yaml", "README.md"]
  );
});
