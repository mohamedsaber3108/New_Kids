# Reality check — kit v5.0 additions (2026-12-09)

**Verdict: NEEDS WORK (B-).** The knowledge cards are strong: I sampled 14 across all 7 domains and found the facts and worked examples correct. The 8 learning-science citations I spot-checked are real and correctly cited (Roediger & Karpicke 2006, Adesope 2017, Rowland 2014, Dunlosky 2013, Cepeda 2006, Brunmair & Richter 2019, Sweller 1988, Castles 2018). The Arabic in the cards follows the bands as intended: Egyptian Arabic for bands A/B and near-MSA for C/D. `kit_selfcheck` passes (`types 66 specs 2688 errors 0`), but it does not check whether the briefs, voices and avatars agree with each other, and the defects below are all of that kind.

**What I ran and read:** `kit_selfcheck.mjs`; a card-count and dialect scan of the 504 cards; statistics over `briefs.jsonl`; reads of `build_briefs.mjs`, `kiro_checker.mjs` (lines 95-129), `task_index.json`, P-76, the avatar files, `voice_casting.json`, `voice_bible.json` and section 4.1 of the voices doc. I sampled `13_DOCS/ui` lightly. I did not run `build_briefs.mjs` because it rewrites `briefs/`.

## Defects (ranked)

1. **HIGH — The three voice/avatar data files disagree on every character's age and voice.** Fix: make `voice_casting.json` the only source of age and timbre, regenerate `voice_bible.json[].timbre` and `avatars/characters/*.avatar.json source.voice_timbre` + `look.age_impression` from it, and add a selfcheck that fails on any mismatch.
   - `voice_casting.json` gives tala "girl ~10", codey "boy ~10", nour "~22" and atlas "man ~28".
   - The `*.avatar.json` files give tala 15, codey 12, nour 17 and atlas 18.
   - `voice_bible.json` still says `male/female-adult-warm` for all 14 humans, and every avatar `source.voice_timbre` still says `*-adult-warm`. G6 says it supersedes "adult-warm" (`v4_amendments.md:82`), but these files were never updated.
   - Result: a 10-year-old voice would play on a 15-year-old body.

2. **HIGH — The avatar age rules break the owner's "real small children" request.** `avatar_design_system.md:52` sets a hard rule that no companion looks younger than 12. D37 (`decisions_needed.md:65`) is still open, yet P-76 (T065) is told to implement the design system as written. Fix: block T065 until D37 is answered. If the answer is "peers look 10-12", change line 52 and the `age_band` tokens before T065 starts.

3. **HIGH — Challenge missions show a hint step they are not supposed to have.** All 504 challenge briefs set `disabled:true` on the hint step in the JSON, but the `.md` view leaves that flag out (`build_briefs.mjs:70` and `:107`). So `briefs/*/L*.md` shows "Hint ladder (only when stuck)" right under "Goal: independent depth with no hints" (example: `briefs/math/L09.md`, spec `challenge.1`). Fix: drop the hint step from challenge briefs, or print "DISABLED — hints only after submission".

4. **HIGH — Activities are picked by slot rotation, not by what the skill needs** (`mission_specs.mjs:43`). Examples:
   - Equivalent fractions gets `geometry_construct` and `physics_sim`; `physics_sim` appears in 21 math missions.
   - `fraction_bars` is used only 12 times across all of math.
   - Kiro has to invent a nonsensical item or quietly swap the activity.

   Fix: add a skill→allowed-activities map to the knowledge cards, and fail the build when a spec's activity is not in it.

5. **MED — The checker does not actually enforce G2** (`kiro_checker.mjs:128`). It only checks the options that are already in `misconception_map`, so an item with an empty map passes. Fix: require every non-correct option id to appear in the map.

6. **MED — The G7 UI check is weak** (`kiro_checker.mjs:96`):
   - It only sees `src/**/*.jsx|tsx|css` and `index.html`, so `.ts`/`.js` UI files, `public/` and asset changes skip the gate.
   - It trusts any line of evidence text that says "PASS".

   Fix: widen the regex, and have CI run `npm run ui:gate` itself instead of reading text.

7. **MED — The brief text has three generic gaps that leave room to guess:**
   - Every slot's objective is "child can say <key idea>" (`build_briefs.mjs:86`); `mastery_evidence` is in the JSON but never shown in the `.md`.
   - Reflect is always hard-coded to Nour, even when Nour is not one of the mission's companions (`:74`).
   - The interleave rule is printed under the Explore step (`:34`).

   Fix: build the objective from `mastery_evidence` per slot, use the host companion for reflect, and put the interleave rule under Try.

8. **MED — Factory tasks come before the knowledge cards they depend on.** P-72 (T028) runs after the generators (T019-T022) and the factory worker (T027). Content produced in those tasks has no `spec_id` or brief yet. Fix: forbid persisted content before T028, or move P-72 ahead of P-40.

9. **LOW — The Arabic reading-text rule contradicts the style guide.** MDR-24 (`mission_design_rules.json:1052`) puts reading text and stories in MSA for band A. `style_guide.json` `register_by_field` has no story field, and the voices doc (§4.1, line 153) only says "ar-EG for A/B". Fix: add `story`/`read_text` fields to `register_by_field`.

10. **LOW — One card contradicts its own note.** `math.L14.s2` misconception fix says "removing a debt raises the balance", but the same card's accuracy note bans debt framing. Fix: reword the fix to "removing a negative".
