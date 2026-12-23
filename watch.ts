import { appendFile, mkdir } from "node:fs/promises";
import { spawn, type ChildProcess } from "node:child_process";
import { dirname, resolve } from "node:path";

const projectRoot = resolve(import.meta.dirname);
const logPath = resolve(projectRoot, process.env.NIGHTWATCH_RUN_LOG ?? "runs/night-shift.log");
const durationHours = Number(process.env.NIGHTWATCH_WATCH_HOURS ?? "6");
const intervalMinutes = Number(process.env.NIGHTWATCH_WATCH_INTERVAL_MINUTES ?? "60");
const validateOnly = process.argv.includes("--validate");
const repairEnabled = process.argv.includes("--repair");
const task = process.env.NIGHTWATCH_WATCH_TASK?.trim();

if (!Number.isFinite(durationHours) || durationHours <= 0 || durationHours > 24) {
  throw new Error("NIGHTWATCH_WATCH_HOURS must be greater than 0 and no more than 24.");
}
if (!Number.isFinite(intervalMinutes) || intervalMinutes < 1 || intervalMinutes > 360) {
  throw new Error("NIGHTWATCH_WATCH_INTERVAL_MINUTES must be from 1 through 360.");
}

if (validateOnly) {
  console.log(JSON.stringify({ valid: true, durationHours, intervalMinutes, mode: repairEnabled ? "repair-enabled" : "read-only" }));
} else {
  let stopping = false;
  let activeChild: ChildProcess | undefined;

  async function log(kind: string, details: Record<string, unknown> = {}): Promise<void> {
    await mkdir(dirname(logPath), { recursive: true });
    await appendFile(logPath, `${JSON.stringify({ timestamp: new Date().toISOString(), kind, ...details })}\n`, { mode: 0o600 });
  }

  function requestStop(signal: NodeJS.Signals): void {
    if (stopping) return;
    stopping = true;
    void log("cli.watch.stop_requested", { signal });
    activeChild?.kill("SIGTERM");
  }

  process.on("SIGINT", requestStop);
  process.on("SIGTERM", requestStop);

  function waitForCycle(child: ChildProcess): Promise<number | null> {
    return new Promise((resolveExit, reject) => {
      child.once("error", reject);
      child.once("exit", (code) => resolveExit(code));
    });
  }

  async function sleepUntil(target: number): Promise<void> {
    while (!stopping && Date.now() < target) {
      await new Promise<void>((resolveSleep) => setTimeout(resolveSleep, Math.min(target - Date.now(), 1000)));
    }
  }

  const startedAt = Date.now();
  const endsAt = startedAt + durationHours * 60 * 60 * 1000;
  let cycles = 0;
  let failedCycles = 0;
  await log("cli.watch.started", { durationHours, intervalMinutes, mode: repairEnabled ? "repair-enabled" : "read-only", taskConfigured: Boolean(task), endsAt: new Date(endsAt).toISOString() });

  while (!stopping && Date.now() < endsAt) {
    const cycleStartedAt = Date.now();
    cycles += 1;
    await log("cli.watch.cycle_started", { cycle: cycles });
    activeChild = spawn(process.execPath, [
      "--env-file-if-exists=.env",
      "--import",
      "tsx",
      "workflow.ts",
      ...(repairEnabled ? ["--repair"] : []),
      ...(task ? [task] : [])
    ], {
      cwd: projectRoot,
      env: process.env,
      stdio: "ignore"
    });

    let exitCode: number | null;
    try {
      exitCode = await waitForCycle(activeChild);
    } catch (error) {
      exitCode = 1;
      await log("cli.watch.cycle_spawn_error", { cycle: cycles, error: String(error).slice(0, 500) });
    }
    activeChild = undefined;
    if (exitCode !== 0) failedCycles += 1;
    await log("cli.watch.cycle_finished", { cycle: cycles, exitCode, elapsedMs: Date.now() - cycleStartedAt });
    if (stopping) break;
    await sleepUntil(Math.min(cycleStartedAt + intervalMinutes * 60 * 1000, endsAt));
  }

  await log("cli.watch.finished", {
    cycles,
    failedCycles,
    elapsedMs: Date.now() - startedAt,
    stopRequested: stopping
  });
  if (failedCycles > 0) process.exitCode = 1;
}
