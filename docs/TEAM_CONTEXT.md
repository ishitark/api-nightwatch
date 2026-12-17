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
- Omega CLI 1.4.2 was invoked with `npx` and used to scaffold this repo. Tirion CLI 0.5.0.983 is now installed in user space (CLI only; no shell startup edits). The release signature verified. A hosted model provider is not configured yet; Git 2.34.1 also triggers Tirion's checkpoint-integrity warning (Tirion recommends Git 2.42+).
- The user asked for a detailed continuation history in `~/Downloads/nightwatchhistory.md`, updated at end of day so another coding agent can continue. GitHub owner: `ishitark`; teammate: Rohan (`rohanrawlo`).

## Current build status

- Project directory: `api-nightwatch/` in the shared Codex workspace.
- Omega 1.4.2 scaffold is tailored to API Nightwatch; `@future-agi/omega-core`, `@future-agi/omega-sdk`, and `@future-agi/omega-memory` are pinned at 1.4.2.
- A minimal Call Assist API, OpenAPI contract, live HTTP contract auditor, and three bounded Omega tools are implemented. The demo API currently has one deliberate contract drift (`nextAction` missing from summary response).
- `omega.agent.json`, `omega.workflow.json`, `tools.ts`, and `skills.ts` are customized for the project. Tool/TypeScript validation and live runs are still pending.
- Public GitHub repository is live at https://github.com/ishitark/api-nightwatch. Collaborator invitation with write access was sent to `rohanrawlo` on Dec 17, 2026; Rohan must accept it. The repository is public, so anyone can view the code and team brief.
- Official rules and scorecard rechecked on Dec 17, 2026. The repo is eligible in direction, but not yet qualified for judging or positioned strongly for the $1,500 Best use of both tools prize. Tirion must be the primary coding agent; Codex was used for the initial scaffold and is disclosed in README.
- `LICENSE` now contains the Apache-2.0 license text.
- Tirion's first hosted build attempt on Gemini 2.5 Flash Lite was rejected because Google has retired that model for new users. The recommended Gemini 3.5 Flash Lite run made limited edits, then stopped at a local $0.05 session cost cap before finishing. Tirion estimated about $0.04 of usage; Google's actual charge was not reported, so the billed amount is unknown. No secrets were printed or committed.
- Still outstanding: hosted provider selection, Tirion-led substantive implementation, SonarQube Cloud project and passing main-branch gate, live Sonar issue integration, multiple Omega agent roles/handoffs, durable checkpoint/restart proof, unattended six-hour run with genuine timestamped `runs/` log, <=3-minute demo, and feedback form.
- The current one-shot API audit is too narrow for a meaningful six-hour unattended job. Strengthen it into a real recurring API-contract PR/CI watcher that reads real SonarQube findings, delegates bounded repairs to Tirion, and blocks completion until the unchanged quality gate passes. Do not manufacture tasks or logs.
- Baseline and follow-up checks on Dec 17: `npm run contract:audit` succeeds and finds one expected missing `nextAction` on GET `/v1/calls/{callId}/summary`; `npm run workflow:validate` passes; `npm run typecheck` now passes after narrowing repair-tool input and returning Omega-compatible JSON. `npm run omega:validate` accepts the spec but still warns the 3 tools and 3 skills are unresolved in `omega.capabilities.json`; the CLI `omega run` path is still blocked.
- Tirion's user-level Build default is now hosted Google Gemini Flash Lite. Credentials for Google, OpenRouter, and Mistral were stored in Tirion's protected User credential store, not in the repository. A bounded fallback order (Google → OpenRouter's catalog-listed Gemma free model → Mistral) is implemented for Tirion repair calls on quota/rate-limit or unavailable-model errors. Each provider attempt uses a $0.05 local estimated session cap; actual provider billing is not guaranteed by this cap. Do not use local Ollama.
- Registration must be verified for both teammates; the official site says every team member must register. Rohan's GitHub invite is still pending acceptance.
- `.omega/` local metadata is ignored; never submit generated metadata as real run evidence.

## Next steps

1. Publish the initial API Nightwatch repository and invite `rohanrawlo` as collaborator.
2. Review the Omega workflow and generated support files; remove stale generic artifacts and validate agent/tool/workflow configurations (with explicit user request to run checks/tests before doing so).
3. Implement durable checkpoints and actual stop/restart recovery.
4. Install/configure Tirion and a model provider; connect the public repo to SonarQube without exposing secrets.
5. Run a genuine six-hour unattended workload and capture real evidence.
6. Record the actual results, prepare a <=3-minute demo, and submit the feedback form by Dec 23, 11:59 PM IST.
7. Update this file and `~/Downloads/nightwatchhistory.md` at meaningful milestones and end of day.
