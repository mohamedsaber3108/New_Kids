# kids remaining work, 2026-12-05

Nothing here was built in this closeout. Main and live are f0d16a1 (live since 2026-12-05, see CHECKLIST.md).

## Waiting on the owner

| Item | Kind | Priority | Size | What it needs |
|---|---|---|---|---|
| Owner browser checks from DEPLOY_NOW_f0d16a1.part3.md on the live site, for #25-#40 and the 11 older groups | waiting on owner | P2 | S | Only the staff roles route, health and the home page are verified live. Every other row stays ❓ until the owner runs these checks and sends the result. |
| Money: plans, prices, payments | owner decision | P3 | L | Provider, prices, legal entity. PAYMENTS_ENABLED stays off. |
| Live AI for children | owner decision | P3 | L | Provider, data agreement, cost cap, safety signer (Q-13). |
| Which agents are active, which four tracks | owner decision | P2 | S | Owner answers K19-03 and K19-04. |
| Live classes, K-12 scope, offline app | owner decision | P3 | L | Owner says if these belong to kids (Q-01, NEW-18..20). |
| Pilot gate: staging, restore drill, branch protection, monitoring, counsel text | owner decision | P2 | L | Owner credentials, staging host, named alert recipient (Q-22, SEC-11..SEC-16). |
| Grades 11-12 | owner decision | P3 | M | Code covers grades 1-10. |

## Not built

| Item | Kind | Priority | Size | What it needs |
|---|---|---|---|---|
| ADM-02 part C: second approver, password again | not built | P1 | M | Roles exist in main (PR 38/39). |
| ADM-03 rest: role, reason, result, IP hash, tamper checks | not built | P2 | M | |
| Staff MFA (SEC-05) | not built | P1 | L | Part of the pilot gate. |
| Retention job, consent records, same-origin test (SEC-06, SEC-08, SEC-09) | not built | P2 | L | Retention days need Q-03. |
| ADM-04 guardian directory, ADM-06 safety desk | not built | P2 | L | Contact person for escalation (Q-19). |
| ADM-07 content workflow, ADM-08 settings and flags | not built | P2 | L | |
| ADM-09 inbox, ADM-11 health page, ADM-10 Cmd+K, ADM-12 split `server/app.mjs` | not built | P3 | M | |
| SHR-01..SHR-09 shared components | not built | P3 | L | |
| FE-09, FE-10, FE-11 typography, a11y, age-fit | not built | P2 | L | Native Arabic reader (Q-26). |
| FE-12, FE-14, FE-15, FE-16, FE-17, FE-20 | not built | P3 | L | |
| NEW-02 Blockly, NEW-03 mini game, NEW-04 mastery, NEW-07 FAQ | not built | P3 | L | |
| AI-01..AI-06 | not built | P3 | L | Stay behind the kill switch. |
| TST-03..TST-08 | not built | P2 | L | |
| K19-14 points apart from money (test and note); TST-05 extra: another guardian cannot read a child grade | not built | P3 | S | Added in pass 2. |
| FE-01 rest: Back button on every case, Thinking public page | not built | P2 | S | Added in pass 2. Menu and cards are merged (#13-#16); the rest is not confirmed. |
| Unlock chain, badges, certificates, more missions | not built | P3 | L | |

## Not merged

| Item | Kind | Priority | Size | What it needs |
|---|---|---|---|---|
| origin/kids/migration-users-roles (0876a95, 2026-12-04, migration 7 rollback test) | not merged | P3 | S | PR 37 was closed and replaced by #38. The branch has one commit not in main. Someone checks if main already has an equal test, then adds it or leaves it. Do not delete. |
| Open PRs | not merged | P2 | S | Unknown: gh was not allowed. chat-3 lists open PRs. |

## Housekeeping

| Item | Kind | Priority | Size | What it needs |
|---|---|---|---|---|
| PRS.md header in the plan folder says live 7b234b4 and main f125614 | not built | P3 | S | Update to f0d16a1 live and main (2026-12-05). |
| Queued follow-ups for PRs 34-40 have no PR | not built | P3 | M | From PRS.md: PR 36 (loading text, focus on tab change); PR 39 (last_super_admin test, unused import, behaviour tests, audit refused writes, Arabic error messages); PR 40 (source-regex test, mixed-date test, empty-time label, future max(at), moderator 403 tests, PR 35 index and retention). |

Count: 8 + 16 + 2 + 2 = 28 items. The SUPER_ADMIN bootstrap is verified live (owner check about 14:30 UTC on 2026-12-05: migrations 1-7, integrity ok, foreign_keys 0, SUPER_ADMIN), so it is no longer listed.

## Frozen work in flight (owner freeze)

- Branch `kids/migration-users-roles` (2 commits not in main, head 0876a95): an older design that widens the users role check in place. The staff_roles table design on main (migration 7) supersedes it. Keep the branch, do not merge. Left: nothing, unless the owner wants its rollback test ported (see the Not merged table).
- Open pull requests on GitHub: none (read live with the GitHub API, read-only).
- Other unmerged branches with real work: none found. Only the branch above is not merged into main.
