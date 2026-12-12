#!/usr/bin/env bash
# One command release for the production host (run from the git checkout, for example /opt/usam-new).
#   deploy/release.sh <commit-sha>                 the real release
#   DRY_RUN=1 deploy/release.sh <commit-sha>       steps 1 to 4 only: nothing goes live, the checkout is put back
# Steps, each one stops the release on failure (the live site is untouched until step 5):
#   1. checks (docker, git, aws, .env mode, snapshot volume id, clean tree, free disk and memory, one release at a time)
#   2. a fresh verified backup of the live database
#   3. builds the new images WITHOUT starting them
#   4. runs the new migrations on a COPY of that backup and checks nothing is lost (server/upgrade-check.mjs)
#   5. deploy/deploy.sh: another backup, an EBS snapshot, start, health check, automatic rollback if unhealthy
#   6. server/verify-release.mjs inside the container; if it fails, deploy/deploy.sh rollback runs by itself
# Nothing here turns a feature flag on. Flags stay OFF; the owner turns each one on after checking the site.
# The first time, the checkout is moved to the new commit by hand to bring this script in. Then name the release that is
# live: RELEASE_FROM=<live sha> deploy/release.sh <commit-sha>. Later releases need no RELEASE_FROM.
# Environment: SNAPSHOT_VOLUME_ID (required), EXPECT_BANDS=on|off (what the flag EXPERIENCE_BANDS should be after the release, default off),
#              VERIFY_REQUIRE_ADMIN=1 (a failed admin sign-in also fails the release), SKIP_SNAPSHOT=I_ACCEPT_NO_SNAPSHOT.
set -euo pipefail

# The git checkout below can replace this file while bash is still reading it, so run from a copy.
if [ -z "${USAM_RELEASE_REPO:-}" ]; then
  repo="$(cd "$(dirname "$0")/.." && pwd)"
  copy="$(mktemp)"
  cp "$0" "$copy"
  USAM_RELEASE_REPO="$repo" exec bash "$copy" "$@"
fi
trap 'rm -f "$0"' EXIT
cd "$USAM_RELEASE_REPO"
trap '' HUP   # a dropped terminal must not stop a release half way

die() { echo "release: STOP: $*" >&2; exit 1; }
say() { echo "release: $*"; }

current=""
restore_checkout() {
  rc=$?
  if [ "$rc" -ne 0 ] && [ -n "$current" ]; then
    git checkout --quiet --detach "$current" 2>/dev/null || true
  fi
  rm -f "$0"
  exit "$rc"
}
trap restore_checkout EXIT

target_ref="${1:-}"
[ -n "$target_ref" ] || die "usage: deploy/release.sh <commit-sha>"
case "$target_ref" in *[!0-9a-fA-F]*) die "pass a commit sha (hex digits), not a name: $target_ref" ;; esac

# 1. checks
for tool in docker git curl flock; do command -v "$tool" >/dev/null 2>&1 || die "$tool is not installed"; done
docker compose version >/dev/null 2>&1 || die "docker compose is not available"
mkdir -p .deploy
exec 9>.deploy/lock
flock -n 9 || die "another release or deploy is running (lock: .deploy/lock)"
[ -f .env ] || die ".env is missing"
perm="$(stat -c %a .env)"; { [ "$perm" = "600" ] || [ "$perm" = "400" ]; } || die ".env must be chmod 600 (is $perm)"
[ -z "$(git status --porcelain --untracked-files=no)" ] || die "the working tree has local changes"
git fetch --quiet --tags origin
target="$(git rev-parse --verify "${target_ref}^{commit}" 2>/dev/null)" || die "unknown commit: $target_ref"
head="$(git rev-parse HEAD)"
if [ -n "${RELEASE_FROM:-}" ]; then
  current="$(git rev-parse --verify "${RELEASE_FROM}^{commit}" 2>/dev/null)" || die "RELEASE_FROM is not a commit: $RELEASE_FROM"
else
  current="$head"
  if [ -s .deploy/current ] && [ "$(cat .deploy/current)" != "$head" ]; then
    die "the checkout ($head) is not the live release ($(cat .deploy/current)); name the live one: RELEASE_FROM=$(cat .deploy/current) deploy/release.sh $target"
  fi
fi
export RELEASE_FROM="$current"

# Is there an API container? A stopped one is NOT a first install: stop and say so.
existing="$(docker compose ps -aq usam-kids-api 2>/dev/null || true)"
running="$(docker compose ps -q usam-kids-api 2>/dev/null || true)"
if [ -n "$existing" ] && [ -z "$running" ]; then
  die "the API container exists but is not running. Start it (docker compose up -d), check /api/health/ready, then run this again. Nothing was changed."
fi
if [ -n "$running" ]; then
  if [ "${SKIP_SNAPSHOT:-}" != "I_ACCEPT_NO_SNAPSHOT" ]; then
    [ -n "${SNAPSHOT_VOLUME_ID:-}" ] || die "SNAPSHOT_VOLUME_ID is not set (export it first); no snapshot, no release"
    command -v aws >/dev/null 2>&1 || die "aws CLI is missing"
  fi
  free_kb="$(df -Pk . | awk 'NR==2 {print $4}')"
  [ "${free_kb:-0}" -gt 2000000 ] || die "less than 2 GB free on this disk"
fi
say "live (to restore on failure)  $current"
say "target                        $target"
[ "$current" != "$target" ] || say "target is the live release; the release will rebuild and re-check it"

if [ -n "$running" ]; then
  # 2. backup
  say "step 2: backup"
  out="$(BACKUP_DIR="${BACKUP_DIR:-./backups}" deploy/backup.sh)"
  echo "$out"
  latest="$(printf '%s\n' "$out" | sed -n 's/^backup: wrote //p' | tail -1)"
  [ -n "$latest" ] && [ -f "$latest" ] || die "the backup file was not found"
  say "backup file: $latest"
  size_kb="$(du -k "$latest" | cut -f1)"
  mem_kb="$(awk '/MemAvailable/ {print $2}' /proc/meminfo 2>/dev/null || echo 0)"
  if [ "${mem_kb:-0}" -gt 0 ] && [ $((size_kb * 3)) -gt "$mem_kb" ]; then
    die "the upgrade check copies the database into memory (/tmp is a tmpfs): ${size_kb} KB x 3 is more than the ${mem_kb} KB free. Free memory first."
  fi

  # 3. build the new images (nothing starts)
  say "step 3: build $target (the live site keeps running)"
  git checkout --quiet --detach "$target"
  docker compose build || die "the build failed; the live site was not touched"

  # 4. migrations on a copy of the backup
  say "step 4: run the new migrations on a copy of the backup"
  docker compose run --rm --no-deps -T --user root -v "$(cd "$(dirname "$latest")" && pwd):/backups:ro" usam-kids-api node server/upgrade-check.mjs "/backups/$(basename "$latest")" </dev/null \
    || die "the upgrade check failed; the live site was not touched"
  if [ "${DRY_RUN:-}" = "1" ]; then
    git checkout --quiet --detach "$current"
    say "DRY RUN OK: steps 1 to 4 passed for $target. Nothing went live; the checkout is back on $current."
    exit 0
  fi
else
  say "no API container found: this looks like a first install, so steps 2 to 4 are skipped"
fi

# 5. deploy (it makes its own backup and snapshot, checks health, and rolls back by itself)
say "step 5: deploy"
deploy/deploy.sh "$target" || die "deploy.sh stopped (read its lines above: it either restored the previous release, or failed before anything changed, for example at the snapshot)"

# 6. verify inside the container
say "step 6: verify the release"
sleep 5
if docker compose exec -T -e EXPECT_BANDS="${EXPECT_BANDS:-off}" -e VERIFY_REQUIRE_ADMIN="${VERIFY_REQUIRE_ADMIN:-}" usam-kids-api node server/verify-release.mjs; then
  say "RELEASE OK: $target is live. Feature flags are untouched."
  [ ! -f .deploy/snapshots.log ] || say "snapshot: $(tail -1 .deploy/snapshots.log)"
  say "next: add a row to docs/execution/DEPLOY_LOG.md (date, sha, snapshot id, result)"
else
  say "the verification FAILED: rolling back"
  deploy/deploy.sh rollback || die "the rollback also failed; the site may be down. Check: cat .deploy/current; docker compose ps; docker compose logs usam-kids-api"
  die "rolled back to the previous release after a failed verification"
fi
