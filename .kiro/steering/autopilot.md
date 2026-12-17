# AUTOPILOT (owner order, 2026-12-17)

This file replaces "stop after the PR" and "the owner merges" in the kit loop. Re-read it at the start of every session, together with `docs/execution/KIT_TRACKER.md` and `docs/execution/OPEN_GAPS.md`. A copy is in `.kiro/steering/autopilot.md`.

"Continue" means: read this file, the tracker and OPEN_GAPS.md, and resume.

## Tracker marks
- `[x]` every acceptance item done and merged.
- `[~]` merged but partial.
- `[ ]` not started.
- Deployment goes in `docs/execution/DEPLOY_LOG.md`, never in the tick.

## Work order
1. Close the gaps in T012, T013, T014 (batches 2-4) and T015.
2. Then T016 to T076 in `kit/12_EXECUTION/task_index.json` order.
3. At the end of each phase, close that phase's gaps before the next phase.

## Loop for each task
1. Branch `kit/t###-p-xx`. Plan, tests first, build, run `kiro_checker`, open the PR.
2. While CI runs, start the next task on a branch stacked on this one. Never sit waiting for CI. At most 2 unmerged PRs at once.
3. Review: at most 2 rounds. Security, child-safety, privacy, data-loss and wrong-answer findings are always fixed. Minor ones go to OPEN_GAPS.md.
4. CI red: read the log, fix the cause, push once. After 3 failed attempts write the cause in OPEN_GAPS.md, leave the PR unmerged, and take the next task that does not need it.
5. All checks green: merge the PR yourself (`gh pr merge N --squash --match-head-commit <full sha>`). Never push to `main`, never merge red, never skip a check.
6. Update the tracker inside the task's own PR, not in a separate docs PR. Go to the next task at once.

## Before every push (local, must be green)
`npm run lint`, `npm run verify`, the browser tests for the pages touched, and `tests/dockerfile-src-copy.test.mjs`.

## Do not stop
Do not ask "shall I continue". If something needs the owner: add it to `docs/execution/OWNER_NEEDED.md`, use a safe reversible default behind a flag that is OFF, and go on.

## Defaults already decided
- D-UI-1: keep the live look, moved into the kit tokens.
- D36: mock gateway, no paid GPU.
- D42: leave out.

## Needs the owner's yes first
Spending money, deleting data or branches, secrets, and turning on a feature flag in production.

## Disk
About 97% full. Clear only build output and caches that can be recreated. Report before removing anything else.

## Auto deploy (production pulls by itself)
The agent cannot reach production. `deploy/auto-release.sh` plus a systemd timer (nightly 03:00 Africa/Cairo) takes the newest `origin/main` commit whose verify run succeeded, skips if it is already live, then runs `deploy/release.sh`. Every protection stays: EBS snapshot first (no snapshot, no deploy), backup, migration test on a copy, health check, automatic rollback. `SKIP_SNAPSHOT` is never used. A failed commit is not retried. No inbound port, no SSH key, no server secret in GitHub, no self-hosted runner on production. `/api/health` shows the live commit sha. Setup for the owner: `docs/execution/AUTO_DEPLOY_SETUP.md`.

## Report
After every 5 merged tasks or at a phase end, max 10 lines: done / partial / not started out of 76 with %, live sha, red CI, open gaps, owner items. Real numbers only.

## Finished means
76 `[x]`, OPEN_GAPS empty, T076 launch gate passed, live sha = `main`.
