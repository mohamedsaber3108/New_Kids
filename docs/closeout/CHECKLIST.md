# kids closeout checklist, 2026-12-05

- Site: kids.usamif.com. Repo: New_Kids.
- Main: `f0d16a1bc90a40d5db131203410228e7fd9c545e` (after PR #40). Checked with `git log origin/main`.
- Live: **f0d16a1bc90a40d5db131203410228e7fd9c545e** (PR #40). Evidence, 2026-12-05: backup `pre-20261205T141601Z` written at 14:16 UTC (backup-20261205T141601Z.sqlite, 360448 bytes). Deploy log: "deploy: f0d16a1bc90a40d5db131203410228e7fd9c545e is live and healthy". `.deploy/current` is f0d16a1. `/api/health/ready` gives ready:true. Locally `/api/admin/staff` gives 401. chat-3 public checks after the deploy: `https://kids.usamif.com/` 200, POST `/api/learner/return-to-guardian` 401, `/api/admin/staff` 401 (404 before the deploy). Copy test on 2026-12-04: migrations 1-7 ran, integrity ok, foreign_keys 0, SUPER_ADMIN 1.
- Before: f125614e016980e1454ccaf2b57658f8b1791219 (PR #26), read from the server on 2026-12-04 about 22:00 UTC.
- **kids is deployed at main f0d16a1 (before the closeout docs PR). ✅** The 14 PRs #25, #27-#36, #38-#40 are now live. Only the staff roles route, health and the home page are verified live. Other features wait for the owner's browser checks.
- Date: 2026-12-05.

Marks: ✅ with evidence, ❌, ❓ with the reason. "Wk" = requested or built since 2026-11-27.

Deployed check (2026-12-05): every merge sha in sections A and B appears in `git log --merges --first-parent f0d16a1`, so each is an ancestor of f0d16a1 (same result as `git merge-base --is-ancestor <sha> f0d16a1bc90a40d5db131203410228e7fd9c545e`, exit 0). All rows are Deployed ✅.

Verified live ✅ only where the checks above prove it: the staff roles route (PRs 38/39), health, and the home page. Every other feature stays ❓ until the owner does the browser checks in DEPLOY_NOW_f0d16a1.part3.md.

## A. Merged, live since f125614 and in f0d16a1

| Feature | Requested | Built | Merged to main | Deployed | Verified live | Notes |
|---|---|---|---|---|---|---|
| Child data map, export and delete test; chat privacy filter; guardian export covers 11 missing tables and audit events (SEC-01, SEC-02, SEC-04) | ✅ | ✅ | ✅ | ✅ | ❓ | #4 be43ca8, #2 4d2679b, #22 63f04c2, #24 d2f404c. No live check of export given. |
| Baseline CI, lint gate, secret scan (TST-01, SEC-03) | ✅ | ✅ | ✅ | ✅ | ❓ | #1 6daabb5, #11 020f5ee (replaces #7). CI is not a live feature. GitHub Actions disabled, CI runs locally. |
| Self-hosted fonts, no Google font requests (FE-02) | ✅ | ✅ | ✅ | ✅ | ❓ | #3 cc7d525. |
| Frontend spec, performance baseline (FE-03, TST-02) | ✅ | ✅ | ✅ | ✅ | ❓ | Docs. #6 31331a3, #5 9ecabe9. |
| USAM logo on every page, shared motion tokens; sign-in gate full width | ✅ | ✅ | ✅ | ✅ | ❓ | #9 b84f9a7, #8 fc1f494. |
| UI pass 1: CSS motion with kit tokens, reduced motion, hover and star fixes (FE-04, FE-05) | ✅ | ✅ | ✅ | ✅ | ❓ | #10 9bf68d6, #12 2826646. Dialog and drawer motion not done. |
| Navigation: Back and public menu, no learner menu flash, public world cards (FE-01) | ✅ | ✅ | ✅ | ✅ | ❓ | #13 a0c35b2, #14 8cb6bc0, #15 7b234b4, #16 cbd882a. Thinking public page and Back button for every case: not confirmed. |
| Lesson-complete celebration and companion reaction (FE-06) Wk | ✅ | ✅ | ✅ | ✅ | ❓ | #21 e8c3755. |
| Guardian monthly report, server and tab; school grade per child; grade-based first mission (NEW-01, K19-02) Wk | ✅ | ✅ | ✅ | ✅ | ❓ | #17 1d6375c, #18 6c8d045, #19 9da4f77, #20 e02dc1b. Grades 11-12 not covered (default taken, owner may change). |
| Parent gate before a child leaves to the guardian account (SEC-07) Wk | ✅ | ✅ | ✅ | ✅ | ❓ | #23 a9869a5 (ancestor of f125614: exit 0). |
| Deploy fix: API image copies `src/grades.js`; deploy.sh rolls back on a failed start Wk | ✅ | ✅ | ✅ | ✅ | ❓ | #26 f125614. Live HEAD is this sha. |

## B. Merged, deployed in f0d16a1 (2026-12-05)

| Feature | Requested | Built | Merged to main | Deployed | Verified live | Notes |
|---|---|---|---|---|---|---|
| Landing first screen: three facts, Skip animation (FE-08) Wk | ✅ | ✅ | ✅ | ✅ | ❓ | #25 2523604. Not in f125614 (exit 1), in f0d16a1. |
| Parent gate follow-ups: every sign-out path, focus trap, Cancel, network message (SEC-07) Wk | ✅ | ✅ | ✅ | ✅ | ❓ | #27 301dab2, #28 f50b7cd. |
| Per-world colours on the world page (FE-07) Wk | ✅ | ✅ | ✅ | ✅ | ❓ | #29 9bd817a. |
| Reason after a wrong answer and simpler retry (NEW-05) Wk | ✅ | ✅ | ✅ | ✅ | ❓ | #30 4d405af, #31 48b7696. |
| World page continues the unfinished session (NEW-06 free part) Wk | ✅ | ✅ | ✅ | ✅ | ❓ | #32 efe59c4. Unlock chain still open. |
| CI forms gate waits for Create profile Wk | ✅ | ✅ | ✅ | ✅ | ❓ | #33 6be2744. Test only, no live effect. |
| Admin overview: five numbers with definitions (ADM-05) and follow-ups Wk | ✅ | ✅ | ✅ | ✅ | ❓ | #34 aa02971, #40 f0d16a1. `/api/admin/overview` gives 401, but that route is older, so it does not prove the page. Browser check needed. |
| Audit: staff reads of child data logged, migration 6 (ADM-03 first part) Wk | ✅ | ✅ | ✅ | ✅ | ❓ | #35 39c1a71. |
| Kids-only admin menu, address per tab (ADM-01 first part) Wk | ✅ | ✅ | ✅ | ✅ | ❓ | #36 b745e59. |
| Staff roles table, staffRole on `/api/auth/me`, SUPER_ADMIN-only role write, migration 7 (ADM-02 parts A and B) Wk | ✅ | ✅ | ✅ | ✅ | ✅ | #38 11ff916, #39 85b017b. `/api/admin/staff` gave 404 before the deploy and 401 after (chat-3, 2026-12-05). New code is live. Owner check on live at about 14:30 UTC: migrations 1-7 present, integrity ok, foreign_keys 0, admin role SUPER_ADMIN. So migration 7 (staff_roles) and the SUPER_ADMIN bootstrap are verified live. Role changes by a click-through are not yet checked. |

## C. Requested, not built

| Feature | Requested | Built | Merged to main | Deployed | Verified live | Notes |
|---|---|---|---|---|---|---|
| ADM-02 part C: second approver, password again for sensitive actions | ✅ | ❌ | ❌ | ❌ | ❌ | Matrix says part C open. |
| ADM-03 rest: role, reason, result, IP hash, tamper checks | ✅ | ❌ | ❌ | ❌ | ❌ | |
| ADM-04 guardian directory, privacy requests | ✅ | ❌ | ❌ | ❌ | ❌ | |
| ADM-06 child-safety desk | ✅ | ❌ | ❌ | ❌ | ❌ | Needs contact person (Q-19). |
| ADM-07 content workflow (draft, review, approved, published); K19-08 review and approval before publish | ✅ | ❌ | ❌ | ❌ | ❌ | Missions stay in code (Q-21 default). Drafts have DRAFT/REVIEW/ARCHIVED only, no PUBLISHED or approver. |
| ADM-08 settings and feature flags | ✅ | ❌ | ❌ | ❌ | ❌ | |
| ADM-09 staff inbox, ADM-11 health page | ✅ | ❌ | ❌ | ❌ | ❌ | |
| ADM-10 Cmd+K, ADM-12 split `server/app.mjs` | ✅ | ❌ | ❌ | ❌ | ❌ | |
| SHR-01..SHR-09 shared components (tokens, primitives, toast, states, dictionary, charts, events, consent catalogue, PR template) | ✅ | ❌ | ❌ | ❌ | ❌ | All not started in the matrix. |
| FE-09 typography, FE-10 a11y baseline, FE-11 age-fit layouts | ✅ | ❌ | ❌ | ❌ | ❌ | |
| FE-12 3D lesson, FE-14 guardian tour, FE-15 letters, FE-16 performance, FE-17 SEO, FE-20 dark theme | ✅ | ❌ | ❌ | ❌ | ❌ | |
| NEW-02 Blockly lesson, NEW-03 mini game | ✅ | ❌ | ❌ | ❌ | ❌ | K19-07, K19-13. |
| NEW-04 mastery view, NEW-07 guardian FAQ | ✅ | ❌ | ❌ | ❌ | ❌ | |
| AI-01..AI-06 output guard, safety harness, admin agent, provider adapter, tutor, remedial | ✅ | ❌ | ❌ | ❌ | ❌ | Live AI for children is off (Q-13). |
| SEC-05 staff MFA | ✅ | ❌ | ❌ | ❌ | ❌ | Part of the pilot gate (Q-22). |
| SEC-06 retention job, SEC-08 consent records, SEC-09 same-origin test | ✅ | ❌ | ❌ | ❌ | ❌ | |
| TST-03..TST-08 axe, feature truth test, role cases, route smoke, screenshots, DoD template | ✅ | ❌ | ❌ | ❌ | ❌ | |
| K19-05, K19-06, K19-10: hundreds of missions, unlock chain, badges and certificates | ✅ | ❌ | ❌ | ❌ | ❌ | Partial only. Missions are 11 records plus age challenges. |
| K19-09 English journey with AI coach | ✅ | ❌ | ❌ | ❌ | ❌ | Coach is rule-based, not a live AI model. |
| K19-14 points kept apart from money (add test and note); TST-05 extra: another guardian cannot read a child grade | ✅ | ❌ | ❌ | ❌ | ❌ | Partial in code (coins vs payment_events). Queued in PRS.md. Added in pass 2. |

## D. Requested, waiting on an owner decision

| Feature | Requested | Built | Merged to main | Deployed | Verified live | Notes |
|---|---|---|---|---|---|---|
| Money: plans, prices, coupons, payments (NEW-17, ADM-20, K19-15, SEC-14, TST-09) | ✅ | ❓ | ❌ | ❌ | ❌ | Owner decision. PAYMENTS_ENABLED stays off. Stub only. |
| Live classes, K-12 scope, offline and native app (NEW-18, NEW-19, NEW-20, ADM-14, Q-01, Q-05) | ✅ | ❌ | ❌ | ❌ | ❌ | Owner decision on scope. |
| Live AI for children, paid models, 3D, voice (Q-13, AI-07, AI-08, NEW-15, NEW-16) | ✅ | ❌ | ❌ | ❌ | ❌ | Owner decision: cost, licences, safety signer. |
| Which agents and which four tracks (K19-03, K19-04) | ✅ | ❓ | ❌ | ❌ | ❌ | 15 companions in code, five worlds. Owner picks. |
| Pilot gate and infra: staging, restore drill, branch protection, monitoring, legal text (SEC-10..SEC-16, Q-22, Q-09) | ✅ | ❌ | ❌ | ❌ | ❌ | Owner decision or owner credentials. |
| Shared repos, USAM ID, notifications, win-back (SHR-10..SHR-12, SHR-14, ADM-15) | ✅ | ❌ | ❌ | ❌ | ❌ | Owner decision. |
| Grades 11-12 | ✅ | ❓ | ❌ | ❌ | ❌ | Code covers grades 1-10 (default taken, owner may change). |

## Row counts

- Merged, deployed, browser check not done: 20 (section A 11, section B 9).
- Merged, deployed, verified live: 1 (section B, staff roles route). Health and home page are also verified.
- Not built: 20 (section C).
- Owner decision: 7 (section D).
- Total rows: 48. ❌ rows (not built): 20 in C plus the D rows that are not built. Deployed and verified: 1.

## Branches

Remote branches not merged into origin/main (`git branch -r --no-merged origin/main`, re-run in pass 2): 2.

| Branch | Last commit | State |
|---|---|---|
| origin/closeout/2026-12-05 | cf17a0b, 2026-12-05 14:09:53 +0000, docs(closeout): kids checklist, remaining work and verify commands (2026-12-05) | Pass 1 docs, one commit on top of f0d16a1. Added in pass 2. Not in main until the closeout PR merges. Do not delete. |
| origin/kids/migration-users-roles | 0876a95, 2026-12-04 11:06:48 +0000, test(db): migration 7 rollback inside the transaction restores the schema; other schema objects untouched (PR 37 review) | Superseded. PR 37 was closed and replaced by #38 (11ff916). `git merge-base --is-ancestor 0876a95 origin/main` gives exit 1: this commit is not in main. Not checked: whether main has an equal migration 7 rollback test. Do not delete. |

## Pass 2 (2026-12-05): 47 rows checked, 14 fixes

Checked from scratch by a different worker. Base was origin/main f0d16a1 (pass 1 branch cf17a0b fast-forwarded in).

Passed with no change:
- Every cited merge sha in sections A and B exists on origin/main (first-parent list of `git log` read in full). Ancestor checks run: f125614 is on main (exit 0), d2f404c and e02dc1b are in f125614 (exit 0), 2523604 is not in f125614 (exit 1), 0876a95 is not in main (exit 1).
- Section B stays ❌ for Deployed: `/api/admin/staff` gave 404 on 2026-12-05 14:07 (chat-3), so f0d16a1 code is not running.
- No row has Verified live ✅. None is allowed: no per-feature live check exists.
- VERIFY_COMMANDS spot-check against DEPLOY_NOW_f0d16a1 part1 and part3: path /opt/usam-new, deploy/deploy.sh sha, `.deploy/current` and `.deploy/previous`, service usam-kids-api, health URL 127.0.0.1:8080, rollback text and the three public checks all match.
- Row counts re-added: A 11, B 10, D 7.

Fixes:
1-11. Section A, 11 rows: Deployed changed ✅ to ❓. Live sha f125614 was last read on 2026-12-04 22:00. The 22:16 deploy attempt has no result and no read exists for today, so it is not proven. (Header note added.)
12. Section C: added row K19-14 (points apart from money) with TST-05 extra (other guardian cannot read a child grade). Both are queued in PRS.md and were missing.
13. Section C, ADM-07 row: added K19-08 (review and approval before publish), which was missing.
14. Branches: re-listing gives 2 branches, not 1. Added origin/closeout/2026-12-05 (cf17a0b).

Also changed (counted in the fixes above): row counts now 48 rows, 30 ❌, 18 ❓, section C 20. REMAINING.md: added K19-14, TST-05 extra and FE-01 rest (Back button, Thinking public page); the PR 36, 39 and 40 follow-ups are now named; count is 30. VERIFY_COMMANDS.md: no change.

Not checked: any live server state, open PRs (no gh), whether main has a test equal to the one on kids/migration-users-roles.

## Update 2026-12-05 kids live

f0d16a1bc90a40d5db131203410228e7fd9c545e is live.

Evidence:
- 14:16 UTC: backup `pre-20261205T141601Z` written (backup-20261205T141601Z.sqlite, 360448 bytes).
- Deploy log: "deploy: f0d16a1bc90a40d5db131203410228e7fd9c545e is live and healthy".
- `.deploy/current` is f0d16a1. `/api/health/ready` gives ready:true. Locally `/api/admin/staff` gives 401.
- chat-3 public checks after the deploy: `https://kids.usamif.com/` 200, POST `/api/learner/return-to-guardian` 401, `/api/admin/staff` 401 (404 before the deploy, so the new code is live).
- Copy test on 2026-12-04: migrations 1-7 ran, integrity ok, foreign_keys 0, SUPER_ADMIN 1.

What changed in this file:
- Header: live is f0d16a1.
- Sections A and B: all 20 rows are Deployed ✅ (each merge is an ancestor of f0d16a1).
- Verified live ✅: the staff roles route (PRs 38/39). Health and the home page are also verified, but they are not feature rows.
- All other rows stay ❓ until the owner does the browser checks in `DEPLOY_NOW_f0d16a1.part3.md`.

Added later (about 14:30 UTC): the owner ran a check on live kids. It shows migrations 1,2,3,4,5,6,7, integrity ok, foreign_keys 0, and the admin role SUPER_ADMIN. Verified live ✅ now covers the staff_roles migration (7) and the SUPER_ADMIN bootstrap, as well as the staff roles route.

Not checked: any other feature in a browser. The 2026-12-04 "not live" wording in the pass 2 notes below is out of date.
