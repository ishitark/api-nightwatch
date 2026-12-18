import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";

type LogEvent = {
  timestamp?: string;
  kind?: string;
  cycle?: number;
  cycles?: number;
  failedCycles?: number;
  elapsedMs?: number;
  stopRequested?: boolean;
  exitCode?: number | null;
  nodeId?: string | null;
  stepStatus?: string | null;
  summary?: string | null;
  error?: string | null;
  toolCalls?: Array<{ name?: string; ok?: boolean; summary?: string }>;
};

const secretPatterns = [
  /\b(?:sk|rk|ghp|github_pat|xox[baprs])-?[A-Za-z0-9_-]{12,}\b/gi,
  /\bBearer\s+[A-Za-z0-9._~+/=-]+/gi,
  /((?:api[_-]?key|token|secret|password)\s*[:=]\s*)[^\s,;]+/gi
];

function safeText(value: unknown): string {
  let text = String(value ?? "").replace(/[\r\n]+/g, " ").trim();
  for (const pattern of secretPatterns) text = text.replace(pattern, (_match, prefix?: string) => `${prefix ?? ""}[redacted]`);
  return text;
}

function parseLog(source: string): LogEvent[] {
  return source.split(/\r?\n/).flatMap((line, index) => {
    if (!line.trim()) return [];
    try {
      const event: unknown = JSON.parse(line);
      if (!event || typeof event !== "object" || Array.isArray(event)) throw new Error("event is not an object");
      return [event as LogEvent];
    } catch (error) {
      throw new Error(`Invalid JSONL at line ${index + 1}: ${String(error)}`);
    }
  });
}

function formatTime(value: string | undefined): string {
  if (!value || !Number.isFinite(Date.parse(value))) return "time unavailable";
  return new Date(value).toISOString().replace("T", " ").replace(/\.\d{3}Z$/, " UTC");
}

function formatDuration(milliseconds: number | undefined): string {
  if (milliseconds === undefined || !Number.isFinite(milliseconds) || milliseconds < 0) return "unknown duration";
  const hours = Math.floor(milliseconds / 3_600_000);
  const minutes = Math.floor((milliseconds % 3_600_000) / 60_000);
  return `${hours}h ${minutes}m`;
}

export function renderMorningReport(source: string): string {
  const events = parseLog(source);
  const started = events.find((event) => event.kind === "cli.watch.started");
  const finished = [...events].reverse().find((event) => event.kind === "cli.watch.finished");
  const cycles = events.filter((event) => event.kind === "cli.watch.cycle_finished");
  const failures = cycles.filter((event) => event.exitCode !== 0);
  const durationMs = finished?.elapsedMs;
  const sixHourTelemetry = Boolean(
    started && finished && durationMs !== undefined && durationMs >= 6 * 60 * 60 * 1000 &&
    finished.stopRequested === false && finished.failedCycles === 0 && cycles.length >= 6
  );
  const workflowSteps = events.filter((event) => event.kind === "workflow.step.finished" || event.kind === "workflow.step.failed");
  const toolResults = workflowSteps.flatMap((event) => (event.toolCalls ?? []).map((call) => ({
    timestamp: event.timestamp,
    step: event.nodeId ?? "workflow step",
    name: call.name ?? "tool",
    ok: call.ok === true,
    summary: safeText(call.summary || "no summary recorded")
  })));
  const gateResults = toolResults.filter((item) => item.name === "verify_sonar_quality_gate");
  const latestGate = gateResults.at(-1);
  const gateSummary = safeText(latestGate?.summary ?? "");
  const gatePassed = latestGate?.ok === true &&
    /(?:^|; )passed=true(?:;|$)/.test(gateSummary) &&
    /(?:^|; )current=true(?:;|$)/.test(gateSummary) &&
    !/targetPassed=false(?:;|$)/.test(gateSummary);
  const tirionResults = toolResults.filter((item) => item.name === "ask_tirion_to_repair");
  const attention = failures.length
    ? `${failures.length} cycle(s) failed. Inspect the corresponding timestamps and workflow events before approving any change.`
    : tirionResults.length
      ? "Review Tirion's recorded repair outcome and the exact-revision checks before approving a patch. Nothing is merged automatically."
      : "No Tirion repair is recorded in this log. Review any open pull request and current Sonar gate before merging.";

  const timeline = events
    .filter((event) => ["cli.watch.started", "cli.watch.cycle_started", "cli.watch.cycle_finished", "cli.watch.finished", "workflow.step.failed"].includes(event.kind ?? ""))
    .map((event) => {
      const label = event.kind === "cli.watch.started" ? "Watch started"
        : event.kind === "cli.watch.cycle_started" ? `Cycle ${event.cycle ?? "?"} started`
          : event.kind === "cli.watch.cycle_finished" ? `Cycle ${event.cycle ?? "?"} finished (exit ${event.exitCode ?? "unknown"})`
            : event.kind === "cli.watch.finished" ? `Watch finished (${formatDuration(event.elapsedMs)})`
              : `${safeText(event.nodeId ?? "Workflow step")} failed`;
      return `- ${formatTime(event.timestamp)} — ${label}${event.error ? `: ${safeText(event.error)}` : ""}`;
    });

  const work = toolResults.length
    ? toolResults.map((item) => `- ${formatTime(item.timestamp)} — **${safeText(item.name)}** (${item.ok ? "ok" : "needs review"}): ${item.summary}`)
    : ["- No tool summaries were recorded in this log."];

  return [
    "# API Nightwatch — morning report",
    "",
    `**Shift:** ${formatTime(started?.timestamp)}${finished ? ` to ${formatTime(finished.timestamp)}` : " (no finished event recorded)"}`,
    `**Run telemetry:** ${sixHourTelemetry ? "Six-hour window recorded with at least six completed cycles and zero recorded cycle failures." : "The log does not establish a clean six-hour run."}`,
    `**Cycles:** ${cycles.length} completed${failures.length ? `; ${failures.length} failed` : "; none failed"}${finished ? ` (watch recorded ${finished.cycles ?? "?"} total)` : ""}`,
    `**Sonar gate:** ${latestGate ? `${gatePassed ? "passed for a current clean revision" : "not confirmed as passing"} — ${gateSummary || "no summary recorded"}` : "No gate result recorded."}`,
    "",
    "## What happened",
    ...(timeline.length ? timeline : ["- No watch lifecycle events were recorded."]),
    "",
    "## Work and checks recorded",
    ...work,
    "",
    "## Needs a human",
    `- ${attention}`,
    "",
    "## Evidence limits",
    "- This report summarizes the supplied JSONL telemetry. It cannot prove that nobody interacted with the machine, that the repository stayed unchanged outside logged checks, or that competition eligibility was accepted.",
    "- Review the raw log, repository revision, CI and Sonar analysis, and submission page before claiming qualification.",
    "",
    "Generated locally from the run log; no credentials or raw model conversation are included.",
    ""
  ].join("\n");
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const inputIndex = args.indexOf("--input");
  const outputIndex = args.indexOf("--output");
  if (inputIndex < 0 || !args[inputIndex + 1]) throw new Error("Usage: npm run report -- --input <run.jsonl> [--output <report.md>]");
  if (outputIndex >= 0 && !args[outputIndex + 1]) throw new Error("--output requires a path.");
  const input = resolve(args[inputIndex + 1]!);
  const output = outputIndex >= 0 ? resolve(args[outputIndex + 1]!) : undefined;
  const report = renderMorningReport(await readFile(input, "utf8"));
  if (output) await writeFile(output, report, { flag: "wx", mode: 0o600 });
  else process.stdout.write(report);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  });
}
