# The quality of the missions

Counted by script over all 1,344 playable missions: 6,972 steps, 5,628 of them graded.

| Question | Result | What it means |
|---|---|---|
| How many kinds of activity? | 6 kinds in 7 fixed sequences, the same in every world | Coding, math and English are played the same way |
| What does the child mostly do? | 3,079 graded steps (54.7%) are a true or false judgement | Too much judging, too little doing |
| Do texts repeat? | In a skill the child sees 54 texts, 37 of them different: 32% are repeats. In 249 of 252 skills a text comes 3 times | The third time the child remembers, and does not think |
| Do questions repeat? | Three question sentences are used 504, 252 and 252 times | It feels like a form |
| Can a child guess? | The right choice is the longest in 40% of the choices (chance is about 33%). Positions are balanced. Among true or false answers 58% are false | A small hint for a clever guesser |
| How much reading? | 112 words on average for ages 7 and 8, up to 162. 120 for ages 9 and 10 | Long for a weak reader |
| Pictures or sound? | None | The largest gap for ages 7 to 10 |
| Does the child learn why? | Not after an answer. 1,512 written explanations are not used | The cheapest improvement of all |
| Does the guide speak? | On 840 of 6,972 steps | The guides are mostly absent |
| Who has content? | Levels 1 to 12: ages 7 to 10. Level 13 is in review | Ages 11 to 15 have nothing of their own yet |

**What is good and stays.** Every mission has both languages, a skill, knowledge cards, checked numbers and age words. Right answers are not always in the same place. Each statement has a known misconception behind it.

**The cause is one file.** `scripts/vp10/build-missions.mjs` puts each bank into the same template. Steps 09, 10 and 12 change the template. Steps 14 and 15 run it again over the old levels.
