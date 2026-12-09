# Requirements — Child self-start, parents, live tutor

> Source of truth: the prompts listed below (`08_PROMPTS`) + `10_GUARDRAILS/v4_amendments.md`. EARS form. Generated (blueprint@4.0 (2026-12-09)).

## T071 — الطفل يبدأ بنفسه: أول 5 دقائق، ودخول صوتي لمن لا يقرأ، وسد النواقص (E01 + E16 + E34)
- WHEN T071 is implemented THE SYSTEM SHALL satisfy every Acceptance line of `P-68`.
- WHILE the feature flag of P-68 is OFF THE SYSTEM SHALL behave exactly as before.
- IF a requirement of P-68 is ambiguous THEN THE CODER SHALL record it under "Decisions needed" and SHALL NOT implement a guess.
- WHEN T071 is finished THE SYSTEM SHALL pass `kiro_checker --task T071`.

## T072 — الذكاء الحي بحواجز سقراطية وتقييمات حمراء
- WHEN T072 is implemented THE SYSTEM SHALL satisfy every Acceptance line of `P-17`.
- WHILE the feature flag of P-17 is OFF THE SYSTEM SHALL behave exactly as before.
- IF a requirement of P-17 is ambiguous THEN THE CODER SHALL record it under "Decisions needed" and SHALL NOT implement a guess.
- WHEN T072 is finished THE SYSTEM SHALL pass `kiro_checker --task T072`.

## T073 — لوحة ولي الأمر v2
- WHEN T073 is implemented THE SYSTEM SHALL satisfy every Acceptance line of `P-21`.
- WHILE the feature flag of P-21 is OFF THE SYSTEM SHALL behave exactly as before.
- IF a requirement of P-21 is ambiguous THEN THE CODER SHALL record it under "Decisions needed" and SHALL NOT implement a guess.
- WHEN T073 is finished THE SYSTEM SHALL pass `kiro_checker --task T073`.
