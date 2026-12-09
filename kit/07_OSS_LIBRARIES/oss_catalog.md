# كتالوج المكتبات والمصادر المفتوحة (157 عنصرًا)

القرار: **USE** ندمجها في المنتج المغلق (79) · **COND** بشروط مكتوبة (39) · **SEP** كخدمة منفصلة فقط (12) · **REF** أفكار فقط (9) · **NO** ممنوعة (18).

**قواعد الترخيص (ثابتة):** MIT/BSD/ISC/Apache/CC0/OFL = مسموح. MPL/LGPL = مسموح بشروط (لا تعديل داخل الملفات أو ربط ديناميكي). GPL = عملية منفصلة فقط. AGPL = ممنوع. CC BY = مسموح بإسناد. CC BY-SA = بحذر (لا تعديل). أي NC أو ND = ممنوع في منتج مدفوع.

**إلزامي للمنفّذ:** قبل تثبيت أي مكتبة، اقرأ ملف LICENSE للإصدار نفسه، وسجّله في `app/docs/THIRD_PARTY.md` (الاسم، الإصدار، الترخيص، الاستخدام، نص الإسناد إن لزم). العمود verified=Y يعني أننا تحققنا في هذه الجولة؛ L يعني ترخيص معروف يجب تأكيده.

## coding

| المكتبة | الترخيص | القرار | تحقق | الاستخدام | Prompt |
|---|---|---|---|---|---|
| Blockly (v13+) | Apache-2.0 | **USE** | Y | Puzzle-block editor; custom jigsaw renderer; keyboard+screen reader in v13 | E10,P-08 |
| Blockly Games | Apache-2.0 | **REF** | L | Level design ideas for mazes, bird, turtle | P-08 |
| JS-Interpreter (NeilFraser) | Apache-2.0 | **USE** | L | Step-by-step sandboxed execution of block-generated JS | P-08,E14 |
| Pyodide | MPL-2.0 | **COND** | Y | Python in a Web Worker (band D); keep MPL files unmodified or publish changes to them | P-10 |
| Skulpt | MIT | **USE** | L | Lighter Python alternative for simple band C/D tasks | P-10 |
| CodeMirror 6 | MIT | **USE** | L | Text code editor (lighter than Monaco) | P-09 |
| Monaco Editor | MIT | **USE** | L | Alternative editor for band D | P-09 |
| Scratch editor (scratch-gui/vm) | AGPL-3.0 | **NO** | Y | Cannot embed in closed product; ideas only | — |
| scratch-blocks | verify (moved with Scratch monorepo) | **REF** | L | Use Blockly instead | — |
| Phaser | MIT | **USE** | L | Game engine for child-made games and mini-games | P-08 |
| Kaboom/Kaplay | MIT | **USE** | L | Simple game engine for kid projects | P-08 |

## math

| المكتبة | الترخيص | القرار | تحقق | الاستخدام | Prompt |
|---|---|---|---|---|---|
| KaTeX | MIT | **USE** | L | Fast math rendering | P-31 |
| MathLive | MIT (verify) | **USE** | L | Math input keyboard/field for bands C/D | P-31 |
| mathjs | Apache-2.0 | **USE** | L | Symbolic/numeric equivalence checking in solvers | P-37 |
| fraction.js | MIT | **USE** | L | Exact fraction arithmetic | P-37 |
| JSXGraph | LGPL-3.0 OR MIT (dual) | **USE** | Y | Graphs, geometry constructions (use under MIT) | P-31 |
| function-plot | MIT | **USE** | L | Simple function plotting | P-31 |
| Khan Academy Perseus | MIT (verify) | **REF** | L | Exercise renderer reference; heavy React dependency — ideas/widgets only | P-34 |
| GeoGebra | Non-commercial; commercial needs agreement | **NO** | Y | Not without a paid license | — |
| Desmos API | Proprietary terms | **NO** | L | Not without agreement | — |
| Mathigon Polypad | Proprietary | **NO** | L | Ideas only | — |

## ai

| المكتبة | الترخيص | القرار | تحقق | الاستخدام | Prompt |
|---|---|---|---|---|---|
| TensorFlow.js | Apache-2.0 | **USE** | L | In-browser training for train_model labs | P-13 |
| ml5.js | MIT | **USE** | L | Friendly wrapper (KNN classifier, feature extractor) | P-13 |
| Teachable Machine (code) | Apache-2.0 | **REF** | L | UX reference for train-the-robot | P-13 |
| Transformers.js | Apache-2.0 | **COND** | L | On-device small models; each model has its own license | P-13 |
| ONNX Runtime Web | MIT | **USE** | L | Runs small ONNX models in browser | P-13 |
| MediaPipe Tasks (face detection) | Apache-2.0 | **USE** | L | Block face photos before upload | P-36 |

## learning-engines

| المكتبة | الترخيص | القرار | تحقق | الاستخدام | Prompt |
|---|---|---|---|---|---|
| ts-fsrs | MIT | **USE** | Y | FSRS-6 scheduling | P-05 |
| halflife-regression (Duolingo) | MIT | **REF** | Y | Baseline vocab memory model | P-05 |
| pyBKT | MIT | **REF** | L | Offline BKT parameter fitting (Python, admin side only) | P-04 |
| Oppia | Apache-2.0 | **REF** | L | Interaction types & feedback design ideas | P-34 |
| H5P standalone player | MIT (content licenses vary) | **COND** | Y | Optional interactive content; PHP core is GPL — do not embed | P-28 |

## ui

| المكتبة | الترخيص | القرار | تحقق | الاستخدام | Prompt |
|---|---|---|---|---|---|
| dnd-kit | MIT | **USE** | L | Accessible drag & drop for puzzles | P-11,P-34 |
| Konva / react-konva | MIT | **USE** | L | Canvas manipulatives, island builder | P-19,P-31 |
| Excalidraw | MIT | **COND** | L | Drawing canvas; heavy — lazy load | P-34 |
| tldraw | Custom license (commercial key required) | **NO** | L | Use Excalidraw/Konva instead | — |
| Rive runtimes | MIT | **USE** | Y | Companion animations with states | P-16 |
| lottie-web | MIT | **USE** | L | Simple animations | P-16 |
| Howler.js | MIT | **USE** | L | Sound effects | P-20 |
| canvas-confetti | ISC | **USE** | L | Celebrations (respect reduced motion) | P-20 |
| Chart.js | MIT | **USE** | L | Guardian/admin charts | P-21 |
| Observable Plot / D3 | ISC | **USE** | L | Data-science missions charts | P-13 |

## avatars

| المكتبة | الترخيص | القرار | تحقق | الاستخدام | Prompt |
|---|---|---|---|---|---|
| DiceBear (code) | MIT; each style has own license (CC0/CC BY) | **COND** | Y | Use CC0 styles or attribute CC BY | P-18 |
| Open Peeps | CC0 | **USE** | L | Avatar parts | P-18 |
| Kenney assets | CC0 | **USE** | L | Game/world tiles and items | P-19 |
| Quaternius | CC0 | **USE** | L | 3D low-poly assets (if 3D later) | P-19 |
| Twemoji graphics | CC BY 4.0 | **COND** | L | Attribution required | P-20 |
| OpenMoji | CC BY-SA 4.0 | **COND** | L | Share-alike applies to modified emoji — avoid modifying | — |
| Noto Emoji | Apache-2.0 / OFL | **USE** | L | Emoji set | P-20 |

## fonts

| المكتبة | الترخيص | القرار | تحقق | الاستخدام | Prompt |
|---|---|---|---|---|---|
| Cairo / Tajawal / Noto Kufi Arabic / Lexend | OFL-1.1 | **USE** | L | Arabic + readable Latin fonts | P-01 |

## language

| المكتبة | الترخيص | القرار | تحقق | الاستخدام | Prompt |
|---|---|---|---|---|---|
| compromise | MIT | **USE** | L | Light English NLP for sentence puzzles validation | P-11 |
| wink-nlp | MIT | **USE** | L | Tokenisation, POS for English checks | P-11 |
| Harper (grammar checker) | Apache-2.0 | **USE** | L | Local English grammar hints (WASM) | P-12 |
| LanguageTool | LGPL-2.1 | **SEP** | L | Grammar checking as separate server only | P-12 |
| nspell + dictionary-en | MIT (dictionary license varies) | **COND** | L | Spell check; verify dictionary license | P-12 |
| Open English WordNet | CC BY 4.0 | **COND** | L | Definitions/synonyms with attribution | P-12 |
| CMU Pronouncing Dictionary | BSD-style | **USE** | L | Phonics/rhymes | P-12 |
| Tatoeba sentences | CC BY 2.0 FR | **COND** | L | Sentence puzzles with attribution | P-11 |

## content

| المكتبة | الترخيص | القرار | تحقق | الاستخدام | Prompt |
|---|---|---|---|---|---|
| StoryWeaver (Pratham Books) | CC BY 4.0 | **COND** | L | Graded storybooks, attribute | P-28 |
| African Storybook | CC BY (mostly 4.0) | **COND** | L | Stories, check each book | P-28 |
| Global Digital Library | CC BY / CC BY-SA mixed | **COND** | L | Filter to CC BY only | P-28 |
| Project Gutenberg | Public domain (US) + trademark terms | **COND** | L | Strip Gutenberg branding | P-28 |
| Wikimedia Commons | Per-file licenses | **COND** | L | Only CC0/PD/CC BY with attribution | P-28 |
| MIT Day of AI materials | CC BY-SA? verify; NC parts possible | **REF** | Y | Ideas until license verified | P-13 |
| Code.org curriculum | CC BY-NC-SA | **NO** | L | NC forbids commercial use | — |
| Khan Academy content | CC BY-NC-SA | **NO** | L | NC forbids commercial use | — |
| OpenStax | CC BY 4.0 | **COND** | L | Math/science text reference for older bands | P-31 |

## voice

| المكتبة | الترخيص | القرار | تحقق | الاستخدام | Prompt |
|---|---|---|---|---|---|
| Kokoro-82M | Apache-2.0 | **USE** | Y | English TTS (self-host) | P-26 |
| Kokoro Arabic derivatives (Nabra MSA, KemeTone Egyptian) | Apache-2.0 claimed — verify data | **COND** | Y | Arabic TTS after legal check of training data | P-26 |
| Piper (piper1-gpl) | GPL-3.0; voices vary (many NC) | **SEP** | Y | Only as separate service and only voices with commercial licenses | P-26 |
| whisper.cpp | MIT | **COND** | L | Optional speech practice; model weights MIT; child ASR weak (R113) | P-26 |
| Vosk | Apache-2.0 | **USE** | L | Offline lightweight ASR option | P-26 |
| Silero VAD | MIT | **USE** | L | Voice activity detection | P-26 |
| NAMAA-Egyptian-TTS (Chatterbox-based) | MIT (owner benchmark CER 24%) | **USE** | L | Primary candidate for Egyptian factory voice; weak on ق and numbers -> normaliser | P-58 |
| Habibi-TTS EGY (F5) | Apache-2.0 (EGY only; Unified is NC) | **USE** | L | Clean-licence Egyptian candidate (CER 32%); benchmark vs NAMAA (D14) | P-58 |
| Habibi-TTS Unified | Non-commercial | **NO** | L | Do not use | — |
| RAWI (Arabic TTS/STT runtime, OpenAI-compatible) | Apache-2.0 (v0.1.0 pre-release; tested 2026-12-09) | **USE** | L | Voice service sidecar for E34; pins model revisions; commercial allowlist in TDR-004 | P-58,P-59 |
| tiny-voca-ar / v2 / ar-en (via RAWI) | Apache-2.0 | **USE** | L | Fast CPU MSA runtime lines (16x real time measured); not for Egyptian voices | P-59 |
| lahgtna (Chatterbox fine-tune, via RAWI) | MIT (Perth watermark) | **COND** | L | Egyptian bake-off candidate; GPU recommended | P-58 |
| EgypTalk-ASR v2 (via RAWI) | CC-BY-4.0 (attribution) | **COND** | L | Egyptian back-transcription QA; credit NAMAA in credits page | P-58 |
| Cohere Transcribe Arabic (via RAWI cohere-ar) | Apache-2.0 (gated, HF token) | **USE** | L | Primary factory QA back-transcription | P-58 |
| Lahgtna v3 (OmniVoice) / VoiceTut-TTS | Licence not stated / base model unverified | **COND** | L | Best Egyptian accuracy (22%); only after written commercial licence for code+weights+base | P-58 |
| Audar-TTS-V1 Flash | Verify licence file | **COND** | L | CPU GGUF Arabic dialects with emotion tags; use only after licence check | P-58 |
| Qwen3-TTS | Apache-2.0 | **USE** | L | Backup Arabic/English, voice design by description, fine-tune base | P-58 |
| Chatterbox / Turbo | MIT | **USE** | L | Expressive English companions; fine-tune base | P-58,P-59 |
| XTTS-v2 and Egyptian forks (NileTTS) | CPML non-commercial | **NO** | Y | Do not use (inherits NC) | — |
| Voxtral TTS | CC BY-NC | **NO** | L | Do not use | — |
| Fish S2 Pro / Higgs Audio V3 / IndexTTS | Non-commercial/research | **NO** | L | Do not use | — |
| sherpa-onnx (k2-fsa) | Apache-2.0 (verify LICENSE) | **USE** | L | On-device ASR/TTS/VAD in WebAssembly and server; runtime TTS service | P-59,P-61 |
| Cohere Transcribe Arabic | Apache-2.0 | **USE** | Y | Factory QA back-transcription; best open Arabic ASR (2B, server/GPU) | P-58 |
| faster-whisper | MIT | **USE** | L | Backup back-transcription | P-58 |
| WhisperX | BSD-2 | **USE** | L | Word timings for caption highlighting | P-58 |
| stable-ts | MIT | **USE** | L | Align known text to audio | P-58 |
| Montreal Forced Aligner | MIT | **USE** | L | High-precision alignment fallback | P-58 |
| RVC (voice conversion) | MIT | **COND** | L | Character identity from a contracted voice actor only (written consent) | P-58 |
| Seed-VC | GPL-3.0 | **SEP** | L | Factory tool only, never shipped | — |

## safety

| المكتبة | الترخيص | القرار | تحقق | الاستخدام | Prompt |
|---|---|---|---|---|---|
| Llama Guard models | Llama Community License | **COND** | Y | Review license terms (acceptable use, attribution) before use | P-17 |
| LlamaFirewall | MIT (code) | **COND** | Y | Prompt-injection guard pattern | P-17 |
| Microsoft Presidio | MIT | **SEP** | L | PII detection (Python service) — or port regex rules | P-36 |
| nsfwjs | MIT | **USE** | L | Image screening of uploads | P-36 |
| ClamAV | GPL-2.0 | **SEP** | L | Virus scanning as separate daemon via socket | P-36 |
| detoxify | Apache-2.0 | **SEP** | L | Toxicity classifier (Python service), English | P-30 |

## backend

| المكتبة | الترخيص | القرار | تحقق | الاستخدام | Prompt |
|---|---|---|---|---|---|
| sharp | Apache-2.0 (libvips LGPL dynamic) | **USE** | L | Re-encode images, strip metadata | P-36 |
| Ajv | MIT | **USE** | L | JSON Schema validation for content | P-40 |
| seedrandom | MIT | **USE** | L | Deterministic generator seeds | P-37 |
| Zod | MIT | **USE** | L | Runtime validation of API input | all |
| Unleash (OSS) | Apache-2.0 | **COND** | L | Feature flags if file-based flags outgrow | P-25 |
| Umami | MIT | **COND** | L | Privacy-friendly site analytics for public pages only — never child screens | P-24 |
| Plausible | AGPL-3.0 | **NO** | L | AGPL | — |
| Moodle / Open edX | GPL / AGPL | **NO** | L | LMS platforms — not embeddable | — |

## testing

| المكتبة | الترخيص | القرار | تحقق | الاستخدام | Prompt |
|---|---|---|---|---|---|
| Playwright | Apache-2.0 | **USE** | L | UI verification (already used) | all |
| axe-core | MPL-2.0 | **USE** | L | Accessibility checks in tests (dev only) | all |
| fast-check | MIT | **USE** | L | Property tests for generators (10k seeds) | P-37 |

## quality

| المكتبة | الترخيص | القرار | تحقق | الاستخدام | Prompt |
|---|---|---|---|---|---|
| promptfoo | MIT (verify; project now part of OpenAI) | **USE** | Y | Node-native eval/regression of factory prompts in CI | P-52 |
| Inspect AI (UK AISI) | MIT | **SEP** | Y | Python eval tasks for gold-set runs (tooling only, not app runtime) | P-52 |
| DeepEval | Apache-2.0 | **SEP** | Y | Python metrics (G-Eval style) as optional cross-check | P-52 |
| NeMo Guardrails | Apache-2.0 (verify) | **SEP** | L | Programmable rails for live AI tutor (Python service) | P-17 |
| Guardrails AI | Apache-2.0 (verify) | **SEP** | L | Structured-output validators pattern | P-50 |
| Langfuse | MIT core (EE parts separate — verify) | **COND** | L | Self-hosted tracing of Quality Records and costs | P-51 |

## simulation

| المكتبة | الترخيص | القرار | تحقق | الاستخدام | Prompt |
|---|---|---|---|---|---|
| ink + inkjs (inkle) | MIT | **USE** | Y | Branching story simulations (S1) authored as ink, state on server | P-54 |
| Matter.js | MIT | **USE** | L | 2D physics for S3 simulations and child-made games | P-55 |
| planck.js | MIT | **USE** | L | Box2D-style physics alternative | P-55 |
| Yarn Spinner | YSPL (custom; no competing tools) | **REF** | Y | Use ink instead | — |
| PhET simulations | CC BY 4.0 per page BUT help page says commercial use needs a license; code GPL/MIT conflicting | **NO** | Y | Not without written commercial license (decision D12); ideas only | — |
| NetLogo | GPL-2.0+; most models CC BY-NC-SA | **NO** | Y | Reference only; build own small agent engine | — |

## data

| المكتبة | الترخيص | القرار | تحقق | الاستخدام | Prompt |
|---|---|---|---|---|---|
| Our World in Data | CC BY 4.0 (charts/data; third-party data may differ) | **COND** | L | Real data explorations (S5) with attribution | P-55 |
| World Bank Open Data | CC BY 4.0 | **COND** | L | Egypt/world indicators for S5 with attribution | P-55 |

## tools

| المكتبة | الترخيص | القرار | تحقق | الاستخدام | Prompt |
|---|---|---|---|---|---|
| agency-agents (msitarzewski) | MIT | **USE** | L | Reviewer personas for code-review-task (12_AGENCY); installed in .claude/agents | all |

## audio

| المكتبة | الترخيص | القرار | تحقق | الاستخدام | Prompt |
|---|---|---|---|---|---|
| ZzFX | MIT | **USE** | L | Procedural micro-SFX (no licence risk) | P-60 |
| Tone.js | MIT | **USE** | L | Interactive music/sound in sims | P-60 |
| Kenney audio packs | CC0 | **USE** | L | UI and game SFX | P-60 |
| Freesound (CC0 filter only) | CC0 / CC BY / CC BY-NC mixed | **COND** | L | CC0 only by default; CC BY with attribution needs approval; NC forbidden | P-60 |
| Stable Audio 3 (Small SFX) | Stability Community licence (<1M USD revenue) | **COND** | L | Factory SFX/loops; re-check revenue threshold | P-60 |
| ACE-Step 1.5 | MIT code (verify weights) | **COND** | L | Original background music | P-60 |
| MusicGen / AudioLDM 2 / TangoFlux | CC BY-NC (weights) | **NO** | L | Do not use | — |
| BBC Sound Effects | Personal/educational only | **NO** | L | Do not use commercially | — |
| ffmpeg (loudnorm, afade) | LGPL-2.1 (GPL builds vary) | **SEP** | L | Factory CLI as separate process; LUFS normalisation | P-58 |
| pyloudnorm | MIT | **USE** | L | Loudness measurement in factory QA | P-58 |
| DeepFilterNet | MIT/Apache-2.0 | **USE** | L | Clean voice-actor reference recordings | P-58 |
| Pedalboard (Spotify) | GPL-3.0 | **SEP** | L | Factory-only effects, never shipped | — |

## llm-local

| المكتبة | الترخيص | القرار | تحقق | الاستخدام | Prompt |
|---|---|---|---|---|---|
| Ollama | MIT | **USE** | L | Optional self-hosted model server later (behind the OpenAI-compatible gateway) | P-71 |
| llama.cpp | MIT | **USE** | L | Optional self-hosted runtime later | P-71 |
| vLLM | Apache-2.0 | **USE** | L | Optional self-hosted GPU serving later (OpenAI-compatible) | P-71 |
| Qwen family (open weights, e.g. Qwen3 8B) | Apache-2.0 (verify per model card) | **USE** | L | Candidate writer/reviewer/simulated learner; strong Arabic for size | P-71 |
| Mistral / Ministral open weights | Apache-2.0 for most open releases (verify per model) | **USE** | L | Candidate reviewer family | P-71 |
| Microsoft Phi family | MIT (verify per model) | **USE** | L | Candidate checklist judge / simulated learner | P-71 |
| Jais 3 (MBZUAI) | Apache-2.0 reported (verify LICENSE) | **COND** | L | Arabic-focused candidate; use after licence check | P-71 |
| Google Gemma family | Gemma Terms of Use (use restrictions) | **COND** | L | Allowed only if terms accepted by owner and use policy respected | P-71 |
| Meta Llama family | Llama Community Licence (conditions) | **COND** | L | Allowed with licence conditions (attribution, AUP) | P-71 |
| Command R7B Arabic (Cohere) | CC BY-NC (verify) | **NO** | L | Non-commercial; do not use | — |
| DeepSeek open weights | MIT (verify per model) | **COND** | L | Usually too large for 6 GB GPU; API use only via proxy if chosen | P-71 |

## llm-api

| المكتبة | الترخيص | القرار | تحقق | الاستخدام | Prompt |
|---|---|---|---|---|---|
| Kimi K2 family (Moonshot AI) | Modified MIT (UI attribution only above 100M MAU or 20M USD monthly revenue); K3 has a different licence - verify | **COND** | Y | Candidate open model via API through the gateway | P-71 |

## admin

| المكتبة | الترخيص | القرار | تحقق | الاستخدام | Prompt |
|---|---|---|---|---|---|
| otplib (TOTP) | MIT | **USE** | L | Staff 2FA | P-63 |
| Apache ECharts | Apache-2.0 | **USE** | L | Admin dashboards (alternative to Observable Plot) | P-67 |
| Motion (motion.dev, ex-Framer Motion) | MIT | **USE** | L | Purposeful admin/child UI transitions; respects reduced motion | P-63 |
| cmdk | MIT | **USE** | L | Ctrl+K command palette | P-63 |
| AWS KMS / Secrets Manager | Commercial service | **COND** | L | Master key for the secrets vault (D19) | P-63 |

