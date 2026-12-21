#!/usr/bin/env bash
# deploy/now.sh: the owner's ONE command deploy, run on the production host from the git checkout (for example /opt/usam-new).
#   deploy/now.sh                 pick the newest green commit of origin/main and deploy it
#   deploy/now.sh <commit-sha>    deploy that commit (it must have a green verify run and be on origin/main)
#   DRY_RUN=1 deploy/now.sh       steps 1 to 4 of release.sh only (build and the migration test on a copy); nothing goes live, no snapshot is asked
#
# What it does, in this order:
#   1. picks the target: the newest commit of origin/main whose "verify" run on GitHub is green (public API, no token), prints  live sha -> target sha
#   2. asks for the AWS snapshot id (snap-...) and REFUSES to continue without a valid one; it is written to .deploy/snapshots.log
#      (when the aws CLI works here, the snapshot must also be "completed")
#   3. runs deploy/release.sh, which keeps every protection: backup, build, migration test on a copy of the backup, health check, verify, automatic rollback
#   4. after a successful release, when generator code changed since the live release, runs scripts/record-generator-runs.mjs inside the API container
#      (it records the 10,000 seed test result; it never switches a generator on)
#   5. saves the full log in .deploy/now-<time>.log and prints only a short ending: DEPLOY OK or DEPLOY FAILED, the live sha, and what to send back
# It never turns on a feature flag and never edits the database itself. The owner's own snapshot replaces the snapshot step of release.sh (SKIP_SNAPSHOT is
# passed to release.sh only after a valid snapshot id was typed and logged); without an id nothing starts.
# Environment (all optional): GITHUB_REPO, GITHUB_API, NOW_HEALTH_URL, EXPECT_BANDS, API_SERVICE (default usam-kids-api), AWS_BIN (default aws).
set -euo pipefail

# The git checkout below moves this file while bash is still reading it, so run from a copy.
if [ -z "${USAM_NOW_REPO:-}" ]; then
  repo="$(cd "$(dirname "$0")/.." && pwd)"
  copy="$(mktemp)"
  cp "$0" "$copy"
  USAM_NOW_REPO="$repo" USAM_NOW_COPY="$copy" exec bash "$copy" "$@"
fi
# Delete only the copy this script made (never the checkout file, even when USAM_NOW_REPO was already set in the environment).
trap '[ -n "${USAM_NOW_COPY:-}" ] && [ "$0" = "$USAM_NOW_COPY" ] && rm -f "$0"' EXIT
trap '' HUP   # a dropped terminal must not stop a deploy half way
cd "$USAM_NOW_REPO"

state=.deploy
mkdir -p "$state"
stamp="$(date -u +%Y%m%dT%H%M%SZ)"
log="$state/now-$stamp.log"
repo_name="${GITHUB_REPO:-mohamedsaber3108/New_Kids}"
api="${GITHUB_API:-https://api.github.com}"
health_url="${NOW_HEALTH_URL:-http://127.0.0.1:8080/api/health}"   # not HEALTH_URL: that one is the ready check of deploy.sh
service="${API_SERVICE:-usam-kids-api}"
aws_bin="${AWS_BIN:-aws}"
: >"$log"

# Every line goes to the log; only the short lines go to the screen.
note() { echo "$(date -u +%H:%M:%S) $*" >>"$log"; }
show() { echo "$*"; echo "$(date -u +%H:%M:%S) $*" >>"$log"; }
live_sha() { if [ -e "$state/current" ]; then cat "$state/current" 2>/dev/null; else git rev-parse HEAD 2>/dev/null || echo unknown; fi; }
ledger() { echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) ${target:-none} ${snap:-no-snapshot} $1" >>"$state/now-deploys.log"; }
failed() {
  # $1 = why (one line, also in the log)
  note "STOP: $1"
  ledger FAILED
  echo
  echo "Reason: $1"
  echo "Live sha: $(live_sha)"
  echo "Send me: the last 60 lines of the log. Run:  tail -60 $log"
  echo "DEPLOY FAILED"
  exit 1
}
refuse() {
  # nothing was started: no snapshot id, or nothing to deploy
  note "NOT STARTED: $1"
  echo
  echo "Reason: $1"
  echo "Live sha: $(live_sha)"
  echo "DEPLOY NOT STARTED"
  exit 1
}

[ -z "${SKIP_SNAPSHOT:-}" ] || refuse "SKIP_SNAPSHOT is set in your shell. Unset it: this command asks for a real snapshot id instead"
for tool in git curl python3 docker; do command -v "$tool" >/dev/null 2>&1 || refuse "$tool is not installed on this host"; done
dry="${DRY_RUN:-}"

# ---------------------------------------------------------------- 1. the target
git fetch --quiet origin main >>"$log" 2>&1 || refuse "git fetch failed; nothing was changed"
origin_main="$(git rev-parse --verify 'origin/main^{commit}')" || refuse "origin/main is unknown"
runs_url="$api/repos/$repo_name/actions/workflows/ci.yml/runs?branch=main&event=push&status=success&per_page=30"
runs="$(curl -fsS --max-time 30 -H 'Accept: application/vnd.github+json' "$runs_url" 2>>"$log")" || refuse "cannot read the CI status from GitHub; no deploy"
candidates="$(printf '%s' "$runs" | python3 -c '
import json,sys
d=json.load(sys.stdin)
for r in d.get("workflow_runs",[]):
    if r.get("conclusion")=="success" and r.get("head_branch")=="main" and r.get("name")=="verify" and isinstance(r.get("head_sha"),str):
        print(r["head_sha"])
' 2>>"$log")" || refuse "the CI answer from GitHub could not be read; no deploy"

target=""
wanted="${1:-}"
if [ -n "$wanted" ]; then
  case "$wanted" in *[!0-9a-fA-F]*) refuse "pass a commit sha (hex digits), not a name: $wanted" ;; esac
  wanted="$(git rev-parse --verify "${wanted}^{commit}" 2>/dev/null)" || refuse "unknown commit: $1"
fi
for sha in $candidates; do
  case "$sha" in *[!0-9a-f]*) continue ;; esac
  git cat-file -e "${sha}^{commit}" 2>/dev/null || continue
  git merge-base --is-ancestor "$sha" "$origin_main" 2>/dev/null || continue
  if [ -n "$wanted" ] && [ "$sha" != "$wanted" ]; then continue; fi
  target="$sha"
  break
done
[ -n "$target" ] || refuse "no commit${wanted:+ $wanted} on origin/main has a green verify run"

live="$(live_sha)"
case "$live" in
  [0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]*) ;;
  *) refuse "the live release is not known ($state/current is empty or not a commit). Fix that first; nothing was changed" ;;
esac
if [ "$target" = "$live" ]; then
  note "target $target is already live"
  echo "NOTHING TO DEPLOY: $target is already live."
  exit 0
fi
if git merge-base --is-ancestor "$target" "$live" 2>/dev/null; then
  note "target $target is older than live $live"
  echo "NOTHING TO DEPLOY: the commit ($target) is older than the live release ($live). To go back to an older release use: deploy/deploy.sh rollback"
  exit 0
fi
show "live $live -> target $target"

# ---------------------------------------------------------------- 2. the snapshot (not asked in a dry run)
snap=""
if [ -z "$dry" ]; then
  printf 'AWS snapshot id of New_kids (snap-...), taken and Completed: '
  IFS= read -r snap || snap=""
  snap="$(printf '%s' "$snap" | tr -d '[:space:]')"
  case "$snap" in
    snap-[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]|snap-[0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f][0-9a-f]) ;;
    *) snap=""; refuse "a snapshot id like snap-0123456789abcdef0 is needed. Take the snapshot, wait for Completed, then run this again" ;;
  esac
  if command -v "$aws_bin" >/dev/null 2>&1; then
    # With the CLI the snapshot is checked: it exists, it is completed, it is recent, and (when SNAPSHOT_VOLUME_ID is set) it belongs to that volume.
    if aws_out="$("$aws_bin" ec2 describe-snapshots --snapshot-ids "$snap" --query 'Snapshots[0].[State,VolumeId,StartTime]' --output text 2>&1)"; then aws_rc=0; else aws_rc=$?; fi
    note "describe-snapshots ($aws_rc): $aws_out"
    if [ "$aws_rc" -eq 0 ] && [ "$(printf '%s' "$aws_out" | awk '{print NF}')" -ge 3 ]; then
      set -- $aws_out
      snap_state="$1"; snap_volume="$2"; snap_time="$3"
      [ "$snap_state" = "completed" ] || refuse "snapshot $snap is $snap_state, not completed. Wait for Completed, then run this again"
      if [ -n "${SNAPSHOT_VOLUME_ID:-}" ] && [ "$snap_volume" != "$SNAPSHOT_VOLUME_ID" ]; then refuse "snapshot $snap is of volume $snap_volume, not of $SNAPSHOT_VOLUME_ID"; fi
      started_at="$(date -d "$snap_time" +%s 2>/dev/null || echo 0)"
      [ "$started_at" -gt 0 ] && [ $(( $(date +%s) - started_at )) -le 7200 ] || refuse "snapshot $snap was started more than 2 hours ago (or its time is unreadable). Take a fresh one"
      note "snapshot $snap is completed, of volume $snap_volume, started $snap_time"
    elif printf '%s' "$aws_out" | grep -q 'InvalidSnapshot'; then
      refuse "snapshot $snap does not exist in this region (check the id and the region)"
    else
      show "WARNING: the snapshot id was NOT checked (the CLI here cannot read snapshots). I trust the id you typed: $snap"
    fi
  else
    show "WARNING: the snapshot id was NOT checked (no CLI on this host). I trust the id you typed: $snap"
  fi
  echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $target $snap" >>"$state/snapshots.log"
  show "snapshot $snap written to $state/snapshots.log"
fi

# ---------------------------------------------------------------- 3. the release (every protection stays in release.sh)
show "release started; the full log is $log"
if [ -n "$dry" ]; then
  if DRY_RUN=1 SKIP_SNAPSHOT=I_ACCEPT_NO_SNAPSHOT RELEASE_FROM="$live" deploy/release.sh "$target" >>"$log" 2>&1; then
    echo; echo "Nothing went live. Live sha: $(live_sha)"; echo "DRY RUN OK"; exit 0
  fi
  failed "the dry run failed (steps 1 to 4 of release.sh)"
fi
if SKIP_SNAPSHOT=I_ACCEPT_NO_SNAPSHOT RELEASE_FROM="$live" EXPECT_BANDS="${EXPECT_BANDS:-off}" deploy/release.sh "$target" >>"$log" 2>&1; then rc=0; else rc=$?; fi
[ "$rc" -eq 0 ] || failed "release.sh stopped (exit $rc). It restores the previous release when it got that far"

reported="$(curl -fsS --max-time 20 "$health_url" 2>>"$log" | python3 -c 'import json,sys; print(json.load(sys.stdin).get("commit",""))' 2>>"$log" || true)"
[ "$reported" = "$target" ] || failed "the release says OK but /api/health reports '${reported:-nothing}', not $target. Check the site by hand"

# ---------------------------------------------------------------- 4. generator results, only when generator code changed
generators="not needed (no generator code changed)"
changed="$(git diff --name-only "$live" "$target" -- server/engines/generators server/content scripts/record-generator-runs.mjs 2>>"$log")" || changed="unknown"
if [ -n "$changed" ]; then
  if docker compose exec -T "$service" test -f scripts/record-generator-runs.mjs >>"$log" 2>&1; then
    echo "Recording the generator test results: this takes a few minutes..."
    if docker compose exec -T "$service" timeout 900 node scripts/record-generator-runs.mjs >>"$log" 2>&1; then
      generators="recorded: every generator passed its 10,000 seed run (all stay OFF)"
    else
      generators="FAILED: a generator did not pass; it stays OFF (see the log)"
    fi
  else
    generators="skipped: scripts/record-generator-runs.mjs is not in the container"
  fi
fi
note "generators: $generators"

ledger OK
echo
echo "Live sha: $target"
echo "Snapshot: $snap"
echo "Generators: $generators"
echo "Feature flags: untouched"
case "$generators" in
  FAILED*) echo "Send me: the live sha above AND the last 60 lines of the log. Run:  tail -60 $log" ;;
  *) echo "Send me: the words DEPLOY OK and the live sha. (Log: $log)" ;;
esac
echo "DEPLOY OK"
