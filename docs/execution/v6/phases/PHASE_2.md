# Phase 2: A mission made for a child

The way a child meets a mission changes: touch, pictures, voice, a real explanation, and a new recipe for the content.

Do the steps in order. Read `03_RULES_AND_SCOPE.md` once before the first step.

## Step 07. A calm mission screen

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-22 | one | the step before it | PLAYER_V3 | H18 |

**Why.** A child in a mission should see the mission. Today they also see the site menu and the site footer.

**What is there today**

- The player is a form inside the normal page. The title is printed again as the question text.
- A guide speaks on 840 of 6,972 steps.

**What to do**

1. Inside a mission show only: close, progress dots, the step, one main button.
2. Remove the text that repeats the title.
3. Show the guide of the world beside each step. Speak only when the mission has a line for it.
4. Closing asks nothing and keeps the place, as today.

**What not to do**

- Do not change answers, scoring or hints.

**Done when**

- At 375 the question and the main button are visible without scrolling on a normal step.
- All present player tests pass with the flag on and off.

**Read first:** `specs/MISSION_PLAYER.md`.

**Files you may change:** `src/mission-player-v2/**`, `src/site-chrome.css`, `src/main.jsx`, `src/ui/Companion.jsx`. Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 07`

## Step 08. Touch in place of dropdown lists

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-22 | one | step 07 | PLAYER_V3 | H18 |

**Why.** Dropdown lists are a tool for office forms. A child of 7 sorts things with a finger.

**What is there today**

- Sort and match use `<select>`: 6 lists in one step, 588 missions, 3,528 lists.
- Order uses up and down buttons.

**What to do**

1. Sort: tap a card, then tap its box. Dragging also works.
2. Match: tap one side, then the other.
3. Order: drag, or tap the cards in order. Keep the arrow buttons for the keyboard.
4. Targets are at least 44 px. The keyboard and a screen reader can do everything a finger can.
5. The answer sent to the server keeps its present shape.

**What not to do**

- Do not add a drag library before trying pointer events. If one is needed, write why in the PR and check its licence.
- Do not change the activity engine on the server.

**Done when**

- One mission of each kind is finished by touch at 375, by mouse and by keyboard only, in both directions of writing.
- No `<select>` is left in the player with the flag on.

**Read first:** `specs/MISSION_PLAYER.md`.

**Files you may change:** `src/mission-player-v2/**`, `src/type-targets.css`. Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 08`

## Step 09. Say why, after every answer

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-22 | one | step 07 | PLAYER_V3 | H19 |

**Why.** Of everything in this kit, this costs the least and helps learning the most. A review of 77 maths apps found larger gains when feedback explains why an answer is right or wrong.

**What is there today**

- The banks in `content-drafts/vp10/` hold 1,512 explanations of situations. The builder never uses them.
- The banks also hold 3,024 reasons for statements. About half are in the missions, and only as one of three choices, not as an explanation.
- The answer route returns one of five fixed sentences.

**What to do**

1. Carry `explain` in both languages from the bank to the private part of the mission.
2. Return it in the answer: after a right answer one short line, after the second wrong answer the full reason.
3. Never send it before the child answers.
4. After a wrong answer and its reason, offer one similar new item when the bank has one.

**What not to do**

- Do not write new explanations where the bank has one.
- Do not change ids or right answers.

**Done when**

- A test proves the public mission never holds an explanation or an answer.
- Every graded step of levels 1 to 12 has an explanation in both languages, or is on a printed list of missing ones.

**Read first:** `specs/MISSION_PLAYER.md`, `analysis/RESEARCH.md`.

**Files you may change:** `scripts/vp10/**`, `server/content/missions-v2/**`, `server/routes/missions-v2.mjs`, `server/content/content-store.mjs`, `server/engines/activities/**`, `shared/schemas/mission.schema.json`, `src/mission-player-v2/**`. Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 09`

## Step 10. Pictures drawn from data

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-22 | one | step 07 | PLAYER_V3 | H20 |

**Why.** A child of 7 cannot learn fractions, a flow or a plan from sentences only.

**What is there today**

- No mission has a picture. The mission format has no field for one.

**What to do**

1. Add an optional `visual` to a step: a type, its numbers and a text description in both languages.
2. Build eight small SVG types: number line, bars, groups of objects, shape, flow of steps, balance, table of clues, scene with up to 5 objects.
3. Check the numbers of a visual against the question in the build, for example 3 of 4 bars filled for three quarters.
4. Add visuals to level 1 of the seven worlds.

**What not to do**

- No generated images and no stock photos.
- A picture never gives the answer away.

**Done when**

- Each of the 8 types is shown at 375 and 1280, right to left and left to right.
- At least half of the steps of level 1 have a visual that helps.
- A mission without a visual looks as before.

**Read first:** `specs/MISSION_PLAYER.md`.

**Files you may change:** `shared/schemas/mission.schema.json`, `scripts/vp10/**`, `content-drafts/vp10/**`, `server/content/missions-v2/**`, `server/routes/missions-v2.mjs`, `server/content/content-store.mjs`, `src/mission-player-v2/**`, `src/visuals/**` (new). Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 10`

## Step 11. Read it to me

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-22 | one | step 07 | PLAYER_V3 | H20 |

**Why.** A child of 7 or 8 may think well and read slowly. Reading must not stop them.

**What is there today**

- The v2 player has no sound. A mission has about 112 words for ages 7 and 8, up to 162.

**What to do**

1. A speaker button reads the question, then each choice when tapped, in the language of the text.
2. Use the voices of the device only (`localService` is true). If there is none for the language, hide the button.
3. No automatic reading unless the parent turns it on.
4. Stop the voice when the step changes.

**What not to do**

- No outside voice service. The text of a child is never sent anywhere.
- No recording.

**Done when**

- Works in Arabic on one Android phone and one iPhone, or the PR says honestly which one was not tested.
- With no voice there is no button and no error.

**Read first:** `specs/MISSION_PLAYER.md`.

**Files you may change:** `src/mission-player-v2/**`, `src/read-aloud.js` (new), `src/guardian-details.jsx`. Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 11`

## Step 12. A new recipe for the missions

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-11 | one | step 08, 09, 10 | none | H6 |

**Why.** All missions come from one builder. One change there improves every level that is built after it.

**What is there today**

- 54.7% of the 5,628 graded steps are a true or false judgement.
- 6 activity types and 7 fixed sequences, the same in all worlds. 23 types are built.
- Inside a skill 32% of the texts are repeated.

**What to do**

1. Write `scripts/vp10/variety.mjs`. It prints the numbers of a level and fails when a rule of `specs/CONTENT.md` section 1 is broken.
2. Teach the builder the types that fit each world.
3. Update `vp10-bank-brief.md` with one good example of each new type.
4. Keep every present check of the banks.
5. List levels 1 to 14 as known exceptions.

**What not to do**

- Do not build a level in this PR.
- Do not rewrite published levels here.

**Done when**

- The report on level 1 shows the numbers of `analysis/MISSION_QUALITY.md`.
- A small sample level passes the rules and one with too many true or false steps fails.

**Read first:** `specs/CONTENT.md`, `analysis/MISSION_QUALITY.md`.

**Files you may change:** `scripts/vp10/**`, `docs/execution/vp10-bank-brief.md`, `shared/schemas/**`, `server/engines/activities/**`. Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 12`

## Step 13. First new level with the new recipe

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-10 | one | step 12 | none | H6 |

**Why.** It proves the recipe on real content before older levels are touched.

**What is there today**

- Levels 13 and 14 are merged with the old recipe, because ages 11 to 13 had nothing of their own.

**What to do**

1. Build level 15 of all seven worlds, or the next level that is not merged.
2. Put the variety report in the PR.
3. Play two missions of each world by hand in both languages.

**What not to do**

- If the recipe has a fault, fix it in a step 12 PR first.

**Done when**

- The variety check passes.
- `tests/vp10-play-browser.e2e.mjs` plays every mission of the level.

**Read first:** `specs/CONTENT.md`.

**Files you may change:** `content-drafts/vp10/**`, `server/content/missions-v2/**`, `scripts/vp10/**`. Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 13`

## Step 14. Repair level 1 of every world

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-23 | one | step 12, 10 | none | H21 |

**Why.** Every free family and every visitor meets level 1. It decides whether they stay.

**What is there today**

- Level 1 has the old recipe: 16 missions for each world, 112 in all.

**What to do**

1. Rebuild the 112 missions with the new recipe, visuals and explanations. Keep the mission ids and the skills.
2. Keep good questions. Replace repeated and weak ones.
3. A child who finished an old version keeps it as finished. A half-finished mission starts again from step 1, with a kind sentence.

**What not to do**

- Do not change the order of the skills.
- Do not add missions. 16 is enough.

**Done when**

- The variety check passes for level 1 and it leaves the exception list.
- The trial still works without an account.
- Progress of a test child before and after is in the PR.

**Read first:** `specs/CONTENT.md`.

**Files you may change:** `content-drafts/vp10/**`, `server/content/missions-v2/**`, `scripts/vp10/**`, `server/routes/missions-v2.mjs`. Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 14`

## Step 15. Content track: one new level, one repaired level

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-23 | one for each batch | step 13, 14 | none | H21 |

**Why.** Older children need new levels and younger children need better ones. Alternating serves both.

**What is there today**

- Levels 16 to 24 are missing. Levels 2 to 14 have the old recipe.

**What to do**

1. After each merged step from 16 on, do one batch: a new level, then next time a repaired level, starting with level 2.
2. A batch is one level in seven worlds in one PR.
3. This step stays IN PROGRESS until level 24 is published and levels 1 to 14 are repaired.

**What not to do**

- Never two batches one after the other while a product step is ready.

**Done when**

- Each batch passes the variety check and the play test.
- The report shows missions playable and levels repaired.

**Read first:** `specs/CONTENT.md`.

**Files you may change:** `content-drafts/vp10/**`, `server/content/missions-v2/**`, `scripts/vp10/**`. Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 15`

## Step 16. Better help when a child is stuck

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-16 | one | step 09 | HINT_LADDER, CONFIDENCE_TAP | H8 |

**Why.** Help must move the child forward. A new study in American schools found clear explanations worked better than long chains of hints, so the ladder is short.

**What is there today**

- Hints exist. After several tries the step is closed for the child with a kind line.

**What to do**

1. Three stages: a question that points to the idea, a near example with other values, then the full reason and a similar new item.
2. "Explain it another way" shows the drawing or short story of the knowledge card.
3. "How sure are you?" is optional and never changes a score.

**What not to do**

- No text written by a model at the moment of play.
- No hint holds the answer.

**Done when**

- An automatic check finds no answer inside a hint, and ten are read by hand.
- With the flags off the mission is as before.

**Read first:** `specs/CONTENT.md`, `analysis/RESEARCH.md`.

**Files you may change:** `src/mission-player-v2/**`, `server/routes/missions-v2.mjs`, `server/engines/pedagogy*.mjs`, `content-drafts/**`, `server/content/missions-v2/**`, `scripts/vp10/**`. Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 16`

## Step 17. Learn from mistakes

| Tag | Pull requests | Needs | Flag, OFF | Checklist |
|---|---|---|---|---|
| VP-16 | one | step 16 | MISTAKE_CARDS, AZOUZ_MISTAKE, TEACH_BACK | H8 |

**Why.** Children learn a lot from finding a mistake and from explaining an idea to someone.

**What is there today**

- The review queue exists. It returns skills, not the child's own mistakes.

**What to do**

1. My mistake card: the child keeps a mistake and its fix. It returns with the review queue and can be deleted.
2. Azouz's mistake: the child finds one known misconception from `server/content/misconceptions.json`.
3. Teach a grown-up: explain one idea to a parent, or to a toy.

**What not to do**

- Mistakes are never shown to a brother or a sister.
- The word "failed" is not used.

**Done when**

- A card returns on its review day.
- Deleting the child deletes the cards.

**Read first:** `specs/CONTENT.md`.

**Files you may change:** `src/mission-player-v2/**`, `src/practice-screen.*`, `server/routes/practice.mjs`, `server/routes/missions-v2.mjs`, `server/engines/review*.mjs`, `server/migrate.mjs`, `content-drafts/**`, `server/content/**`. Tests and `docs/execution/` are always allowed.

**Check before the PR:** `node docs/execution/v6/tools/scope-check.mjs --step 17`
