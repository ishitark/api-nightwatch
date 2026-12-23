# Night Shift demo plan (2:45 maximum)

Record one continuous screen capture with narration. Keep the raw JSONL log, the exact Git commit, the SonarQube Cloud project page, and the recovery rehearsal available to open. Do not present a planned or simulated event as a completed result. Replace every bracketed cue with evidence from the final submission revision before recording.

## Timed run of show

| Time | Screen and action | Narration |
|---|---|---|
| 0:00–0:15 | Title card, public repo, one-line workflow diagram: contract/Sonar finding → Omega Planner → Tirion Solver → Omega Verifier. | “API Nightwatch watches customer-support API contracts overnight. Omega coordinates the work; Tirion proposes a bounded patch; SonarQube and the contract checks verify it.” |
| 0:15–0:45 | Show Tirion in the API Nightwatch project, then the passing SonarQube Cloud analysis for public `main` commit `427f04d`. If also showing target PR #1, label it as a separate short repair against `call-assist-lab`. | “Tirion was the primary coding agent for API Nightwatch. The submitted main revision has a passing SonarQube gate. Separately, this short target-repair example produced draft PR #1 in the sample API repo; it is not the December 22 watch repair.” |
| 0:45–1:15 | Show the final repair-enabled Omega run log and its verifier entries. Keep the Sonar `unknown` / `passed=false` / `current=false` result visible, then show that cycles 2–6 declined edits because the target was dirty. | “The December 22 watch ran for six hours. Tirion recorded a repair in cycle 1 and the contract verifier found no drift. Sonar did not verify a passing gate for that repaired revision, and later cycles safely declined to edit the dirty worktree. The log records these limits.” |
| 1:15–1:45 | Show the prior completed six-hour log and morning report, then the final repair-enabled log. Show start/end timestamps, cycle results, and the human-review note. | “This earlier six-hour read-only run completed six cycles. The later repair-enabled run also completed six hours, with six successful workflow exits. The logs distinguish the actual repair from the cycles that made no further changes.” |
| 1:45–2:20 | Run `./scripts/recovery-rehearsal.sh` in a separate checkout. Show the checkpoint, the actual `SIGKILL`, exit code 137 in the operator-control log, the same parent run ID resuming, and Solver/Verifier finishing without Planner repeating. | “For the pull-the-plug check, I stopped this separate test run after Planner checkpointed. Omega resumed the same run at Solver, and the log confirms Planner did not run again.” |
| 2:20–2:45 | End on README quickstart, public repo, Sonar project, and submission link. | “API Nightwatch leaves a reviewable patch, verifiable checks, and a clear morning hand-off. The source, run log, recovery evidence, and setup steps are public here.” |

## Capture gates

- Keep the final cut at or below 2:45 to leave editing margin under the three-minute limit.
- Show the passing SonarQube Cloud analysis for the exact public `main` revision submitted. If showing target PR #1, explicitly identify it as separate short-run evidence against `call-assist-lab`; do not imply the December 22 repaired target revision passed Sonar.
- Use the public commit SHA shown by the final GitHub and Sonar pages. Recheck the main-branch quality gate after any merge.
- Run the recovery rehearsal only in a separate checkout, never against the qualifying watch. Keep Omega's JSONL telemetry and the operator-control log separate; show both the recorded kill and the resumed run.
- Capture the six-hour watch only after the final log contains a finished event, six completed cycles, zero recorded failures, and at least six elapsed hours. A log cannot independently prove that the machine was untouched; describe only what the video and surrounding evidence establish.
- Use a separate short run for the recorded pull-the-plug demonstration. Never interrupt the qualifying six-hour run to film.
- Keep credentials, private prompts, personal account details, and local environment files off screen. Show only redacted logs and public project pages.
- If any planned step fails, leave the failure visible or explain it accurately; do not splice in a success from a different commit or run without labeling it.
