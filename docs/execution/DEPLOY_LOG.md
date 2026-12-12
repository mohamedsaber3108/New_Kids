# DEPLOY_LOG

One row per production deploy. A fresh AWS snapshot id is required before each deploy.

| date (UTC) | task | merged sha | snapshot id | result | rollback |
|---|---|---|---|---|---|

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

## Merged, not deployed
Release 2026-12-12 (`docs/execution/RELEASE_2026-12-12.md`) deploys all rows below in one go with `deploy/release.sh`.
| task | merged sha | flag | migrations | note |
|---|---|---|---|---|
| T001 | 6817a31 | EXPERIENCE_BANDS (off) | 8 | the owner turns the flag on only after looking at the site |
| T002 | a0c3d6c | none | 9 | learning event table, new writes, admin summary |
| T003 | 517e186 | none | 10 | skill map, content map, `GET /api/skills/map` |
| T004 | 91596e9 | none | 11 | levels, legacy map, two read-only routes, staff gate fix |
| release tools | see the release report | none | none | `deploy/release.sh`, `server/upgrade-check.mjs`, `server/verify-release.mjs` |
