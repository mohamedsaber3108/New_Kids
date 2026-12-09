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
