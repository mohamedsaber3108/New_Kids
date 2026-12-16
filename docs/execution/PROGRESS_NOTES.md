## Morning summary (updated after every task)

**What got done overnight**
- T005 (UI quality gate and first page fixes): ticked as PARTIAL. Merged: UI-00 tools (#57), UI-01 landing page (#58), UI-03 header and footer (#59), UI-04 contrast and UI-05 type, targets and digits (#60), UI-02 partial (#61). All 23 public pages pass the UI gate at 320, 375 and 1280 px in Arabic and English (184 checks, 0 failures).
- T006 skill mastery (#62), T007 evidence-based assessment (#63), T008 spaced review with FSRS (#64), T009 next best action (#65), T010 activity registry and anti-gaming (#66), T011 Elo and item analysis (#67): merged. Migrations 12 to 16.
- T012 pedagogy mode engine (P-42): merged in #68. PARTIAL: the mission runtime (P-34) does not exist, so its use of the engine is deferred and not claimed. Five mode flags, default OFF.
- T013 level path and placement (P-33): [PR #69](https://github.com/mohamedsaber3108/New_Kids/pull/69) merged. PARTIAL: level path, per-domain placement, guardian positions and migration 17; the level-project link waits for P-34.
- T014 activity registry and mission runtime (P-34): on branch `kit/t014-p-34`, pushed as work in progress. PARTIAL: batch 1 of 4, migration 18, runtime and key safety. The branch's unit suite, build, browser tests and checker pass, and all three reviewers now pass; the PR is open and CI must pass before merge. It is NOT in `main` and must not be deployed.
- Live on the server: still release 726c5d2 (T001 to T004). Nothing new was deployed; the agent does not deploy.

**What is blocked and why**
- UI-02 colours and fonts: needs your D-UI-1 choice (see the table below). Everything else continues.
- 62 kit tasks (T015 to T076) are not started. T014 batch 2-4 are also not started. Each task needs about 1.5 hours (build, three reviews, 40 minutes of CI). This is the honest pace.

**What you need to do**
1. Answer D-UI-1, D36, D42 (table below).
2. Add the UI gate CI job (`docs/execution/ci-ui-gate.yml.txt`).
3. Deploy `main` when you want (commands in `DEPLOY.md`). T014 must be merged first if you want it in that deploy.

## Needs from me
| What | Where it is used | What to provide |
|---|---|---|
| D-UI-1 (look of the site) | UI-02 colours and fonts; UI-24 clean-up | Choose: (a) adopt the kit palette and Baloo fonts (a visible redesign), or (b) keep the live green look and let the agent write it into the kit tokens through a `kit/update-*` PR |
| CI job for the UI gate | `docs/execution/ci-ui-gate.yml.txt` | Add it as `.github/workflows/ui-gate.yml` (the agent token has no workflow scope) |
| Snapshot id of the 2026-12-15 release | `docs/execution/DEPLOY_LOG.md` | The id of the console snapshot you took before the deploy |
| D36 (GPU spend) | factory worker tasks (phase 4) | Yes or no, with a monthly cap. Until then those tasks use the mock model gateway |
| D42 (wheelchair companion) | companion art tasks | Yes or no |
| Disk space on the build host (this EC2, not the live server) | `/` is 98% full (1.8 GB free); `deploy/release.sh` refuses to run under 2 GB, so its tests fail here unless run with `TMPDIR=/dev/shm` | Free space on `/` (the agent cleaned only its own scratch, which is small) |
| Server AWS CLI or an instance role | `deploy/release.sh` snapshot step | `sudo snap install aws-cli --classic` plus a role with `ec2:CreateSnapshot`, or keep taking the snapshot by hand and use `SKIP_SNAPSHOT=I_ACCEPT_NO_SNAPSHOT` |

## Decisions I made
- Kit amendments override older text; the kit folder is read-only.
- D-UI-1 keep the live green and cream look; D-UI-2 show only worlds with content; D-UI-3 remove the dark toggle later; D-UI-4 keep the current child sign-in; D-UI-5 monogram art until the 3D pipeline exists (see `DECISIONS_TAKEN_2026-12-12.md`).
- Deploy is in place with a snapshot and automatic rollback (one SQLite writer, so no blue/green).
- T005 is split into PRs on the branch name `kit/t005-p-74` (the checker accepts only that name). UI-04 and UI-05 went in one PR to save a CI cycle.
- T005 is ticked as PARTIAL (like T004) so the tasks that need P-74 are not held up.
- The floating chat pill is removed from public pages only. The header call to action reads "ابدأ كولي أمر" and links to `/signup`.
- The logo word "Kids" uses a mix of two kit tokens to reach 4.5:1 (the kit has no gold token).
- T006: a hint lowers how much a right answer counts, never the learning step; a miss counts in full; "mastered" needs two kinds of independent success; a parent sees "high" only after an independent success; migration 12 rebuilds mastery from past events.
- T007: a simulation with an evidence model is assessed only by its observables; guess chance 0.5 per observation.
- T008: ts-fsrs 5.4.2 (6.x needs Node 24, the host has Node 22); a review moves the schedule only when due, under the daily cap, not within 12 h.
- T009: one main action and up to two other choices; remediation goes to the deepest gap; labels invite ("جرّب").
- T010: XP drops only for repeats of an item already done fully right that day; coin cap per day A 6, B 8, C 10, D 12; flag codes never reach the child.
- T011: item flags use the rubric table (02_quality_rubric.md) that P-41 names, not MDR-36 (MDR-36 still names E23 with looser numbers; kit owner may align it). No flag under 20 learners. Gamed answers move no rating; an item rating moves on a learner's first answer only. "This is wrong" reports per item are not measurable yet (reports have no item id); a later task adds it (default taken, owner may change).
- T012: band C/D NOT_STARTED with a non-conceptual skill uses guided exploration (the table's gap, Alfieri 2011). Conceptual and projectDue are caller fields, default false. NEEDS_REVIEW uses practice because the T008 card times the review. Five flags, all OFF, fail closed; the engine is inert until P-34 calls it. Counts in the admin report are learner-skill pairs.
- T013: the level list keeps its old shape unless path=1. Placement is scored on the server from option indexes; a later check never lowers a position. Math and life got two short placement items each. Level 9 is band B content while the child keeps band C presentation. Level-project completion is deferred to P-34, so T013 is PARTIAL.
- T014: batch 1 only (9 activity types) plus the v2 runtime. Keys fail closed at any depth in public payloads. Correct steps are sticky, events deterministic, hints capped at 4 and counted in guardian hint rows. Reflect is completion-only and its text is not stored. The kit's owner-approved sample missions use review.status "approved", which the kit schema enum rejects; the validator reports it rather than editing the kit. Batches 2-4 and the sample schema fixes remain.

## Deploy commands
Run on the production server (EC2 Instance Connect), in order. They take the newest `main`, so they include every merged task. Nothing here turns a feature flag on.

1. Take a snapshot in the AWS console: EC2, Instances, this server, Storage, the volume, Actions, Create snapshot. Wait for "Completed".
2. Dry run (the site keeps running; nothing goes live):
```bash
cd /opt/usam-new || exit 1
sudo env SKIP_SNAPSHOT=I_ACCEPT_NO_SNAPSHOT bash -c '
TARGET="$(git ls-remote origin refs/heads/main | cut -f1)"
LIVE="$(git rev-parse HEAD)"
echo "live $LIVE -> target $TARGET"
git fetch --quiet --tags origin && git checkout --quiet --detach "$TARGET" || { echo "STOP: fetch failed"; exit 1; }
mkdir -p .deploy
DRY_RUN=1 RELEASE_FROM="$LIVE" deploy/release.sh "$TARGET" 2>&1 | tee .deploy/release-dry.log
'
```
3. If the last line says `DRY RUN OK`, the real release (1 to 2 minutes of downtime, automatic rollback if a check fails):
```bash
cd /opt/usam-new || exit 1
sudo env SKIP_SNAPSHOT=I_ACCEPT_NO_SNAPSHOT bash -c '
TARGET="$(git ls-remote origin refs/heads/main | cut -f1)"
LIVE="$(git rev-parse HEAD)"
git fetch --quiet --tags origin && git checkout --quiet --detach "$TARGET" || { echo "STOP: fetch failed"; exit 1; }
RELEASE_FROM="$LIVE" deploy/release.sh "$TARGET" 2>&1 | tee .deploy/release-real.log
'
```
4. Verify it is live:
```bash
curl -fsS https://kids.usamif.com/api/health/ready && echo LIVE_OK
cd /opt/usam-new && sudo docker compose exec -T usam-kids-api node server/verify-release.mjs
```
5. Undo if needed: `cd /opt/usam-new && sudo deploy/deploy.sh rollback`

Nothing to set by hand for these tasks: no new secret, port, domain or security group. Migrations run by themselves at start-up (migration 12 arrives with T006).


## 2026-12-16: T015 merged (partial)
- PR #72 merged to `main` as `db5d381`: versioned CMS (migration 19), version-pinned sessions, rollback, emergency retire, admin page `/admin/content`. Tracker ticked PARTIAL.
- Open in T015: schema-aware editor per activity kind, band-specific preview, `pillar` level, four-eyes review (needs more than one staff role), CMS-aware search and analytics, drift banner on the page.
- Decision taken: mission payloads accept only known fields; other kinds use a deny-list. Free-text `source` and `reviewedBy` stay free text.
- The live server is still on `726c5d2` (T001-T004). `DEPLOY.md` now targets `main` with migrations 12 to 19. The owner runs it with a snapshot.
- Next: T016.
