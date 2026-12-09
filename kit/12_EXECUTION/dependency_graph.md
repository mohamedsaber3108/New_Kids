# Dependency graph (blueprint@4.0 (2026-12-09))

Order is enforced by build_blueprint.mjs (fails on any violation). v4 moved P-22/P-63/P-67 before the factory, and P-49 (canary to real children) after safety P-30/P-45.

| Task | Prompt | Phase | Requires |
|---|---|---|---|
| T001 | P-01 | 1-foundation | — |
| T002 | P-02 | 1-foundation | P-01 |
| T003 | P-03 | 1-foundation | P-02 |
| T004 | P-32 | 1-foundation | P-03 |
| T005 | P-74 | 1-foundation | P-32 |
| T006 | P-04 | 2-engines | P-74 |
| T007 | P-57 | 2-engines | P-04 |
| T008 | P-05 | 2-engines | P-57 |
| T009 | P-06 | 2-engines | P-05 |
| T010 | P-07 | 2-engines | P-06 |
| T011 | P-41 | 2-engines | P-07 |
| T012 | P-42 | 2-engines | P-41 |
| T013 | P-33 | 2-engines | P-42 |
| T014 | P-34 | 2-engines | P-33 |
| T015 | P-22 | 3-control-base | P-34 |
| T016 | P-63 | 3-control-base | P-22 |
| T017 | P-67 | 3-control-base | P-63 |
| T018 | P-69 | 4-generators-factory | P-67 |
| T019 | P-37 | 4-generators-factory | P-69 |
| T020 | P-38 | 4-generators-factory | P-37 |
| T021 | P-39 | 4-generators-factory | P-38 |
| T022 | P-40 | 4-generators-factory | P-39, P-22 |
| T023 | P-50 | 4-generators-factory | P-40 |
| T024 | P-46 | 4-generators-factory | P-50 |
| T025 | P-47 | 4-generators-factory | P-46 |
| T026 | P-51 | 4-generators-factory | P-47 |
| T027 | P-71 | 4-generators-factory | P-51, P-63, P-67 |
| T028 | P-72 | 4-generators-factory | P-71 |
| T029 | P-52 | 4-generators-factory | P-72 |
| T030 | P-48 | 4-generators-factory | P-52 |
| T031 | P-53 | 4-generators-factory | P-48 |
| T032 | P-56 | 4-generators-factory | P-53 |
| T033 | P-58 | 4-generators-factory | P-56, P-63 |
| T034 | P-73 | 4-generators-factory | P-58, P-63 |
| T035 | P-64 | 5-control-center | P-73 |
| T036 | P-65 | 5-control-center | P-64 |
| T037 | P-66 | 5-control-center | P-65, P-71 |
| T038 | P-23 | 5-control-center | P-66, P-40 |
| T039 | P-24 | 5-control-center | P-23 |
| T040 | P-25 | 5-control-center | P-24 |
| T041 | P-30 | 6-safety | P-25 |
| T042 | P-36 | 6-safety | P-30 |
| T043 | P-45 | 6-safety | P-36 |
| T044 | P-49 | 6-safety | P-45, P-30 |
| T045 | P-08 | 7-domains | P-49 |
| T046 | P-09 | 7-domains | P-08 |
| T047 | P-10 | 7-domains | P-09 |
| T048 | P-31 | 7-domains | P-10 |
| T049 | P-11 | 7-domains | P-31 |
| T050 | P-12 | 7-domains | P-11 |
| T051 | P-13 | 7-domains | P-12 |
| T052 | P-14 | 7-domains | P-13 |
| T053 | P-15 | 7-domains | P-14 |
| T054 | P-28 | 7-domains | P-15 |
| T055 | P-35 | 7-domains | P-28 |
| T056 | P-43 | 7-domains | P-35 |
| T057 | P-54 | 7-domains | P-43 |
| T058 | P-55 | 7-domains | P-54 |
| T059 | P-26 | 8-voice-identity | P-55 |
| T060 | P-59 | 8-voice-identity | P-26, P-58 |
| T061 | P-60 | 8-voice-identity | P-59 |
| T062 | P-61 | 8-voice-identity | P-60 |
| T063 | P-62 | 8-voice-identity | P-61, P-54 |
| T064 | P-16 | 8-voice-identity | P-62 |
| T065 | P-76 | 8-voice-identity | P-16, P-73 |
| T066 | P-18 | 8-voice-identity | P-76 |
| T067 | P-19 | 8-voice-identity | P-18 |
| T068 | P-20 | 8-voice-identity | P-19 |
| T069 | P-44 | 8-voice-identity | P-20 |
| T070 | P-75 | 8-voice-identity | P-44, P-74 |
| T071 | P-68 | 9-self-start-parents | P-75 |
| T072 | P-17 | 9-self-start-parents | P-68, P-30, P-16 |
| T073 | P-21 | 9-self-start-parents | P-17 |
| T074 | P-27 | 10-launch | P-21 |
| T075 | P-29 | 10-launch | P-27 |
| T076 | P-70 | 10-launch | P-29, ALL |
