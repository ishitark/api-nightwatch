#!/usr/bin/env bash
set -uo pipefail

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$repo_root"

env_file="${1:-$repo_root/.env}"
if [[ "$env_file" != /* ]]; then
  env_file="$repo_root/$env_file"
fi
if [[ ! -f "$env_file" ]]; then
  printf 'Environment file not found: %s\n' "$env_file" >&2
  exit 2
fi

stamp="$(date -u +%Y%m%dT%H%M%SZ)"
app_log="runs/pull-the-plug-${stamp}.jsonl"
control_log="runs/pull-the-plug-${stamp}-control.jsonl"
worker_output="runs/pull-the-plug-${stamp}-worker.out"
resume_output="runs/pull-the-plug-${stamp}-resume.out"
mkdir -p runs
umask 077
for path in "$app_log" "$control_log" "$worker_output" "$resume_output"; do
  if [[ -e "$path" ]]; then
    printf 'Refusing to overwrite existing rehearsal evidence: %s\n' "$path" >&2
    exit 2
  fi
done
: > "$control_log"

record() {
  jq -cn \
    --arg timestamp "$(date -u +%Y-%m-%dT%H:%M:%S.%3NZ)" \
    --arg kind "$1" \
    --arg runId "${2:-}" \
    --arg continuationRunId "${3:-}" \
    --arg pid "${4:-}" \
    --arg signal "${5:-}" \
    --arg exitCode "${6:-}" \
    --arg status "${7:-}" \
    '{timestamp:$timestamp,kind:$kind} + (if $runId=="" then {} else {runId:$runId} end) + (if $continuationRunId=="" then {} else {continuationRunId:$continuationRunId} end) + (if $pid=="" then {} else {pid:($pid|tonumber)} end) + (if $signal=="" then {} else {signal:$signal} end) + (if $exitCode=="" then {} else {exitCode:($exitCode|tonumber)} end) + (if $status=="" then {} else {status:$status} end)' \
    >> "$control_log"
}

record rehearsal.started
NIGHTWATCH_RUN_LOG="$app_log" node --env-file="$env_file" --import tsx workflow.ts \
  --pause-after-planner --hold-at-checkpoint > "$worker_output" 2>&1 &
worker_pid=$!
record rehearsal.process_started "" "" "$worker_pid"

deadline=$((SECONDS + 300))
ready=false
while (( SECONDS < deadline )); do
  if rg -q 'Checkpoint is durably saved' "$worker_output"; then
    ready=true
    break
  fi
  if ! kill -0 "$worker_pid" 2>/dev/null; then
    wait "$worker_pid"
    worker_status=$?
    record rehearsal.process_exited "" "" "$worker_pid" "" "$worker_status" "before_checkpoint"
    printf 'Workflow exited before a durable checkpoint (status %s). See %s\n' "$worker_status" "$worker_output" >&2
    exit 1
  fi
  sleep 1
done

if [[ "$ready" != true ]]; then
  kill -TERM "$worker_pid" 2>/dev/null || true
  wait "$worker_pid" 2>/dev/null || true
  record rehearsal.checkpoint_timeout "" "" "$worker_pid" "" "" timeout
  printf 'Timed out waiting for a durable planner checkpoint. See %s\n' "$worker_output" >&2
  exit 1
fi

run_id="$(jq -sr '[.[] | select(.kind=="cli.command.finished" and .status=="waiting")][-1].runId // empty' "$app_log")"
checkpointed="$(jq -sr --arg run "$run_id" 'any(.[]; .runId==$run and .kind=="workflow.checkpointed")' "$app_log")"
if [[ -z "$run_id" || "$checkpointed" != true ]]; then
  kill -TERM "$worker_pid" 2>/dev/null || true
  wait "$worker_pid" 2>/dev/null || true
  record rehearsal.invalid_checkpoint "$run_id" "" "$worker_pid" "" "" invalid
  printf 'The waiting workflow did not have a verified checkpoint.\n' >&2
  exit 1
fi
record rehearsal.checkpoint_observed "$run_id" "" "$worker_pid" "" "" waiting

if ! kill -KILL "$worker_pid"; then
  record rehearsal.kill_failed "$run_id" "" "$worker_pid" SIGKILL
  printf 'Could not stop workflow process %s.\n' "$worker_pid" >&2
  exit 1
fi
record rehearsal.kill_sent "$run_id" "" "$worker_pid" SIGKILL
wait "$worker_pid"
worker_status=$?
record rehearsal.process_exited "$run_id" "" "$worker_pid" SIGKILL "$worker_status" killed
if [[ "$worker_status" -ne 137 ]]; then
  printf 'Expected SIGKILL exit 137, received %s.\n' "$worker_status" >&2
  exit 1
fi

NIGHTWATCH_RUN_LOG="$app_log" node --env-file="$env_file" --import tsx workflow.ts \
  --resume --run-id "$run_id" > "$resume_output" 2>&1
resume_status=$?
resume_state="$(jq -r '.status // empty' "$resume_output" 2>/dev/null)"
continuation_id="$(jq -sr --arg run "$run_id" '[.[] | select(.kind=="cli.command.resumed" and .runId==$run)][-1].continuationRunId // empty' "$app_log")"
planner_repeated="$(jq -sr --arg continuation "$continuation_id" '[.[] | select(.runId==$continuation and .kind=="workflow.step.finished" and .nodeId=="planner")] | length' "$app_log")"
solver_finished="$(jq -sr --arg continuation "$continuation_id" '[.[] | select(.runId==$continuation and .kind=="workflow.step.finished" and .nodeId=="solver")] | length' "$app_log")"
verifier_finished="$(jq -sr --arg continuation "$continuation_id" '[.[] | select(.runId==$continuation and .kind=="workflow.step.finished" and .nodeId=="verifier")] | length' "$app_log")"

record rehearsal.resume_finished "$run_id" "$continuation_id" "" "" "$resume_status" "$resume_state"
if [[ "$resume_status" -ne 0 || "$resume_state" != succeeded || -z "$continuation_id" || "$planner_repeated" -ne 0 || "$solver_finished" -lt 1 || "$verifier_finished" -lt 1 ]]; then
  printf 'Resume verification failed. Inspect %s and %s.\n' "$app_log" "$resume_output" >&2
  exit 1
fi

record rehearsal.verified "$run_id" "$continuation_id" "" "" "0" succeeded
printf 'PASS run=%s continuation=%s kill_exit=%s planner_repeated=%s solver_finished=%s verifier_finished=%s\n' \
  "$run_id" "$continuation_id" "$worker_status" "$planner_repeated" "$solver_finished" "$verifier_finished"
printf 'Omega telemetry: %s\nOperator control: %s\n' "$app_log" "$control_log"
