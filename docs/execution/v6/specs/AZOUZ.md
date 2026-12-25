# Spec: Azouz, manager of the journey (VP-18, then VP-20)

Goal: a bigger job for Azouz with the engines we have. No model of our own. VP-18 works with rules and written content only. VP-20 adds a live model behind checks.

## His job in one sentence
He turns what the parent wants and what the evidence shows into the next steps, explains why, and tells the parent what happened.

## VP-18: the journey manager
**The parent's goal.** The parent picks one of eight goals or writes a sentence: think before answering, read with understanding, speak English with confidence, love math, first steps in coding, finish what they start, use AI safely, handle feelings and friends. A written sentence is matched to a goal by a word list in both languages. If nothing matches, Azouz shows the eight goals. He never pretends to understand.

**The plan.** World, teacher, four missions, one thing to make, one activity at home and a short reason. It is built from `next-best-action`, mastery, due reviews and the child's interests. It respects the plan of the child and the time limit.

**When he adjusts it.** Plus and Pro monthly, Max weekly, from the catalogue value `azouz_adjusts`. On every paid plan the parent may also ask for one extra change a month.

**The school day.** The parent types what the class is studying. It is matched to our 504 skills. No match: he says so and saves the topic for the content team without the child's name.

### The permission ladder
| Level | Examples |
|---|---|
| Does alone | order today's steps, offer a hint, bring back a review |
| Does and tells the parent | change next week's plan, make a mission easier |
| Waits for the parent's tap | change the chosen world, share a project, send an email to another adult |
| Never | ask for private data, talk about prices with a child, contact anyone outside the family, raise the time limit, open chat about any subject |

### Three pages for the parent
1. **What Azouz did**: each action, its reason, its evidence, and Undo when it can be undone.
2. **What Azouz knows**: interests, goals, strengths. Each line can be deleted. A deleted line is not used again.
3. **Weekly message** (Max): what the child finished, how they thought, one question for lunch. Written from templates with real evidence. No evidence, no message: "A quiet week. Here is a small start."

### In the child's day
- Ideas jar: the child writes or picks an idea. Azouz brings one back each week.
- Mystery of the week: four clues, one in each of four worlds. Clues use level 1 skills so every plan can play.
- Challenge without a loser: one number for all children together, for example "10,000 bridges". No names and no ranking.
- When time ends: a short story line and tomorrow's first step, then rest.
- Calm start: one breath, one easy task, fewer moving things.

## VP-20: live Azouz
It extends T072 / P-17. It stays OFF until every line below is true.
1. A lawyer has answered on children's data (`owner/DECISIONS_AND_BANK.md`). The parent has given a separate consent.
2. The owner typed the provider key into the vault and set a monthly limit in money.
3. Personal data is removed before anything leaves the server. The child's name is never sent.
4. The model may only choose from our tools: `choose_world`, `assign_teacher`, `pick_mission`, `give_hint`, `explain_another_way`, `record_thinking`, `draft_report`, `ask_parent`, `stop_session`, `hand_to_human`. The server checks each call as if it came from a stranger.
5. A mission the model writes goes to the content checks and a person. A child never sees it directly.
6. He helps inside a mission only. He never gives the answer. He says he is a computer program when asked.
7. Worrying words use the distress flow that is built. The model does not answer them.
8. A red-team set of at least 200 Arabic and English cases runs in CI before each change of prompt or model. A child-safety failure blocks the change. promptfoo is the runner. NeMo Guardrails and Presidio are compared with our own checks on the same set and adopted only if they catch more.
9. A broken or slow provider falls back to the rules without an error for the child.

**The budget.** The tokens of the pricing file (5M, 10M, 25M a month) are internal ceilings. A parent sees sessions left. Measure the real tokens of a session for two weeks with the demo family, then the owner sets the number of sessions in Admin. Until then `live_azouz_sessions` is 0 and is not shown.
