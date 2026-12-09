# USAM Kids — Living Companion Avatars: Design System (avatar@1.0, 2026-12-09)

> The owner's request: the 15 companions (Azouz, Luma, and the rest) become **living avatars**. They should feel like real young characters, not flat cartoons. They blink, breathe, wink, react, lip-sync to their own voice, and appear across the whole platform. The child can customize their look and give each one a nickname.
>
> **Source-of-truth order:** `avatar_tokens.json` (numbers and names) > `characters/<id>.avatar.json` (per-character look and behaviour) > this file (rules and reasons) > `14_CONTRACTS/avatar.d.ts` (types). If they disagree, the JSON wins and the disagreement is a bug in this file.
>
> **Locked inputs (never edited by this system):** `09_DATA/characters/*.json` (personality, voice, safety, band roles), `_band_matrix.json`, `voice_bible.json`, `feedback_states.json`, `design_tokens.json`.

---

## 1. Principles

1. **Alive, not uncanny.** Each character is stylized-realistic, with Pixar-like proportions and believable materials. Motion carries the life: blinking, breathing, gaze, timing. Surface detail never tries to.
2. **Identity is locked, the look is playful.** Role, voice, personality, safety rules, skin tone, face, silhouette and the signature item never change. Hair, outfit, accessories, background and nickname are the child's to play with.
3. **Never sad, never scary, never romantic.** Expression weights are hard-capped (`blend_caps`), so a frown, a sneer or anger cannot be shown even if code asks for it.
4. **A computer character, said plainly.** The disclosure line plays on first meeting and whenever the child asks "are you real?", and the companion card always shows the tag "شخصية كمبيوتر". No real child's likeness is used anywhere.
5. **Low-end Android first.** The default experience must run on a 2–4 GB Android phone on a 3G/4G connection in Egypt. 3D is an upgrade, never a requirement.
6. **One live 3D avatar per screen.** Every other appearance of a companion on the same screen is 2D.
7. **The avatar never carries information alone.** Feedback colour, icon and text come from `feedback_states` as before. The avatar adds warmth only.
8. **Deterministic.** Which emotion and gesture play is decided by tables (`voice_event_map`, `feedback_state_map`, `orchestrator_state_map`), never by an LLM.

## 2. Relation to the existing blueprint (amendment)

| Blueprint item | Before | Now |
|---|---|---|
| §8.3 character states + "Rive state machine per character" (P-16) | Rive or Lottie was the primary character animation | The **3D avatar is primary**. Rive stays as tier `rive2d` for any character that has a `.riv` file, so P-16's `CompanionAvatar` contract survives. The badge (emoji + colour) is the last fallback. |
| P-18 learner avatar (layered SVG) | The learner's own avatar | **Unchanged.** This document covers the **companions** only. The learner avatar stays 2D SVG. |
| `avatar_unlocks` table | Learner parts | Reused for companion options with `part_id = 'companion:<option_id>'`. Unlocks come from evidence only. Companion items have no coins, no prices and no random rewards (P05, P16). |
| E20 "Avatar & My Island" | — | Avatar runtime, catalogue and customization live in E20. Voice-factory viseme baking lives in E34. |

This is recorded as an amendment candidate for `10_GUARDRAILS/decisions_needed.md` (see §17).

## 3. Realism decision

**Decision: stylized-realistic, with a hard realism ceiling. Photoreal is rejected.**

| Criterion | Stylized-realistic (chosen) | Photoreal (rejected) |
|---|---|---|
| Uncanny valley | Avoided: exaggerated proportions let the brain read the face as a character | High risk: almost-real faces with imperfect lip-sync look eerie, worst in close-ups |
| Child safety and deepfake look | Clearly fictional, cannot be mistaken for a real child | Photoreal children's faces invite misuse (screenshots, impersonation) and look like a deepfake |
| Likeness risk | Original sculpt, no scans | Usually needs scans or photo references of real people, which this project forbids |
| Low-end performance | 9k–20k triangles, 512–1024 px textures | Needs 50k+ triangles, 4k textures, SSS and strand hair. Impossible on target phones |
| Lip-sync tolerance | Viewers forgive small timing errors on stylized mouths | Any error is visible |
| Parasocial attachment | Warm, but obviously a character | Too human, which raises attachment and trust issues (P05) |

**Realism ceiling (an artist review rejects any asset above it):**
- **Proportions:** head 1:5.5 of height (peer, 12–13), 1:6 (teen, 14–16), 1:6.5 (older teen, 17–18). Eyes 1.15–1.3× human size. Features softened and rounded.
- **Skin:** a painted albedo with a warm subsurface tint baked in. No pores, no micro-normal detail, no photo-sourced textures, no scan data, no real-time SSS.
- **Hair:** a sculpted mesh with cards only at the hairline. No strands, no physics simulation (secondary motion comes from a two-bone jiggle in the animation clip, at most).
- **Eyes:** a stylized iris with a painted highlight and one eye-wet layer. No refraction shader.
- **Materials:** metallic-roughness PBR, metallic = 0 on skin, cloth and hair. One hemisphere light plus one directional light. No IBL larger than 128 px. No post-processing.
- **Age:** no companion looks younger than 12 or older than 18. Byte is a robot. No ageing, body-shape, weight, height, makeup or romance options exist.
- **No real child's likeness:** artists work from written briefs (`art_direction_prompt`), not photos of real children. Each delivery carries a signed "original work, no real-person likeness" line in `assets/avatars/LICENSES.json`. AI image or 3D generators may be used only for mood sketches, never for shipped geometry or textures (unclear provenance).

**Egyptian context:** the cast is fictional Egyptians across 8 skin tones (`skin_tones` ST1–ST8, from light wheat to deep Nubian brown), spread across roles and genders so no role is tied to a skin tone. Outfits are modest (shoulders and upper arms covered, ankle-length trousers or skirts, no tight fit). There are no logos, flags, or religious or political symbols. An optional hijab (3 styles) is a customization for female characters, and two characters (Tala, Nour) wear one by default (owner may change this: §17). Backgrounds include city and rural Egypt (Nile corniche, rooftop garden, village field, desert), per P20.

## 4. Stack decision (licences checked 9 Dec 2026)

**Chosen stack:**
- **Authoring:** Blender + MPFB2 (CC0 base mesh), hand-stylized.
- **Animation:** Quaternius UAL 1+2 (CC0) plus custom clips.
- **Runtime:** three.js with our own `Avatar3DRenderer` class.
- **Web delivery:** glTF/GLB with meshopt and KTX2, processed by glTF Transform.
- **Lip-sync:** visemes baked in the voice factory from diacritized text and word timings, with HeadAudio as the runtime fallback.
- **2D fallback:** a sprite compositor rendered from the same 3D masters. Rive is an optional extra tier.

| Component | Use | Licence / status (Dec 2026) | Verdict |
|---|---|---|---|
| [Blender](https://www.blender.org/support/faq/) 4.5 LTS / 5.x | Sculpt, rig, shape keys, export, sprite renders | GPL for the program. Output (.blend, renders, exports) belongs to the user | **Adopt** |
| [MPFB2](https://github.com/makehumancommunity/mpfb2) ([extension](https://extensions.blender.org/add-ons/mpfb/), [release notes 2.0.16](https://static.makehumancommunity.org/mpfb/releases/release_2016.html)) | Base human mesh, Rigify/game rig, **ARKit face-unit shape keys (faceunits01)** and **15 Meta visemes (visemes02)** | Code GPLv3. Core assets **CC0** ([licence page](https://static.makehumancommunity.org/about/license.html)). User-contributed packs may be CC-BY, so use core packs only | **Adopt** as the starting base. The artist stylizes it heavily so the result is an original design |
| [three.js](https://threejs.org) (pin exact release; r186 seen Dec 2026) | Runtime renderer, GLTFLoader, KTX2Loader, MeshoptDecoder, AnimationMixer | MIT | **Adopt** |
| [@react-three/fiber](https://r3f.docs.pmnd.rs/tutorials/v9-migration-guide) / [drei](https://www.npmjs.com/package/@react-three/drei) | React bindings | MIT. v9 needs React 19, but the **app is on React 18.3** (`package.json`) | **Not used** for avatars. The renderer is a plain three.js class mounted by a React component. Revisit only after a React 19 upgrade |
| [TalkingHead](https://github.com/met4citizen/TalkingHead) (met4citizen, v1.8.x) | Reference for a Mixamo rig with ARKit + Oculus morphs, blink, gaze, lip-sync | MIT. Its built-in moods include angry, sad, fear and disgust. It ships no Arabic lip-sync module and manages its own scene and camera | **Reference, not a dependency.** We copy its asset contract (same bone and morph names), so any TalkingHead-ready GLB also works for us. Our renderer enforces caps and our emotion set |
| [HeadAudio](https://github.com/met4citizen/HeadAudio) | AudioWorklet that turns live audio into Oculus viseme values, about 14 kB model | MIT. The bundled model is trained on English | **Adopt as a runtime fallback** for audio without a baked track (mainly English). For Arabic, use the baked track or the amplitude fallback |
| [Rhubarb Lip Sync](https://github.com/DanielSWolf/rhubarb-lip-sync) | Offline audio-to-mouth-cues tool, with a language-independent "phonetic" recognizer | MIT (verify LICENSE.md at pin time) | **Adopt in the factory** as a fallback aligner when word timings are missing |
| [wawa-lipsync](https://github.com/wass08/wawa-lipsync) | Real-time browser lip-sync | MIT (v0.0.x, young project) | **Not adopted.** HeadAudio covers the same need with Oculus output |
| Viseme timings from TTS | Azure and similar return viseme events | Paid cloud services, forbidden by **D20** (free open-source voice only) | **Rejected.** Our TTS (NAMAA/Habibi/Kokoro, D14) returns no visemes, so we bake our own |
| [glTF Transform](https://www.npmjs.com/package/@gltf-transform/cli) + [meshoptimizer/gltfpack](https://github.com/zeux/meshoptimizer) | Optimize, quantize, meshopt-compress, KTX2 textures, validate | MIT / MIT | **Adopt** |
| [KTX-Software (toktx)](https://github.com/KhronosGroup/KTX-Software) | Basis Universal ETC1S/UASTC encoding used by glTF Transform | Apache-2.0 (verify at pin) | **Adopt** |
| Draco | Mesh compression | — | **Not used.** It does not compress morph targets. Meshopt handles morphs and decodes faster |
| [Quaternius Universal Animation Library](https://quaternius.com/packs/universalanimationlibrary.html) / [UAL 2](https://quaternius.com/packs/universalanimationlibrary2.html) | Base locomotion, idle and gesture clips, retargeted | **CC0** (UAL 2 released Jan 2026; the free tier has about 70% of the clips) | **Adopt** |
| [Mixamo](https://community.adobe.com/t5/mixamo-discussions/mixamo-faq-licensing-royalties-ownership-eula-and-tos/td-p/13234775) | Auto-rig and clips | Free under Adobe terms. Redistributing raw files is forbidden, and web GLBs are downloadable raw files. Support is effectively dormant | **Not used** for shipped clips. We only borrow the **bone naming convention** (a de-facto standard) |
| [Ready Player Me](https://techcrunch.com/2025/12/19/netflix-acquires-gaming-avatar-maker-ready-player-me/) | Hosted avatar creator | **Shut down 31 Jan 2026** after the Netflix acquisition. APIs and SDKs no longer work | **Rejected** |
| [Avaturn](https://costbench.com/software/ai-3d-generation/avaturn/) | Photo-to-avatar | Commercial (PRO about $800/month). Its core feature turns a **real person's photo** into an avatar | **Rejected.** It is a likeness and biometric risk for children, conflicts with P02, and costs money |
| VRM / [@pixiv/three-vrm](https://github.com/pixiv/three-vrm/) | Avatar format and loader | MIT library, with a separate VRM model licence. Anime-oriented, only 5 vowel visemes | **Not used.** We may add a VRM export later for interoperability |
| [Rive runtime](https://rive.app/docs/runtimes) | 2D state-machine characters | Runtimes MIT. The editor is a paid SaaS | **Optional tier `rive2d`** (P-16 compatibility), not on the critical path |
| [dotLottie web](https://github.com/LottieFiles/dotlottie-web) / lottie-web | UI celebrations (confetti, badges) | MIT | **UI only**, never the character body |
| AI avatar or 3D generators (2026 research such as ToonifyGB, Snapmoji; hosted Avatar SDK/MetaPerson) | — | Research code, Gaussian-splat output, or paid and photo-based | **Rejected for shipping.** Sketches only |

Every shipped file gets an entry in `assets/avatars/LICENSES.json` (checker AV19). Allowed licences: CC0-1.0, own-work (USAM), and CC-BY-4.0 with attribution.

## 5. Rig specification (summary; `avatar_tokens.rig` is authoritative)

- **Format:** GLB, glTF 2.0, meters, +Y up, character faces +Z, A-pose rest, feet at y = 0.
- **Skeleton:** root node `Armature` with **55 required bones**, using Mixamo names **without** the `mixamorig:` prefix (Hips → Spine → Spine1 → Spine2 → Neck → Head → HeadTop_End, plus LeftEye/RightEye, arms with full fingers, and legs to the toe). Optional bones: `SignatureProp` (child of RightHand), `HeadAccessory` (Head), `BackAccessory` (Spine2). At most 67 bones and 4 weights per vertex.
- **Meshes:** the base file holds exactly two meshes:
  - `AV_Head`: one skinned mesh containing head skin, both eyes (skinned to LeftEye/RightEye), teeth, tongue, brows and lashes, with one material `MAT_Head`. **The whole face is one draw call.**
  - `AV_Body`: visible skin only (neck, hands). Every outfit covers collarbone to ankles including shoes, which is both the modesty rule and a technical rule: no hidden-body z-fighting and no masking code.

  Hair, headwear, outfit, accessories and the signature item are separate module GLBs (one mesh and one material each), skinned to the same bone names and bound to the base skeleton at runtime by name.
- **Morph targets:** only on `AV_Head`. LOD0 and LOD1 carry **67 targets**: ARKit 52 plus Oculus 15. LOD2 carries 20 (15 visemes, both blinks, both smiles, and browInnerUp). Names are exact and in the fixed order. No extra targets.
- **Materials:** the base file has `MAT_Head` and `MAT_Skin`. Skin regions are tinted at runtime from the character's locked `skin_tone_id`. Hair, headwear and outfit use a grayscale base plus an RGB mask (R = primary, G = secondary, B = accent), tinted from the palettes. The assembled avatar has at most 9 draw calls at LOD0/LOD1 and 4 at LOD2, where accessories and the signature item are hidden.
- **Byte (robot):** same skeleton. `AV_Head` is a flat screen mesh inside the visor whose morph targets draw eyes and mouth (emissive). Same names, so the same runtime drives it.

## 6. Expression system

### 6.1 Layers and blending
Layers are summed in this order: `idle → emotion → gesture_face → viseme → blink`. The formula and channel masks are in `avatar_tokens.blending`:

- While speaking, the viseme layer owns the mouth channel. Emotion mouth weights are scaled ×0.3 and smiles ×0.6, so the smile stays but the lips can still form sounds.
- `band_intensity` softens expressions for older children: A 1.0, B 0.95, C 0.85, D 0.75. The character's `reaction.emotion_bias` adds personality, for example energetic Rex at happy ×1.1 and gentle Tala at surprised ×0.85.
- `blend_caps` is applied last:
  - noseSneer = 0 (no disgust)
  - mouthFrown ≤ 0.15 and browDown ≤ 0.25 (never sad or angry)
  - eyeWide ≤ 0.6 (surprise is never fear)
  - tongueOut ≤ 0.3
- Emotion changes crossfade over 240 ms. Easing tokens reuse `design_tokens.motion.easing`.

### 6.2 Emotion presets
The 9 emotions are the union of `characters/*.emotions` and `voice_bible.rules.emotions`. Exact weights are in `avatar_tokens.emotions.presets`.

| Emotion | Face (main weights) | Head | Timing (attack/hold/release, easing) | Body clip |
|---|---|---|---|---|
| neutral | smile 0.12, browInnerUp 0.05 | 0 | 240 / until next / 400, soft | — |
| happy | smile 0.65, cheekSquint 0.4, eyeSquint 0.25, browOuterUp 0.2, dimple 0.15, jaw 0.08 | chin up 4°, roll 3° | 160 / 1200 / 400, bounce | BODY_happy_bounce_small |
| encouraging | smile 0.45, browInnerUp 0.3, browOuterUp 0.15, cheekSquint 0.2 | tilt 6° | 240 / 1400 / 400, standard | BODY_lean_in_small |
| thinking | mouthPress 0.25, mouthLeft 0.2, eyes up 0.35, browDownLeft 0.12 | yaw 8°, roll −4° | 400 / 2500 / 400, soft | BODY_think_weight_shift |
| calm | smile 0.2, eyeSquint 0.08, browInnerUp 0.1 | chin down 2° | 400 / until next / 400, soft | — |
| calm_concern | browInnerUp 0.35, smile 0.15 (**never a frown**), press 0.1 | tilt 8°, chin down 3° | 400 / until next / 400, soft | BODY_lean_in_small |
| helpful | smile 0.4, browOuterUp 0.25, eyeWide 0.1 | yaw −6° toward content | 240 / 1600 / 400, standard | — |
| proud | smile 0.75, cheekSquint 0.5, eyeSquint 0.35, dimple 0.2 | chin up 6° | 160 / 1600 / 600, bounce | BODY_proud_chest_up |
| surprised (always positive) | eyeWide 0.5, brows up 0.5–0.55, jaw 0.25, funnel 0.15, **smile 0.3** | chin up 3° | 90 / 500 / 500, bounce | BODY_surprise_lean_back |

Forbidden emotions (rejected by `play()`): sad, guilty, lonely, jealous, sarcastic, scary, angry, disgusted, bored, romantic.

### 6.3 Event → expression + gesture + timing

**voice_bible events (22).** Each row gives emotion / gesture / gesture delay (ms) / whether a wink is allowed:

| Event | Emotion | Gesture | Delay | Wink |
|---|---|---|---|---|
| session_start | happy | wave | 0 | yes |
| mission_start | encouraging | signature_quirk | 200 | — |
| hint_offered | helpful | point_to_content | 150 | — |
| correct | happy | thumbs_up | 120 | yes |
| near_miss | encouraging | so_close | 120 | — |
| incorrect_soft | calm (×0.8) | slow_nod | 200 | **never** |
| retry_encourage | encouraging | open_palm_invite | 150 | — |
| step_done | happy (×0.8) | nod | 80 | yes |
| mission_done | proud | clap_small | 150 | yes |
| skill_mastered | proud | celebrate_signature | 150 | yes |
| level_up | proud | celebrate_signature | 150 | yes |
| project_saved | happy (×0.8) | thumbs_up | 120 | yes |
| submission_received | helpful | nod | 80 | — |
| sim_start | surprised (×0.6) | lean_in | 100 | — |
| sim_variable_changed | thinking (×0.7) | look_at_content | 0 | — |
| sim_debrief | helpful | explain_hands | 200 | — |
| situation_choice_made | calm (×0.8) | nod (never judges the choice) | 100 | — |
| break_reminder | calm (×0.8) | stretch_gentle | 300 | never |
| session_end | happy | wave | 0 | — |
| asked_are_you_real | neutral (×0.8) | open_palms + disclosure line, caption always on | 150 | never |
| voice_not_understood | calm (×0.8) | cup_ear (the character's problem, not the child's) | 100 | never |
| mic_permission_explained | helpful | point_to_content | 150 | — |

**feedback_states (9).** These keep the emotion already named in `feedback_states.json`:

| State | Emotion | Gesture | Notes |
|---|---|---|---|
| correct | happy | thumbs_up | motion celebrate_small, wink allowed |
| near_miss | encouraging | so_close | motion nudge |
| incorrect | calm | **none** | motion "none", so face only |
| hint_1 | thinking | chin_tap | — |
| hint_2 | thinking | point_to_content | — |
| hint_3 | helpful | explain_hands | — |
| hint_4 | helpful | explain_hands | — |
| stuck | calm | open_palm_invite | — |
| done | proud | clap_small | the avatar never animates toward "next mission" (no autostart) |

**Orchestrator states (§8.3, 18).** These are in `orchestrator_state_map`. Notable rules:
- **LISTENING:** mouth closed, gaze at camera 80%.
- **WAITING:** no gestures, at most one glance at the child per 20 s, never taps the screen.
- **WARNING:** calm_concern, no wink, smile ≤ 0.15.
- **CONFUSED** and **ERROR:** shown as the character's own confusion or mistake, never the child's fault.

**Timing rules:**
- The emotion starts 120 ms before the audio starts.
- At most 2 gestures per line, with at least 1500 ms between body gestures.
- The avatar returns to its base emotion (neutral, or calm in reflection contexts) 600 ms after a line ends.

### 6.4 Wink
- Face weights: eyeBlink on the wink side 1.0, cheekSquint 0.4, asymmetric smile. Timing: 90 ms close, 120 ms hold, 110 ms open.
- It fires only **after** a line ends, and only where `wink_allowed` is set.
- Probability by band: A 0.5, B 0.4, C 0.25, D 0.15, multiplied by the character's `reaction.wink.multiplier`. For example, Nova and Faris are rare winkers (0.4–0.5), while Codey, Rami and Byte wink most (1.0).
- Cooldown 3 minutes, at most 3 per session.
- Never during: disclosure, warnings, errors, break reminders, incorrect or stuck states, escalation, or speech.

The band D probability is low on purpose: with 13–15-year-olds, winking can read as flirtatious.

### 6.5 Per-character reaction personality
Each `characters/<id>.avatar.json → reaction` defines how that character winks, celebrates, thinks, encourages, stays calm, gets surprised and idles, using its locked signature quirk from `characters/<id>.json` (Azouz taps his map, Byte beeps twice, Nour breathes slowly with the child, and so on). The `SIG_<id>_quirk` and `SIG_<id>_celebrate` clips are the only per-character animation. Everything else is shared.

## 7. Idle life (`avatar_tokens.idle`)
- **Blink:** every 2.5–6 s. 60 ms close, 30 ms hold, 90 ms open. 12% chance of a double blink, 50% chance of a blink on an emotion change, ×0.8 rate while speaking. Blinks are kept in reduced motion, because a frozen face looks dead.
- **Breath:** a 4.2 s cycle with Spine2 pitch ±1.2° and shoulders ±4 mm. Reduced motion keeps 50% of the amplitude.
- **Gaze:**
  - Saccades every 0.8–2.2 s, 2–7° each.
  - Camera gaze 60% of the time by default, 30% in gentle mode, 80% while listening.
  - A continuous stare lasts at most 4 s, which matters for autistic children's comfort.
  - "Look at content" targets the activity panel side, resolved from the RTL/LTR layout.
- **Head drift:** 1–3° over 5–9 s. A weight shift every 6–12 s.
- **Idle quirk:** the signature quirk every 45–90 s, only in IDLE or WAITING.

## 8. Lip-sync pipeline

### 8.1 Factory (E34 voice factory, server, nightly; extends P-58/P-59)
1. Line text goes to the `Diacritizer` (deterministic, never the LLM), producing `tts_ar`, which goes to TTS (D14 winner). The output is an Opus clip plus `audio_sha256`.
2. **Word timing:** `VoiceClient.transcribe(audio, {language})` returns `words[{w, start, end}]`. Align them to the script words using normalized Levenshtein matching. If confidence is below 0.8 or words are missing, use the **Rhubarb `--recognizer phonetic`** cues instead (map Rhubarb A–H/X to visemes via `asset_pipeline.md` §6.3).
3. **Phonemes:**
   - **Arabic:** diacritized text → `avatar_tokens.arabic_g2p` table (one grapheme → one viseme). Harakat give the vowels. ج follows the line's dialect: Egyptian /g/ → `viseme_kk`, MSA /dʒ/ → `viseme_CH`. Egyptian /e:/ and /o:/ map to `viseme_E` and `viseme_O`. Shadda doubles the duration, ال assimilates before sun letters, and tanween adds `viseme_nn`.
   - **English:** CMUdict ARPAbet → `viseme_map[*].en`.
4. **Timing:** distribute each word's [start, end] across its phonemes by `duration_classes_relative`. Insert `viseme_sil` in gaps over 120 ms and quantize to 10 ms.
5. **QA gate (fails the line, which falls back to a regenerate):** coverage ≥ 0.85, max gap ≤ 250 ms, viseme onset within 80 ms of the RMS onset.
6. Write the sidecar `/assets/voice/<voice_line_id>.visemes.json` (type `VisemeTrack`) next to the clip. Both files are content-hashed.

### 8.2 Runtime (`Avatar3DRenderer.speak`)
- **Fallback order:** `baked_sidecar → headaudio_runtime → amplitude_jaw → word_boundary_estimate → none_captions_only`.
- **Scheduling:** frames are scheduled against `AudioContext.currentTime`. Each viseme has a 40 ms attack, 70 ms release, 30 ms lookahead (the mouth moves slightly before the sound) and a 50 ms minimum hold. Neighbouring visemes overlap by 0.35 (coarticulation), and the peak weight is at most 0.9.
- **Jaw:** `jawOpen` is added from `viseme_map[v].jaw`.
- **Loudness:** an RMS analyser (FFT 256) scales the weights into the 0.6–1.0 range, so quiet syllables move less.
- **Sidecar mismatch:** if the sidecar hash does not match the audio hash, the sidecar is ignored and the next source is used.
- **HeadAudio:** an AudioWorklet runs on the same `MediaElementSource`. It is used for English, or any clip without a sidecar. Arabic without a sidecar uses `amplitude_jaw` (4 RMS bands → sil / E / aa / O).
- **Browser `speechSynthesis` fallback** (voice bible runtime fallback): the audio is not accessible, so the renderer uses boundary events plus a text G2P estimate at the bound rate.
- **2D tiers:** the 15 visemes reduce to 7 mouth sprites (`viseme_map[v].mouth2d`), with at most 12 changes per second.
- **Reduced motion:** lip-sync stays on at 0.6 amplitude, because it supports speech perception and lip-reading for children who are hard of hearing.

## 9. Roles of the characters across the platform

**Placements:**
- `stage`: the one live 3D avatar, at least 220 CSS px tall.
- `corner`: a widget of 120 px or less (LOD2 on 3D tiers, otherwise sprite).
- `card`: a still2d portrait.
- `list`: a badge or still2d image.

| Screen | Who (orchestrator §8.4 / band matrix) | Placement | Behaviour |
|---|---|---|---|
| Onboarding / first run | Azouz | stage | Disclosure line on first meeting, wave, introduces the nickname option (bands C/D: optional) |
| Home | Azouz (A hero, B/C host, D cameo) | stage (A/B) / corner (C/D) | session_start/end, recommends 2–3 missions (never autostarts) |
| World map | Azouz + world host previews | stage + cards | Hovering or focusing a world shows that host's still card |
| Mission player | World host (Luma eng, Codey code, Nova ai, Adam ent, Faris ct/math, Rex math challenges, Zein life C/D) | corner by default; stage during intro/outro | voice_event_map + feedback_state_map; the avatar never covers the activity |
| Hint ladder | Host | corner | hint_1–4 rows |
| Repeated code bug (≥2) | Byte joins (B–D) | second appearance = sprite2d | "Let me help Codey" handoff |
| Claim check | Faris or Nova, one line | card + caption | No stage switch |
| Science simulations | Rami (B–D) | corner | sim_start / variable_changed / debrief |
| Story read-along | Tala (A–C) | stage | Lip-sync close-up, word highlight synced to `words[]` |
| English pronunciation | Luma | stage, LOD0 preferred | Slow, exaggerated visemes (Band A ×1.0). Mouth framing camera |
| Projects / portfolio | Atlas (C/D), Zara, Mira | corner | project_saved, submission_received |
| Reflection after a challenge | Nour | stage | calm, breathing quirk |
| Break reminder | Nour or current host | corner | break_reminder, stretch_gentle, never a guilt line |
| Companion studio (customization) | Selected character | stage | Live preview of every slot |
| Parent dashboard | All 15 | still2d cards | "Nickname (Original)", style setting, locks |
| Safety / escalation | Current host | still2d (no animation) | Original name only, escalation_line, calm_concern still |
| Offline / errors | Current host | still2d | ERROR state (own mistake), captions |

A character never appears in a band where `_band_matrix` says `none` (checked by the renderer via `bands_visible`).

## 10. Customization UX

**Slots (`avatar_tokens.customization.slots`):**

| Slot | Options |
|---|---|
| hair_style | 6 female / 6 male styles |
| hair_color | 6 natural colours |
| headwear | female only: none / hijab wrap / sport / shayla |
| headwear_color | 7 colours |
| outfit_set | 8–9 modest sets, including festive galabeya; lab coat and explorer vest are earned by evidence |
| outfit_palette | 5 options |
| accessory_face | glasses |
| accessory_head | headphones / cap / headband |
| accessory_ear | hearing aid (inclusion) |
| accessory_body | 4 options |
| background | 10 scenes, including a village field |
| nickname | see §11 |
| Byte only | shell_palette, screen_face_color |

**Locked, never offered:**
- skin tone (so the child cannot "lighten" a character, which guards against colourism)
- face and eye colour
- body and age
- signature item (always visible, always in its accent colour)
- signature outfit silhouette basis
- voice, personality and role

**Editor:**
- **Band A:** a 4-step icon + voice wizard (outfit → hair/headwear → head accessory → background), at most 6 big tiles per step.
- **Bands B–D:** a tabbed editor with live preview, per-slot "Back to default", an explicit Save and an Undo.

**Rules:**
- In 3D tiers a module downloads on selection. The editor shows the option's 2D thumbnail until it loads (≤ 300 ms shimmer).
- Earned options show a lock and the skill evidence that earns them, never a price.
- No timers, "limited" items, comparisons with other children, or purchase prompts.

**Constraints:**
- A hijab hides hair_style and hair_color (values kept), blocks the cap and headband, and covers the hearing aid.
- Parent locks make a slot read-only, with the text "ولي الأمر ثبّت الاختيار ده".
- Unknown saved option ids fall back to the default silently.

**Storage:**
- **Server:** table `companion_customization(learner_id, companion_id, state_json, nickname, nickname_status, updated_at)`, deleted with the learner.
- **Client:** a localStorage mirror for the first paint. On conflict the server wins.
- **Routes:** in `avatar_tokens.customization.state_storage` and typed in `avatar.d.ts`.

## 11. Nickname rules (`avatar_tokens.nickname`)

**Modes:**
- **Bands A–B:** closed suggestions only (6 per character in `nickname_suggestions`).
- **Bands C–D:** suggestions or free text, which a parent can disable.

**Free-text checks (deterministic code, no LLM; the client pre-checks, the server decides):**
1. 2–12 graphemes, at most 2 words, Arabic or Latin letters only. No digits (this blocks phone numbers), no symbols, emoji, URLs or @.
2. Normalize: NFKC, strip tashkeel and tatweel, unify alef/ta-marbuta/ya forms, lower-case, collapse repeated letters.
3. Block:
   - profanity (copy_lexicon banned lists + `nickname_blocklist.json`, including ar-EG and Arabizi)
   - other characters' names (no impersonation between companions)
   - kinship and romance terms (ماما، بابا، حبيبي، mom, babe…), which prevents parasocial or romantic framing
   - authority and impersonation terms (مدرس، دكتور، admin, USAM, support…)
   - public figures and sacred names (`public_figures_blocklist.json`)
   - **PII**: the learner's own and parents' names and any profile field
4. Limits: 5 attempts per 10 minutes, 3 accepted changes per 7 days per companion.
5. On rejection: friendly copy plus suggestions. The rejected text is never echoed back, and no profanity detail is given.

**Display:**
- **Child UI:** the nickname, with the original name in small text under it on the companion card. Captions use the nickname only as the **speaker label**.
- **Parent view:** always `Nickname (Original)`, with history and a reset button.
- **Always the original name:** disclosure, "are you real", safety and escalation, reports and emails, admin, legal pages, and handoff lines.
- **Voice never says the nickname.** Clips are pre-rendered, and lines keep the original name. The character never claims a new identity. It may react once with an approved line ("اسم حلو! هفضل عزوز اللي بيساعدك"), written in P-46 per character.
- The nickname is never sent to the model gateway and never shown to other children.

## 12. Accessibility
- **Motion modes:**
  - `full`
  - `gentle`, automatic with `prefers-reduced-motion`: no body clips or celebrations (celebrations become a static badge, per `design_tokens.motion.reduced_motion`), only small nods, breath and lip-sync at reduced amplitude, blinks kept
  - `still`: the still2d tier
- **Setting:** "Companion style / شكل الرفيق" offers Auto / 3D / 2D / Still for the child, and the parent's value overrides it.
- **Captions:** every line has one. The avatar canvas is `aria-hidden`, and a sibling visually-hidden label reads "<name>، شخصية كمبيوتر". Expressions are not announced. Captions use `aria-live=polite`.
- **Replay:** tapping the avatar or the Replay button (keyboard-focusable, touch target per band) replays the last line.
- **Photosensitivity:** no flashes over 3 per second. Byte's antenna pulses at 1 Hz or less.
- **Eye contact:** stares are limited (§7), and gentle mode halves camera gaze.
- **Contrast:** backgrounds are desaturated by 15% so the avatar reads first. UI contrast stays at WCAG 2.2 AA per design_tokens.

## 13. Performance budgets (`avatar_tokens.lod`, `tiers`)

**Reference low-end device:** a 3–4 GB Android phone with a Mali-G52 or Adreno 610 class GPU, Chrome, 3G/4G.

| | LOD0 (3d_high stage) | LOD1 (3d_low; small stage) | LOD2 (corner ≤ 120 px) |
|---|---|---|---|
| Triangles (total) | ≤ 20,000 | ≤ 9,000 | ≤ 3,500 |
| Head group / hair / body / accessories | 7k / 5k / 7k / 1k | 3.5k / 2k / 3k / 0.5k | 1.5k / 0.8k / 1k / 0.2k |
| Morph vertices / targets | ≤ 6,500 / 67 (with normals) | ≤ 3,500 / 67 (no morph normals) | ≤ 1,500 / 20 |
| Max texture | 1024² KTX2 | 512² | 256² |
| Draw calls, assembled avatar (base materials) | ≤ 9 (2) | ≤ 9 (2) | ≤ 4 (2) |
| Base GLB (default hair + outfit) | ≤ 2.5 MB | ≤ 1.2 MB | ≤ 0.5 MB |
| FPS cap / pixel ratio | 60 / 1.5 | 30 / 1.0 | as tier |
| GPU per frame | ≤ 6 ms | ≤ 4 ms | — |

**Modules and animation sizes:**
- Hair: ≤ 300/150/60 KB per LOD. Outfit: ≤ 350/160/60 KB. Accessory: ≤ 80/40/15 KB.
- `anim_core.glb`: ≤ 600 KB. `anim_sig_<id>.glb`: ≤ 120 KB. Clips never animate morphs.

**First-load budgets:**
- 3d_low default character, including decoders and anim_core: ≤ 2.2 MB.
- 3d_high: ≤ 4 MB.
- sprite2d default set: ≤ 350 KB.
- Data saver: **0 bytes of 3D**.

**Rendering limits:**
- **Memory:** ≤ 60 MB per live avatar.
- **Scene:** one blob-shadow quad, one hemisphere light plus one directional light, no shadow maps, no post-processing.

**Loading, caching and pausing:**
- **First paint:** the 2D sprite always paints first. 3D streams in after the first interaction when the tier allows, then crossfades in (≤ 300 ms).
- **Caching:** files are content-hashed and immutable. They are cached in Cache Storage by the service worker and served from S3 + CloudFront with Brotli (meshopt-compressed GLBs compress further with Brotli).
- **Pausing:** the render loop pauses when the tab is hidden, the avatar is off-screen, or a modal covers it.

## 14. Fallback chain
`3d_high → 3d_low → rive2d (only if a .riv exists) → sprite2d → still2d → badge` (emoji + colour from `data.js`).

**Detection:** the first matching rule in `avatar_tokens.capability_detection.rules` wins, and the result is cached for 7 days. The rules check, in order:
1. settings
2. saveData
3. 2G
4. missing WebGL2
5. deviceMemory ≤ 2
6. GPU blocklist
7. 3G without cached assets
8. deviceMemory ≤ 4 or cores ≤ 4 → 3d_low
9. otherwise → 3d_high

**Runtime watchdog:** after 1.5 s of warm-up, if the median frame time over 3 s is above 22 ms (high) or 40 ms (low), the avatar drops one tier. It never upgrades within a session.

**Other downgrades:**
- WebGL context lost → sprite2d for the rest of the session.
- Any asset load error → next tier, plus telemetry.
- Battery under 15% and not charging → at most sprite2d (optional).

**Sprite2d tier:** a 2D canvas compositor using layers rendered from the 3D masters (`asset_pipeline.md` §8). It covers the body in the outfit, the head in 9 emotions, 7 mouths, blink and wink, and tinted hair or headwear and accessories. Because it is rendered from the same models, the 2D look matches the 3D look and reflects the child's customization.

## 15. Safety
- **Disclosure:** on first meeting, on asked_are_you_real, and as the "شخصية كمبيوتر" tag on every companion card. Characters never claim age, family, feelings or being human (locked character rule). The look is consistent with that: obviously stylized.
- **Likeness:** no real child's likeness, no photos, no scans, no photo-to-avatar, no camera. Artists sign an original-work statement.
- **Modesty and culture:** modest outfits only, an optional hijab (with parent lock), no romance, ageing or body options, no symbols or brands (P03, P04, P20).
- **Expression safety:** caps make sad, angry, disgusted or scary faces impossible. Surprise is always paired with a smile.
- **No manipulation:**
  - The avatar never "begs" the child to stay.
  - No sad goodbye (voice_bible forbidden lines).
  - No idle-nagging in WAITING.
  - No unlocks from purchases or randomness.
  - Celebrations name the evidence.
- **Nickname moderation:** §11.
- **Escalation screens:** still image, original name, calm_concern. No playful motion.
- **Privacy:** customization and nickname are educational-profile data, deleted with the account, and never sent to models.

## 16. Implementation order for Kiro (each step has acceptance tests)
1. **Data sync:** add `09_DATA/avatars/` to `14_CONTRACTS/sync_manifest.json` (→ `shared/data/avatars/`) and `14_CONTRACTS/avatar.d.ts`. Acceptance: kiro_checker hash match.
2. **Checker:** `scripts/check-avatar-assets.mjs` implementing AV01–AV20 from `avatar_tokens.validation`, using `@gltf-transform/core` to read files. Acceptance: it passes on a placeholder CC0 MPFB test GLB and fails on deliberately broken fixtures (missing morph, too many tris, PNG texture).
3. **Capabilities:** `detectCapabilities()`, with table tests per rule.
4. **BadgeAvatarRenderer and StillAvatarRenderer** (the badge already exists in P-16). Acceptance: every screen in §9 renders a companion with zero 3D bytes.
5. **SpriteAvatarRenderer:** the compositor plus 2D lip-sync. Acceptance: the mouth follows a sidecar within 1 frame at 24 fps.
6. **Avatar3DRenderer:** load / play / react / speak / setCustomization / setNickname / dispose, layer blending, caps, idle, wink rules, LOD switching, watchdog, single-live-3D rule. Acceptance:
   - unit tests of the blend formula (caps always hold)
   - Playwright with SwiftShader smoke over every emotion and viseme (AV20)
   - a memory test: `dispose()` returns `renderer.info.memory` to its baseline
7. **Factory:** the viseme baker inside the E34 voice job (G2P tables, alignment, QA gate, sidecar). Acceptance: 20 golden Arabic lines (A/B Egyptian, C/D MSA) with hand-checked tracks within ±40 ms.
8. **Customization:** API, catalogue, editor (Band A wizard, B–D tabs), evidence unlocks. Acceptance: unknown ids rejected, parent locks enforced, the hijab constraint holds.
9. **Nickname:** `NicknameValidator` plus routes plus parent view. Acceptance: tables of allowed and blocked inputs, including Arabizi, tashkeel, tatweel and a PII match, and `displayName()` context tests.
10. **Accessibility pass:** reduced motion, captions, Replay, aria. Acceptance: axe clean, and the gentle mode snapshot contains no body clips.

## 17. Open decisions for the owner
1. **Age impression vs voice.** Peers (Codey, Rami) look 12–13 and guides/mentors look 14–18, but all human voices are `*-adult-warm`. Options: (a) keep the adult voices with older-teen looks, (b) re-cast the peers with a younger timbre or `pitch_shift_semitones` in voice_bible (locked file, so the owner must approve).
2. **Byte as a robot.** The plan keeps Byte a robot, to match its `synthetic-friendly` voice and "beeps twice" quirk. Confirm, or ask for a human Byte.
3. **Hijab defaults.** Tala and Nour wear one by default and the others don't. The child can change it, and the parent can lock it. Confirm the defaults, and whether children may remove the default hijab.
4. **Free-text nicknames for bands C–D**, or suggestions only for everyone.
5. **Art budget.** 15 base characters × 3 LODs + about 40 modules + sprite renders. Use one 3D artist under contract with an original-work licence, or pilot 2 characters first (Azouz, Luma) and gate the other 13 on pilot results.
6. **Rive tier.** Fund hand-made `.riv` puppets, or rely on the sprite compositor only (recommended).
7. **Wheelchair or mobility inclusion** for one companion. This is a cast-level decision, so it was not added as a slot.
8. Record this as an amendment to blueprint §8.3 / P-16 in `10_GUARDRAILS/decisions_needed.md`.

## 18. Sources (checked 2026-12-09)
- TalkingHead (MIT; Mixamo rig + ARKit 52 + Oculus 15; three r186 import map): https://github.com/met4citizen/TalkingHead
- HeadAudio (MIT; Oculus visemes from audio; English model): https://github.com/met4citizen/HeadAudio
- MPFB2 (GPLv3 code, CC0 assets; visemes02 + faceunits01): https://github.com/makehumancommunity/mpfb2 · https://static.makehumancommunity.org/about/license.html · https://static.makehumancommunity.org/mpfb/releases/release_2015.html
- Blender licence and output ownership: https://www.blender.org/support/faq/
- Ready Player Me shutdown: https://techcrunch.com/2025/12/19/netflix-acquires-gaming-avatar-maker-ready-player-me/ · https://learn.framevr.io/blog/rpm-closure
- Avaturn pricing: https://costbench.com/software/ai-3d-generation/avaturn/
- Mixamo terms discussion: https://community.adobe.com/t5/mixamo-discussions/mixamo-faq-licensing-royalties-ownership-eula-and-tos/td-p/13234775
- Quaternius UAL / UAL2 (CC0): https://quaternius.com/packs/universalanimationlibrary.html · https://quaternius.com/packs/universalanimationlibrary2.html
- R3F v9 needs React 19: https://r3f.docs.pmnd.rs/tutorials/v9-migration-guide
- three-vrm (MIT) / VRM licence: https://github.com/pixiv/three-vrm/ · https://vrm.dev/en/licenses/1.0
- Rive runtimes (MIT): https://rive.app/docs/runtimes
- dotLottie web (MIT): https://github.com/LottieFiles/dotlottie-web
- Rhubarb Lip Sync: https://github.com/DanielSWolf/rhubarb-lip-sync
- wawa-lipsync: https://github.com/wass08/wawa-lipsync
- glTF Transform (MIT): https://www.npmjs.com/package/@gltf-transform/cli · meshoptimizer/gltfpack (MIT): https://github.com/zeux/meshoptimizer
- Research avatar generators (not adopted): https://arxiv.org/abs/2505.10072 · https://arxiv.org/html/2503.11978v1
