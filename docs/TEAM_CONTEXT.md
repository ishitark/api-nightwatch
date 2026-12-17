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
- Public GitHub repository is live at https://github.com/ishitark/api-nightwatch. Collaborator invitation with write access was sent to `rohanrawlo` on Dec 17, 2026; Rohan must accept it. The repository is public, so anyone can view the code and team brief.
- Official rules and scorecard rechecked on Dec 17, 2026. The repo is eligible in direction, but not yet qualified for judging or positioned strongly for the $1,500 Best use of both tools prize. Tirion must be the primary coding agent; Codex was used for the initial scaffold and is disclosed in README.
- `LICENSE` now contains the Apache-2.0 license text.
- Tirion's first hosted build attempt on Gemini 2.5 Flash Lite was rejected because Google retired that model for new users. The replacement Gemini 3.5 Flash Lite works. A later end-to-end Omega → Tirion → Omega run completed successfully; Tirion edited only `src/api.ts`, and Omega verified the repair. Tirion's local estimate for that repair session was about $0.01 and the Omega run estimate about $0.004; actual provider billing was not reported. No secrets were printed or committed.
- SonarQube Cloud was authorized by the user and imported the public repository as `ishitark_api-nightwatch` in organization `ishitark`. The scan for `main` commit `0720e592` computed the unchanged “Sonar way” gate as **Failed** because of one new medium security issue, rule `githubactions:S6505`, on the dependency-install line. The two Reliability issues were existing findings. Do not claim the main gate passes until a fresh computed result is visible.
- Added a GitHub Actions CI workflow for Node 22 that runs typecheck, the contract tests, and the live contract check on pushes, pull requests, and manual dispatch. Sonar's `githubactions:S6505` finding is addressed with `npm ci --ignore-scripts`; a clean install with scripts disabled still passes typecheck, all 3 tests, and contract check. The fix is local/uncommitted; push it and confirm Sonar's next result.
- Kiro's prize assessment is in `/home/dnif/Downloads/nightwatch-prize-assessment.md`. Its Dec 17 15:40 IST snapshot was read and compared with the official rules. Its assessment remains correct that the hard gates are unmet and recommends evolving API Nightwatch into a Sonar-driven PR/CI watcher with planner/solver/verifier roles; its score and win probability are subjective estimates. The SDK runtime and real Tirion handoff have progressed since its snapshot.
- Still outstanding: computed passing main-branch Sonar gate, Vortex connection in Tirion, live Sonar issue integration, multiple Omega agent roles/handoffs, durable checkpoint/restart proof, unattended six-hour run with genuine timestamped `runs/` log, <=3-minute demo, and feedback form.
- The current one-shot API audit is too narrow for a meaningful six-hour unattended job. Strengthen it into a real recurring API-contract PR/CI watcher that reads real SonarQube findings, delegates bounded repairs to Tirion, and blocks completion until the unchanged quality gate passes. Do not manufacture tasks or logs.
- Latest verification on Dec 17: `npm test` passes (3 tests), `npm run typecheck` passes, and `npm run contract:check` passes with 3 operations and zero findings. `npm run omega:validate` accepts the spec but still warns the 3 tools and 3 skills are unresolved in `omega.capabilities.json`; the generic CLI `omega run` path is still blocked.
- Tirion's user-level Build default is now hosted Google Gemini Flash Lite. Credentials for Google, OpenRouter, and Mistral were stored in Tirion's protected User credential store, not in the repository. A bounded fallback order (Google → OpenRouter's catalog-listed Gemma free model → Mistral) is implemented for Tirion repair calls on quota/rate-limit or unavailable-model errors. Each provider attempt uses a $0.05 local estimated session cap; actual provider billing is not guaranteed by this cap. Do not use local Ollama.
- Registration must be verified for both teammates; the official site says every team member must register. Rohan's GitHub invite is still pending acceptance.
- `.omega/` local metadata is ignored; never submit generated metadata as real run evidence.

## Next steps

1. Push the verified `npm ci --ignore-scripts` fix; inspect the new computed default quality gate on `main` and preserve all gate conditions. Connect Vortex in Tirion.
2. Follow Kiro's recommended PR/CI-watcher direction: planner reads real Sonar issues and CI results, solver delegates one scoped change to Tirion, verifier requires both contract checks and the unchanged Sonar gate, and the result stays a human-reviewed PR.
3. Replace the one-shot runner with a durable Omega planner/solver/verifier workflow using a persistent run store and genuine timestamped `runs/` log. Rehearse forced stop/restart before the six-hour run.
4. Confirm both teammates are registered on WeMakeDevs and Rohan accepts the pending GitHub invite.
5. Run a genuine six-hour unattended workload, capture truthful evidence, prepare a <=3-minute demo, and complete the feedback form by Dec 23, 11:59 PM IST.
6. Update this file and `~/Downloads/nightwatchhistory.md` at meaningful milestones and end of day. An hourly chat automation now checks the Kiro assessment file for changes until the contest deadline.
