# Spec: content and the way it is delivered (steps 12 to 17 and 23 to 30)

The words of the missions passed many checks. The way a child meets them is not varied enough. The numbers are in `analysis/MISSION_QUALITY.md`.

## 1. The recipe (steps 12 to 15)
Use the types that are already built and that fit the world. Change `scripts/vp10/build-missions.mjs` and the bank format; keep all checks.

| World | Use these built types more |
|---|---|
| Coding | `parsons`, `predict_output`, `order` |
| Math | `estimate`, `equation_build`, `pattern_build`, `match` |
| English | `sentence_puzzle`, `cloze`, `match`, `listen_choose`, `write_short` |
| AI | `categorize_table`, `choose_with_reason`, `predict_output` |
| Thinking | `argument_puzzle`, `rank`, `choose_with_reason` |
| Entrepreneurship | `plan_builder`, `rank`, `estimate`, `categorize_table` |
| Life | `timeline`, `plan_builder`, `choose_with_reason` |

Rules for a level of 16 missions:
- at least 8 different types, and at least 4 from the row of that world;
- no type is more than 25% of the graded steps. `true_false`, `true_false_why` and any other two-way judgement count together as one type;
- a text appears once in a level. A review may use the idea again with new words or new values;
- the right choice is the longest one in at most 35% of the choices;
- no question sentence is used more than 3 times in a level;
- every graded step has an `explain` in both languages;
- ages 7 and 8: at most 90 words to read in a mission, and a picture or an object in at least half of the steps. Ages 9 and 10: at most 120 words;
- in ages 7 to 10 review is spread over days. Do not mix many skills in one mission and do not add tests to teach (see `analysis/RESEARCH.md`);
- no sequence of types is used more than 3 times;
- `true_false_why` at most once in a mission;
- a type is used only in the bands the activity catalogue allows and where it plays well with a keyboard, a finger and a screen reader.

Add `scripts/vp10/variety.mjs`: prints these numbers for each level and fails for a new level that breaks a rule. Levels 1 to 14 are listed as known exceptions. Step 14 repairs level 1, because that is what a free family sees. Step 15 repairs the others, one between two new levels.

## 2. Making something real (steps 23 to 30)
Every level ends with something the child made. One small maker for each world, reused at all levels with other limits. They pull forward T045, T048, T051, T055 and T057; tick those tasks only for what is really done.

| World | Maker | The child leaves with | What code can check |
|---|---|---|---|
| Coding | Block stage with Blockly: move, repeat, if, events | a small game that plays | it runs, uses the target idea, reaches the goal |
| Math | Number line, fraction bars, shapes and graphs | a drawing that shows the rule | the values are equal, the shape has the properties |
| English | Comic with 3 to 6 frames, speech and own word book | a comic to print | target words used, frames complete |
| Entrepreneurship | Adam's shop: cost, price, customers, 5 days | a shop report | the profit is calculated correctly, a reason is written |
| AI | Train a robot with cards: examples, test, bad examples | a trained sorter and its mistakes | tested on new cards, one mistake explained |
| Thinking | Mystery board: clues, links, conclusion | a solved case | each claim is linked to a clue |
| Life | A story with choices and consequences, or a week plan | their own story or plan | two endings, a reason for the choice |

Rules:
- Code gives feedback about facts only. Taste, drawing and story are never graded.
- After making: "Defend it". Three questions: what does it do, what was hard, what would you change.
- Saved to the private projects page. Print to one A4 page. Undo and automatic saving.
- The first robot trainer uses cards with numbers and a small nearest-neighbour function of our own. No camera, no upload.
- Works with a finger at 375, with a keyboard, right-to-left, and with reduced motion. The library is loaded only on its own page.
- **Grand project (Max)**: four weeks, three teachers, one product. Example: a game about saving water: Codey the game, Faris the numbers, Luma the English page. It joins T069.

Order: coding, then the comic, the shop, math, the robot, the mystery board and the life story. Each is its own PR and turns one more part of `level_making` on. The plan feature `level_making` becomes LIVE only when all seven worlds have a maker.

## 3. Better thinking inside a mission (steps 16 and 17)
| Move | How it works | Limit |
|---|---|---|
| Help in three stages | a question that points to the idea, a near example with other values, then after two wrong tries the full reason | after the reason comes a similar new item, so the child ends with a success of their own |
| Explain another way | a drawing or a short story from the knowledge card | written and reviewed content, never made on the spot |
| How sure are you | one tap before checking: sure, a little, guessing | in the third step only, optional, never lowers a score |
| My mistake card | the child keeps a mistake and its fix; it returns with the review queue | the child may delete it |
| Azouz's mistake | Azouz solves with a known misconception; the child finds it | clearly presented as a game: "I made one mistake, can you find it?" |
| Teach a grown-up | the child explains one idea to a parent, who answers one question | works without a parent: explain it to a toy |

Each move has its own flag. Compare the number of missions finished and the independent answers a week later with the flag on and off, on the demo family and then on real families who agreed.

## 4. What not to do
No new world before the seven are complete. No longer missions. No points for speed. No claim that a child has a "learning style".
