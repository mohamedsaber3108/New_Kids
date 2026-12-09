# Requirements — Admin base: CMS, roles, vault, bindings (moved before the factory)

> Source of truth: the prompts listed below (`08_PROMPTS`) + `10_GUARDRAILS/v4_amendments.md`. EARS form. Generated (blueprint@4.0 (2026-12-09)).

## T015 — CMS بالنسخ والمصدر
- WHEN T015 is implemented THE SYSTEM SHALL satisfy every Acceptance line of `P-22`.
- WHILE the feature flag of P-22 is OFF THE SYSTEM SHALL behave exactly as before.
- IF a requirement of P-22 is ambiguous THEN THE CODER SHALL record it under "Decisions needed" and SHALL NOT implement a guess.
- WHEN T015 is finished THE SYSTEM SHALL pass `kiro_checker --task T015`.

## T016 — مركز التحكم الإداري (1): الهيكل، والأدوار، والمصادقة الثنائية، والسجل، وخزنة الأسرار (E35)
- WHEN T016 is implemented THE SYSTEM SHALL satisfy every Acceptance line of `P-63`.
- WHILE the feature flag of P-63 is OFF THE SYSTEM SHALL behave exactly as before.
- IF a requirement of P-63 is ambiguous THEN THE CODER SHALL record it under "Decisions needed" and SHALL NOT implement a guess.
- WHEN T016 is finished THE SYSTEM SHALL pass `kiro_checker --task T016`.

## T017 — مركز التحكم (5): غرفة المحركات، والأتمتة، والتنبيهات، والنظرة الحية (E35)
- WHEN T017 is implemented THE SYSTEM SHALL satisfy every Acceptance line of `P-67`.
- WHILE the feature flag of P-67 is OFF THE SYSTEM SHALL behave exactly as before.
- IF a requirement of P-67 is ambiguous THEN THE CODER SHALL record it under "Decisions needed" and SHALL NOT implement a guess.
- WHEN T017 is finished THE SYSTEM SHALL pass `kiro_checker --task T017`.
