# System flows (v4.1) — the coder implements these flows exactly

Each flow names its contracts (`14_CONTRACTS/contracts.d.ts`) and the prompts that build it. Mermaid renders on GitHub and in Kiro's markdown preview.

## F1. Child plays one mission (P-34, P-04, P-05, P-06, P-41, P-59, P-60)
```mermaid
flowchart TD
  A[Child opens world] --> B{Recommender.next k=2..3}
  B --> C[Child chooses one mission]
  C --> D[GET /api/missions/:id -> public payload only, no keys]
  D --> E[Shared frame + archetype renders ActivityTypePlugin]
  E --> F[VoicePlayer.play voice_line_id: pre-rendered V0 clip; captions always on; never live TTS for fixed lines]
  F --> G[Child answers]
  G --> H[POST /api/attempts -> ActivityScorer.score with server key]
  H --> I{feedback_state}
  I -->|correct| J[feedback_states.correct + SFX + praise_strategy]
  I -->|near_miss| K[near_miss copy + hint offer]
  I -->|incorrect| L[try_again + hint ladder 1..4]
  J & K & L --> M[recordEvent -> MasteryEngine.update, Difficulty.update, ReviewScheduler.review]
  M --> N{last step?}
  N -->|no| E
  N -->|yes| O[Reflect step]
  O --> P[Done screen: 'stop here' FIRST, 'one more' second. Never autostart]
```

## F2. Owner starts a content batch (P-66, P-71)
```mermaid
flowchart TD
  A[Admin > Generation Studio: pick specs by domain/level/kind] --> B[Show estimate: items, model calls, USD, time]
  B --> C{Owner presses Start + step-up 2FA}
  C --> D[web inserts factory_jobs rows, status=queued]
  D --> E[factory worker leases job]
  E --> F{spec generator kind}
  F -->|CONSTRUCTIVE| G[ConstructiveGenerator.generate seed -> item+key+solver_proof]
  F -->|TEMPLATE_FAMILY| H[SkeletonBuilder.build -> holes]
  H --> I[ModelGateway.call role=writer, strict json_schema]
  G & I --> J[Code gates: schema, word caps, register, digits, glossary, names, copy_lexicon, parity, key leak]
  J -->|fail| R{Arbiter.decide: repair / regenerate / reask / pending / reject}
  J -->|pass| K[Council: verifier, reviewer yes/no + quote, guardian, critic if template]
  K --> L[Arbiter code-only decision]
  L -->|accept| M[freeze: content_hash, provenance]
  L -->|repair/regenerate| R
  R -->|repair| EN[Enhancer gets failed_ids only] --> J
  R -->|regenerate, budget left| H
  R -->|limits hit| P[spec = pending, visible in Admin]
  M --> N[voice jobs for every line] --> O[Promoter.promote: app.db in 1 transaction, flag OFF until canary P-49]
```

## F3. Binding resolution for any external call (P-63, P-67)
```mermaid
flowchart LR
  A[Engine needs provider] --> B[getBinding engineId, role]
  B -->|null or disabled| C[engine.fallback: documented safe behaviour]
  B -->|binding| D{daily cap left?}
  D -->|no| C
  D -->|yes| E[Vault.use secret_id -> call provider] --> F[log cost + tuple + prompt_hash] --> G[return result]
```

## F4. Voice line pipeline (P-58, P-59)
```mermaid
flowchart TD
  A[Line text + character] --> B[tts_ar: diacritize via RAWI CATT front end]
  B --> C[VoiceClient.speak x3 takes, opts.seed 1..3]
  C --> D[VoiceQa: CER via the E34 stt binding, similarity, LUFS, true peak]
  D -->|best take passes| E[opus to S3 audio/voice/hash.opus + voice_lines row]
  D -->|all fail| F{attempt < 3}
  F -->|yes| C
  F -->|no| G[owner listen queue in Admin E34]
```

## F5. Model qualification for a factory role (P-52, P-71)
```mermaid
flowchart TD
  A[Owner adds provider + model + key] --> B[Run role exam on frozen set, 2 seeds]
  B --> C{entry gates: JSON >= 99%, Arabic script/register, latency, price}
  C -->|fail| X[binding stays disabled, report reasons]
  C -->|pass| D{role thresholds met on both seeds, Wilson lower bound >= 0.90}
  D -->|no| X
  D -->|yes| E[binding enabled for that role]
  E --> F[daily 5% canaries; 2 critical misses in a row or tuple change -> requalify]
```

## F6. Kiro task loop (all tasks)
```mermaid
flowchart LR
  P[plan-task: plans/T###.md] --> Q{Decisions needed blocks core?}
  Q -->|yes| S[stop + report]
  Q -->|no| I[implement-task: tests red -> green, flag OFF default]
  I --> R[code-review-task: kiro_checker + reviewer agents]
  R -->|NEEDS WORK| I
  R -->|PASS| F[finalize-task: evidence + PR] --> M[owner merges] --> T[tick tracker, next task]
```

## F7. Child first session (P-68)
```mermaid
flowchart TD
  A[Parent signs up, consent captured] --> B[Child profile: age -> band]
  B --> C[Companion intro + disclosure line, voice first]
  C --> D[Pick 1 of 2 worlds by tapping pictures]
  D --> E[Micro-mission, first win <= 90 s]
  E --> F[Island gets first item]
  F --> G[Stop here / one more]
```

## F8. Release (deploy runbook)
```mermaid
flowchart LR
  A[snapshot] --> B[build image] --> C[start idle colour] --> D{smoke pass?}
  D -->|no| X[stop idle colour, keep live]
  D -->|yes| E[switch nginx] --> F{errors 15 min ok?}
  F -->|no| G[switch back <= 2 min]
  F -->|yes| H[keep old colour 24 h then stop]
```
