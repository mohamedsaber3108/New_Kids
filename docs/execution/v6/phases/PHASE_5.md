# Phase 5: Parents, Azouz and the family

The parent sees how the child thinks, and Azouz gets a bigger job with the engines we have.

Do the steps in order. Read `03_RULES_AND_SCOPE.md` once before the first step.

## Step 31. Short checks

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-17 | one | step 03 | ASSESSMENTS | H9 |

**Why.** The plans promise checks, and the report needs evidence.

**What is there today**

- Placement exists and covers the old worlds.

**What to do**

1. The four checks of the spec, with equal questions the child has not seen.
2. Results go to the mastery engine. The start check covers the seven worlds.

**What not to do**

- No timer, no mark, no word that means failure.
- No more than one check in a week for ages 7 to 10.

**Done when**

- The three-month check uses no question the child has seen.
- Little evidence says "not enough yet".

**Read first:** `specs/PARENT_REPORTS.md`, `analysis/RESEARCH.md`.

**Files you may change:** `src/guardian*.jsx`, `src/main.jsx`, `server/app.mjs`, `server/routes/**`, `server/migrate.mjs`, `src/placement.js*`, `server/engines/mastery*.mjs`, `server/engines/evidence*.mjs`, `server/engines/level-path.mjs`, `content-drafts/**`, `server/content/**`. Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 31`

## Step 32. The thinking map and a report worth reading

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-17 | one | step 31, 03 | THINKING_MAP | H9 |

**Why.** A weekly or monthly report is what similar products lead with for parents. Ours can show real work.

**What is there today**

- The monthly report has counts. Step 03 makes them right.

**What to do**

1. The map of six skills, the new monthly report, ready questions.
2. At least 28 home activities, four for each world, in two languages.
3. The sample report from the same code.

**What not to do**

- No score, no rank, no diagnosis, no learning style.

**Done when**

- Every sentence links to recorded evidence.
- A free family sees the sample only.

**Read first:** `specs/PARENT_REPORTS.md`.

**Files you may change:** `src/guardian*.jsx`, `src/main.jsx`, `server/app.mjs`, `server/routes/**`, `server/migrate.mjs`, `server/engines/monthly-report.mjs`, `server/engines/insights.mjs`, `server/engines/thinking-map.mjs` (new), `server/content/**`, `src/pricing.jsx`. Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 32`

## Step 33. Azouz plans from the parent's goal

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-18 | one | step 04, 32 | JOURNEY_MANAGER | H10 |

**Why.** This strengthens Azouz with the engines we have. No model of our own.

**What is there today**

- Azouz answers from rules and has no plan.

**What to do**

1. Eight goals, the plan, the adjusting job, the permission ladder on the server, "What Azouz did" with Undo.

**What not to do**

- No model call.
- He never pretends to understand a sentence.

**Done when**

- "I want my child to think before answering" gives four real missions, one thing to make and one home activity.
- An unknown sentence shows the eight goals.
- An action that waits for the parent cannot happen without the tap, tested on the server.

**Read first:** `specs/AZOUZ.md`.

**Files you may change:** `src/guardian*.jsx`, `src/main.jsx`, `server/app.mjs`, `server/routes/**`, `server/migrate.mjs`, `src/companions.*`, `src/child-home.*`, `src/ui/Companion.jsx`, `server/engines/next-best-action.mjs`, `server/engines/journey/**` (new). Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 33`

## Step 34. What Azouz knows, the school day and the weekly message

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-18 | one | step 33 | JOURNEY_MANAGER | H10 |

**Why.** Trust grows when a parent can see and delete what the system remembers.

**What is there today**

- Interests are saved. The parent cannot see them in one place.

**What to do**

1. The page with delete, the school topic matched to our 504 skills, the weekly message.

**What not to do**

- Email only with O18 and consent. The page works without it.

**Done when**

- A deleted line has no effect on the next plan.
- No evidence gives the quiet week message.

**Read first:** `specs/AZOUZ.md`.

**Files you may change:** `src/guardian*.jsx`, `src/main.jsx`, `server/app.mjs`, `server/routes/**`, `server/migrate.mjs`, `src/companions.*`, `src/child-home.*`, `src/ui/Companion.jsx`, `server/engines/next-best-action.mjs`, `server/engines/journey/**` (new). Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 34`

## Step 35. Reasons to come back, without pressure

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-18 | one | step 33 | WEEKLY_MYSTERY | H10 |

**Why.** Children return for a story that continues, not for a lost streak.

**What is there today**

- The streak and coins exist.

**What to do**

1. Ideas jar, mystery of the week with eight weeks of content, one shared challenge, a calm end and a calm start.

**What not to do**

- No ranking, no lost streak message, no push at night.

**Done when**

- Every plan can solve the mystery with skills of its free level.
- The day ends when the time limit ends.

**Read first:** `specs/AZOUZ.md`.

**Files you may change:** `src/guardian*.jsx`, `src/main.jsx`, `server/app.mjs`, `server/routes/**`, `server/migrate.mjs`, `src/companions.*`, `src/child-home.*`, `src/ui/Companion.jsx`, `server/engines/next-best-action.mjs`, `server/engines/journey/**` (new), `server/content/**`, `content-drafts/**`. Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 35`

## Step 36. Family and growth

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-19 | 3 | step 20, 23 | FAMILY_GROWTH | H11 |

**Why.** The best ideas of the marketing files, turned into features that also help the child.

**What is there today**

- The trial and the demo family exist.

**What to do**

1. PR A: family mission, siblings mission, waiting room mode.
2. PR B: the book, the gift link, the safety board.
3. PR C: codes, referral, pause, end of period email.

**What not to do**

- A child account never sees gifts, codes or referral.

**Done when**

- A code cannot be used twice, also by two requests at once.
- A closed gift link shows nothing about the child.
- Waiting room mode leaves nothing in the browser.

**Read first:** `specs/PUBLIC_AND_GROWTH.md`.

**Files you may change:** `src/guardian*.jsx`, `src/main.jsx`, `server/app.mjs`, `server/routes/**`, `server/migrate.mjs`, `src/trial*`, `src/family-device.*`, `server/billing/**`, `src/admin-control/**`, `server/engines/admin/**`, `server/spa-routes.mjs`, `server/growth/**` (new), `package.json`, `package-lock.json`. Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 36`
