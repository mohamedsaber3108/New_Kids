# Avatar asset pipeline (avatar@1.0, 2026-12-09)

> From Blender/MPFB2 to a validated, compressed GLB the app can load. All numbers come from `avatar_tokens.json` (`rig`, `blendshapes`, `lod`, `validation`). This file explains how to meet them. The checker (`scripts/check-avatar-assets.mjs`) enforces them. **An asset that fails a critical check is never deployed.**

## 1. Tools (pin exact versions in `art/avatars/TOOLS.lock.json` at project start)

| Tool | Version rule | Licence | Purpose |
|---|---|---|---|
| Blender | 4.5 LTS (or the 5.x the MPFB release notes support) | GPL (output is yours) | Model, sculpt, rig, shape keys, export, sprite renders |
| MPFB2 | ≥ 2.0.16 from extensions.blender.org | GPLv3 code, CC0 core assets | Base mesh, skeleton, `faceunits01` (ARKit) and `visemes02` (Meta 15) shape-key packs |
| Quaternius UAL 1 + 2 | latest | CC0 | Base idle, gesture and locomotion clips (retargeted) |
| Node | ≥ 24 (app engine) | — | Runs the CLI tools and the checker |
| @gltf-transform/cli + core + extensions | 4.x | MIT | Optimize, resample, prune, KTX2, meshopt, inspect |
| meshoptimizer (gltfpack and the JS decoder) | latest | MIT | `EXT_meshopt_compression` |
| KTX-Software `toktx` | 4.x | Apache-2.0 | Basis Universal ETC1S/UASTC (called by gltf-transform) |
| Rhubarb Lip Sync | 1.13+ | MIT | Factory fallback aligner (`--recognizer phonetic`) |
| Krita (optional) | any | GPL (output is yours) | Texture painting |

**Never used:** Mixamo files, Ready Player Me, Avaturn, photo scans, AI-generated meshes or textures, and user-contributed MakeHuman packs (they may be CC-BY or non-commercial).

## 2. Folder layout

```
art/avatars/                         (source repo, Git LFS; not shipped)
  TOOLS.lock.json
  _shared/  base_rig.blend  anim_core.blend  sprite_rig.blend  palettes.json(copy of tokens)
  <id>/     <id>.blend  textures/src/*.png  refs/brief.md (copy of art_direction_prompt)  LICENSE_STATEMENT.txt
  modules/  hair/*.blend  headwear/*.blend  outfit/*.blend  acc/*.blend  signature/*.blend  bg/*.kra
  build/    (intermediate glb, ignored by git)
public/assets/avatars/               (built, content-hashed, deployed to S3 + CloudFront)
  <id>/av_<id>.lod0.<hash>.glb  av_<id>.lod1.<hash>.glb  av_<id>.lod2.<hash>.glb
  modules/hair/hair_<style>.lod1.<hash>.glb ...
  anim/anim_core.<hash>.glb  anim/anim_sig_<id>.<hash>.glb
  sprites/<id>/sp_<id>_<layer>.<hash>.webp
  bg/bg_<name>.<hash>.webp
  manifest.json                      (logical name -> hashed URL, bytes, sha256; read by the renderer)
  LICENSES.json                      (every file: source, licence, author, url, original_work_statement)
public/assets/voice/<voice_line_id>.<hash>.opus + <voice_line_id>.visemes.json
```

## 3. Base character (per `characters/<id>.avatar.json`)

1. **New MPFB human.** Use `look.body.presentation`, plus the age macro set so the height falls in `rig.height_m[look.age_band]` and the head ratio matches `look.body.head_to_height_ratio`. Byte starts from a primitive blockout instead (§3.8).
2. **Stylize.** Sculpt the face and body to the brief: eyes ×1.15–1.3, softened features, the `look.face` description, and the silhouette key.
   - **Keep the MPFB edge loops** around the eyes and mouth (they make the shape keys transfer cleanly).
   - Do not add or remove vertices in the face after step 5.
   - Compare the silhouette against the other 14 characters (side by side at 64 px tall). Each must be identifiable from its silhouette alone.
3. **Skeleton.** Add the MPFB game-engine skeleton, or build one, then make the bone names exactly `rig.required_bones`, with no `mixamorig:` prefix. Root object `Armature`. A-pose rest, feet at z = 0 in Blender (y = 0 after export), facing −Y in Blender (+Z after glTF export).
   - Add `SignatureProp` (parent RightHand, or as `look.signature_item.attach_bone` says), plus `HeadAccessory` and `BackAccessory`.
   - At most 4 weights per vertex. Normalize all weights.
4. **Merge the face group into `AV_Head`:** head skin, eyes, teeth, tongue, brows, lashes. Eye geometry is weighted 100% to LeftEye/RightEye. **One material, `MAT_Head`,** with a 1024 atlas at LOD0. Recommended UV layout: skin 70%, eyes 10%, mouth interior 8%, brows and lashes 12%.
5. **`AV_Body`:** neck and hands only, plus feet if an outfit ever shows them (none do today). Material `MAT_Skin`.
6. **Face shape keys** (see §5).
7. **Topology targets (LOD0):** AV_Head ≤ 7,000 tris and ≤ 6,500 vertices. AV_Body ≤ 1,200 tris. The rest of the budget goes to the modules.
8. **Byte:**
   - Capsule body, visor, antenna, 3-finger mitten hands, on the same skeleton (unused finger bones still exist, weighted 0).
   - `AV_Head` = the shell head plus a flat screen mesh inside the visor. Eyes and mouth are geometry on the screen, moved by the same 67 shape keys. For example, `viseme_aa` opens the screen mouth shape and `eyeBlinkLeft` collapses the left screen eye. `MAT_Screen` is emissive and tinted by `screen_face_color`.
   - `MAT_Shell` replaces `MAT_Skin`.

## 4. Materials and textures
- Metallic-roughness PBR. Metallic = 0 on skin, cloth and hair.
- **Texture sizes:**
  - LOD0: 1024 (AV_Head atlas), 1024 body/outfit atlas per module or smaller, 512 hair
  - LOD1: everything ÷2
  - LOD2: 256
  - Power of two only.
- **Skin:** a neutral-value painted albedo (mid grey-beige, no baked skin tone). The skin region is marked in `MAT_Head`'s mask texture channel R. The runtime multiplies it by `skin_tones[look.skin_tone_id]`. Cheeks, lips and ears keep relative warmth in the albedo (a painted subsurface tint). **No pores, no photo textures.**
- **Tintable modules (hair, headwear, outfit):** a grayscale albedo plus a mask texture (R = primary, G = secondary, B = accent). The runtime shader chunk is `albedo = gray * mix(1, tint_primary, R) * mix(1, tint_secondary, G) * mix(1, tint_accent, B)`.
- **Normal maps:** only on AV_Head (LOD0 only) and outfit folds (LOD0 only). LOD1 and LOD2 have none.
- **Eyes:** a painted iris with a highlight baked into the albedo, roughness 0.15 on the cornea region. No refraction.

## 5. Face shape keys (67 on LOD0/LOD1)
1. In MPFB's face panel, load **faceunits01** (ARKit face units) and **visemes02** (Meta 15 visemes) onto the base **before** stylizing, or reload and transfer them after sculpting with Surface Deform. Then rename every key to exactly the names in `avatar_tokens.blendshapes.required_lod0_lod1` (ARKit 52 first, then Oculus 15, in token order). The MPFB pack has 54 face units: delete the extras that are not in the ARKit 52 list.
2. Re-sculpt each key on the stylized face. Shape-key art rules:
   - **eyeBlinkLeft/Right:** the lid fully closes with no gap at 1.0. The lower lid rises 10%.
   - **mouthSmileLeft/Right:** cheek volume rises. At 0.75 with cheekSquint 0.5 (the proud preset) the eyes still read as open.
   - **mouthFrownLeft/Right, browDownLeft/Right:** sculpt them correctly even though runtime caps them at 0.15/0.25. They are needed for subtle asymmetry.
   - **noseSneerLeft/Right:** sculpt them (required name), but **runtime caps them at 0**.
   - **jawOpen:** a natural rotation around the jaw hinge. Teeth and tongue follow (they are in the same mesh). At 1.0 the mouth is open about 18 mm at character scale, with no tongue clipping.
   - **The 15 visemes:** each reads clearly front-on at 120 px.

     | Viseme | Shape |
     |---|---|
     | `viseme_PP` | lips sealed |
     | `viseme_FF` | lower lip under the upper teeth |
     | `viseme_TH` | tongue tip visible between the teeth |
     | `viseme_DD` | small open, tongue at the ridge |
     | `viseme_kk` | slightly open, tongue back |
     | `viseme_CH` | lips forward and squared |
     | `viseme_SS` | teeth close, lips spread |
     | `viseme_nn` | slightly open, tongue up |
     | `viseme_RR` | slight round |
     | `viseme_aa` | wide open |
     | `viseme_E` | mid open, spread |
     | `viseme_I` | small open, spread |
     | `viseme_O` | round |
     | `viseme_U` | small round, pushed forward |
     | `viseme_sil` | relaxed closed (identical to rest is allowed) |

   - **Symmetry:** Left/Right keys are mirrored (Blender "Mirror Shape Key" with topology mirror). Left = the character's left.
3. **Combination check (manual, recorded in `refs/qa.md`):** apply every emotion preset from `avatar_tokens.emotions.presets` at intensity 1.0 with caps, plus `viseme_aa` 0.9 and `viseme_PP` 0.9. Screenshot each. There must be no intersections or broken lips.
4. **LOD2:** keep only `blendshapes.required_lod2` (delete the others with the "Shape Keys: keep listed" helper of the build script, §7).

## 6. Animation
### 6.1 Clips
- **`anim_core.blend`** (shared, all humans; Byte uses the same clips, with the robot fitted to the skeleton):
  - Idle: `IDLE_breathe_stand`, `IDLE_weight_shift`, `IDLE_look_around`
  - Body overlays: `BODY_happy_bounce_small`, `BODY_lean_in_small`, `BODY_think_weight_shift`, `BODY_proud_chest_up`, `BODY_surprise_lean_back`
  - Gestures: every `gestures[].clip` that starts with `G_`
- **`anim_sig_<id>`:** `SIG_<id>_quirk`, `SIG_<id>_celebrate` (from `reaction.signature_quirk.style` and `reaction.celebrate.style`).

### 6.2 Authoring rules
- Start from Quaternius UAL 1/2 (CC0) clips retargeted to `rig.required_bones`, then hand-polish for the character. Overlays (BODY_*, G_*) are authored as **additive deltas** from `IDLE_breathe_stand` frame 0.
- 30 fps. Gestures start and end within 3° of rest, so they blend in and out cleanly. Only Hips has translation tracks.
- **Clips never animate shape keys.** The face is driven at runtime, and the checker (AV13) rejects weight channels.
- Gestures are authored so that `point_to_content` points to the character's left. The runtime mirrors the clip when the content is on the other side.
- Props (signature items) animate only through the `SignatureProp` bone. No prop mesh animation. Exceptions are Nour's seedling (leaf_1..3 visibility via mesh variants) and Byte's antenna light (emissive pulse at 1 Hz or less, done in code).

### 6.3 Rhubarb cue → viseme (factory fallback aligner)

| Rhubarb | A | B | C | D | E | F | G | H | X |
|---|---|---|---|---|---|---|---|---|---|
| viseme | viseme_PP | viseme_kk | viseme_E | viseme_aa | viseme_O | viseme_U | viseme_FF | viseme_nn | viseme_sil |

## 7. Export and build (scripted: `art/avatars/build.mjs`, run by CI on art changes)

1. **Blender export** (headless: `blender -b <file> --python art/avatars/export_glb.py -- --lod lod0|lod1|lod2`):
   - glTF Binary. +Y Up. Apply modifiers (except Armature).
   - Shape keys ON, shape-key normals ON for LOD0 only, tangents OFF.
   - Skinning ON. `Include → Selected` collections per file:
     - the base file holds AV_Head + AV_Body + Armature
     - each module file holds its one mesh + Armature (the armature is stripped at load, and bones are matched by name)
   - Animation OFF for character and module files, ON for anim files (no meshes).
   - Write `mesh.extras.targetNames` (the Blender exporter does this by default).
   - **LOD generation:**
     - LOD1 and LOD2 come from the LOD0 .blend using a Decimate (collapse) modifier on non-face regions, with weights protected.
     - For AV_Head, LOD1 is a **hand-made retopo** that carries the shape keys transferred via Surface Deform. Automatic decimation breaks the shape keys.
     - LOD2 head is a hand-made retopo with the 20 keys only.
2. **Optimize with glTF Transform.** One command chain per file:
   ```
   gltf-transform dedup in.glb t1.glb
   gltf-transform prune t1.glb t2.glb --keep-attributes false
   gltf-transform weld t2.glb t3.glb
   gltf-transform resample t3.glb t4.glb            # anim files only (others: copy t3 -> t4)
   gltf-transform resize t4.glb t5.glb --width <lod.max_texture_px> --height <lod.max_texture_px>
   gltf-transform etc1s t5.glb t6.glb --slots "{baseColorTexture,occlusionTexture,metallicRoughnessTexture,emissiveTexture}" --quality 128
   gltf-transform uastc t6.glb t7.glb --slots "normalTexture" --level 2 --zstd 18
   gltf-transform quantize t7.glb t8.glb
   gltf-transform meshopt t8.glb out.glb --level high
   ```
   - Keep `weld`/`dedup` from reordering morph targets (glTF Transform preserves `targetNames`). The checker verifies this (AV05).
   - Use `gltf-transform inspect out.glb` for the build log (vertex, tri and texture counts).
3. **Hash and publish.** Name each file `<name>.<sha256_first10>.glb`, update `manifest.json` and `LICENSES.json`, then upload to S3 with `Cache-Control: public, max-age=31536000, immutable` and `Content-Encoding: br` (pre-compressed with Brotli q11).
4. **Run the checker** (§9). CI fails on any critical failure.

## 8. 2D sprite layers (`sp_*`, for the sprite2d and still2d tiers)
- **Render rig** (`_shared/sprite_rig.blend`):
  - camera: orthographic 3/4 front bust (waist-up), fixed per age band
  - lighting: same hemisphere + directional setup as the runtime
  - output: Eevee, 1024×1280, downscaled to 512×640, WebP quality 80 with alpha
- **Per character layers** (back to front):

  | Layer | Contents |
  |---|---|
  | `sp_<id>_hair_back_<style>` | grayscale, tinted at runtime |
  | `sp_<id>_body_<outfit>` | grayscale + mask PNG→WebP pair: `_g` and `_m` |
  | `sp_<id>_signature` | signature item |
  | `sp_<id>_head_<emotion>` (×9) | eyes open, mouth region neutral-closed |
  | `sp_<id>_mouth_<M_*>` (×7) | 256×160, positioned by `sprite_anchor.json` |
  | `sp_<id>_eyes_closed`, `sp_<id>_wink_<side>` | blink and wink |
  | `sp_<id>_hair_front_<style>` or `sp_<id>_headwear_<style>` | grayscale, tinted at runtime |
  | `sp_<id>_acc_<id>` | accessories |

- **Shared:** `sp_shared_bg_*`. Backgrounds are `bg_*.webp` at 1024² and ≤ 120 KB.
- **Anchors:** `sprites/<id>/sprite_anchor.json` gives x/y of the mouth, eyes and wink layers per emotion head (the build script writes it from Blender empties).
- **Sizes:** each layer ≤ 60 KB. The default set per character is ≤ 350 KB (AV17). Other options load lazily.
- **Compositing:** the runtime draws the layers in the order above on one 2D canvas and tints with `globalCompositeOperation='multiply'` on an offscreen layer, using the mask channels. At most 24 fps.

## 9. Machine-checkable validation checklist
`scripts/check-avatar-assets.mjs <root>`:
- It reads `09_DATA/avatars/avatar_tokens.json` (`validation`, `rig`, `blendshapes`, `lod`) and every `characters/*.avatar.json`.
- It writes `build/avatar_check.json` (an `AvatarAssetCheckResult[]`).
- It exits with code 1 if any critical check fails.
- File roles are inferred from names (`validation.file_naming`).

| ID | Critical | Check (exact rule) | How to measure (glTF Transform API) |
|---|---|---|---|
| AV01 | yes | Parses; `asset.version == "2.0"` | `NodeIO.read()` with `ALL_EXTENSIONS` + meshopt decoder registered |
| AV02 | yes | `extensionsUsed ⊆ {KHR_mesh_quantization, EXT_meshopt_compression, KHR_texture_basisu, KHR_materials_emissive_strength, KHR_texture_transform}`; Draco forbidden | `document.getRoot().listExtensionsUsed()` |
| AV03 | yes | Node `Armature`; all 55 `rig.required_bones` names exact; no `mixamorig` prefix; joints ≤ 67 | `root.listSkins()[0].listJoints().map(n=>n.getName())` |
| AV04 | yes | ≤ 4 influences; weight sum 1 ± 0.01 per vertex | read `JOINTS_0/WEIGHTS_0`; fail if `JOINTS_1` exists |
| AV05 | yes | AV_Head `extras.targetNames` equals `blendshapes.required_<lod>` exactly (order and case) | `mesh.getExtras().targetNames` |
| AV06 | yes | No morph targets outside AV_Head; base = {AV_Head, AV_Body}; module = exactly one mesh named per slot (`AV_Hair`, `AV_Headwear`, `AV_Outfit`, `AV_Acc_*`, `AV_Signature`) | `prim.listTargets().length` |
| AV07 | yes | Tris of the assembled default avatar ≤ `lod.<L>.max_tris`; per-part limits by mesh group | indices count / 3 per primitive (mode 4 only; other modes fail) |
| AV08 | yes | AV_Head vertex count ≤ `max_morph_vertices` | `POSITION.getCount()` |
| AV09 | yes | Every image `mimeType == image/ktx2`; power-of-two; ≤ `max_texture_px`; normal maps UASTC, others ETC1S | KTX2 header: `supercompressionScheme` 1 = BasisLZ (ETC1S); UASTC = DFD color model 166 |
| AV10 | yes | Bytes ≤ `max_glb_bytes_base` / `module_budgets` / `animation_packs` | `fs.stat` |
| AV11 | yes | Base materials ≤ `max_base_materials`; module = 1 material; names per `rig.materials.naming`; assembled draw calls ≤ `max_draw_calls_assembled` | `listMaterials()`, primitive count |
| AV12 | yes | Bounding-box height within `rig.height_m[age_band]`; min y = 0 ± 0.01; faces +Z (nose vertex z > head-center z) | `getBounds(scene)` |
| AV13 | yes | Anim files: 0 meshes; clip names `^(IDLE\|BODY\|G\|SIG_[a-z]+)_[a-z_]+$`; all `gestures[].clip` present (SIG per character); no `weights` channels | `listAnimations()`, `channel.getTargetPath()` |
| AV14 | yes | File names match `validation.file_naming` | regex |
| AV15 | yes | For every emotion preset: weights after `blend_caps` ≤ cap; `noseSneer*` cap = 0 | pure JSON check |
| AV16 | warn / crit | Morph deltas non-empty (critical for eyeBlinkL/R, jawOpen, mouthSmileL/R, viseme_aa, viseme_PP, viseme_O) | max abs of target POSITION > 1e-5 m |
| AV17 | yes | Sprite layers: WebP + alpha; 512×640 (body/head), 256×160 (mouth); ≤ 60 KB each; default set ≤ 350 KB | WebP RIFF VP8X header |
| AV18 | yes | `characters/*.avatar.json` validate against the JSON schema generated from `AvatarSpec`; default options exist in the slot catalogue and in `customizable_slots`; `bands_visible` matches `_band_matrix` | ajv |
| AV19 | yes | Every deployed file has a `LICENSES.json` entry with a licence in {CC0-1.0, own-work, CC-BY-4.0 with attribution text} and, for characters, `original_work_statement: true` | JSON |
| AV20 | warn | Headless smoke: load each LOD in three.js (Playwright + SwiftShader), play every emotion and viseme 1 frame, no console errors, `renderer.info.render.calls` ≤ budget | Playwright |

**Fixtures for checker self-tests** (`tests/fixtures/avatars/`):
- `ok_min.glb` (CC0 MPFB export)
- `bad_missing_viseme.glb`
- `bad_mixamorig_prefix.glb`
- `bad_png_texture.glb`
- `bad_too_many_tris.glb`
- `bad_morph_on_body.glb`
- `bad_weights_channel_anim.glb`

Each `bad_*` must fail exactly its intended check.

## 10. Art acceptance (human, per character, before the checker)
1. The silhouette test passes (§3.2).
2. A side-by-side sheet against all 14 others: no two characters share hair and outfit colour at default.
3. The emotion sheet (9 presets × 2 bands, A and D) plus the viseme sheet (15) are rendered and reviewed under the production light rig in three.js, not just in Blender.
4. Realism ceiling review (`avatar_design_system.md` §3) passes: no pores, no photo textures, proportions in range, age impression 12–18 (Byte: robot).
5. Modesty and culture review passes (P03, P04, P20). No resemblance to a real person or an existing franchise character (reverse image search on the hero render).
6. `LICENSE_STATEMENT.txt` is signed by the artist: original work, no real-person likeness, all rights assigned to USAM, tools listed.
