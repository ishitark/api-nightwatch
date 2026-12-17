# API Nightwatch — Team Brief

## Purpose

Build a competitive, rule-compliant Night Shift hackathon entry with the user and Rohan. This file is the concise shared project context for both teammates and future coding agents.

## Project idea

**API Nightwatch** handles one recurring developer chore: triaging and repairing API contract drift in customer-support software. It checks an OpenAPI contract against an implementation, identifies a reproducible mismatch, asks Tirion for a bounded repair, verifies the patch with checks and SonarQube, and reports the result. Omega coordinates the work and must resume from saved progress after a forced stop.

The customer-support / call-center setting connects to the user's original product interest. The entry remains a developer-maintenance tool, as the challenge requires.

## Scope guard

- Handle API contract failures only; do not attempt to repair every kind of CI failure.
- Use synthetic/sample support-call scenarios and a project repository created during the event.
- Propose patches for a person to review; do not automatically merge.
- Show actual work and honest evidence. Never fabricate logs or stage a demo as if it were an unattended run.

## Judging target

- Tirion + SonarQube: 25 points
- Omega workflow and recovery: 25 points
- Integration between the tools: 20 points
- Real-team usefulness and trust: 20 points
- Demo quality: 10 points

The strongest intended path is: Omega uses the actual failing contract check and SonarQube findings to guide Tirion, then blocks completion until verification passes.

## Hard requirements

- Public GitHub repo, open-source license, README, and no secrets.
- Build with Tirion; run the agents on Omega.
- Create code, agents, and SonarQube project during the Dec 17–23, 2026 event.
- Main branch passes the event SonarQube gate; never weaken it.
- Genuine unattended six-hour run with timestamps and a genuine stop/restart recovery.
- Demo at most three minutes; complete the feedback form by Dec 23, 11:59 PM IST.
- No employer code/data/secrets; no fake logs, staged demos, or recycled projects.

Official sources: [Rules](https://www.wemakedevs.org/hackathons/nightshift/rules), [Judging](https://www.wemakedevs.org/hackathons/nightshift#judging), [Resources](https://www.wemakedevs.org/hackathons/nightshift/resources).

## Team/environment

- User and Rohan are the two teammates. Each must register on WeMakeDevs.
- The user's machine has Ubuntu, Node.js 24.21.0, npm 11.19.0, Git 2.34.1, and Codex CLI 0.175.0.
- Omega CLI 1.4.2 was invoked with `npx` and used to scaffold this repo. Tirion CLI 0.5.0.983 is installed in user space (CLI only; no shell startup edits); the release signature verified. Tirion Build now defaults to hosted Gemini 3.5 Flash Lite; the local Ollama profile is disabled. Git 2.34.1 triggers Tirion's checkpoint-integrity warning (Tirion recommends Git 2.42+).
- The user asked for a detailed continuation history in `~/Downloads/nightwatchhistory.md`, updated at end of day so another coding agent can continue. GitHub owner: `ishitark`; teammate: Rohan (`rohanrawlo`).

## Current build status

- Project directory: `api-nightwatch/` in the shared Codex workspace.
- Omega 1.4.2 scaffold is tailored to API Nightwatch; `@future-agi/omega-core`, `@future-agi/omega-sdk`, and `@future-agi/omega-memory` are pinned at 1.4.2.
- A minimal Call Assist API, OpenAPI contract, live HTTP contract auditor, and three bounded Omega tools are implemented. Tirion repaired the sample API's required `nextAction` field; the source now conforms.
- `quickstart.ts` runs the real `OmegaRuntime` SDK with the Gemini provider, registered TypeScript tools, registered skills, and a bounded per-run spend estimate. `npm run agent` is the supported SDK entry point; generic `omega run --spec` still cannot load the project's TypeScript implementations and warns about unresolved scaffold capability declarations.
- The auditor dynamically reloads `src/api.ts` on each pass so Omega verification sees edits Tirion made earlier in the same process. A real end-to-end run found the missing field, delegated a single-file patch to Tirion, and returned `verify_api_contract.passed: true` with zero findings.
- Added Node's built-in test runner checks for contract compliance, the summary field, and 404 behavior.
- Public GitHub repository is live at https://github.com/ishitark/api-nightwatch. GitHub API confirms Rohan (`rohanrawlo`) has write access and accepted the collaborator invite. The repository is public, so anyone can view the code and team brief.
- Official rules and scorecard rechecked on Dec 17, 2026. The repo is eligible in direction, but not yet qualified for judging or positioned strongly for the $1,500 Best use of both tools prize. Tirion must be the primary coding agent; Codex was used for the initial scaffold and is disclosed in README.
- `LICENSE` now contains the Apache-2.0 license text.
- Tirion's first hosted build attempt on Gemini 2.5 Flash Lite was rejected because Google retired that model for new users. The replacement Gemini 3.5 Flash Lite works. A later end-to-end Omega → Tirion → Omega run completed successfully; Tirion edited only `src/api.ts`, and Omega verified the repair. Tirion's local estimate for that repair session was about $0.01 and the Omega run estimate about $0.004; actual provider billing was not reported. No secrets were printed or committed.
- SonarQube Cloud was authorized by the user and imported the public repository as `ishitark_api-nightwatch` in organization `ishitark`. The unchanged “Sonar way” gate **Passed** on `main` commit `6b62752`; an earlier scan failed due to `githubactions:S6505`, fixed with `npm ci --ignore-scripts`. No quality gate conditions were changed.
- GitHub Actions CI is enabled for Node 22 and runs typecheck, tests, and the live contract check on pushes, pull requests, and manual dispatch. Runs for `52c57a2` and `205e3ba` succeeded. A clean `npm ci --ignore-scripts` plus local typecheck, all 3 tests, and contract check also passed.
- Sonar's public API exposed two real `typescript:S8786` performance issues in `src/api.ts` and `src/contract-audit.ts`. Tirion used hosted Gemini to edit both files; its run estimate was about $0.02. Independent review found Tirion changed an unrelated route regex while leaving the exact flagged `matchAll` in place. The exact regexes were replaced with deterministic path-segment parsing and literal path segments are preserved. Pushed as `205e3ba`; the fresh Sonar scan for that revision reports zero open issues and the gate remains Passed. Local typecheck, all 3 tests, and contract check pass.
- Kiro's prize assessment is in `/home/dnif/Downloads/nightwatch-prize-assessment.md`. Its latest snapshot (header 17:45 IST) still correctly says no six-hour run, morning report, or Vortex connection exists, and stresses that Tirion needs to be the main builder. It was stale about the repo commit and restart evidence: `6b62752` is pushed with CI and Sonar green, and `runs/recovery-rehearsal.log` now records a forced kill after a durable planner checkpoint and a successful resume that continued at the Solver. Its score and win probability remain subjective estimates.
- Implemented public Sonar issue and quality-gate readers and a real three-role Omega workflow: Planner → Tirion Solver → Verifier. The default run is read-only; repair mode is explicit, limited to two source files, and never publishes changes. Vortex is not connected; Sonar reads currently use the public Cloud API.
- Omega uses synchronous file-backed workflow checkpoints and timestamped JSONL event logging. `runs/recovery-rehearsal.log` documents run `workflow_run_cd0e9be4-f4a2-4882-853b-db760fe2d40d`: planner checkpointed, the process was killed with SIGKILL, and resume completed with the solver/verifier without rerunning the planner. A fresh read-only five-superstep run on pushed `6b62752` succeeded: contract check passed for 3 operations with 0 findings; Sonar returned 0 open issues and gate `OK` for exact main HEAD. This is restart-recovery evidence, not the required six-hour run.
- Latest verification on Dec 17: `npm run typecheck`, all 3 tests, `npm run contract:check`, `npm run crew:validate`, and `git diff --check` pass. GitHub Actions on `205e3ba` passed. The generic `omega run` path still warns about unresolved scaffold capability declarations; use the project SDK scripts.
- Still outstanding: connect Vortex in Tirion; give the project a meaningful genuine issue queue (do not reuse pre-event TripPilot); finish and push the hourly watch mode; run a genuine unattended six-hour workload with timestamped logs; build the morning report; prepare the <=3-minute demo and feedback form; verify both contest registrations. GitHub confirms Rohan's write access and the `ishitark` account has starred Omega.
- Tirion's user-level Build default is now hosted Google Gemini Flash Lite. Credentials for Google, OpenRouter, and Mistral were stored in Tirion's protected User credential store, not in the repository. A bounded fallback order (Google → OpenRouter's catalog-listed Gemma free model → Mistral) is implemented for Tirion repair calls on quota/rate-limit or unavailable-model errors. Each provider attempt uses a $0.05 local estimated session cap; actual provider billing is not guaranteed by this cap. Do not use local Ollama.
- Registration must be verified for both teammates; the official site says every team member must register. Rohan's GitHub invite is still pending acceptance.
- `.omega/` local metadata is ignored; never submit generated metadata as real run evidence.

## Next steps

1. Finish and push `crew:watch`; confirm CI and Sonar pass on that exact revision.
2. Connect Vortex in Tirion. Create a fresh, contest-era sample target with real findings or choose another eligible new project, then wire the watcher to it with human-reviewed output only.
3. Have Tirion lead the next substantive code change. Build a readable morning report and retain the successful restart log.
4. Verify both teammates are registered on WeMakeDevs. Rohan already has GitHub write access; `ishitark` has starred Omega.
5. Run a genuine six-hour unattended workload, preserve its timestamped log, prepare a truthful <=3-minute demo, and complete the feedback form by Dec 23, 11:59 PM IST. Update this file and `~/Downloads/nightwatchhistory.md` at milestones and end of day. The hourly chat automation checks Kiro's assessment file through the contest deadline.
