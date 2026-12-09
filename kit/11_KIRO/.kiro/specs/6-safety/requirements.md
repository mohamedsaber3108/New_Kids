# Requirements — Safety before any child sees new content

> Source of truth: the prompts listed below (`08_PROMPTS`) + `10_GUARDRAILS/v4_amendments.md`. EARS form. Generated (blueprint@4.0 (2026-12-09)).

## T041 — وحدة السلامة للمشرف
- WHEN T041 is implemented THE SYSTEM SHALL satisfy every Acceptance line of `P-30`.
- WHILE the feature flag of P-30 is OFF THE SYSTEM SHALL behave exactly as before.
- IF a requirement of P-30 is ambiguous THEN THE CODER SHALL record it under "Decisions needed" and SHALL NOT implement a guess.
- WHEN T041 is finished THE SYSTEM SHALL pass `kiro_checker --task T041`.

## T042 — التسليمات والرفع الآمن
- WHEN T042 is implemented THE SYSTEM SHALL satisfy every Acceptance line of `P-36`.
- WHILE the feature flag of P-36 is OFF THE SYSTEM SHALL behave exactly as before.
- IF a requirement of P-36 is ambiguous THEN THE CODER SHALL record it under "Decisions needed" and SHALL NOT implement a guess.
- WHEN T042 is finished THE SYSTEM SHALL pass `kiro_checker --task T042`.

## T043 — حارس الرفاه ووقت الجلسة
- WHEN T043 is implemented THE SYSTEM SHALL satisfy every Acceptance line of `P-45`.
- WHILE the feature flag of P-45 is OFF THE SYSTEM SHALL behave exactly as before.
- IF a requirement of P-45 is ambiguous THEN THE CODER SHALL record it under "Decisions needed" and SHALL NOT implement a guess.
- WHEN T043 is finished THE SYSTEM SHALL pass `kiro_checker --task T043`.

## T044 — النشر التجريبي التلقائي والسحب الآلي (L7)
- WHEN T044 is implemented THE SYSTEM SHALL satisfy every Acceptance line of `P-49`.
- WHILE the feature flag of P-49 is OFF THE SYSTEM SHALL behave exactly as before.
- IF a requirement of P-49 is ambiguous THEN THE CODER SHALL record it under "Decisions needed" and SHALL NOT implement a guess.
- WHEN T044 is finished THE SYSTEM SHALL pass `kiro_checker --task T044`.
