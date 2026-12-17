#!/usr/bin/env bash
# Automatic release, run by a systemd timer on the production host (nightly 03:00 Africa/Cairo). See docs/execution/AUTO_DEPLOY_SETUP.md.
# Production PULLS: nothing outside the host connects in. No SSH key, no server secret in GitHub, no inbound port, no runner.
#
# It takes the newest origin/main commit whose "verify" run on GitHub succeeded (public API, no token), skips if that
# commit is already live or older than the live one, then runs the existing deploy/release.sh. Every protection stays in
# release.sh and deploy.sh: backup, migration test on a copy, EBS snapshot (no snapshot, no deploy), health check,
# automatic rollback. This script never turns on SKIP_SNAPSHOT and refuses to run if it is set.
# A commit that failed is written to .deploy/auto-failed and is never tried again.
#
# Off switch: AUTO_RELEASE=off in the environment, or the file .deploy/auto-release.off, or disable the timer.
# DRY_RUN=1 runs steps 1 to 4 of release.sh only (nothing goes live) and records nothing as failed.
# Environment: SNAPSHOT_VOLUME_ID (required), GITHUB_REPO (default mohamedsaber3108/New_Kids), GITHUB_API (default https://api.github.com),
#              HEALTH_URL (default http://127.0.0.1:8080/api/health), EXPECT_BANDS (passed to release.sh).
set -euo pipefail

repo="$(cd "$(dirname "$0")/.." && pwd)"
cd "$repo"
state=.deploy
mkdir -p "$state"
repo_name="${GITHUB_REPO:-mohamedsaber3108/New_Kids}"
api="${GITHUB_API:-https://api.github.com}"
health_url="${HEALTH_URL:-http://127.0.0.1:8080/api/health}"

note() { echo "auto-release: $*"; echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $*" >>"$state/auto-release.log"; }
skip() { note "skip: $*"; exit 0; }
stop() { note "STOP: $*"; exit 1; }

# Off switch first: nothing else is read or changed.
[ "${AUTO_RELEASE:-on}" != "off" ] || skip "AUTO_RELEASE=off"
[ ! -e "$state/auto-release.off" ] || skip "the off switch file $state/auto-release.off exists"

# No snapshot, no deploy. The snapshot itself is taken by deploy/deploy.sh; here we refuse to start without it being possible.
[ -z "${SKIP_SNAPSHOT:-}" ] || stop "SKIP_SNAPSHOT is set. The automatic release never skips the snapshot"
[ -n "${SNAPSHOT_VOLUME_ID:-}" ] || stop "SNAPSHOT_VOLUME_ID is not set; no snapshot, no deploy"
for tool in git curl python3 flock aws; do command -v "$tool" >/dev/null 2>&1 || stop "$tool is not installed"; done

exec 8>"$state/auto-release.lock"
flock -n 8 || skip "another automatic release is running"

git fetch --quiet origin main || stop "git fetch failed; nothing was changed"
origin_main="$(git rev-parse --verify origin/main^{commit})" || stop "origin/main is unknown"

# The newest successful "verify" run of the main branch (a run is green only when every job in it is green).
runs_url="$api/repos/$repo_name/actions/workflows/ci.yml/runs?branch=main&event=push&status=success&per_page=30"
runs="$(curl -fsS --max-time 30 -H 'Accept: application/vnd.github+json' "$runs_url")" || stop "cannot read the CI status from GitHub; no deploy"
candidates="$(printf '%s' "$runs" | python3 -c '
import json,sys
d=json.load(sys.stdin)
for r in d.get("workflow_runs",[]):
    if r.get("conclusion")=="success" and r.get("head_branch")=="main" and r.get("name")=="verify" and isinstance(r.get("head_sha"),str):
        print(r["head_sha"])
')" || stop "the CI answer from GitHub could not be read; no deploy"

target=""
for sha in $candidates; do
  case "$sha" in *[!0-9a-f]*) continue ;; esac
  git cat-file -e "${sha}^{commit}" 2>/dev/null || continue
  git merge-base --is-ancestor "$sha" "$origin_main" 2>/dev/null || continue
  target="$sha"
  break
done
[ -n "$target" ] || skip "no commit on origin/main has a successful verify run"

live="$(cat "$state/current" 2>/dev/null || git rev-parse HEAD)"
[ "$target" != "$live" ] || skip "$target is already live"
if git merge-base --is-ancestor "$target" "$live" 2>/dev/null; then skip "$target is older than the live release $live"; fi
if [ -f "$state/auto-failed" ] && grep -q "^$target " "$state/auto-failed"; then skip "$target failed before and is not retried"; fi

note "live $live"
note "target $target (newest commit with a successful verify run)"
if deploy/release.sh "$target"; then rc=0; else rc=$?; fi

if [ "${DRY_RUN:-}" = "1" ]; then
  [ "$rc" -eq 0 ] && note "DRY RUN OK for $target" || note "DRY RUN FAILED for $target (exit $rc); not recorded as failed"
  exit "$rc"
fi

if [ "$rc" -ne 0 ]; then
  echo "$target $(date -u +%Y-%m-%dT%H:%M:%SZ) release.sh exit $rc" >>"$state/auto-failed"
  stop "release of $target failed (exit $rc). The release script restored the previous release when it got that far. This commit is not tried again"
fi

# Confirm from the running service which commit is live (the same value anyone can read at /api/health).
reported="$(curl -fsS --max-time 20 "$health_url" 2>/dev/null | python3 -c 'import json,sys; print(json.load(sys.stdin).get("commit",""))' 2>/dev/null || true)"
snap="$(tail -1 "$state/snapshots.log" 2>/dev/null | awk '{print $3}')"
if [ "$reported" = "$target" ]; then
  echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) $target ${snap:-no-snapshot-id} RELEASE OK" >>"$state/auto-deploys.log"
  note "RELEASE OK: $target is live (health reports it). snapshot ${snap:-unknown}"
else
  note "WARNING: release OK but /api/health reports '${reported:-nothing}', not $target. Check the site by hand"
  exit 1
fi
