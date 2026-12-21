import assert from "node:assert/strict";
import { test } from "node:test";
import { renderMorningReport } from "../report.js";

test("morning report distinguishes a clean six-hour telemetry record from eligibility proof", () => {
  const start = Date.parse("2026-12-18T05:00:00.000Z");
  const records: Array<Record<string, unknown>> = [
    { timestamp: new Date(start).toISOString(), kind: "cli.watch.started", durationHours: 6 },
    ...Array.from({ length: 6 }, (_, index) => ({
      timestamp: new Date(start + index * 60 * 60 * 1000).toISOString(), kind: "cli.watch.cycle_started", cycle: index + 1
    })),
    ...Array.from({ length: 6 }, (_, index) => ({
      timestamp: new Date(start + (index + 1) * 60 * 60 * 1000).toISOString(), kind: "cli.watch.cycle_finished", cycle: index + 1, exitCode: 0
    })),
    { timestamp: new Date(start + 6 * 60 * 60 * 1000).toISOString(), kind: "cli.watch.finished", elapsedMs: 6 * 60 * 60 * 1000, cycles: 6, failedCycles: 0, stopRequested: false },
    { timestamp: new Date(start + 6 * 60 * 60 * 1000).toISOString(), kind: "workflow.step.finished", nodeId: "verifier", toolCalls: [{ name: "verify_sonar_quality_gate", ok: true, summary: "gate OK; passed=true; current=true" }] }
  ];
  const report = renderMorningReport(records.map((record) => JSON.stringify(record)).join("\n"));

  assert.match(report, /Six-hour window recorded with at least six completed cycles/);
  assert.match(report, /Sonar gate:\*\* passed for a current clean revision/);
  assert.match(report, /cannot prove that nobody interacted/);
  assert.match(report, /Review the raw log/);
});

test("morning report does not confuse a successful Sonar API call with a passing gate", () => {
  const records = [
    { timestamp: "2026-12-18T05:00:00.000Z", kind: "workflow.step.finished", nodeId: "verifier", toolCalls: [
      { name: "verify_sonar_quality_gate", ok: true, summary: "gate ERROR; passed=false; current=true" }
    ] }
  ];
  const report = renderMorningReport(records.map((record) => JSON.stringify(record)).join("\n"));

  assert.match(report, /Sonar gate:\*\* not confirmed as passing/);
});

test("morning report keeps incomplete or failed runs visibly incomplete", () => {
  const source = [
    JSON.stringify({ timestamp: "2026-12-18T05:00:00.000Z", kind: "cli.watch.started" }),
    JSON.stringify({ timestamp: "2026-12-18T05:01:00.000Z", kind: "cli.watch.cycle_finished", cycle: 1, exitCode: 1 }),
    JSON.stringify({ timestamp: "2026-12-18T05:02:00.000Z", kind: "cli.watch.finished", elapsedMs: 120_000, cycles: 1, failedCycles: 1, stopRequested: true })
  ].join("\n");
  const report = renderMorningReport(source);

  assert.match(report, /does not establish a clean six-hour run/);
  assert.match(report, /1 failed/);
  assert.match(report, /Inspect the corresponding timestamps/);
});

test("morning report redacts credential-like strings and rejects malformed JSONL", () => {
  const report = renderMorningReport(JSON.stringify({
    timestamp: "2026-12-18T05:00:00.000Z", kind: "workflow.step.failed", nodeId: "solver",
    error: "provider failed with api_key=supersecretvalue"
  }));

  assert.doesNotMatch(report, /supersecretvalue/);
  assert.match(report, /api_key=\[redacted\]/);
  assert.throws(() => renderMorningReport("not json"), /Invalid JSONL at line 1/);
});

test("morning report redacts credential-like strings from the Sonar gate summary", () => {
  const report = renderMorningReport(JSON.stringify({
    timestamp: "2026-12-18T05:00:00.000Z", kind: "workflow.step.finished", nodeId: "verifier",
    toolCalls: [{ name: "verify_sonar_quality_gate", ok: true, summary: "gate OK; api_key=supersecret; passed=true; current=true" }]
  }));

  assert.doesNotMatch(report, /supersecret/);
  assert.match(report, /Sonar gate:\*\* passed for a current clean revision — gate OK; api_key=\[redacted\]/);
});
