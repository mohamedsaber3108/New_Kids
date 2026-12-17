## Morning summary (updated by the agent; real numbers only, see AUTOPILOT.md)

**State, 2026-12-17**
- Done `[x]`: T001 to T004, T006 to T011 (10 tasks). Partial `[~]`: T005, T012, T013, T014, T015 (5 tasks, gaps in `docs/execution/OPEN_GAPS.md`). Not started: T016 to T076 (61 tasks).
- `main` head `d7844e7` has T001 to T015. The live server is still on `726c5d2` (T001 to T004). Nothing newer is deployed; the agent does not deploy.
- Owner order AUTOPILOT: the agent merges its own PRs after green CI. See `docs/execution/AUTOPILOT.md`.

**Working now:** CI repair (parallel browser jobs, flaky "My space" check), then automatic deploy, then the gaps of T012 to T015, then T016 onward.

**What you need to do** (full list in `docs/execution/OWNER_NEEDED.md`)
1. Copy `docs/execution/ci.next.yml.txt` over `.github/workflows/ci.yml`.
2. One-time auto deploy setup: `docs/execution/AUTO_DEPLOY_SETUP.md` (arrives with the auto deploy PR).
3. Rotate the AWS keys shared earlier, if still outstanding.

**Defaults taken (owner may change):** D-UI-1 keep the live look in the kit tokens. D36 mock gateway, no paid GPU. D42 left out.

