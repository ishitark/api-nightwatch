# Night Shift demo plan (2:45 maximum)

Record one continuous screen capture with narration. Keep the raw JSONL log, the exact Git commit, the SonarQube Cloud project page, and the recovery rehearsal available to open. Do not present a planned or simulated event as a completed result. Replace every bracketed cue with evidence from the final submission revision before recording.

## Timed run of show

| Time | Screen and action | Narration |
|---|---|---|
| 0:00–0:15 | Title card, public repo, one-line workflow diagram: contract/Sonar finding → Omega Planner → Tirion Solver → Omega Verifier. | “API Nightwatch watches customer-support API contracts overnight. Omega coordinates the work; Tirion proposes a bounded patch; SonarQube and the contract checks verify it.” |
| 0:15–0:45 | Open the repair in Tirion, then show the SonarQube Cloud pull-request analysis and passing gate for the same repository and commit. | “Omega handed this evidence-backed issue to Tirion for a bounded repair. SonarQube analyzed commit [SHA], and its gate passed before the patch could be approved.” |
| 0:45–1:15 | Run one repair-enabled Omega workflow against the documented target. Show Planner evidence, Tirion hand-off, Verifier results, and the exact target revision. | “The Planner selects one evidence-backed contract or Sonar issue. Tirion gets a narrow file-and-finding request. The Verifier reruns the contract, tests, and exact-revision Sonar gate. A human still reviews the patch.” |
| 1:15–1:45 | Show the six-hour watch log and the final morning report. Scroll through start/end timestamps, hourly cycle results, failures if any, and the report’s human-review line. | “This is the completed unattended run: [start], [end], [duration], [cycle count], [failure count]. Here is the report generated from its log. It records what happened and what still needs human attention.” |
| 1:45–2:20 | Run `./scripts/recovery-rehearsal.sh` in a separate checkout. Show the checkpoint, the actual `SIGKILL`, exit code 137 in the operator-control log, the same parent run ID resuming, and Solver/Verifier finishing without Planner repeating. | “For the pull-the-plug check, I stopped this separate test run after Planner checkpointed. Omega resumed the same run at Solver, and the log confirms Planner did not run again.” |
| 2:20–2:45 | End on README quickstart, public repo, Sonar project, and submission link. | “API Nightwatch leaves a reviewable patch, verifiable checks, and a clear morning hand-off. The source, run log, recovery evidence, and setup steps are public here.” |

## Capture gates

- Keep the final cut at or below 2:45 to leave editing margin under the three-minute limit.
- Show the SonarQube Cloud pull-request analysis for the exact commit Tirion changed. Vortex is not enabled for the current organization and is not an eligibility requirement; do not imply it ran.
- Use the final public commit SHA throughout the Tirion, CI, and Sonar shots. Recheck the main-branch quality gate after any merge.
- Run the recovery rehearsal only in a separate checkout, never against the qualifying watch. Keep Omega's JSONL telemetry and the operator-control log separate; show both the recorded kill and the resumed run.
- Capture the six-hour watch only after the final log contains a finished event, six completed cycles, zero recorded failures, and at least six elapsed hours. A log cannot independently prove that the machine was untouched; describe only what the video and surrounding evidence establish.
- Use a separate short run for the recorded pull-the-plug demonstration. Never interrupt the qualifying six-hour run to film.
- Keep credentials, private prompts, personal account details, and local environment files off screen. Show only redacted logs and public project pages.
- If any planned step fails, leave the failure visible or explain it accurately; do not splice in a success from a different commit or run without labeling it.
