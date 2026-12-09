# Voice service — RAWI evaluation and integration (v4.0)

## What RAWI is
Ollama-style runtime for Arabic TTS + STT, Apache-2.0, v0.1.0 (pre-release), `pip install rawi-speech`, `rawi serve` → OpenAI-compatible API (`/v1/audio/speech`, `/v1/audio/transcriptions`, streaming). 37 models (27 TTS, 10 STT). Weights are downloaded by `rawi pull`, never shipped. Source: github.com/OmarSalah26/RAWI (README, NOTICE, docs/MODELS.md read 2026-12-09).

## Hands-on test (2026-12-09, CPU only)
| Test | Result |
|---|---|
| Install `rawi-speech==0.1.0` (Python 3.11 venv) | OK. Windows console needs `PYTHONUTF8=1` (crash on ✓ character otherwise; harmless on Linux) |
| `tiny-voca-ar` "يلا يا بطل، خلّينا نحل اللغز ده سوا. أول خطوة: بص على الصورة كويس." | 7.0 s audio in 0.44 s (**16× real time**) → `voice_samples/ar_msa_tinyvoca.wav` |
| `tiny-voca-ar-en` code-switching (Arabic + "Great job! You solved it.") | 5.3 s in 0.35 s (15×) → `voice_samples/ar_en_codeswitch.wav` |
| Back-transcription (whisper-small) | "يلا يا بطل خلينا نحل **الغزيدة هنسوى** أول خطوة بص على الصورة كويس" → MSA parts clear; Egyptian "اللغز ده سوا" mispronounced. English in code-switch read as Arabic letters ("جيد جوب"). |
| Not tested locally | `habibi-egy`, `lahgtna` (need PyTorch; PC had 2 GB free RAM). These run in the server bake-off (P-58). |

**Conclusion:** RAWI is the right **service layer** (one API for all Arabic TTS/STT, pinned revisions, licences declared per model). tiny-voca is excellent for fast MSA runtime lines (bands C/D, numbers, names) but **not** for Egyptian character voices. Egyptian voices must come from the bake-off of habibi-egy (Apache), lahgtna (MIT) and NAMAA-Egyptian-TTS (MIT). English: separate English line rendering (Kokoro-82M, Apache) — never send English text to an Arabic model.

## Model licence table (commercial use)
| Model (RAWI name) | Task | Licence | Dialect | Size | Use |
|---|---|---|---|---|---|
| habibi-egy | TTS | Apache-2.0 | Egyptian | 54 MB + F5 base | **Bake-off: Egyptian characters** |
| lahgtna | TTS | MIT (Perth watermark) | Egyptian + 5 more | 3.2 GB | **Bake-off: Egyptian characters** (GPU better) |
| tiny-voca-ar / -v2 (8 voices) | TTS | Apache-2.0 | MSA | 86–115 MB | Runtime MSA, bands C/D, dynamic lines |
| tiny-voca-ar-en | TTS | Apache-2.0 | MSA + English | 120 MB | Mixed lines only after QA |
| silma-tts, habibi-msa | TTS | Apache-2.0 | MSA | 54 MB | MSA bake-off |
| chatterbox-ar | TTS | MIT | MSA | 3.2 GB | optional |
| voxcpm2 | TTS | Apache-2.0 | MSA | 5 GB, GPU | optional |
| nabra | TTS | Apache-2.0 (+espeak-ng GPL, server-side only) | MSA | 86 MB | optional |
| cohere-ar | STT | Apache-2.0 (gated, HF token) | MSA + dialects | 4.1 GB | **Factory QA back-transcription** |
| whisper-dialectal | STT | Apache-2.0 | 13 dialects | 3.1 GB | QA fallback |
| egytalk-asr | STT | CC-BY-4.0 (credit NAMAA) | Egyptian | 460 MB | QA for Egyptian lines |
| whisper-turbo/small | STT | MIT | multi | 0.5–1.6 GB | word timings (with WhisperX) |
| habibi (unified), habibi-sau/uae, arabic-f5, xtts-v2, fasih, speecht5-ar, omnivoice, voxtral-tts, higgs-tts-3, fish-s2-pro, sirocco-asr | — | **Non-commercial → forbidden** | — | — | never pull in production |

## Integration contract (E34)
- `voice` container runs `rawi serve --host 0.0.0.0 --port 11435` on the internal Docker network only.
- E34 binding roles: `tts` (provider = voice service URL, model = RAWI model name, voice id per character from the character sheet) and `stt` (factory QA only).
- Pipeline per line: text (`tts_ar` diacritized by RAWI's CATT front-end) → render 3 takes → QA (CER, similarity, loudness, peak, duration vs words) → best take → S3 `audio/<voice>/<hash>.opus` → `voice_lines` row. Fail → re-render with next seed; 3 fails → line flagged for the owner's listen queue.
- Admin → Engine Room → E34: start/stop nightly render, choose model per character after bake-off, listen queue, per-character sample player, licence column read from the allowlist.
