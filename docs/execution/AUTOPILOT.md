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
76 `[x]`, OPEN_GAPS empty, T076 launch gate passed, live sha = `main`. And every row of `docs/execution/OWNER_REQUESTS_CHECKLIST.md` is `DONE` with proof (`tests/owner-requests.test.mjs` enforces the rules of that file). Every report starts with `owner requests DONE n / total` and `missions playable n / 2688` (run `node scripts/owner-requests-count.mjs`), and ends with `DEPLOY NOW` (with the exact commands) or `NO DEPLOY NEEDED`.

## Owner orders of 2026-12-21 (they refine the sections above)

### Deploy
- The owner deploys with ONE command. `deploy/now.sh` asks for the AWS snapshot id (snap-...), refuses without one, writes it to `.deploy/snapshots.log`, picks the newest green commit, runs `deploy/release.sh` (every protection stays), runs `scripts/record-generator-runs.mjs` in the API container when generators changed, saves the log in `.deploy/`, and prints only `DEPLOY OK` or `DEPLOY FAILED`, the live sha and what to send back. It never turns a feature flag on. Until it is on the server, give the same steps as one pasteable command with the exact sha filled in.
- Ask for a deploy only at a phase end, after 5 merged tasks, or for a security or live-bug fix. Wait for green CI on `main` first. Then end the chat message with exactly this and nothing after it:
  `DEPLOY NOW` / `Why: <one line>` / `Step 1: take an AWS snapshot of New_kids and wait for Completed.` / `Step 2: <one single command in a code block>` / `Expected last line: DEPLOY OK`.
  If no deploy is needed, write `NO DEPLOY NEEDED`. Never send the owner to a doc file for deploy steps. Keep working while waiting.
- Report every 5 merged tasks, max 10 lines, ending with DEPLOY NOW or NO DEPLOY NEEDED.

### Partials
- Every `[~]` task is listed in OPEN_GAPS.md (section "Partial tasks") with exactly what is missing and the task that closes it. No gap without a closing task (`tests/open-gaps.test.mjs`). Everything that does not depend on a later task is closed in a "gap PR of phase 4" before the phase ends. The child practice screen of the generated practice is closed by T048.

### O10 decided (child distress words)
- When a child's free text has distress or self-harm words (Arabic and English): tell the guardian (alert type only, never the child's text) and put the text in the moderator queue marked urgent. The child sees a calm message: talk to an adult you trust, plus the child helpline 16000 (Egypt). No penalty, no mastery change. Behind a flag that is OFF until the owner tests it.

### Shell
- Never chain commands that end in `rm -rf`: they wait for the owner's approval. Use separate steps and the scratch folder.

## Owner orders of 2026-12-22 (the visible product; they win over the work order above)
- `docs/execution/VISIBLE_PRODUCT_PLAN.md` (section "Owner decisions" first) comes BEFORE T021. Order: finish open PRs, then VP-10 step 1 and VP-1 in parallel on separate branches, then VP-2 to VP-9 in order, with VP-10 batches between them (level 1 of every world first). Do not stop between VPs.
- Payments are MPGS through Bank of Alexandria. Never ask the owner to paste credentials in chat: `docs/execution/PAYMENTS_SETUP.md` tells him to type them on the server himself.
- Rebuild of public pages, sign-in and the child shell is allowed; replaced screens are deleted in the same PR.
- Every report: what a child or parent can now do, screenshots, `missions playable N / 2688`, and `DEPLOY NOW` or `NO DEPLOY NEEDED`.

## Owner orders of 2026-12-24 (upgrade kit v6.1; they win over the work order above)
- Work the 38 steps of `docs/execution/v6/01_ROADMAP.md` in order. Rules and borders: `docs/execution/v6/03_RULES_AND_SCOPE.md`. Before each pull request run `node docs/execution/v6/tools/scope-check.mjs --step NN`.
- Repair before adding. Payments are the last step. No new level with the old recipe after level 14.
- From 2026-12-24 Claude does the building in place of Kiro, by order of the owner, with the same rules (consecutive steps may share a pull request, one commit for each step): branch, pull request, green CI, squash merge, flags OFF.
