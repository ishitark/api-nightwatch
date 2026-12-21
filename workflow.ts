import { appendFile, mkdir } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import {
  agent,
  agentStep,
  claimWaitingWorkflowRun,
  continueWorkflowRunRecord,
  createOmega,
  createProviderFromModel,
  createWorkflowCheckpointer,
  defineWorkflow,
  FileWorkflowRunStore,
  inputStep,
  outputStep,
  ProviderRegistry,
  saveClaimedWorkflowRun,
  SkillRegistry,
  withModelFallbacks,
  workflowRunCheckpoint,
  type AgentWorkflowStreamEvent,
  type JsonObject
} from "@future-agi/omega-core";
import agentJson from "./omega.agent.json" with { type: "json" };
import { apiNightwatchSkills } from "./skills.js";
import { apiNightwatchTools } from "./tools.js";

const projectRoot = resolve(import.meta.dirname);
const storePath = resolve(projectRoot, "runs/private/workflow-runs.json");
const logPath = resolve(projectRoot, process.env.NIGHTWATCH_RUN_LOG ?? "runs/night-shift.log");
const model = agentJson.model;

if (!model || model === "echo") {
  throw new Error("Set a hosted model in omega.agent.json before running the Omega workflow.");
}

const spendPerAgentRunUsd = Number(process.env.NIGHTWATCH_WORKFLOW_RUN_BUDGET_USD ?? "0.02");
if (!Number.isFinite(spendPerAgentRunUsd) || spendPerAgentRunUsd <= 0 || spendPerAgentRunUsd > 0.05) {
  throw new Error("NIGHTWATCH_WORKFLOW_RUN_BUDGET_USD must be greater than $0 and no more than $0.05.");
}

function requireTool(name: string) {
  const found = apiNightwatchTools.find((candidate) => candidate.name === name);
  if (!found) throw new Error(`Workflow tool is not registered: ${name}`);
  return found;
}

const auditTool = requireTool("audit_api_contract");
const tirionTool = requireTool("ask_tirion_to_repair");
const verifyContractTool = requireTool("verify_api_contract");
const sonarIssuesTool = requireTool("list_sonar_issues");
const sonarGateTool = requireTool("verify_sonar_quality_gate");

const planner = agent({
  id: "nightwatch-planner",
  name: "Nightwatch Planner",
  model,
  description: "Reads live API contract and Sonar evidence, then selects at most one safe task.",
  instructions: [
    "You are the read-only Planner in API Nightwatch.",
    "Call audit_api_contract, list_sonar_issues, and verify_sonar_quality_gate. Use the exact returned evidence only; contract and issues refer to the configured target repository, while the gate tool also verifies the submission repository.",
    "The run input says whether this run is read-only or repair-enabled. In read-only mode, never request a code change.",
    "In repair-enabled mode, select at most one scoped repair task in src/api.ts or src/contract-audit.ts, or one concrete API contract or Sonar task in the configured target. For external targets only, src/auditor.ts is also an allowed repair target. One task may address directly related findings in the same implementation file. Never plan a change to a Sonar setting, gate, dependency, OpenAPI contract, or unrelated file.",
    "Report the target file, exact issue/rule or API operation, and a concise evidence-based repair instruction for the next workflow role.",
    "If Sonar or the contract reader fails, mark the plan blocked instead of guessing."
  ].join(" "),
  tools: [auditTool, sonarIssuesTool, sonarGateTool],
  skills: ["contract-drift-triage", "sonar-gate-triage"]
});

const solver = agent({
  id: "nightwatch-tirion-solver",
  name: "Nightwatch Tirion Solver",
  model,
  description: "Delegates one approved, bounded repair to Tirion and never publishes it.",
  instructions: [
    "You are the Solver in API Nightwatch. Tirion is the only code editor.",
    "Read the Planner's evidence. If the run is read-only, the plan is blocked, or there is no supported finding, do not call any repair tool and say no code was changed.",
    "For exactly one supported scoped repair task, call ask_tirion_to_repair with targetFile exactly src/api.ts or src/contract-audit.ts in the Nightwatch project, or src/auditor.ts only for an external target; include the rule/path/field evidence for that implementation file in findingSummary. Tirion edits the configured target repository only.",
    "Never edit code yourself, never ask Tirion to alter Sonar settings or the OpenAPI contract to conceal an issue, and never commit, push, merge, or auto-create a pull request.",
    "State Tirion's process result separately from any Sonar or contract verification result."
  ].join(" "),
  tools: [tirionTool],
  skills: ["bounded-tirion-repair"]
});

const verifier = agent({
  id: "nightwatch-verifier",
  name: "Nightwatch Verifier",
  model,
  description: "Rechecks the API contract, live Sonar issues, and exact main-branch gate evidence.",
  instructions: [
    "You are the read-only Verifier in API Nightwatch.",
    "Always call verify_api_contract, list_sonar_issues, and verify_sonar_quality_gate after the Solver stage, even when Tirion failed or no repair was attempted.",
    "Report exact tool results. The submission gate must match this repository's HEAD. In external-target mode, the target gate must also match the target repository's HEAD, with its tree clean. Run logs and the untracked assessment copy are excluded from those checks.",
    "If any tool returns ok:false, a timeout, or missing fields, call its result inconclusive and state the exact error. Do not infer revision mismatch unless the tool returned a different revision.",
    "If the local tree is dirty or Sonar's analysis is behind, say that a new analysis is required. Never call an unverified change complete.",
    "Do not repair, commit, push, merge, or weaken a gate. Human review remains required."
  ].join(" "),
  tools: [verifyContractTool, sonarIssuesTool, sonarGateTool],
  skills: ["sonar-gate-triage", "checkpoint-and-morning-report"]
});

const skills = new SkillRegistry();
for (const skill of apiNightwatchSkills) skills.register(skill);

const fallbackModelSpecs = [
  ...(process.env.OPENROUTER_API_KEY?.trim()
    ? ["openrouter:google/gemma-4-31b-it:free"]
    : []),
  ...(process.env.MISTRAL_API_KEY?.trim()
    ? ["mistral:codestral-2508"]
    : [])
];
const pendingProviderFallbacks: JsonObject[] = [];
const primaryProvider = createProviderFromModel(model);
const providers = new ProviderRegistry().register(withModelFallbacks(
  primaryProvider,
  fallbackModelSpecs.map((modelSpec) => createProviderFromModel(modelSpec)),
  {
    onFallback: ({ from, to, attempt }) => {
      pendingProviderFallbacks.push({
        timestamp: new Date().toISOString(),
        kind: "model.provider.fallback",
        from,
        to,
        attempt,
        reason: "transient provider error"
      });
    }
  }
));
const app = createOmega({
  providers,
  skills,
  agents: [planner, solver, verifier],
  defaultAgent: planner.spec.id,
  askAgents: false,
  streaming: "off",
  spendBudget: {
    maxRunUsd: spendPerAgentRunUsd,
    mode: "block",
    reserveOutputTokens: 768,
    priceTable: {
      [model]: { inputPerMillionUsd: 0.3, outputPerMillionUsd: 2.5, cacheReadPerMillionUsd: 0.03 }
    }
  }
});

const workflow = defineWorkflow({
  id: "api-nightwatch-planner-solver-verifier",
  name: "API Nightwatch Planner Solver Verifier",
  description: "Reads live Sonar and API contract evidence, delegates one bounded edit to Tirion, then verifies it.",
  protocol: "handoff-review",
  steps: [
    inputStep("request"),
    agentStep("planner", planner),
    agentStep("solver", solver),
    agentStep("verifier", verifier),
    outputStep("final")
  ],
  metadata: { project: "api-nightwatch", createdDuringHackathon: "2026-12-17" }
});

const store = new FileWorkflowRunStore(storePath);
const checkpointer = createWorkflowCheckpointer({ store, durability: "sync", maxCheckpoints: 100 });

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function summarizeToolResult(value: unknown): { name: string; ok: boolean; summary: string } | undefined {
  const result = asRecord(value);
  if (!result || typeof result.name !== "string") return undefined;
  const content = asRecord(result.content);
  if (!content) return { name: result.name, ok: result.ok === true, summary: result.ok === true ? "completed" : "failed" };
  if (result.name === "audit_api_contract" || result.name === "verify_api_contract") {
    const findings = Array.isArray(content.findings) ? content.findings.length : "unknown";
    return { name: result.name, ok: result.ok === true, summary: `${content.operationsChecked ?? "?"} operations, ${findings} findings` };
  }
  if (result.name === "list_sonar_issues") {
    return { name: result.name, ok: content.ok === true, summary: `${content.total ?? "?"} open issues` };
  }
  if (result.name === "verify_sonar_quality_gate") {
    const targetGate = asRecord(content.targetGate);
    const targetSummary = targetGate
      ? `; target ${targetGate.gateStatus ?? "unknown"}; targetPassed=${content.targetGatePassed === true}`
      : "";
    return {
      name: result.name,
      ok: content.ok === true,
      summary: `gate ${content.gateStatus ?? "unknown"}; passed=${content.passed === true}; current=${content.matchesCurrentHead === true && content.sourceTreeClean === true}${targetSummary}`
    };
  }
  if (result.name === "ask_tirion_to_repair") {
    return { name: result.name, ok: result.ok === true, summary: String(content.status ?? content.error ?? "repair result recorded").slice(0, 180) };
  }
  return { name: result.name, ok: result.ok === true, summary: result.ok === true ? "completed" : "failed" };
}

async function appendEvent(event: AgentWorkflowStreamEvent): Promise<JsonObject> {
  await mkdir(dirname(logPath), { recursive: true });
  for (const fallback of pendingProviderFallbacks.splice(0)) {
    await appendFile(logPath, `${JSON.stringify(fallback)}\n`, { mode: 0o600 });
  }
  const stepOutput = asRecord(event.step?.output);
  const toolCalls = Array.isArray(stepOutput?.toolResults)
    ? stepOutput.toolResults.map(summarizeToolResult).filter((item): item is NonNullable<typeof item> => item !== undefined)
    : [];
  const summary = event.kind === "workflow.step.finished"
    ? `${event.nodeId ?? "step"} completed (${event.step?.status ?? "unknown"})${toolCalls.length ? `; ${toolCalls.map((call) => `${call.name}: ${call.summary}`).join("; ")}` : ""}`
    : event.kind === "workflow.step.failed"
      ? `${event.nodeId ?? "step"} failed${event.error ? `: ${event.error.slice(0, 180)}` : ""}`
      : null;
  const record: JsonObject = {
    timestamp: event.timestamp,
    workflowId: event.workflowId,
    runId: event.workflowRunId,
    traceId: event.traceId,
    kind: event.kind,
    nodeId: event.nodeId ?? null,
    stepStatus: event.step?.status ?? null,
    error: event.error?.slice(0, 500) ?? null,
    summary,
    toolCalls
  };
  if (event.kind !== "workflow.model.stream") {
    await appendFile(logPath, `${JSON.stringify(record)}\n`, { mode: 0o600 });
  }
  return record;
}

const args = process.argv.slice(2);
const resumeIndex = args.indexOf("--resume");
const validateOnly = args.includes("--validate");
const repairEnabled = args.includes("--repair");
process.env.NIGHTWATCH_REPAIR_ENABLED = repairEnabled ? "1" : "0";
const pauseAfterPlanner = args.includes("--pause-after-planner");
const holdAtCheckpoint = args.includes("--hold-at-checkpoint");
const requestedRunIdIndex = args.indexOf("--run-id");
const requestedRunId = requestedRunIdIndex >= 0 ? args[requestedRunIdIndex + 1] : undefined;

if (validateOnly) {
  console.log(JSON.stringify({ valid: true, workflowId: workflow.workflow.id, roles: [planner.spec.id, solver.spec.id, verifier.spec.id], modelRouteOrder: [model, ...fallbackModelSpecs] }));
} else if (resumeIndex >= 0) {
  const resumableRuns = [...await store.list("waiting"), ...await store.list("failed")]
    .filter((record) => !requestedRunId || record.id === requestedRunId)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const candidate = resumableRuns[0];
  if (!candidate) throw new Error(requestedRunId ? `No waiting or failed workflow run found with id ${requestedRunId}.` : "No waiting or failed workflow run is available to resume.");
  if (!repairEnabled && typeof candidate.input.input === "string" && candidate.input.input.startsWith("Mode: repair-enabled.")) {
    throw new Error("This checkpoint came from a repair-enabled run. Resume it with `npm run crew:resume -- --repair --run-id <runId>` after reviewing the pending change.");
  }
  const checkpoint = workflowRunCheckpoint(candidate, "latest");
  const claim = candidate.status === "waiting"
    ? await claimWaitingWorkflowRun(store, candidate.id, { expectedCheckpointId: checkpoint.id, source: "api-nightwatch-cli" })
    : undefined;
  const sourceRecord = claim?.record ?? candidate;
  const resumedEvents: JsonObject[] = [];
  const resumeCheckpoint = workflowRunCheckpoint(sourceRecord, "latest");
  await mkdir(dirname(logPath), { recursive: true });
  await appendFile(logPath, `${JSON.stringify({
    timestamp: new Date().toISOString(),
    kind: "cli.command.resuming",
    runId: sourceRecord.id,
    checkpointId: resumeCheckpoint.id,
    sourceStatus: sourceRecord.status
  })}\n`, { mode: 0o600 });
  const resumed = await app.resumeWorkflow(workflow, sourceRecord.input.input, {
    sessionId: sourceRecord.input.sessionId,
    userId: sourceRecord.input.userId,
    orgId: sourceRecord.input.orgId,
    workspaceId: sourceRecord.input.workspaceId,
    metadata: sourceRecord.input.metadata,
    checkpoint: resumeCheckpoint,
    previousSteps: sourceRecord.run.steps,
    previousCheckpoints: sourceRecord.run.checkpoints,
    runId: sourceRecord.id,
    onEvent: async (event) => { resumedEvents.push(await appendEvent(event)); }
  });
  const continuation = continueWorkflowRunRecord({
    record: sourceRecord,
    workflow: workflow.workflow,
    input: sourceRecord.input,
    run: resumed,
    streamEvents: resumedEvents,
    checkpointId: resumeCheckpoint.id,
    source: "api-nightwatch-cli"
  });
  const saved = claim
    ? await saveClaimedWorkflowRun(store, continuation, claim.claimId)
    : await store.save(continuation);
  await appendFile(logPath, `${JSON.stringify({
    timestamp: new Date().toISOString(),
    kind: "cli.command.resumed",
    runId: saved.id,
    continuationRunId: resumed.id,
    status: resumed.status,
    checkpointId: resumeCheckpoint.id
  })}\n`, { mode: 0o600 });
  console.log(JSON.stringify({ runId: saved.id, continuationRunId: resumed.id, status: resumed.status, output: resumed.output }, null, 2));
  if (resumed.status !== "succeeded") process.exitCode = 1;
} else {
  const taskArgs = args.filter((arg, index) => {
    if (["--repair", "--pause-after-planner", "--hold-at-checkpoint", "--validate", "--run-id"].includes(arg)) return false;
    if (requestedRunIdIndex >= 0 && index === requestedRunIdIndex + 1) return false;
    return true;
  });
  const task = taskArgs.join(" ").trim();
  const input = [
    `Mode: ${repairEnabled ? "repair-enabled" : "read-only"}.`,
    "Task: " + (task || "Inspect the current API contract and public SonarQube Cloud main-branch project."),
    repairEnabled ? "One bounded local change may be delegated to Tirion; do not publish it." : "Do not request or make code changes in this run."
  ].join("\n");
  const events: JsonObject[] = [];
  await mkdir(dirname(logPath), { recursive: true });
  await appendFile(logPath, `${JSON.stringify({ timestamp: new Date().toISOString(), kind: "cli.command.started", mode: repairEnabled ? "repair-enabled" : "read-only", model, fallbackModels: fallbackModelSpecs })}\n`, { mode: 0o600 });
  const result = await app.runWorkflow(workflow, input, {
    sessionId: `nightwatch-${Date.now()}`,
    userId: "nightwatch-operator",
    workspaceId: "api-nightwatch",
    threadId: "api-nightwatch-main",
    checkpointer,
    maxConcurrency: 1,
    ...(pauseAfterPlanner ? { breakpoints: { after: ["planner"] } } : {}),
    onEvent: async (event) => { events.push(await appendEvent(event)); }
  });
  await appendFile(logPath, `${JSON.stringify({ timestamp: new Date().toISOString(), runId: result.id, kind: "cli.command.finished", status: result.status, supersteps: result.supersteps })}\n`, { mode: 0o600 });
  console.log(JSON.stringify({ runId: result.id, traceId: result.traceId, status: result.status, supersteps: result.supersteps, output: result.output }, null, 2));
  if (result.status !== "succeeded") process.exitCode = 1;
  if (holdAtCheckpoint && result.status === "waiting") {
    console.log("Checkpoint is durably saved. Stop this process, then run `npm run crew:resume -- --run-id <runId>`.");
    await new Promise<void>(() => { setInterval(() => undefined, 60_000); });
  }
}
