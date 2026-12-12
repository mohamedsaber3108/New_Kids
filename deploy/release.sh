#!/usr/bin/env bash
# One command release for the production host (run from the git checkout, for example /opt/usam-new).
#   deploy/release.sh <commit-sha>
# The first time, the checkout is moved to the new commit by hand to bring this script in. Then name the release that is
# live: RELEASE_FROM=<live sha> deploy/release.sh <commit-sha>. Later releases need no RELEASE_FROM.
# Steps, each one stops the release on failure (the live site is untouched until step 5):
#   1. checks (docker, git, aws, .env mode, snapshot volume id, clean tree, free disk)
#   2. a fresh verified backup of the live database
#   3. builds the new images WITHOUT starting them
#   4. runs the new migrations on a COPY of that backup and checks nothing is lost (server/upgrade-check.mjs)
#   5. deploy/deploy.sh: another backup, an EBS snapshot, start, health check, automatic rollback if unhealthy
#   6. server/verify-release.mjs inside the container; if it fails, deploy/deploy.sh rollback runs by itself
# Nothing here turns a feature flag on. Flags stay OFF; the owner turns each one on after checking the site.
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

die() { echo "release: STOP: $*" >&2; exit 1; }
say() { echo "release: $*"; }

target_ref="${1:-}"
[ -n "$target_ref" ] || die "usage: deploy/release.sh <commit-sha>"
case "$target_ref" in *[!0-9a-fA-F]*) die "pass a commit sha (hex digits), not a name: $target_ref" ;; esac

# 1. checks
for tool in docker git curl; do command -v "$tool" >/dev/null 2>&1 || die "$tool is not installed"; done
docker compose version >/dev/null 2>&1 || die "docker compose is not available"
[ -f .env ] || die ".env is missing"
perm="$(stat -c %a .env)"; { [ "$perm" = "600" ] || [ "$perm" = "400" ]; } || die ".env must be chmod 600 (is $perm)"
[ -z "$(git status --porcelain --untracked-files=no)" ] || die "the working tree has local changes"
git fetch --quiet --tags origin
target="$(git rev-parse --verify "${target_ref}^{commit}" 2>/dev/null)" || die "unknown commit: $target_ref"
current="${RELEASE_FROM:-$(git rev-parse HEAD)}"
if [ -n "${RELEASE_FROM:-}" ]; then
  current="$(git rev-parse --verify "${RELEASE_FROM}^{commit}" 2>/dev/null)" || die "RELEASE_FROM is not a commit: $RELEASE_FROM"
  export RELEASE_FROM="$current"
fi
running=""; [ -z "$(docker compose ps -q usam-kids-api 2>/dev/null)" ] || running=yes
if [ -n "$running" ]; then
  [ "${SKIP_SNAPSHOT:-}" = "I_ACCEPT_NO_SNAPSHOT" ] || { [ -n "${SNAPSHOT_VOLUME_ID:-}" ] || die "SNAPSHOT_VOLUME_ID is not set (export it first); no snapshot, no release"; command -v aws >/dev/null 2>&1 || die "aws CLI is missing"; }
  free_kb="$(df -Pk . | awk 'NR==2 {print $4}')"
  [ "${free_kb:-0}" -gt 2000000 ] || die "less than 2 GB free on this disk"
fi
say "current  $current"
say "target   $target"
[ "$current" != "$target" ] || say "target is already checked out; the release will rebuild and re-check it"

if [ -n "$running" ]; then
  # 2. backup
  say "step 2: backup"
  BACKUP_DIR="${BACKUP_DIR:-./backups}" deploy/backup.sh
  latest="$(ls -1t "${BACKUP_DIR:-./backups}"/backup-*.sqlite | head -1)"
  [ -n "$latest" ] || die "no backup file found"
  say "backup file: $latest"

  # 3. build the new images (nothing starts)
  say "step 3: build $target (the live site keeps running)"
  git checkout --quiet --detach "$target"
  docker compose build || { git checkout --quiet --detach "$current"; die "the build failed; the live site was not touched"; }

  # 4. migrations on a copy of the backup
  say "step 4: run the new migrations on a copy of the backup"
  if ! docker compose run --rm --no-deps --user root -v "$(cd "$(dirname "$latest")" && pwd):/backups:ro" usam-kids-api node server/upgrade-check.mjs "/backups/$(basename "$latest")"; then
    git checkout --quiet --detach "$current"
    die "the upgrade check failed; the live site was not touched"
  fi
else
  say "no running API found: this looks like a first install, so steps 2 to 4 are skipped"
fi

# 5. deploy (it makes its own backup and snapshot, checks health, and rolls back by itself)
say "step 5: deploy"
export RELEASE_FROM="$current"
deploy/deploy.sh "$target" || die "deploy failed; deploy.sh restored the previous release (see above)"

# 6. verify inside the container
say "step 6: verify the release"
sleep 5
if docker compose exec -T usam-kids-api node server/verify-release.mjs; then
  say "RELEASE OK: $target is live. Feature flags are untouched (all new ones are OFF)."
  [ ! -f .deploy/snapshots.log ] || say "snapshot: $(tail -1 .deploy/snapshots.log)"
  say "next: add a row to docs/execution/DEPLOY_LOG.md (date, sha, snapshot id, result)"
else
  say "the verification FAILED: rolling back"
  deploy/deploy.sh rollback || die "the rollback also failed; investigate now: docker compose logs usam-kids-api"
  die "rolled back to the previous release after a failed verification"
fi
