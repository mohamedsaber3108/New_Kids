# Requirements — Offline, certificates, launch gate

> Source of truth: the prompts listed below (`08_PROMPTS`) + `10_GUARDRAILS/v4_amendments.md`. EARS form. Generated (blueprint@4.0 (2026-12-09)).

## T074 — PWA وعمل بدون إنترنت
- WHEN T074 is implemented THE SYSTEM SHALL satisfy every Acceptance line of `P-27`.
- WHILE the feature flag of P-27 is OFF THE SYSTEM SHALL behave exactly as before.
- IF a requirement of P-27 is ambiguous THEN THE CODER SHALL record it under "Decisions needed" and SHALL NOT implement a guess.
- WHEN T074 is finished THE SYSTEM SHALL pass `kiro_checker --task T074`.

## T075 — الشهادات القائمة على الأدلة
- WHEN T075 is implemented THE SYSTEM SHALL satisfy every Acceptance line of `P-29`.
- WHILE the feature flag of P-29 is OFF THE SYSTEM SHALL behave exactly as before.
- IF a requirement of P-29 is ambiguous THEN THE CODER SHALL record it under "Decisions needed" and SHALL NOT implement a guess.
- WHEN T075 is finished THE SYSTEM SHALL pass `kiro_checker --task T075`.

## T076 — بوابة الإطلاق النهائية: اختبار الرحلة كاملة لكل فئة
- WHEN T076 is implemented THE SYSTEM SHALL satisfy every Acceptance line of `P-70`.
- WHILE the feature flag of P-70 is OFF THE SYSTEM SHALL behave exactly as before.
- IF a requirement of P-70 is ambiguous THEN THE CODER SHALL record it under "Decisions needed" and SHALL NOT implement a guess.
- WHEN T076 is finished THE SYSTEM SHALL pass `kiro_checker --task T076`.
