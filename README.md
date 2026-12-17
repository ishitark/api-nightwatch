# API Nightwatch

An Omega agent crew for overnight API contract maintenance. API Nightwatch focuses on customer-support and call-center APIs: it detects when an implementation drifts from its OpenAPI contract, explains the failing operation, routes a bounded repair request to Tirion, and verifies the result with the project's checks and SonarQube.

## Current status

This project was started during Night Shift on December 17, 2026. It currently contains a sample API and contract auditor; the unattended Omega workflow, SonarQube integration, and recovery demo are still in progress. No real six-hour run has been recorded; generated scaffold metadata is not run evidence. The first bounded Tirion build attempt fixed the TypeScript errors, while the Omega CLI still reports unresolved capability declarations.

## Intended workflow

1. Inspect the OpenAPI contract and the service's implemented routes.
2. Run contract checks and summarize any mismatch with evidence.
3. Ask Tirion to propose a minimal patch for one reproducible failure.
4. Run the checks and SonarQube quality gate; keep the change pending if either fails.
5. Save each completed workflow step so Omega can resume after a process stop.
6. Produce a morning report that links the finding, patch, verification results, and any human review needed.

The agents must never auto-merge a repair. The intended handoff is a reviewable patch with checks attached.

## Local setup

Requirements: Node.js 22.18 or newer, npm, and Git.

```sh
npm install
npm run typecheck
npm run omega:validate
npm run dev
```

Connect a model with `omega setup` before using model-backed runs. Keep provider keys in local environment/configuration only; never commit them.

Tirion must be the primary coding agent for the remaining implementation and must be connected to SonarQube. The user's Tirion Build default is configured to use hosted Gemini Flash Lite; its bounded repair tool falls back to OpenRouter's catalog-listed Gemma free model, then Mistral, only on quota/rate-limit or unavailable-model errors. Each repair attempt has a local estimated session cap; provider billing is controlled by the provider and can differ from Tirion's estimate. Codex was used for the initial scaffold and project setup; we will record other tools used as development continues.

## Team

This project is being built by the user and Rohan. The shareable brief and current decisions are in [`docs/TEAM_CONTEXT.md`](docs/TEAM_CONTEXT.md). The detailed coding-agent handoff is maintained separately at `~/Downloads/nightwatchhistory.md`.

## Competition requirements

The Night Shift entry must be built primarily with Tirion and run on Omega; the public GitHub repository needs an open-source license, a README, and no secrets. The real workflow must run unattended for six consecutive hours with genuine timestamped logs, recover from a forced stop without repeating finished work, and pass the event SonarQube quality gate without weakening it. The submission also needs a demo video of three minutes or less and the feedback form. See the [official rules](https://www.wemakedevs.org/hackathons/nightshift/rules).
