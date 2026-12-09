---
inclusion: always
---

# USAM workflow (always on)

# Skill 01 — plan-task
Input: task id T###. Output: `docs/execution/plans/T###.md`. **No code in this step.**
1. Open `12_EXECUTION/tasks/T###.md`, its prompt, `P-00`, `v4_amendments.md`, and the TDRs the prompt touches.
2. Verify every `requires` task is ticked `[x]` in KIT_TRACKER.md. If not: stop and say which.
3. Read the existing code the prompt mentions (grep first). List what already exists so nothing is rebuilt.
4. Write the plan with these headings, in this order:
   - `## Goal` (one paragraph, from the prompt)
   - `## Files` — every path to create/modify in backticks (the checker treats this as the allowlist; `dir/**` allowed)
   - `## Data` — tables/columns (reserve migration numbers in MIGRATION_LEDGER.md now), JSON shapes by kit file reference
   - `## Flags` — names and defaults
   - `## Tests` — exact new test files and what each proves; how to run them
   - `## Acceptance map` — each acceptance line of the prompt → the test/screenshot that proves it
   - `## Rollback`
   - `## Decisions needed` — or `none`
5. If "Decisions needed" is not `none` and blocks the core: stop and report. Otherwise continue with the non-blocked parts only.

# Skill 02 — implement-task
1. Create branch `kit/t###-p-xx` from the latest `main`.
2. For each acceptance line: write the failing test, run it (red), implement the minimum, run it (green).
3. Only the files in the plan. If a new file is truly needed, add it to the plan first with a one-line reason.
4. Shapes from kit files: payload/keys schemas, `09_DATA/*.json`, `engine_registry.json`. Copy them into the repo by a script (`scripts/sync-kit-data.mjs`), never by hand.
5. UI: shared frame + archetype from `layout_archetypes.json`, tokens from `design_tokens.json`, copy from i18n files in ar + en, checked against `copy_lexicon.json`.
6. External services only through the engine binding resolver (`getBinding(engineId, role)`); handle the unbound fallback.
7. Run the full test suite. Fix everything you broke. Never delete or weaken an existing test.

# Skill 03 — code-review-task
1. Run `node <kit>/10_GUARDRAILS/kiro_checker.mjs --repo . --task T###`. Fix until `CHECKER PASS`.
2. For each reviewer agent listed in the task card, load its persona (`.claude/agents/<name>.md` or `<kit>/12_AGENCY/agents/<name>.md`), review the diff against the plan and the prompt, and write in `evidence/T###.md` under `## Reviewers`:
   `### <agent-name> — PASS | NEEDS WORK` + findings as `file:line — problem — fix`.
3. Default verdict is NEEDS WORK. PASS needs evidence: test names, screenshots, numbers.
4. Fix every NEEDS WORK finding, then re-review and write `NEEDS WORK → fixed in <commit>`.
5. testing-reality-checker always reviews last and checks the acceptance map line by line.

# Skill 04 — finalize-task
1. Complete `docs/execution/evidence/T###.md`: `## Tests` (command + real output with counts before/after), `## Acceptance` (each line → proof), `## Reviewers`, `## Rollback`, `## Checker` (pasted output ending in CHECKER PASS). No TODO/TBD.
2. Re-run the checker (it validates the evidence file too).
3. Commit with message `T###: <prompt title>`; open one PR; PR body = plan summary + evidence link + flag names.
4. Do **not** tick KIT_TRACKER.md yet; it is ticked in a tiny follow-up commit after the owner merges.
5. Stop. Do not start the next task in the same run.

