# Character voices — casting, engines and bake-off (v1.0, 2026-12-09)

> Extends `06_voice_and_sound_engine.md` (E34) and `07_voice_service_rawi.md`. Machine-readable twin: `09_DATA/voice_casting.json`.
> Desk research only (no models run on the owner PC). Every licence below was re-read on GitHub / Hugging Face on **2026-12-09** (API tags + README text). Licences change: the factory allowlist must pin the exact repo **revision hash** that was checked.

## 1. Verdict on the current plan

The RAWI plan is right about the **plumbing** and weak on the **voices**.

| # | What is right (keep) | What is weak (fix) |
|---|---|---|
| 1 | One OpenAI-compatible voice service (RAWI, Apache-2.0) on the internal network | Every character is `male-adult-warm` or `female-adult-warm` with `pitch_shift_semitones: 0`. Nothing makes them sound child-like or distinct. 15 characters cannot come from models that ship 1–2 fixed voices |
| 2 | Pre-render (V0) first, live (V1) only for dynamic lines | **No identity link between languages.** Arabic from an Egyptian model, English from Kokoro (fixed preset voices, no cloning) = Azouz sounds like two different people |
| 3 | Never send English to an Arabic model; QA by back-transcription | **Licence errors in the table** (see 1.1). `habibi-egy` is not a clean Apache model |
| 4 | Non-commercial list (XTTS, Habibi unified, Fish, Higgs, OmniVoice…) | No voice-conversion layer is specified (06 §4 only names RVC). No reference-clip spec, no consent paperwork, no casting brief |
| 5 | tiny-voca for fast MSA | CPU-only nightly rendering of 0.5B-class models (Chatterbox family) for ~60 h of audio × 3 takes will take weeks; a short GPU burst is cheaper in owner time and close in money |
| 6 | Bake-off on 200 sentences | The bake-off measures only CER. It needs naturalness, dialect authenticity, character fit and "can a child tell the 15 apart" |

### 1.1 Licence corrections found today

| Model | Current plan says | Verified 2026-12-09 | Status |
|---|---|---|---|
| habibi-egy (`SWivid/Habibi-TTS` → `Specialized/EGY`) | Apache-2.0 | Repo tag **CC-BY-NC-SA-4.0**. README note: unified/SAU/UAE are NC-SA, "ALG, EGY, IRQ, MAR, MSA are Apache 2.0". Model is a **fine-tune of `SWivid/F5-TTS`, whose weights are CC-BY-NC-4.0** (Emilia data) | **AMBER**: get a written statement from the authors or legal sign-off before production. Bake-off only |
| lahgtna | MIT | `oddadmix/lahgtna-chatterbox-v1` = MIT, base Chatterbox (MIT). **`oddadmix/lahgtna-omnivoice-v2` base = `k2-fsa/OmniVoice`, weights CC-BY-NC** | v1 GREEN; omnivoice-v2 RED. Pin the chatterbox variant by name + hash |
| NAMAA-Egyptian-TTS | MIT | MIT, base Chatterbox Multilingual (MIT). Training data **not disclosed** on the card. Card lists known faults: "ق" sometimes missed, numbers sometimes wrong | GREEN licence, AMBER provenance (ask NAMAA for a data statement) |
| NAMAA-Saudi-TTS-V2 | — | CC-BY-NC-SA (base Habibi) | RED |
| Emhotob-50M-Tashkil-v2 (diacritizer) | — | CC-BY-NC-ND-4.0 | RED |

## 2. Model comparison (verified 2026-12-09)

Legend: **G** = commercial OK (Apache/MIT/BSD/CC-BY code **and** weights). **A** = amber (licence conflict or undisclosed data; bake-off only until cleared). **R** = rejected (non-commercial, custom restrictive, or not in the allowed licence set). RTF = seconds of compute per second of audio (lower is faster). "n/p" = not published; numbers marked "est." are our planning estimates and must be measured in the bake-off.

### 2.1 Text-to-speech

| # | Model | Code licence | Weights licence | OK | Arabic (MSA / Egyptian) — evidence | English | Child timbre path | Emotion control | CPU RTF | GPU RTF / VRAM | Stream | Links |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | **NAMAA-Egyptian-TTS** (Chatterbox ML fine-tune) | MIT | MIT | G (data A) | Egyptian-targeted; card: "ق" and numbers sometimes wrong. Owner guide quotes CER ~24 % (source not re-verified) | no (Arabic only) | zero-shot cloning from a ~10 s reference → feed an adult actor's in-character Egyptian clip | Chatterbox `exaggeration` + `cfg` | n/p (est. 2–5 on 4 vCPU) | n/p (est. 0.2–0.4 on L4), ~4–6 GB | chunked | [HF](https://huggingface.co/NAMAA-Space/NAMAA-Egyptian-TTS) |
| 2 | **lahgtna-chatterbox-v1** | MIT | MIT | G | Multi-dialect incl. Egypt; supports diacritized input | no | same as #1 | same as #1 | n/p | n/p, ~4–6 GB | chunked | [HF](https://huggingface.co/oddadmix/lahgtna-chatterbox-v1) |
| 3 | **tiny-voca-neural-egyptian-code-switching** (new, Dec 2026) | Apache-2.0 (espeak-ng `arz` fork GPL-3.0, server-side only) | Apache-2.0 | G (data A) | Egyptian + English words in one sentence; WER 11.3–12.2 % vs Jais-ASR, recordings baseline 10.9–12.2 % (card). Trained on **121 h synthetic speech**, source voice not stated | only inside code-switched Arabic | 2 fixed voices (m/f) → needs VC layer | none | **~92× real time on 1 thread** (card) | not needed | yes | [HF](https://huggingface.co/oddadmix/tiny-voca-neural-egyptian-code-switching) |
| 4 | **Chatterbox Multilingual V3** | MIT | MIT | G | Arabic in the 23 languages (MSA-leaning; no Arabic single-language pack, packs are zh/es/pt/hi only) | yes | zero-shot cloning, cross-language (same reference → ar + en) | `exaggeration`, `cfg` | n/p | n/p, ~4–6 GB | chunked | [GitHub](https://github.com/resemble-ai/chatterbox) · [HF](https://huggingface.co/ResembleAI/chatterbox) |
| 5 | **Chatterbox (English) / Turbo / Flash / Nano** | MIT | MIT | G | — | **very good** (vendor A/B vs ElevenLabs) | zero-shot cloning | `exaggeration`; Turbo has paralinguistic tags | n/p | Turbo: low latency (vendor), n/p RTF | yes | [Turbo](https://huggingface.co/ResembleAI/chatterbox-turbo) · [Flash](https://huggingface.co/ResembleAI/chatterbox-flash) · [Nano](https://huggingface.co/ResembleAI/chatterbox-nano) |
| 6 | **VoxCPM2** (2B) | Apache-2.0 | Apache-2.0 | G | Arabic in 30 languages; dialect quality unknown | yes | **voice design from text** ("a 10-year-old boy, bright, curious") + cloning | style control by prompt | n/p (too heavy for CPU) | **RTF ~0.30 on RTX 4090, ~0.13 with Nano-vLLM; ~8 GB VRAM** (card) | yes | [HF](https://huggingface.co/openbmb/VoxCPM2) · [GitHub](https://github.com/OpenBMB/VoxCPM) |
| 7 | **Qwen3-TTS 1.7B (Base / VoiceDesign / CustomVoice)** | Apache-2.0 | Apache-2.0 | G | **No Arabic** in the 10 languages | yes, strong | **VoiceDesign**: timbre/age/emotion from a natural-language description | instruction control | n/p | n/p, ~6–8 GB est. | yes | [HF](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign) · [GitHub](https://github.com/QwenLM/Qwen3-TTS) |
| 8 | Egy_Arabic_Qwen3-TTS-12Hz-1.7B-Base (community) | Apache-2.0 | Apache-2.0 | A | Egyptian fine-tune, card says ~25 h / ~90 h "from real spoken Egyptian sources" (provenance unclear, figures inconsistent) | inherits base | single speaker `egyptian_speaker` + cloning | instruction | n/p | n/p | yes | [HF](https://huggingface.co/itshamdi404/Egy_Arabic_Qwen3-TTS-12Hz-1.7B-Base) |
| 9 | Habibi-TTS EGY (F5 fine-tune) | MIT (F5 code) | see 1.1 | A | Egyptian specialised; owner guide CER ~32 % | no | cloning | none | slow on CPU | ~2–4 GB | no | [HF](https://huggingface.co/SWivid/Habibi-TTS) |
| 10 | tiny-voca-ar / -v2 / -ar-en | Apache-2.0 | Apache-2.0 | G | MSA clear; Egyptian mispronounced (our test 2026-12-09) | code-switch read English as Arabic | fixed voices → VC | none | **16× real time** (our test) | — | yes | [HF](https://huggingface.co/oddadmix/tiny-voca-arabic) |
| 11 | **Kokoro-82M** | Apache-2.0 | Apache-2.0 | G | no Arabic | good, light | fixed preset voices only → VC | none | faster than real time on CPU (community reports) | tiny | yes | [HF](https://huggingface.co/hexgrad/Kokoro-82M) |
| 12 | CosyVoice 2 / Fun-CosyVoice3-0.5B-2512 | Apache-2.0 | Apache-2.0 | G | **No Arabic** (9 languages) | yes | cloning; instruct (emotion, speed) | yes | n/p | streaming, ~4 GB | yes | [HF](https://huggingface.co/FunAudioLLM/Fun-CosyVoice3-0.5B-2512) |
| 13 | Zonos v0.1 | Apache-2.0 | Apache-2.0 | G | no Arabic | yes | cloning; pitch & rate conditioning | emotion vector | n/p | ~6 GB | no | [HF](https://huggingface.co/Zyphra/Zonos-v0.1-transformer) |
| 14 | Dia-1.6B | Apache-2.0 | Apache-2.0 | G | no | English dialogue | cloning | non-verbal tags | n/p | ~10 GB | no | [HF](https://huggingface.co/nari-labs/Dia-1.6B) |
| 15 | OuteTTS-1.0-0.6B | Apache-2.0 | Apache-2.0 | G | Arabic listed in training languages; quality unknown | yes | cloning | none | llama.cpp possible | small | yes | [HF](https://huggingface.co/OuteAI/OuteTTS-1.0-0.6B) |
| 16 | MegaTTS3 | Apache-2.0 | Apache-2.0 | G | no (zh/en) | yes | limited (encoder not released) | accent intensity | n/p | small | no | [HF](https://huggingface.co/ByteDance/MegaTTS3) |
| 17 | NeuTTS Air | Apache-2.0 | Apache-2.0 | G | no | yes, on-device | cloning | none | real time on CPU (vendor) | — | yes | [HF](https://huggingface.co/neuphonic/neutts-air) |
| 18 | VibeVoice 1.5B / Realtime-0.5B | MIT | MIT | G* | no | long-form podcast | cloning | none | n/p | ~7 GB | Realtime: yes | [HF](https://huggingface.co/microsoft/VibeVoice-1.5B) — *Microsoft states research intent; avoid for kids product |
| 19 | Piper (`rhasspy/piper`, archived) / piper1-gpl | MIT / **GPL-3.0** | per voice; `ar_JO-kareem` dataset licence "see URL" | A | Jordanian MSA-ish, 1 voice | yes | fixed | none | very fast | — | yes | [voices](https://huggingface.co/rhasspy/piper-voices) |
| 20 | Kani-TTS-370m | Apache-2.0 | **LFM 1.0 (Liquid) licence** | R | Arabic voices `karim`, `nur` | yes | fixed | none | — | 2 GB | yes | [HF](https://huggingface.co/nineninesix/kani-tts-370m) |
| 21 | Orpheus multilingual | Apache-2.0 | Llama-3.2 community licence / research release | R | no Arabic | yes | fixed + tags | tags | — | — | yes | [GitHub](https://github.com/canopyai/Orpheus-TTS) |
| 22 | Spark-TTS 0.5B (+ Egyptian community fine-tunes) | Apache-2.0 | **CC-BY-NC-SA-4.0** | R | community egy fine-tunes inherit NC | — | — | — | — | — | — | [HF](https://huggingface.co/SparkAudio/Spark-TTS-0.5B) |
| 23 | IndexTTS2 | **bilibili Model Use License** | same | R | no | — | — | strong | — | — | — | [GitHub](https://github.com/index-tts/index-tts) |
| 24 | F5-TTS base | MIT | **CC-BY-NC-4.0** | R | — | — | — | — | — | — | — | [HF](https://huggingface.co/SWivid/F5-TTS) |
| 25 | XTTS-v2 | MPL-2.0 | **CPML (non-commercial)** | R | — | — | — | — | — | — | — | [HF](https://huggingface.co/coqui/XTTS-v2) |
| 26 | MMS-TTS | — | **CC-BY-NC-4.0** | R | — | — | — | — | — | — | — | [HF](https://huggingface.co/facebook/mms-tts-kmr-script_arabic) |
| 27 | Fish Speech / OpenAudio S1 / Fish S2 Pro | Fish Audio Community Licence (Oct 2026) | **research / non-commercial** (S2 Pro gate: "non-commercial use ONLY") | R | Arabic listed | — | — | — | — | — | — | [HF](https://huggingface.co/fishaudio/s2-pro) |
| 28 | Higgs Audio v2 / Higgs TTS 3 (+ Egyptian fine-tunes) | Apache-2.0 | Boson community licence ("other") | R | community Egyptian fine-tune exists, inherits licence | — | — | — | — | — | — | [HF](https://huggingface.co/bosonai/higgs-tts-2-3b-base) |
| 29 | OmniVoice (+ lahgtna-omnivoice-v2) | Apache-2.0 | **CC-BY-NC** (Emilia) | R | — | — | — | — | — | — | — | [HF](https://huggingface.co/k2-fsa/OmniVoice) |
| 30 | Llama-OuteTTS-1.0-1B | Apache-2.0 | **CC-BY-NC-SA-4.0** | R | — | — | — | — | — | — | — | [HF](https://huggingface.co/OuteAI/Llama-OuteTTS-1.0-1B) |
| 31 | Dramabox (Resemble) | — | LTX-2 Community Licence | R | English | — | — | — | — | — | — | [HF](https://huggingface.co/ResembleAI/Dramabox) |
| 32 | Egyptian VoxCPM2 fine-tune (Trelis, and GGUF copies) | — | **CC-BY-NC-4.0** | R | — | — | — | — | — | — | — | [HF](https://huggingface.co/Trelis/egyptian-arabic-tts-research) |

### 2.2 Voice conversion / timbre (to make a consenting adult performer sound like a child-like character)

| # | Tool | Code | Weights | OK | What it does for us | Links |
|---|---|---|---|---|---|---|
| 1 | **RVC v2 via Applio** | MIT (RVC WebUI MIT; Applio MIT) | pretrained bases MIT (`lj1995/VoiceConversionWebUI`) | G | Train one model per character on 10–30 min of the actor's in-character voice; pitch shift + (Applio) formant shift; language-agnostic, runs on CPU for inference | [RVC](https://github.com/RVC-Project/Retrieval-based-Voice-Conversion-WebUI) · [Applio](https://github.com/IAHispano/Applio) |
| 2 | **OpenVoice v2 tone-colour converter** | MIT | MIT (since Apr 2024) | G | Zero-shot timbre transfer from a short clip; no training; good for fast prototypes of a timbre | [HF](https://huggingface.co/myshell-ai/OpenVoiceV2) |
| 3 | **kNN-VC** | MIT | WavLM (MIT, `microsoft/unilm`) + HiFi-GAN (MIT) | G | Training-free; needs ~5–8 min target speech; good fallback | [GitHub](https://github.com/bshall/knn-vc) |
| 4 | Chatterbox VC mode | MIT | MIT | G | Same family as our TTS; quick A/B vs RVC | [GitHub](https://github.com/resemble-ai/chatterbox) |
| 5 | Seed-VC | **GPL-3.0** | GPL-3.0 | A | Strong zero-shot singing/speech VC; GPL is outside the allowed set → factory-only tool if the owner approves, never shipped | [GitHub](https://github.com/Plachtaa/seed-vc) |
| 6 | w-okada voice-changer | NOASSERTION | — | R | licence unclear | — |

### 2.3 Diacritization and text front-end

| Tool | Licence | Use |
|---|---|---|
| **CATT** | Apache-2.0 | MSA tashkeel for `tts_ar` (bands C/D) — already in RAWI's front-end. [GitHub](https://github.com/abjadai/catt) |
| **camel-tools** | MIT (code). **Data packages have separate licences — check each before install** | Normalisation, dialect ID, morphology. [GitHub](https://github.com/CAMeL-Lab/camel_tools) |
| tiny-voca `arz_frontend` | Apache-2.0 | Egyptian normalisation, lexicon, homographs, gender of address (in model #3 repo) |
| Mishkal | GPL-3.0 | factory-only if ever needed; not shipped |
| Shakkala | NOASSERTION on GitHub | not allowed until clarified |
| Emhotob-50M-Tashkil-v2 | CC-BY-NC-ND | rejected |

### 2.4 QA speech-to-text (factory only, never on children)

| Tool | Licence | Use |
|---|---|---|
| Cohere Transcribe Arabic 07-2026 | Apache-2.0 | Arabic CER, MSA + dialects. [HF](https://huggingface.co/CohereLabs/cohere-transcribe-arabic-07-2026) |
| Jais-ASR | Apache-2.0 | Second Egyptian judge (used by tiny-voca's own eval). [HF](https://huggingface.co/IFM/Jais-ASR) |
| whisper-large-v3-turbo-arabic-dialectal-v2 | Apache-2.0 | Third opinion. [HF](https://huggingface.co/oddadmix/whisper-large-v3-turbo-arabic-dialectal-v2) |
| faster-whisper large-v3-turbo | MIT | English WER, word timings |

## 3. Recommended architecture

### 3.1 Principle: one performer identity → every engine

Each character gets **one owned voice identity**, created from a **consenting adult voice actor** performing the character (child-like if the character is child-like) **or** from a synthetic voice design (no real person). That identity is stored as (a) short reference clips for zero-shot engines and (b) an RVC model for the conversion layer. Every engine, in every language, is driven by the same identity, so Azouz sounds like Azouz in Egyptian, MSA and English.

### 3.2 Engines per language (factory = pre-rendered V0)

| Lane | Primary | Alt (fallback) | Then |
|---|---|---|---|
| Egyptian colloquial, bands A/B | **Chatterbox-family Egyptian fine-tune**: winner of D14 between `NAMAA-Egyptian-TTS` and `lahgtna-chatterbox-v1`, conditioned on the character's Egyptian reference clip | `tiny-voca-neural-egyptian-code-switching` (+ VC) · bake-off only: Habibi EGY, Egy Qwen3-TTS | RVC pass (character model) |
| Simplified MSA, bands C/D | **Chatterbox Multilingual V3** (`language_id="ar"`) with the character's MSA reference clip, CATT-diacritized input | VoxCPM2 (GPU) · tiny-voca-ar-v2 (+ VC) | RVC pass |
| English (all bands) | **Chatterbox English (original or Turbo)** with the character's English reference clip | Qwen3-TTS Base/VoiceDesign (Apache) · Kokoro-82M (+ VC) | RVC pass |
| Live V1 (bands C/D dialogue, endless drill) | tiny-voca-neural-egyptian / tiny-voca-ar-v2 / Kokoro on CPU **+ RVC on CPU** | browser speechSynthesis | caption always shown |
| Byte (robot) | same engines, own actor/design | — | RVC + light post FX (ring-mod 30 Hz mix 15 %, band-pass 300–5 kHz, short metallic reverb). FX only, never robotic for intelligibility-critical words |

Rules:
1. **Text front-end before every Arabic render:** normalise digits → spell numbers as words in the right register (Egyptian: تلاتة، تمنية، عشرين؛ MSA: ثلاثة، ثمانية); apply the **USAM pronunciation lexicon** (character names, domain words, English loanwords written `الـ team` style); CATT diacritics for MSA only; Egyptian lines go undiacritized except lexicon entries (both Egyptian models were trained mostly without tashkeel; lahgtna accepts it — test both).
2. **Never** send English to an Arabic model or Egyptian text to the MSA lane. The text's `dialect` tag (style_guide `register_by_field`) picks the lane.
3. **Watermark:** Chatterbox outputs carry the Perth watermark (MIT). Keep it on; add Perth on other engines' outputs too, so every USAM voice file is machine-detectable as synthetic. The disclosure line in `voice_bible` stays.
4. **3 takes per line → QA → best take** (as in 07). Add a speaker-similarity check against the character reference (see 6).
5. Store `engine`, `engine_revision`, `rvc_model_hash`, `reference_clip_hash`, `licence_id` on every `voice_lines` row so a licence problem can be traced and re-rendered.

### 3.3 Where it runs and what it costs (EC2, us-east-1 list prices, aggregator figures 2026-12-09; check the AWS console before budgeting)

| Item | Box | Estimate |
|---|---|---|
| Bake-off (D14): 6 engines × 200 lines × 3 takes + RVC training for 3 pilot characters | **g6.xlarge** (1× L4 24 GB), on-demand **$0.805/h**, spot ~$0.35–0.42/h | ~12–20 GPU-h → **$10–16** on-demand |
| RVC training, 15 characters × ~30 min data | g6.xlarge | ~1–1.5 h each → ~20 h → **~$16** |
| Full V0 render: ~60 h finished audio (06 §8) × 3 takes = ~180 h synthesized; est. RTF 0.2–0.4 on L4 incl. RVC | g6.xlarge burst, then **stop the instance** | 36–72 GPU-h → **$29–58** on-demand, **$13–30** spot |
| Same render CPU-only | m7i.xlarge ($0.2016/h) | est. RTF 2–5 → 360–900 h → $73–181 **and 15–38 days** of a box the app also needs |
| Live V1 runtime | existing m7i.xlarge (or a separate m7i.large) | tiny-voca + Kokoro + RVC on CPU: no GPU needed. ~2 GB RAM for the voice container |
| Storage | S3 | ~1.7 GB Opus ≈ cents per month; delivery cost is CloudFront egress, not storage |

**Verdict on GPU:** cost-justified **as a burst** (≈ $60–100 one-time for bake-off + all characters + full render), not as an always-on box. Monthly new-content deltas (a few hours of audio) fit on spot GPU in under 2 h or on the CPU box overnight. Actors' fees are the only significant non-compute cost; quote locally (Cairo studios / freelance dubbing actors).

### 3.4 Casting plan for people

5 adult actors can cover 15 characters if each performs at most 3 clearly different voices, and the RVC layer separates them further. Recommended split (owner decides, D-VC1):

| Actor | Characters | Why |
|---|---|---|
| A1 adult woman, experienced in boy voices (cartoon dubbing) | azouz, codey, rami | boy voices; distinct by pitch/tempo/texture |
| A2 adult woman, light high voice | tala, nova, zara | girl voices |
| A3 adult woman, mid voice | luma, mira, nour | young-woman voices; Luma needs strong English |
| A4 adult man, light tenor | faris, rex, adam | teen/young-man voices |
| A5 adult man, baritone | atlas, zein, byte (base for robot FX) | older/steady voices |

Alternative with **zero people**: VoxCPM2 / Qwen3-TTS voice design generates 15 synthetic timbres; those become the reference clips. Cheaper, no paperwork, but Egyptian accent is weaker because the designed reference is not Egyptian (Chatterbox card warns of accent leakage when the reference is not Egyptian). Recommended only for English-only or robot voices, or as the fallback if actors are delayed.

## 4. Casting spec per character

Pitch = typical speaking F0 range of the performance. Rate = multiplier on the band rate in `voice_bible.rules.rate_by_band`. Bands with role "none" in `_band_matrix.json` get no lines. Arabic register: Egyptian colloquial (Cairene) for A/B, simplified near-MSA for C/D (D18). English accent for all: clear, neutral international English, General-American-leaning, **not** a caricatured accent; Luma is the reference for correct English.

| # | Character | Bands | Age impression | Gender | Pitch (Hz) | Pace | Energy | Texture / signature | Sample ar (band) | Sample en |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | **azouz** عزوز | A B C D | boy ~12 | male | 190–290 | medium (×1.0) | medium-high | warm, smiling, slightly husky; "map-tap" pause before big news | (A) يلا يا بطل، نشوف الخريطة سوا! | Ready, hero? Let's open the map together! |
| 2 | **luma** لوما | A B C D | young woman ~20 | female | 200–300 | slow, very clear (×0.9 in en) | medium | bright, patient, crisp consonants, repeats key word | (A) قول معايا: apple. برافو عليك! | Say it with me: apple. Great job! |
| 3 | **codey** كودي | A B C D | boy ~10 | male | 240–340 | quick (×1.08) | high | bouncy, light, small giggles; rises at "it works!" | (A) الكود اشتغل! جرب تغير الرقم ده. | The code works! Try changing this number. |
| 4 | **nova** نوفا | A B C D | girl ~14 | female | 210–300 | measured (×0.97) | medium-low | cool, precise, curious question intonation | (B) استنى، إزاي نتأكد إن الكلام ده صح؟ | Wait, how can we check if that's true? |
| 5 | **adam** آدم | A B C D | young man ~19 | male | 110–180 | medium-fast (×1.03) | high | optimistic, salesman-friendly but honest; coin-flip "ding" beat | (B) عندك فكرة حلوة! نحسب هتتكلف كام؟ | Nice idea! How much will it cost to make? |
| 6 | **zein** زين | C D | young man ~22 | male | 100–160 | steady (×0.97) | medium-low | grounded, organised, short sentences | (C) لنقسّم المشروع إلى ثلاث خطوات صغيرة. | Let's split the project into three small steps. |
| 7 | **faris** فارس | A B C D | teen boy ~15 | male | 130–210 | deliberate (×0.95) | medium | calm, fair, "let's think" pauses | (A) بص على الرسمة. إيه الخطوة الجاية؟ | Look at the drawing. What's the next step? |
| 8 | **tala** تالا | A B C | girl ~10 | female | 240–330 | slow storyteller (×0.92) | low-medium | soft, airy, imaginative, wide pitch on story words | (A) افتح الكتاب الصغير… كان فيه مرة… | Open the tiny book… Once upon a time… |
| 9 | **byte** بايت | B C D | robot, small & friendly (ageless) | neutral | 220–280 (narrow, flat contour) | clipped (×1.0) | medium | light metallic FX, two-beep opener, dry humour; intelligibility first | (B) بيب بيب! لقيت الغلطة: سطر تلاتة. | Beep beep! Found the bug: line three. |
| 10 | **nour** نور | A B C D | young woman ~22 | female | 170–240 | unhurried (×0.88) | low | warm, breathy-calm, breathing pauses | (A) خد نفس عميق معايا… حلو كده. | Take a deep breath with me… that's it. |
| 11 | **rex** ريكس | B C D | teen boy ~16 | male | 140–230 | fast (×1.1) | very high (never shouting) | sporty coach energy, punchy stresses | (B) تحدي جديد! تقدر تكسر رقمك؟ | New challenge! Can you beat your own best? |
| 12 | **zara** زارا | A B C D | teen girl ~15 | female | 200–290 | medium (×0.98) | medium | thoughtful, detail-loving, gentle emphasis on design words | (B) بص على الألوان. نخلي الزرار أكبر شوية؟ | Look at the colours. Shall we make the button bigger? |
| 13 | **mira** ميرا | A B C D | young woman ~19 | female | 190–310 (widest range) | lively (×1.03) | high | bold, playful, sing-song "imagine…" | (A) تخيل! ارسم حاجة محدش شافها قبل كده! | Imagine! Draw something nobody has seen before! |
| 14 | **atlas** أطلس | C D | man ~28 | male | 95–150 | steady (×0.95) | medium-low | worldly, resonant, calm authority, never preachy | (C) مشروعك يمكن أن يساعد الناس في حيّك. | Your project could help people in your neighbourhood. |
| 15 | **rami** رامي | B C D | boy ~11 | male | 220–310 | careful (×0.97) | medium | wonder-filled, slightly breathy "whoa", precise on numbers | (B) واو! غيّرنا حاجة واحدة بس، شوف حصل إيه. | Whoa! We changed only one thing. Look what happened. |

**Distinctness rules** (checked in the bake-off ABX test, §6):
1. Same-gender characters in the same band differ by ≥ 3 semitones median F0 **or** clearly different tempo + texture (azouz 240 Hz warm vs codey 290 Hz bouncy vs rami 265 Hz breathy-careful).
2. No two characters share an actor reference clip or RVC model.
3. Child-like does not mean babyish: no lisping, no baby talk, no exaggerated cuteness for bands C/D (ages 11–15 dislike it).

**Emotions** (voice_bible list, mapped to character-sheet names): `neutral`, `happy`, `encouraging`, `thinking`, `calm_concern` (sheet: `calm`), `proud`, `surprised`; sheet `helpful` = `neutral` with warmer delivery. Never sad, guilty, lonely, jealous, sarcastic or scary (character `never` list). Each emotion is rendered by (a) choosing the actor's matching emotion reference clip and (b) Chatterbox `exaggeration` 0.35 (neutral/thinking/calm_concern) – 0.5 (encouraging/happy) – 0.65 (proud/surprised); `cfg` 0.3–0.5.

**Proposed timbre field update** (needs owner approval; character sheets are locked): replace `male-adult-warm` / `female-adult-warm` with the `timbre` values in `voice_casting.json` (e.g. `boy-12-warm`).

## 5. Reference-clip recording spec (voice actors)

### 5.1 Amount per character

| Set | Language | Minutes (clean, edited) | Used for |
|---|---|---|---|
| R1 core | Egyptian colloquial | 30 | RVC training + zero-shot references (only for characters with A/B roles) |
| R2 MSA | simplified MSA | 15 | references for C/D lane (all characters with C/D roles) |
| R3 English | English | 15 | English references + RVC robustness |
| R4 emotion refs | per language used | 7 emotions × 3 clips × 8–12 s | per-emotion zero-shot reference |

Total per character ≈ 60–65 min edited (≈ 2.5–3 h studio time). Zein and atlas skip R1 (C/D only).

### 5.2 Technical format

1. 48 kHz, 24-bit, mono WAV, no compression, no denoise, no EQ, no compression/limiter, no pitch tools at recording time.
2. Treated room, noise floor ≤ −60 dBFS, RT60 < 0.3 s; large-diaphragm condenser, pop filter, 20–25 cm, same mic and position across all sessions (mark the floor).
3. Peaks −12 to −6 dBFS; no clipping; ≥ 0.5 s room tone before and after each take; one file per line, file name = script line id.
4. Deliver also 60 s of pure room tone per session. Archive raw + edited; SHA-256 of every file in the session log.
5. Factory preprocessing for engines: copy → resample (24 kHz for Chatterbox, 16 kHz for QA/ASR), loudness −23 LUFS for references; never overwrite the originals.

### 5.3 Script coverage

1. **Phonetic balance (Egyptian):** all consonants including Cairene realisations — ق as glottal stop (قلم → ألم), ج as /g/, ث → ت/س, ذ → د/ز, ظ → ض/ز; emphatics ص ض ط ظ; ع ح خ غ; long vs short vowels; gemination; final ة.
2. **Egyptian grammar markers:** مش، عشان، إزاي، دلوقتي، إيه، كده، بتاع، يلا، خلّينا، هـ (future), بـ (present), ده/دي/دول, فين/إمتى/ليه.
3. **Numbers** 0–100, 1000, years, times, fractions — in Egyptian (R1) and MSA (R2) words.
4. **All USAM names**: the 15 character names, world names, domain terms (كود، ذكاء اصطناعي، محاكاة…), common English loanwords in Egyptian (`الـ app`, `الـ code`).
5. **Sentence types:** statements, yes/no questions, wh-questions, exclamations, lists, a 30–60 s story paragraph (prosody), whispered aside (one only), counted pauses.
6. **Event lines:** 3 lines per `voice_bible` event (22 events) in-character, using approved wording (no forbidden lines).
7. **Emotions:** 7 emotions × ≥ 10 lines each, spread across languages.
8. **Pace:** 10 lines each at slow / normal / fast.
9. **English (R3):** Harvard-style phonetically balanced sentences + CEFR pre-A1–B1 vocabulary + minimal pairs (ship/sheep, p/b, v/f — hard for Arabic speakers) + the disclosure line.
10. **Disclosure line** in each language, recorded exactly as in `voice_bible`.

### 5.4 Consent and licence paperwork checklist (all must be ticked before any file enters the factory)

| # | Item |
|---|---|
| 1 | Performer is **18+**; government ID checked in person; copy held by legal only, never in the factory bucket |
| 2 | **Signed voice release and licence**: grants USAM the right to record, create synthetic voices (TTS references, RVC/VC models) and generate new speech **only for the named USAM character(s)**, languages listed, territories, term (fixed years or perpetual — owner decision D-VC2), media (app, web, marketing of the app) |
| 3 | Exclusions written in: no political, religious-ruling, adult, gambling, or third-party advertising content; no use of the performer's own name or face; no resale or sharing of the voice model |
| 4 | **Compensation** clause (session fee + synthetic-use fee or buyout) and credit preference |
| 5 | **Approval right**: performer may hear a sample pack of the synthetic voice before launch |
| 6 | **Revocation & deletion**: what happens on termination (stop new generation within X days; already-published audio stays or is replaced — owner decision D-VC3); models and references deleted with a deletion certificate |
| 7 | **Data protection**: voice recordings are personal data under Egypt Law 151/2020 (and GDPR if EU staff/users); purpose, retention, storage location, access list, encryption at rest; performer's data-subject rights |
| 8 | Recorded **verbal consent statement** at the start of session 1 ("I, [name], agree that USAM records my voice to create a synthetic voice for the character [X]…"), stored with the contract |
| 9 | Session log: date, studio, engineer, script version, file hashes |
| 10 | Model registry entry: RVC model hash ↔ contract id ↔ character id; the factory refuses to load a voice model with no contract id |
| 11 | AI disclosure: app tells children the characters are computer characters (`disclosure_line_*`) and parents' page states that voices are synthetic, made with paid adult actors |
| 12 | **Children's voices: forbidden by default.** Only allowed if all are true: verifiable guardian consent (ID + signature), the child's own assent, a signed licence as in items 2–7, compliance with Egyptian child-labour/performer rules, and owner approval. **Never** collect, scrape or reuse children's speech from the app, the internet or datasets for cloning, VC training or fine-tuning |
| 13 | Lawyer review of the template (ties to D17) before the first session |

## 6. Bake-off protocol (D14, replaces the CER-only plan)

### 6.1 Material

1. **Test set (frozen, hashed):** 200 lines from our real content: 120 Egyptian A/B (feedback, story, numbers, names, code-switch), 40 simplified-MSA C/D (CATT-diacritized), 40 English (CEFR pre-A1–B1). 20 of the 200 are "trap" lines: numbers, ق-words, English loanwords, long sentences (D band, 60 words).
2. **Engines:** Egyptian lane: NAMAA-Egyptian-TTS, lahgtna-chatterbox-v1, tiny-voca-neural-egyptian (+RVC); amber (licence-pending, test only, never shipped): Habibi EGY, Egy Qwen3-TTS. MSA lane: Chatterbox ML V3, VoxCPM2, tiny-voca-ar-v2. English lane: Chatterbox, Chatterbox Turbo, Qwen3-TTS, Kokoro (+RVC).
3. **Voices:** 3 pilot characters (azouz, tala, byte) with real actor references; each engine with and without the RVC layer.
4. **Human baseline:** the actor reads 40 of the lines; every metric is also measured on the human recording (this sets the ceiling and calibrates ASR bias on Egyptian).

### 6.2 Automatic metrics

| Metric | How | Pass |
|---|---|---|
| Arabic CER | Median of Cohere Transcribe Arabic + Jais-ASR, Egyptian text normalised (alef/ya/ta-marbuta folding, numbers to words, Egyptian spelling variants folded) | Egyptian ≤ **human baseline + 5 pts** and ≤ 15 % absolute; MSA ≤ 6 % |
| English WER | faster-whisper large-v3-turbo, normalised | ≤ 5 % |
| Speaker similarity | cosine of speaker embeddings (WavLM-base-plus-sv or ECAPA, both MIT/Apache) vs character reference | ≥ 0.75 same character; ≤ 0.60 between any two characters |
| Cross-language identity | similarity ar-take vs en-take of the same character | ≥ 0.70 |
| Hallucination | words inserted/deleted beyond text; repeated phrases; duration vs expected (words × band rate) ±30 % | 0 on the 200-line set for the shipped engine (after 3 takes) |
| Loudness / peaks | −16 LUFS integrated ±1, true peak ≤ −1.5 dBTP | 100 % |
| Throughput | measured RTF on g6.xlarge and on m7i.xlarge | report; feeds the cost table |

### 6.3 Egyptian pronunciation checklist (human, per engine, on the trap lines)

| # | Check | Example |
|---|---|---|
| 1 | ق → glottal stop in colloquial words | قلم = ألم، قال = آل |
| 2 | ج = /g/ | جميل = gameel |
| 3 | ث/ذ/ظ Egyptian realisations | تلاتة، دهب، ضهر |
| 4 | Negation مش / ما…ش correct and stressed right | مش عارف، ماعرفش |
| 5 | Future هـ and present بـ prefixes | هنلعب، بتعمل |
| 6 | Demonstratives and question words | ده/دي/دول، إيه/إزاي/فين |
| 7 | Numbers read in Egyptian | 3 = تلاتة، 8 = تمانية، 20 = عشرين |
| 8 | English loanword with Egyptian article | الـ team → it-team |
| 9 | Names | عزوز، لوما، كودي… all 15 |
| 10 | Our failed sentence of 2026-12-09 | "خلّينا نحل اللغز ده سوا" |
| 11 | MSA lane: no Egyptian markers leak; case endings not over-pronounced in simplified MSA | — |
| 12 | Stress and intonation sound Cairene, not Gulf/Levantine/MSA-reading | — |

Pass: ≥ 11/12 for the Egyptian primary.

### 6.4 Listening tests

| Test | Listeners | Scale | Pass |
|---|---|---|---|
| Naturalness MOS | ≥ 20 Egyptian parents + ≥ 5 Egyptian primary teachers, blind, randomised, human baseline included | 1–5 | ≥ 3.8 (human baseline reported) |
| Dialect authenticity MOS ("sounds like someone from Cairo") | same panel | 1–5 | ≥ 4.0 for A/B lane |
| Kid-appeal and character fit | Panel: same parents rating "would my child like this voice" **plus** optional supervised children 7–15 listening session (below) | 1–5 / smiley 1–3 | ≥ 4.0 parents; ≥ 70 % "happy face" kids |
| Picture match | listener hears a voice, picks the character from 5 pictures | % correct | ≥ 80 % |
| ABX distinctness | is X the same character as A or B? (same-gender pairs) | % correct | ≥ 90 % |
| English intelligibility | 10 Egyptian kids' English teachers transcribe 20 lines | WER | ≤ 5 % |

**Children as listeners (optional, only with all safeguards):** written guardian consent + child assent; listening only — **no recording of children's voices or faces**; ratings by tapping smiley buttons; ≤ 10 minutes; a guardian or teacher present; no personal data stored beyond age band and anonymous ID; results aggregated. If any safeguard is not possible, use parents and teachers only.

### 6.5 Decision rule

1. An engine must be **G** licence to ship. A engines may be tested, never shipped.
2. Among G engines that pass every automatic gate, pick the highest dialect-authenticity MOS (A/B lane) or naturalness MOS (C/D and English lanes); ties → faster RTF.
3. RVC layer ships only if it does not drop CER by more than 1 pt or MOS by more than 0.1, while raising similarity/ABX.
4. Results, audio and hashes go to `05_CONTENT_FACTORY` bake-off report; the winners are written into `voice_casting.json` (`engine_primary`) and the E34 admin binding.

## 7. Open decisions for the owner

| ID | Decision | Recommendation |
|---|---|---|
| D-VC1 | Human actors (5) vs fully synthetic voice design | Actors for Egyptian identity; synthetic only as fallback/robot |
| D-VC2 | Voice licence term: fixed years vs perpetual buyout | Perpetual for the named characters, with revocation for misuse |
| D-VC3 | On actor revocation: replace published audio or keep | Keep published, stop new generation, re-cast within 90 days |
| D-VC4 | Approve g6.xlarge **spot** bursts (≈ $60–100 one-time) | Yes |
| D-VC5 | Accept GPL Seed-VC as factory-only tool | No; RVC/Applio (MIT) is enough |
| D-VC6 | Pursue written licence confirmation for Habibi EGY and data statements from NAMAA / tiny-voca author | Yes, before D14 results are final |
| D-VC7 | Update character `voice.timbre` fields (locked files) to the casting values | Yes, after bake-off |

## 8. Sources (read 2026-12-09)

- RAWI: https://github.com/OmarSalah26/RAWI (Apache-2.0)
- Chatterbox: https://github.com/resemble-ai/chatterbox · https://huggingface.co/ResembleAI/chatterbox · Perth: https://github.com/resemble-ai/Perth (MIT)
- NAMAA-Egyptian-TTS: https://huggingface.co/NAMAA-Space/NAMAA-Egyptian-TTS
- lahgtna: https://huggingface.co/oddadmix/lahgtna-chatterbox-v1 · https://huggingface.co/oddadmix/lahgtna-omnivoice-v2
- tiny-voca Egyptian: https://huggingface.co/oddadmix/tiny-voca-neural-egyptian-code-switching · base https://huggingface.co/n4ze3m/tiny-voca
- Habibi-TTS: https://huggingface.co/SWivid/Habibi-TTS · F5-TTS https://huggingface.co/SWivid/F5-TTS
- VoxCPM2: https://huggingface.co/openbmb/VoxCPM2 · Qwen3-TTS: https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign · Egy Qwen3: https://huggingface.co/itshamdi404/Egy_Arabic_Qwen3-TTS-12Hz-1.7B-Base
- CosyVoice3: https://huggingface.co/FunAudioLLM/Fun-CosyVoice3-0.5B-2512 · Kokoro: https://huggingface.co/hexgrad/Kokoro-82M · Kani: https://huggingface.co/nineninesix/kani-tts-370m
- OmniVoice: https://huggingface.co/k2-fsa/OmniVoice · Fish S2 Pro: https://huggingface.co/fishaudio/s2-pro · IndexTTS: https://github.com/index-tts/index-tts · XTTS: https://huggingface.co/coqui/XTTS-v2
- VC: https://github.com/RVC-Project/Retrieval-based-Voice-Conversion-WebUI · https://github.com/IAHispano/Applio · https://huggingface.co/myshell-ai/OpenVoiceV2 · https://github.com/bshall/knn-vc · https://github.com/Plachtaa/seed-vc
- Text: https://github.com/abjadai/catt · https://github.com/CAMeL-Lab/camel_tools · https://github.com/linuxscout/mishkal
- QA ASR: https://huggingface.co/CohereLabs/cohere-transcribe-arabic-07-2026 · https://huggingface.co/IFM/Jais-ASR
- EC2 prices (aggregators): https://www.doit.com/compute/spot/us-east-1/g6.xlarge · https://www.doit.com/compute/spot/us-east-1/m7i.xlarge
