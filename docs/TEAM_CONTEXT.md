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

## Current build status — Dec 18, 2026

- Project directory: `api-nightwatch/` in the shared Codex workspace. Public repo: https://github.com/ishitark/api-nightwatch. The `main` branch is at `84f6a01`; the open draft PR #1 is at `9feecda` and contains the current workflow, external-target, report, and demo-plan work. Its GitHub verification and SonarCloud PR analysis are green. The user authorized marking it ready and merging after the current six-hour run ends.
- The project uses Omega 1.4.2 with a Planner → Tirion Solver → Verifier workflow, file-backed checkpoints, timestamped JSONL event logs, API contract checks, and live SonarQube Cloud issue/gate readers. Repair mode is explicit and bounded; Tirion does not publish or merge changes. The watch currently runs read-only hourly cycles.
- Tirion has performed bounded source repairs and a repair against the sample Call Assist API. Codex also helped with the initial scaffold and review; the README discloses both tools. Keep all descriptions of which tool authored work accurate.
- The public repository has an Apache-2.0 license and README. Sonar's unchanged quality gate passed on `main` at `84f6a01`; the PR head has separate green Sonar analysis. Recheck the main gate after merge against the exact merged revision.
- A six-hour `npm run crew:watch` process started on `main` at 10:42:30 IST on Dec 18, using `runs/night-shift-six-hour-2026-12-18.log`. At the latest check it was still live, with an expected end near 16:42:30 IST. Do not inspect or alter that active log until the process exits. Its success is not yet established; after exit, verify elapsed time, at least six completed cycles, zero failures, and no stop request before treating it as qualifying.
- The committed `runs/recovery-rehearsal.log` shows a durable planner checkpoint and successful resume at Solver/Verifier, but it does not itself record an explicit process kill. The PR now includes `scripts/recovery-rehearsal.sh`, which waits for a checkpoint, sends SIGKILL to a separate process, records exit 137 in a distinct operator-control JSONL file, resumes the same run ID, and checks that Planner did not repeat. A rehearsal was executed on the PR worktree; its workflow resumed successfully, but its Sonar main-gate result was stale because that worktree was not the analyzed main revision. Repeat the rehearsal on merged `main` and capture it in the demo; do not present the PR-worktree rehearsal as final gate evidence.
- The current PR adds a safe morning-report generator. Generate the final report only from the completed qualifying log after the PR is merged; review it against raw events and the exact main revision before submission.
- WeMakeDevs registration was previously observed for Raj Anil Mall (`@rajkumar7738`) and Rohan Rawlo (`@rohanrawlo`) on team R.R, code VZMM86. Rohan has GitHub write access. `ishitark` has starred Omega. Recheck participant registration and star before submission.
- Vortex remains disabled. The organizer's Dec 18 update says participants can skip Vortex; the submission instead needs the public SonarQube Cloud project link with a passing main-branch gate. No Vortex token needs to be created for eligibility.
- Kiro's assessment is `/home/dnif/Downloads/nightwatch-prize-assessment.md`; the copy last inspected had a 12:20 IST header and is stale. Its win-probability estimates are subjective. An hourly automation checks for changes to that file through the deadline.
- Provider credentials stay in protected Tirion storage or local ignored `.env` files. The bounded fallback is Gemini first, then OpenRouter, then Mistral for quota/rate-limit or unavailable-model errors. Never commit credentials or generated private checkpoint files.
- Outstanding: finish and validate the first run, ready/merge PR #1, recheck Sonar on merged `main`, conduct a final qualifying six-hour run on the merged revision, run the explicit recovery rehearsal on that revision, generate and review the morning report, record a truthful demo of three minutes or less, locate the WeMakeDevs project submission form, submit the repo/Sonar/video/feedback by Dec 23, 11:59 PM IST, and update `~/Downloads/nightwatchhistory.md` at end of day.

## Next steps

1. Leave the current six-hour process and its log untouched until it exits. Validate its final telemetry and scan the completed log for secrets.
2. After it ends, mark PR #1 ready and merge it as authorized; verify the merged `main` revision, CI, Sonar gate, license, and clean public repository state.
3. Run the explicit stop/resume rehearsal and a fresh six-hour unattended run on the merged revision. Keep the recovery control log separate from Omega telemetry.
4. Generate and review the morning report from the final six-hour log, then record a demo under three minutes showing Tirion, Omega at work, the actual process stop/resume, the passing main gate, and the report.
5. Locate the signed-in WeMakeDevs project page, submit the public repo and Sonar link, upload the demo, complete the feedback form, and verify the submission before the Dec 23 deadline. Vortex is optional per the organizer's update.
