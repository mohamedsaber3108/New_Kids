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
- On `main`: T001-T004, T006-T012 `[x]`; T005, T013, T014, T015 `[~]`. CI repair, auto deploy code, T012 gap, T015 gap are merged.
- Open PRs: #78 (T014 batch 2), #79 (T014 batch 3, contains #78). Merge #79 when green, close #78 as included.
- T014 batch 4 depends on later prompts (AI labs, simulations, situations, submit types): it stays open in OPEN_GAPS G4. `block_puzzle` needs Blockly (P-08), `debug_fix` needs a code sandbox.
- Next in order: T016 (P-63 admin control center 1: roles, TOTP, vault, shell). Existing staff roles live in `staff_roles` (SUPER_ADMIN, ADMIN, CONTENT_EDITOR, SAFETY_MODERATOR, SUPPORT); P-63 adds OWNER, CONTENT_LEAD, FINANCE.
- Owner items: `OWNER_NEEDED.md` (O1 copy `ci.next.yml.txt`, O2 auto deploy setup, O10 distress words).
