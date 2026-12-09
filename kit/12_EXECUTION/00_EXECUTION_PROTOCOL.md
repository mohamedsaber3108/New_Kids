# Execution Protocol (v4.0) — how Kiro builds USAM Kids without drifting

## 0. Where things run
| What | Where |
|---|---|
| Kiro coding + unit tests | Kiro workspace on the EC2 **staging** box (or any dev box). Never on the owner's PC. |
| Live site | EC2 production (kids.usamif.com). Changed only by the deploy runbook, after a snapshot. |
| Factory worker, voice service | Docker services on EC2 (see TDR-002, TDR-004, TDR-006). Started only from Admin. |
| Model APIs | Added later by the owner in Admin → Engine Room → Bindings. Code never contains a model name. |

## 1. One loop per task (T001 … T071, order in `task_index.json`)
```
plan-task  →  implement-task  →  code-review-task  →  finalize-task  →  PR  →  owner merges  →  next task
```
Skill files: `11_KIRO/skills/*.md` (also copied to `.kiro/steering/usam-workflow.md`).

## 2. Hard rules (any break = task rejected)
1. One task = one branch `kit/t###-p-xx` = one PR. Never push to `main`. Never start a task whose `requires` are not merged.
2. The prompt is the requirement. Precedence (amendment E1): v4_amendments > contracts.d.ts > flows.md > step pack > task card > prompt > older docs. If still ambiguous → "Decisions needed" in the plan and **stop that sub-part**.
3. Touch only files listed in the plan. Additive migrations only, number reserved in the ledger.
4. Every feature behind its flag, default OFF in production. Flag OFF = previous behaviour exactly.
5. Data shapes come from kit files (schemas, 09_DATA, engine_registry). Never retype them; import or copy them by script.
6. No model names, no secrets, no raw colours, no Arabic-Indic digits, no `Math.random` in generators, no answer keys in client code (checker enforces).
7. Tests first for logic (red → green). A test must fail when the feature is removed.
8. Report real output only. "Should work" is not evidence.
9. `node <kit>/10_GUARDRAILS/kiro_checker.mjs --repo . --task T###` must print `CHECKER PASS` before the PR.

## 3. Files Kiro creates in the app repo (first task)
```
docs/execution/KIT_TRACKER.md      (copy of the T-list; tick [x] T### after merge)
docs/execution/MIGRATION_LEDGER.md (| number | task | table/columns | rollback note |)
docs/execution/ENGINE_BINDINGS.md  (from P-67 on: E01–E35 + F00 roles, slot, fallback)
docs/execution/plans/T###.md
docs/execution/evidence/T###.md    (sections: ## Tests, ## Acceptance, ## Reviewers, ## Rollback, ## Checker)
```

## 4. Starting message to paste into Kiro (once)
```text
You are the coder for USAM Kids. The full plan is the production kit at <KIT_PATH> (read-only).
Read: 00_START_HERE.md, 12_EXECUTION/00_EXECUTION_PROTOCOL.md, 10_GUARDRAILS/v4_amendments.md, 10_GUARDRAILS/ai_builder_rules.md,
13_DOCS/architecture.md, 13_DOCS/flows.md, 13_DOCS/TDR/* and 14_CONTRACTS/*. Copy 11_KIRO/.kiro/steering/* into this repo's .kiro/steering/ and 11_KIRO/.kiro/specs/* into .kiro/specs/.
Then run: node <KIT_PATH>/12_BLUEPRINT/build_blueprint.mjs and node <KIT_PATH>/10_GUARDRAILS/kit_selfcheck.mjs <KIT_PATH>  (both must pass).
Create docs/execution/* as in §3, and scripts/sync-kit-data.mjs per 14_CONTRACTS/sync_manifest.json (run it). Then execute T001 only (task card + step pack), with the 4-step loop, and stop after opening its PR.
```
For each next task: `Execute the next unticked task in task_index.json with the 4-step loop. Stop after the PR.`

## 5. Per task, Kiro reads exactly
`12_EXECUTION/tasks/T###.md` → `12_EXECUTION/step_packs/T###.md` → the prompt → the contracts and data files the pack lists. Nothing else is required, nothing else overrides them except `v4_amendments.md`.
