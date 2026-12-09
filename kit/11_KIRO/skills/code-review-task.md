# Skill 03 — code-review-task
1. Run `node <kit>/10_GUARDRAILS/kiro_checker.mjs --repo . --task T###`. Fix until `CHECKER PASS`.
2. For each reviewer agent listed in the task card, load its persona (`.claude/agents/<name>.md` or `<kit>/12_AGENCY/agents/<name>.md`), review the diff against the plan and the prompt, and write in `evidence/T###.md` under `## Reviewers`:
   `### <agent-name> — PASS | NEEDS WORK` + findings as `file:line — problem — fix`.
3. Default verdict is NEEDS WORK. PASS needs evidence: test names, screenshots, numbers.
4. Fix every NEEDS WORK finding, then re-review and write `NEEDS WORK → fixed in <commit>`.
5. testing-reality-checker always reviews last and checks the acceptance map line by line.
