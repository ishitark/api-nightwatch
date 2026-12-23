# API Nightwatch

An Omega agent crew for overnight API contract maintenance. API Nightwatch focuses on customer-support and call-center APIs: it detects when an implementation drifts from its OpenAPI contract, explains the failing operation, routes a bounded repair request to Tirion, and verifies the result with the project's checks and SonarQube.

## Current status

This project was started during Night Shift on December 17, 2026. It contains a sample API, a live OpenAPI contract auditor, a public SonarQube Cloud issue/gate reader, and a three-role Omega workflow (Planner → Tirion Solver → Verifier). The public `main` revision has a passing SonarQube Cloud quality gate. The December 21 six-hour read-only run completed with six cycles and zero cycle failures; its [raw log](runs/night-shift-six-hour-2026-12-21-retry1.log) and [morning report](runs/night-shift-morning-report-2026-12-21-second-run.md) are included. The December 22 repair-enabled six-hour run also completed with six cycles, zero failed cycle exits, and no stop request; its [raw log](runs/night-shift-six-hour-2026-12-22-final-repair.jsonl), [run notes](runs/night-shift-six-hour-2026-12-22-final-repair.md), and [morning report](runs/night-shift-morning-report-2026-12-22-final-repair.md) are included. In cycle 1, Tirion recorded a repair and the contract verifier reported 4 operations with 0 findings. Sonar was unknown or not current for that repaired target revision, so this is not evidence of a Sonar-passing repair. Cycles 2–6 declined to edit the already-dirty target repository; their zero exit codes mean the workflow completed, not that it made additional repairs. The [separate short repair evidence](runs/tirion-short-scoped-repair-20261221T060323Z.jsonl) records a Tirion repair on a target repo; its associated target [draft PR #1](https://github.com/ishitark/call-assist-lab/pull/1) has a passing SonarCloud check. A genuine forced-stop/resume rehearsal is recorded in `runs/recovery-rehearsal.log`. The demo video and submission feedback form still need to be completed.

## Intended workflow

1. Inspect the OpenAPI contract and the service's implemented routes.
2. Run contract checks and summarize any mismatch with evidence.
3. Ask Tirion to propose a minimal patch for one reproducible failure.
4. Run the checks and SonarQube quality gate; keep the change pending if either fails.
5. Save each completed workflow step in a file-backed Omega store so the CLI can resume after a process stop.
6. Produce a morning report that links the finding, patch, verification results, and any human review needed.

The agents must never auto-merge a repair. Omega's implicit `ask_agent` delegation is disabled so the Planner, Tirion Solver and Verifier run only in the explicit, checkpointed workflow order. The intended handoff is a reviewable patch with checks attached.

## Local setup

Requirements: Node.js 22.18 or newer, npm, and Git.

```sh
npm install
cp .env.example .env
# add GOOGLE_API_KEY to .env
npm run typecheck
npm test
npm run omega:validate
npm run crew:validate
npm run agent
npm run crew
npm run crew:watch
```

`npm run agent` is a read-only single-agent status check unless explicitly passed `--repair`. `npm run crew` is the durable Planner → Solver → Verifier workflow and is read-only by default; use `npm run crew -- --repair "<task>"` to enable one bounded Tirion edit. Only `src/api.ts` or `src/contract-audit.ts` may be implementation targets; Tirion may also update their explicitly allowlisted corresponding tests when needed. Every allowed implementation and test file must be clean before Tirion runs. Tirion never commits, pushes or merges. `npm run crew:resume -- --run-id <id>` resumes a saved waiting/failed run; add `--repair` again to resume a repair-enabled checkpoint. `npm run crew:watch` repeats read-only scans every hour for six hours by default; set `NIGHTWATCH_WATCH_HOURS` or `NIGHTWATCH_WATCH_INTERVAL_MINUTES` to adjust the window. Watch lifecycle events and each Omega workflow's events are timestamped in the same JSONL log.

After a run finishes, generate a human-readable morning report from its JSONL log with `npm run report -- --input runs/night-shift.log`. Add `--output runs/morning-report.md` to create a new report file (the command refuses to overwrite an existing file). The report includes the watch timeline, cycle outcomes, recorded tool summaries, the latest recorded Sonar gate, and a human-review reminder. It labels a six-hour run only when the log contains a finished six-hour window, at least six completed cycles, no recorded failures, and no stop request. It explicitly says the log cannot prove that nobody interacted with the machine or establish contest eligibility by itself.

To rehearse crash recovery without touching a watch run, execute `./scripts/recovery-rehearsal.sh` from a configured checkout. The script waits for Omega to save a planner checkpoint, sends `SIGKILL` to that separate process, resumes the same run ID, and verifies that Solver and Verifier finish without rerunning Planner. It writes Omega telemetry and an operator-control JSONL log as separate files under `runs/`; the control log records the signal and process exit because a killed process cannot record its own termination. Review the exact-revision Sonar result separately. Do not run the rehearsal against a qualifying watch process.

The [Night Shift demo plan](docs/demo-script.md) keeps the required walkthrough under three minutes and lists the evidence to capture for Tirion, Omega, SonarQube, the six-hour log, the recovery rehearsal, and the morning report. It is a recording plan, not a claim that those shots have already been captured.

The SDK uses Gemini Flash Lite first. When the corresponding keys are present, Omega falls back on transient provider errors (including quota/rate limits) to OpenRouter's free Gemma 4 31B route, then Mistral Codestral 25.08. Fallback events record provider IDs, order and a generic error category without logging credentials or provider error payloads. The single-agent budget cap defaults to $0.05 per run. The workflow caps each agent run at $0.02 (configurable up to $0.05), so the three roles can each use that cap. These are local estimates and do not guarantee the provider invoice. `SONAR_PROJECT_KEY` defaults to the public submission project `ishitark_api-nightwatch`; read-only Sonar calls use SonarQube Cloud's public Web API. Set `NIGHTWATCH_RUN_LOG` to change the append-only timestamped event log path; the default is `runs/night-shift.log`. Checkpoints are stored under ignored `runs/private/` files. Keep provider keys in local environment/configuration only; never commit them.

### Separate target repository

By default, Nightwatch audits its bundled sample API and reads the submission project's Sonar issues. To inspect another repository, set `NIGHTWATCH_TARGET_DIR` to that repository's root and `NIGHTWATCH_TARGET_SONAR_PROJECT_KEY` to its SonarQube Cloud project key. The target must be a Git repository with `npm run contract:audit`, `npm run contract:check`, `npm run typecheck`, and `npm test` scripts. Nightwatch runs the target audit without a shell, validates the JSON report, and routes any bounded Tirion repair to the target directory. It never commits, pushes, opens a pull request, or merges. The verifier checks the submission gate against the Nightwatch checkout and, in external-target mode, checks the target gate against the target repository's exact revision and clean tree. For PR verification, set `NIGHTWATCH_SUBMISSION_PULL_REQUEST` and/or `NIGHTWATCH_TARGET_PULL_REQUEST` to the SonarCloud-analyzed pull request number; each PR gate must match its exact local commit. A gate that is missing, stale, or not computed is reported as not passed.

`npm test`, `npm run typecheck`, `npm run contract:check`, and `npm run crew:validate` pass. The generic `omega run` command cannot load this project's TypeScript tool implementations and still reports unresolved scaffold declarations; use the SDK scripts for actual runs. GitHub Actions runs typecheck, tests, and contract checks on pushes and pull requests.

Tirion is the only code editor in the Solver stage. Vortex is disabled in the configured Tirion folder, so this project does not claim Vortex-based checks. Sonar issue and gate reads use the project's public Cloud API, and candidate repairs are held for a current exact-revision Sonar gate and human review. Vortex is not listed as a Night Shift qualification requirement. The configured repair route uses hosted Gemini Flash Lite first and Mistral Codestral as fallback; the configured OpenRouter credential returned HTTP 401 during preflight and was excluded from the six-hour run. Each repair attempt has a local estimated session cap; provider billing is controlled by the provider and can differ from Tirion's estimate.

### AI and development tools used

- Tirion with hosted Gemini Flash Lite made the bounded source repairs and is the only code editor available to the Solver role.
- Codex helped create the initial scaffold, CI, Omega workflow, Sonar readers, review, and documentation.
- Kiro produced an independent competition assessment; it did not author project code.
- Omega runs the Planner, Solver, and Verifier agents. SonarQube Cloud scans the public repository.

Codex helped create the scaffold and workflow, and Tirion made the bounded repairs recorded in the run evidence. Kiro produced the competition assessment and did not author project code. The source history and run logs are included so reviewers can inspect how each tool was used.

## Team

This project is being built by the user and Rohan. The shareable brief and current decisions are in [`docs/TEAM_CONTEXT.md`](docs/TEAM_CONTEXT.md). The detailed coding-agent handoff is maintained separately at `~/Downloads/nightwatchhistory.md`.

## Competition requirements

The Night Shift entry must be built primarily with Tirion and run on Omega; the public GitHub repository needs an open-source license, a README, and no secrets. The real workflow must run unattended for six consecutive hours with genuine timestamped logs, recover from a forced stop without repeating finished work, and pass the event SonarQube quality gate without weakening it. The submission also needs a demo video of three minutes or less and the feedback form. See the [official rules](https://www.wemakedevs.org/hackathons/nightshift/rules).

## December 22 run record

The six-hour repair-enabled watcher ran from `2026-12-22T07:12:46Z` to `2026-12-22T13:12:46Z` (12:42:46–18:42:46 IST). The final JSONL records six hourly cycles, `failedCycles: 0`, and `stopRequested: false`. The generated [morning report](night-shift-morning-report-2026-12-22-final-repair.md) summarizes those events. These records show the watch completed; they do not prove that a person never interacted with the computer.

Cycle 1 recorded Tirion's repair result. The verifier then reported 4 contract operations and 0 findings, while Sonar returned `unknown`, `passed=false`, and `current=false`. In cycles 2–6, Tirion declined to run because its target worktree already contained the earlier changes. Later gate reads were either unknown or reported `passed=false` and `current=false` for the target. No passing Sonar analysis for the repaired target revision is claimed. Cycle exit code 0 means the workflow invocation ended successfully; it does not mean every cycle made a repair or passed every check.

The other December 22 development logs are kept as separate, explicitly non-qualifying evidence: [short read-only watch stopped after one cycle](runs/night-shift-six-hour-2026-12-22-final.jsonl), [first repair watch stopped after a partial Tirion error](runs/night-shift-six-hour-2026-12-22-repair-final.jsonl), [second repair watch stopped after a partial Tirion error](runs/night-shift-six-hour-2026-12-22-repair-final2.jsonl), and the [short smoke run](runs/night-shift-smoke-2026-12-22.jsonl). The [three repair pilots](runs/repair-pilot-2026-12-22.jsonl), [second pilot](runs/repair-pilot-2026-12-22-second.jsonl), and [third pilot](runs/repair-pilot-2026-12-22-third.jsonl) are experiments, not six-hour runs. These records are retained unedited for transparency and must not be presented as qualifying runs.
