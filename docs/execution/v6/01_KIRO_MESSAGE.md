# The message for Kiro (copy everything below the line)

---

Owner order, 2026-12-24. I attached `USAM_Kids_Upgrade_Kit_v6.1.zip`. It is the final version and it replaces v6.0. It does not replace kit v5.0, AUTOPILOT.md or the checklist.

The work is 6 phases and 38 steps. Each step says why, what is there today, what to do, what not to do, which files you may change and when it is done.

Start like this:
1. Finish the open pull request of level 13 and merge it as it is. Do not build another level with the old recipe.
2. Unzip into `docs/execution/v6/`. If v6.0 is there, follow `02_REPLACE_V6.0.md` first.
3. Read `03_RULES_AND_SCOPE.md` and `01_ROADMAP.md`. Then open `phases/PHASE_1.md` and do step 01.
4. Go on step by step. Read a spec only when a step names it.
5. Before every pull request run `node docs/execution/v6/tools/scope-check.mjs --step NN` and paste the output in the pull request.

My decisions:
- The plans are Free, Plus, Pro and Max, for each child, with a sibling discount. The numbers are in `data/plans.seed.json`. They replace Child 199 and Family 299.
- The US dollar price is the base for every country except Egypt. Never convert from the Egyptian pound.
- I change every price, limit and feature of a plan from Admin without a release.
- Repair what exists before adding. Step 03 (finished missions count everywhere) and step 04 (the right start for each age) come before any new feature.
- Payments are the last step.

Do only what the step says. A good idea that is not in the step goes to `docs/execution/v6-ideas.md` in one line, and you do not build it.

Rules that stay: branch, pull request, green CI, at most two open pull requests, flags OFF, screenshots at 375 and 1280 in Arabic and English, no secret in chat, code, logs or tests. Every report starts with the two counts, names the step, and ends with DEPLOY NOW or NO DEPLOY NEEDED. Do not stop between steps. If the code disagrees with this kit, the code is the fact: write the difference in the pull request and choose the smallest change that keeps my decision.

---
