# USAM Kids — deploy runbook

Last verified: 2026-12-16. This file is the handover from the Kiro agent. The agent does not deploy and does not touch AWS.

## What is ready

- Repository: `https://github.com/mohamedsaber3108/New_Kids`.
- Deploy branch: `main`.
- Current `main` head at the time of writing: `db5d381c70be0b28c1b5e41eb8df6d88f95234da` (T015, PR #72). It includes T001-T015. The deploy command below always takes `origin/main`, so check the head with `git rev-parse origin/main` on the server.
- Current live release: `726c5d29ed5bc850fa10cd6a6f4750d8aeb2592b` (T001-T004 only).
- Migrations on `main`: through 19 (18: mission step progress for T014, 19: versioned CMS content for T015). The release script applies 12 to 19.
- T005, T012, T013, T014 and T015 are merged with documented partials (UI-02 colours, P-34 mission-runtime callers and level-project link, T014 batch 1 of 4 activity types, T015 schema-aware editor, band preview and pillar level). The site still works; the unfinished parts are not visible as completed features.

## Before you start

1. Take an AWS snapshot of the `New_kids` instance volume from the EC2 console. Wait until it says `Completed`. Note the snapshot id.
2. Migration 19 adds a table and two columns to `learning_sessions`. The release script tests it on a copy first. To undo it, restore the backup the script takes; rolling migration 19 back loses any CMS content authored after the deploy.
3. No new secrets, ports, security groups or DNS records are needed. The site keeps ports 80/443. Do not open new inbound ports.
4. The server does not need the AWS CLI when you take the snapshot by hand. The commands below use `SKIP_SNAPSHOT=I_ACCEPT_NO_SNAPSHOT` only because you took the snapshot manually.

## 1. SSH

```bash
ssh ubuntu@ip-172-31-6-213
```

## 2. Pull, build, migrate and restart

Run this whole block on the server. It fetches `origin/main`, checks out that exact commit, takes a verified SQLite backup, builds the new images, tests the migrations on a copy, switches the containers, and runs the release checks. It stops on failure.

```bash
cd /opt/usam-new
sudo env SKIP_SNAPSHOT=I_ACCEPT_NO_SNAPSHOT bash -c '
set -euo pipefail
LIVE="$(git rev-parse HEAD)"
git fetch --quiet --tags origin
TARGET="$(git rev-parse origin/main)"
echo "live before: $LIVE"
echo "target:      $TARGET"
git checkout --quiet --detach "$TARGET"
RELEASE_FROM="$LIVE" deploy/release.sh "$TARGET" 2>&1 | tee .deploy/release-real.log
'
```

There is no separate `npm install` step: the Docker build runs `npm ci` inside the image. The release script applies migrations 12 to 19 on a copy first, then on the live database, and restarts the containers through Docker Compose.

## 3. Verify the site is live

The release script prints `VERIFY RESULT` and `RELEASE OK`. Then run:

```bash
cd /opt/usam-new && sudo docker compose exec -T usam-kids-api node server/verify-release.mjs
curl -fsS http://127.0.0.1/api/health && echo
```

Open `https://kids.usamif.com` in a browser and check the landing page, sign-in and one world page.

## 4. Record the deploy

Add a row to `docs/execution/DEPLOY_LOG.md` in the repo with the date, target SHA, your snapshot id and the result. Commit it on a branch and open a PR.

## Rollback

If verification fails, the release script restores the previous containers automatically. If you need to roll back by hand:

```bash
cd /opt/usam-new && sudo deploy/deploy.sh rollback
```

If the database itself is damaged, stop the containers and restore the AWS snapshot you took in step 1, or restore the verified SQLite backup printed by the release script (`/data/backup-<timestamp>.sqlite` and `./backups/`).

## What is not in this deploy

- T014 (batch 1 activity registry and mission runtime). It is on `kit/t014-p-34`, unmerged. Do not deploy that branch.
- T015-T076. Not started.
- UI-02 colours and fonts (needs your D-UI-1 choice).
- Level-project completion and the pedagogy caller (both wait for P-34).
- T014 batch 2-4, 66 activity types total.

## Manual items

- D-UI-1: choose the kit palette and Baloo fonts, or keep the live green look and move it into the kit tokens.
- D36: GPU spend for the content factory, yes/no and a monthly cap. Until then the factory uses a mock gateway.
- D42: wheelchair companion, yes/no.
- Add the UI gate CI job from `docs/execution/ci-ui-gate.yml.txt` to `.github/workflows/ui-gate.yml`; the agent token has no workflow scope.
- Rotate the AWS keys that were shared in chat, if that is still outstanding.
