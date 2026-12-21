# DEPLOY_LOG

One row per production deploy. A fresh AWS snapshot id is required before each deploy.

| date (UTC) | task | merged sha | snapshot id | result | rollback |
|---|---|---|---|---|---|
| 2026-12-15 02:05 | T001-T004 + release tools | 726c5d29ed5bc850fa10cd6a6f4750d8aeb2592b | manual console snapshot by the owner (id not recorded; script ran with SKIP_SNAPSHOT) | RELEASE OK, verify 14 passed 0 failed, flag EXPERIENCE_BANDS OFF | `sudo deploy/deploy.sh rollback` to b7e5c5a99d69f53bfc7f2f04aba759369242e3c1 |
| 2026-12-20 22:18 | T005 to T018 (partial where OPEN_GAPS.md says so), CI repair, auto deploy scripts | b8acd1afdae7fa98c94686721037f36a256a92ab | manual AWS snapshot by the owner, taken first (id not recorded here) | RELEASE OK, verify 14 passed 0 failed, migrations 12 to 24 applied, all flags OFF. Reported by the owner; the agent cannot reach the server | `sudo deploy/deploy.sh rollback` to 726c5d29ed5bc850fa10cd6a6f4750d8aeb2592b; data: restore the snapshot |

## Comparison: deploy/deploy.sh vs kit/10_GUARDRAILS/deploy_runbook.md vs DEPLOYMENT_RUNBOOK.md (2026-12-09, main 75aee12)

| Requirement | deploy.sh before this PR | After this PR |
|---|---|---|
| Fresh AWS snapshot first | Missing. Only a SQLite file backup (`deploy/backup.sh`). | `aws ec2 create-snapshot` of `SNAPSHOT_VOLUME_ID`; id printed and appended to `.deploy/snapshots.log`. Fails closed. Skipped only on the first deploy or with `SKIP_SNAPSHOT=I_ACCEPT_NO_SNAPSHOT`. |
| File backup with integrity check | Yes (`backup.sh`). | Unchanged. |
| Health check after start | Yes, `/api/health/ready`, 60 s. | Unchanged. |
| Automatic rollback on failed health | Yes, back to the previous commit. | Unchanged. |
| Manual rollback command | Yes, `deploy.sh rollback`. | Unchanged. |
| Data rollback | Restore backup (runbook section 6). | Also: restore the snapshot volume. |
| Blue/green switch | No. In-place `docker compose up -d`. | No, by design. See below. |
| 15-minute error watch | No. | Not scripted. Done by hand in Admin, Operations. |
| Flags OFF by default | Not a script job. | Not a script job (checked per task by kiro_checker). |

Blue/green is not implemented. The app is one SQLite file on one Docker volume (`kids-data`) with WAL mode. A second live copy
(green) on the same volume would give two writers. The in-place deploy has about 30 seconds of downtime and rolls back on its own.
Changing this needs a decision (shared Postgres, or a short maintenance step). Default taken: in-place plus snapshot plus auto rollback. Owner may change.

Where deploys can run: this Kiro host (`ip-172-31-43-214`) has no Docker, no `/opt/usam-new`, and its role cannot call
`ec2:DescribeInstances`. It cannot reach production or take snapshots. A deploy needs the production host, with the aws CLI,
an instance role allowed `ec2:CreateSnapshot`, and `SNAPSHOT_VOLUME_ID` set. Until then each merged task is queued here.

## Automatic deploys
When the nightly auto release is on (`docs/execution/AUTO_DEPLOY_SETUP.md`), each deploy is a row in `.deploy/auto-deploys.log` on the server (date, sha, snapshot id, result) and `/api/health` shows the live `commit`. The agent confirms the live sha from outside and writes it here. Until the owner enables the timer, nothing deploys by itself.

## Merged, not deployed

Live is `b8acd1a` (T001 to T018, deployed by the owner on 2026-12-20, see the table above). Merged and waiting for the next deploy: T019 (PR 85, `9f3890e`: generator framework, 8 math generators, practice route behind a flag OFF, migration 25). T020 when it merges (3 coding generators, `deploy/now.sh`). The owner is asked to deploy only at a phase end, after 5 merged tasks, or for a security or live-bug fix. Partial tasks: see OPEN_GAPS.md.
