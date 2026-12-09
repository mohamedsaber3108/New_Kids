# PRD — USAM Kids (v4.0)

> Requirements detail lives in the 71 prompts (`08_PROMPTS`) executed as tasks T001–T071. This PRD fixes scope, priorities and product rules that every task must respect.

## 1. Scope by surface
| Surface | Must have at launch | Source tasks |
|---|---|---|
| Child app (PWA, RTL, ar/en) | 7 worlds, level map, mission player for 66 activity types in 10 layout archetypes, hints ladder, voiced characters, reflection, My Island/avatar, offline last 3 missions | T001–T071 (phases 1, 2, 7, 8, 9, 10) |
| Parent | account = data controller, consent capture (PDPL 151/2020 + Decree 816/2025), child profiles, weekly report, controls (voice, time, quiet hours), billing | P-21, P-45, P-64, P-65 |
| Admin (Control Center) | 14 sections, roles + 2FA, vault, engine room with a binding slot per engine, generation studio (AI/manual/mixed), batches started only by owner, prices/plans/coupons, users/invites/emails, audit | P-22, P-63–P-67, P-23, P-24, P-25 |
| Content factory (server worker) | spec → skeleton → model fills text → code gates → council → frozen item; voice render nightly | P-69, P-37–P-40, P-46–P-53, P-56, P-58, P-71 |

## 2. Content volume (fixed by specs)
2,016 core missions + 168 projects + 336 situations + 168 simulations = **2,688 specs**; 3 variants each → 7,392+ playable items. `CURRICULUM_SCALE=2` doubles it. Every spec lists: skill, slot, activity types, teaching mode, companion (band-valid), theme, constraints, difficulty target, evidence weight, generator (constructive or template family), voice requirements, checks.

## 3. Language
Fixed by `09_DATA/style_guide.json`: register per field and band (A/B Egyptian in `say`/`prompt`, MSA in objectives), Western digits, no on-screen tashkeel except a whitelist, deterministic diacritization for TTS, glossary lock per domain, closed names list, ar↔en parity checks, readability caps per band.

## 4. Characters
15 locked sheets (`09_DATA/characters/*.json`): personality, home domains, bands, role per band, knowledge boundaries + hand-off rules, never-discusses list, emotions, voice binding, safety lines. Live AI tutor runs with the compiled sheet and an output classifier; on rejection it falls back to approved lines.

## 5. Voice
Pre-rendered for all fixed lines (V0), runtime TTS only for dynamic lines (V1), SFX layer (V2), optional child mic on device (V3, never stored). Service: RAWI (TDR-004).

## 6. Pricing (owner can edit everything in Admin; these are launch defaults)
| Plan | Monthly EGP | Yearly EGP |
|---|---|---|
| Free Explorer | 0 | 0 (1 mission/day/domain, first 2 worlds, basic weekly report) |
| Single child | 149 | 1,190 |
| Family (≤ 3 children) | 249 | 1,990 |
| School licence | — | 300–450 per pupil |
Payments via one gateway (Paymob or Fawry Pay: cards, wallets, Meeza, InstaPay, Fawry cash). `FREE_ACCESS` mode stays available. Re-price review every 6 months.

## 7. Ethical engagement rules (binding)
**Allowed:** visible mastery progress; weekly goals (not daily streaks) with auto-pause; strategy praise; collections that double as review; free choice among 2–3 next missions; "stop here" offered first after each mission; personal-best only; a plant that recovers fully after one review.
**Forbidden:** streak-loss language; countdowns in core learning (C/D opt-in challenge timers only); random/variable rewards, loot boxes, limited-time FOMO; leaderboards/peer comparison; sad/guilty/lonely characters or "I missed you"; push notifications to children; autoplay into the next mission; infinite feeds; rewards for time spent or clicks; confirm-shaming; gating breaks behind rewards. Any nudge experiment needs an ethics note and a parent-visible toggle.

## 8. First session (P-68)
First win in ≤ 90 seconds, no reading needed in band A, voice + tap entry, the companion introduces itself with the disclosure line, the child picks between 2 worlds, ends with "stop here or one more?".

## 9. KPIs (Admin dashboard)
D1/D7/D30 retention, weekly active children, missions per week, independent mastery rate, delayed retention pass rate, parent report open rate, trial→paid, annual mix, factory first-pass acceptance per model tuple, cost per published item, voice QA pass rate.

## 10. Compliance
Guardian consent before any child data; data minimisation; no ad SDKs; child audio never stored; profiling limited to learning; export/delete on request; audit log. Lawyer review before paid launch (owner step).
