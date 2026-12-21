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

## Current build status — Dec 21, 2026

- Project directory: `api-nightwatch/` in the shared Codex workspace. Public repo: https://github.com/ishitark/api-nightwatch. The `main` branch is at `84f6a01`; the open draft PR #1 is at `8288539` and contains the workflow, external-target, report, demo-plan, and explicit recovery-rehearsal work. Its GitHub verification and SonarCloud PR analysis are green. The first six-hour watch ended on Dec 18; the user authorized marking this PR ready and merging after that run ended.
- The project uses Omega 1.4.2 with a Planner → Tirion Solver → Verifier workflow, file-backed checkpoints, timestamped JSONL event logs, API contract checks, and live SonarQube Cloud issue/gate readers. Repair mode is explicit and bounded; Tirion does not publish or merge changes. The watch currently runs read-only hourly cycles.
- Tirion has performed bounded source repairs and a repair against the sample Call Assist API. Codex also helped with the initial scaffold and review; the README discloses both tools. Keep all descriptions of which tool authored work accurate.
- The public repository has an Apache-2.0 license and README. Sonar's unchanged quality gate passed on `main` at `84f6a01`; the PR head has separate green Sonar analysis. Recheck the main gate after merge against the exact merged revision.
- The first `npm run crew:watch` started on `main` at 10:42:30 IST on Dec 18 and finished at 16:42:30 IST in `runs/night-shift-six-hour-2026-12-18.log`. It ran 21,600,001 ms, completed six cycles, had five exit-0 cycles and one failed cycle (cycle 3, Gemini 3.5 Flash Lite HTTP 429/free-tier quota), and recorded `stopRequested:false`. The process exited 1. Preserve the genuine log and disclose the quota failure; this proves a six-hour time window but is not a clean run under the report generator's stricter label.
- The committed `runs/recovery-rehearsal.log` shows a durable planner checkpoint and successful resume at Solver/Verifier, but it does not itself record an explicit process kill. The PR now includes `scripts/recovery-rehearsal.sh`, which waits for a checkpoint, sends SIGKILL to a separate process, records exit 137 in a distinct operator-control JSONL file, resumes the same run ID, and checks that Planner did not repeat. A rehearsal was executed on the PR worktree; its workflow resumed successfully, but its Sonar main-gate result was stale because that worktree was not the analyzed main revision. Repeat the rehearsal on merged `main` and capture it in the demo; do not present the PR-worktree rehearsal as final gate evidence.
- The current PR adds a safe morning-report generator. Generate the final report only from the completed qualifying log after the PR is merged; review it against raw events and the exact main revision before submission.
- WeMakeDevs registration was previously observed for Raj Anil Mall (`@rajkumar7738`) and Rohan Rawlo (`@rohanrawlo`) on team R.R, code VZMM86. Rohan has GitHub write access. `ishitark` has starred Omega. Recheck participant registration and star before submission.
- Vortex remains disabled. The organizer's Dec 18 update says participants can skip Vortex; the submission instead needs the public SonarQube Cloud project link with a passing main-branch gate. No Vortex token needs to be created for eligibility.
- Kiro's assessment is `/home/dnif/Downloads/nightwatch-prize-assessment.md`; its historical scoring and run details are stale, but a Dec 21 update now records the actual first-run quota failure and corrects Vortex eligibility. Its win-probability estimates are subjective. An hourly automation checks for changes to that file through the deadline.
- Provider credentials stay in protected Tirion storage or local ignored `.env` files. Tirion's bounded repair fallback is Gemini first, then OpenRouter, then Mistral. The first six-hour run exposed that Omega's workflow had only a Gemini provider; a Gemini quota error failed one cycle. A new Omega fallback chain is implemented locally on PR branch `codex/target-integration`: Gemini → OpenRouter Gemma free → Mistral Codestral 25.08, configured only when each optional key exists. Typecheck and all 17 tests pass; a unit test proves fallback on a typed 429 and refusal to fallback on a non-transient 400. `npm run crew:validate` constructed the three-provider route order using keys from the ignored `.env` without printing them. Changes still need commit/push and fresh GitHub/Sonar checks. Never commit credentials or generated private checkpoint files.
- The user explicitly said not to start another six-hour run until they say so. Outstanding: finish and verify the Omega fallback change, ready/merge PR #1, recheck Sonar on merged `main`, run the explicit recovery rehearsal on that revision, generate an honest morning report from the first log, prepare a truthful demo of three minutes or less, locate the WeMakeDevs project submission form, submit the repo/Sonar/video/feedback by Dec 23, 11:59 PM IST, and update `~/Downloads/nightwatchhistory.md` at end of day. Do not start another watch without the user's explicit go-ahead.

## Next steps

1. Commit and push the verified Omega cross-provider fallback change; update CI/Sonar checks on PR #1.
2. Mark PR #1 ready and merge it as authorized; verify the merged `main` revision, CI, Sonar gate, license, and public repository state.
3. Run the explicit stop/resume rehearsal on merged `main`. Do not start another six-hour watch until the user explicitly authorizes it.
4. Generate and review a truthful morning report from the Dec 18 log, including the one failed cycle.
5. Prepare the three-minute demo and locate the signed-in WeMakeDevs submission workflow. Submit the repo, Sonar link, demo, and feedback only after the evidence package is complete. Vortex is optional per the organizer's update.
