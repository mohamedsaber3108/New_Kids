# AUTOPILOT_STATE

Where the autopilot is. Read this after `AUTOPILOT.md`, `KIT_TRACKER.md` and `OPEN_GAPS.md` when a session restarts. Updated by the agent with every PR.

## Branch naming
The checker accepts only `kit/t###-p-xx` as the local branch. When an old merged branch of the same name exists, it is renamed to `...-old` and the new work gets the exact name. The remote branch gets a suffix (`-gap`, `-b2`, `-b3`) so nothing is force-pushed.
Stacked work: merge `origin/main` into the branch (never rebase a pushed branch). A PR that contains an earlier open PR is merged first and the earlier one is closed as included.

## Local checks before a push (one heavy command at a time)
`npm run lint`, `TMPDIR=/dev/shm npm test`, `npm run test:e2e`, `CI=1 CHROME_PATH=/home/ec2-user/.cache/ms-playwright/chromium-1194/chrome-linux/chrome npm run verify:browser` (rebuild with `npm run build` before running a single browser test), `npm run ui:gate:ci`, `node kit/10_GUARDRAILS/kiro_checker.mjs --repo . --task T### --base <base>`.
If the browser is missing: `rm ~/.cache/ms-playwright` (a dangling link to /tmp), `mkdir -p ~/.cache/ms-playwright`, `npx playwright install chromium`.
A full `npm test` that prints nothing means it hung: run `node --test --test-reporter=spec tests/*.test.mjs` to see where.

## State at the time of writing
- On `main`: T001-T004, T006-T018 done or partial (`[x]`/`[~]`); live is `b8acd1a` (owner deploy 2026-12-20). PRs #81 to #83 merged (T016, T017, phase 3 gaps, T018).
- In progress: T019 (P-37) on branch `kit/t019-p-37`: framework, 8 math generators, migration 25, practice route behind `GENERATED_PRACTICE` (OFF). Marked `[~]` (gap G32).
- Next in order: T020 (P-38 code generators) and onward in `kit/12_EXECUTION/task_index.json` order. Phase 4 is the generators and the factory.
- T014 batch 4 depends on later prompts: it stays open in OPEN_GAPS G4.
- Owner items: `OWNER_NEEDED.md` (O2 auto deploy setup, O11 `VAULT_MASTER_KEY`, O14 three flags, O15 section J conflict, O16 record generator runs then switch on).
