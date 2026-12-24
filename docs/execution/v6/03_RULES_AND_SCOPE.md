# Rules and scope

This page keeps the work inside its borders. It adds to AUTOPILOT.md and changes nothing in it.

## One step at a time
- A step has one branch: `kit/v6-step-NN-short-name`. Its pull request title starts with `Step NN:`.
- One step and one content batch (step 15) may be open together. Nothing more.
- A step is DONE when every line of "Done when" has a proof in the pull request. Otherwise it is PARTIAL and the missing line is named.
- Later steps wait. Do not prepare them "on the way".

## What you may change
- The files in the list of the step, tests, and the documents of `docs/execution/`.
- Up to 3 more files when the step cannot work without them. Write each one in `docs/execution/v6/scope-exceptions.json` as `{"step": "08", "path": "...", "reason": "..."}`. More than 3 means the step must be split: say it in the report.
- The kit itself is changed only in step 01.

## What you may not do
- No page, button, section, setting or library that the step does not name.
- No rename, format change or clean-up outside the step.
- No test removed, skipped or made weaker.
- No new outside request, tracker or service.
- No text that promises something that does not work yet.
- No turning on of a flag on the live site.

## When something is in the way
| Case | Do |
|---|---|
| The code already does it | Prove it with a test, mark the line done, go on |
| The code disagrees with the kit | The code is the fact. Choose the smallest change that keeps the owner's decision |
| A fault outside the step | One line in `OPEN_GAPS.md`. Repair it now only if it blocks the step, loses data or touches the safety of a child |
| A good new idea | One line in `docs/execution/v6-ideas.md`. Do not build it |
| Two tries failed for the same reason | Stop that part, write what was tried, take the next step that does not need it |
| An owner item is missing | Take the next step that does not need it |

## Report after each merge
1. Owner requests DONE n of total. Missions playable n of 2,688.
2. Step NN: DONE or PARTIAL, with the link.
3. What a child or a parent sees now, in one or two sentences.
4. The output of `scope-check.mjs`.
5. Next step.
6. DEPLOY NOW or NO DEPLOY NEEDED.

## What the tags mean
Tags from VP-11 to VP-23 keep the link with the checklist and with v6.0. The specs and the pricing table use them. `01_ROADMAP.md` shows the steps of each tag. The number of the step decides the order.
