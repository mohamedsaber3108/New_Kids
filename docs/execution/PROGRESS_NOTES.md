## Morning summary (updated after every task)

**State:** T001 to T004 are merged and live on the server (release 726c5d2). T005 (UI quality gate and landing) is in progress: UI-00 merged (#57), UI-01 built and under review, UI-02 to UI-05 not started. Tasks T006 to T076 are not started.

**Honest limit:** each task needs a write, three reviews and about 40 minutes of CI before it can be merged. In one night the agent can finish only a handful of tasks, not 71. This file shows exactly how far it got.

## Needs from me
| What | Where it is used | What to provide |
|---|---|---|
| CI job for the UI gate | `docs/execution/ci-ui-gate.yml.txt` | Add it as `.github/workflows/ui-gate.yml` (the agent token has no workflow scope) |
| Snapshot id of the 2026-12-15 release | `docs/execution/DEPLOY_LOG.md` | The id of the console snapshot you took before the deploy |
| D-UI-1 (look of the site) | UI-02 colours and fonts; UI-24 clean-up | Choose: (a) adopt the kit palette and Baloo fonts (a visible redesign), or (b) keep the live green look and let the agent write it into the kit tokens through a `kit/update-*` PR |
| D36 (GPU spend) | factory worker tasks (phase 4) | Yes or no, with a monthly cap. Until then those tasks use the mock model gateway |
| D42 (wheelchair companion) | companion art tasks | Yes or no |
| Disk space on the build host (this EC2, not the live server) | `/` is 98% full (1.8 GB free); `deploy/release.sh` refuses to run under 2 GB, so its tests fail here unless run with `TMPDIR=/dev/shm` | Free space on `/` (the agent cleaned only its own scratch, which is small) |
| Server AWS CLI or an instance role | `deploy/release.sh` snapshot step | `sudo snap install aws-cli --classic` plus a role with `ec2:CreateSnapshot`, or keep taking the snapshot by hand and use `SKIP_SNAPSHOT=I_ACCEPT_NO_SNAPSHOT` |

## Decisions I made
- Kit amendments override older text; the kit folder is read-only.
- D-UI-1 keep the live green and cream look; D-UI-2 show only worlds with content; D-UI-3 remove the dark toggle later; D-UI-4 keep the current child sign-in; D-UI-5 monogram art until the 3D pipeline exists (see `DECISIONS_TAKEN_2026-12-12.md`).
- Deploy is in place with a snapshot and automatic rollback (one SQLite writer, so no blue/green).
- T005 is split into six PRs on the branch name `kit/t005-p-74` because the checker accepts only that name.
- Landing page: acceptance for axe is measured on the page body; header and footer are fixed by UI-03 and UI-04. The floating chat pill is removed from public pages only.

## Deploy commands
No new deploy is needed yet: UI-00 changes tools only. UI-01 changes the landing page and needs a deploy after it is merged. The exact block, with the new commit, is added here when that merge happens. The block that worked on 2026-12-15 is in `docs/execution/RELEASE_2026-12-12.md` (dry run first, then the real run).

