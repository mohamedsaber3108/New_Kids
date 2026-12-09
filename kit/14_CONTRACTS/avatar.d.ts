/**
 * USAM Kids — living companion avatars (avatar@1.0, 2026-12-09). TYPE SIGNATURES ONLY, no implementation.
 * Data: 09_DATA/avatars/avatar_tokens.json, 09_DATA/avatars/characters/<id>.avatar.json.
 * Design: 09_DATA/avatars/avatar_design_system.md. Assets: 09_DATA/avatars/asset_pipeline.md.
 * Same rules as contracts.d.ts: the app implements these names in JS + JSDoc; changing a signature = "Decisions needed" item.
 */
import type { Band, Bi, Result } from './contracts';

// ───────────────────────── ids ─────────────────────────
export type CompanionId =
  | 'azouz' | 'luma' | 'codey' | 'nova' | 'mira' | 'adam' | 'zein' | 'rami'
  | 'faris' | 'tala' | 'byte' | 'nour' | 'rex' | 'zara' | 'atlas';

/** avatar_tokens.emotions.ids — union of characters/*.emotions and voice_bible.rules.emotions. Anything else is rejected. */
export type EmotionId =
  | 'neutral' | 'happy' | 'encouraging' | 'thinking' | 'calm' | 'calm_concern' | 'helpful' | 'proud' | 'surprised';

export type GestureId =
  | 'wave' | 'nod' | 'nod_big' | 'head_tilt' | 'thumbs_up' | 'clap_small' | 'point_to_content' | 'chin_tap'
  | 'explain_hands' | 'open_palms' | 'so_close' | 'lean_in' | 'cup_ear' | 'stretch_gentle' | 'shrug_small'
  | 'scratch_head' | 'look_at_content' | 'slow_nod' | 'open_palm_invite' | 'celebrate_signature' | 'signature_quirk' | 'wink';

/** voice_bible.characters[*].events (22, identical for every character). */
export type VoiceEventId =
  | 'session_start' | 'mission_start' | 'hint_offered' | 'correct' | 'near_miss' | 'incorrect_soft' | 'retry_encourage'
  | 'step_done' | 'mission_done' | 'skill_mastered' | 'level_up' | 'project_saved' | 'submission_received' | 'sim_start'
  | 'sim_variable_changed' | 'sim_debrief' | 'situation_choice_made' | 'break_reminder' | 'session_end'
  | 'asked_are_you_real' | 'voice_not_understood' | 'mic_permission_explained';

/** feedback_states.json states. */
export type FeedbackStateId = 'correct' | 'near_miss' | 'incorrect' | 'hint_1' | 'hint_2' | 'hint_3' | 'hint_4' | 'stuck' | 'done';

/** 01_MASTER_BLUEPRINT.md §8.3 orchestrator states. */
export type OrchestratorState =
  | 'IDLE' | 'HELLO' | 'LISTENING' | 'THINKING' | 'EXPLAINING' | 'ASKING' | 'HINT' | 'ENCOURAGE' | 'TRY_AGAIN'
  | 'CURIOUS' | 'CONFUSED' | 'SUCCESS' | 'CELEBRATE' | 'REFLECTING' | 'WAITING' | 'WARNING' | 'GOODBYE' | 'ERROR';

export type ArkitBlendshape =
  | 'eyeBlinkLeft' | 'eyeBlinkRight' | 'eyeLookDownLeft' | 'eyeLookDownRight' | 'eyeLookInLeft' | 'eyeLookInRight'
  | 'eyeLookOutLeft' | 'eyeLookOutRight' | 'eyeLookUpLeft' | 'eyeLookUpRight' | 'eyeSquintLeft' | 'eyeSquintRight'
  | 'eyeWideLeft' | 'eyeWideRight' | 'jawForward' | 'jawLeft' | 'jawRight' | 'jawOpen' | 'mouthClose' | 'mouthFunnel'
  | 'mouthPucker' | 'mouthLeft' | 'mouthRight' | 'mouthSmileLeft' | 'mouthSmileRight' | 'mouthFrownLeft' | 'mouthFrownRight'
  | 'mouthDimpleLeft' | 'mouthDimpleRight' | 'mouthStretchLeft' | 'mouthStretchRight' | 'mouthRollLower' | 'mouthRollUpper'
  | 'mouthShrugLower' | 'mouthShrugUpper' | 'mouthPressLeft' | 'mouthPressRight' | 'mouthLowerDownLeft' | 'mouthLowerDownRight'
  | 'mouthUpperUpLeft' | 'mouthUpperUpRight' | 'browDownLeft' | 'browDownRight' | 'browInnerUp' | 'browOuterUpLeft'
  | 'browOuterUpRight' | 'cheekPuff' | 'cheekSquintLeft' | 'cheekSquintRight' | 'noseSneerLeft' | 'noseSneerRight' | 'tongueOut';

/** Oculus/Meta 15 visemes, exact morph-target names. */
export type VisemeId =
  | 'viseme_sil' | 'viseme_PP' | 'viseme_FF' | 'viseme_TH' | 'viseme_DD' | 'viseme_kk' | 'viseme_CH' | 'viseme_SS'
  | 'viseme_nn' | 'viseme_RR' | 'viseme_aa' | 'viseme_E' | 'viseme_I' | 'viseme_O' | 'viseme_U';

export type BlendshapeName = ArkitBlendshape | VisemeId;
/** 2D mouth sprites (avatar_tokens.viseme_2d_mouths); each VisemeId maps to one via viseme_map[v].mouth2d. */
export type Mouth2D = 'M_rest' | 'M_closed' | 'M_ff' | 'M_consonant' | 'M_aa' | 'M_ee' | 'M_ou';

export type Lod = 'LOD0' | 'LOD1' | 'LOD2';
/** Fallback chain order = avatar_tokens.tiers.order. */
export type AvatarTier = '3d_high' | '3d_low' | 'rive2d' | 'sprite2d' | 'still2d' | 'badge';
export type MotionMode = 'full' | 'gentle' | 'still';
export type CompanionStyleSetting = 'auto' | '3d' | '2d' | 'still';
export type EasingToken = 'standard' | 'bounce' | 'soft' | 'linear';
export type AgeBand = 'peer_12_13' | 'teen_14_16' | 'older_teen_17_18' | 'robot_byte';

// ───────────────────────── expression data (avatar_tokens.json) ─────────────────────────
export type BlendWeights = Partial<Record<BlendshapeName, number>>; // 0..1, caps from blend_caps applied after summing

export interface EmotionPreset {
  id: EmotionId; ar: string; en: string;
  weights: BlendWeights;
  attack_ms: number;
  hold: number | 'until_next';     // ms at peak before returning to the context base emotion
  release_ms: number;
  easing: EasingToken;
  head: { pitch_deg: number; yaw_deg: number; roll_deg: number }; // additive on Head bone, negative pitch = chin up
  gaze: 'camera' | 'camera_soft' | 'up_side' | 'content_then_camera';
  body_clip: string | null;        // additive upper-body clip name in anim_core.glb, null = none
}

export interface GesturePreset {
  id: GestureId; ar: string; en: string;
  clip: string;                    // 'SIG_{id}_…' placeholders resolve to the character id
  duration_ms: number;
  channel: 'face' | 'head' | 'arms' | 'body' | 'full';
  allowed_emotions: (EmotionId | '*')[];
  cooldown_ms: number;
  param?: { side: string };
}

/** One row of voice_event_map / feedback_state_map / orchestrator_state_map. */
export interface ReactionCue {
  emotion: EmotionId;
  gesture: GestureId | null;
  gesture_delay_ms: number;
  wink_allowed: boolean;
  intensity: number;               // 0..1, multiplied by band_intensity and character reaction.emotion_bias
  lipsync: boolean;
  motion_token?: 'celebrate_small' | 'nudge' | 'none';
  note?: string;
}

// ───────────────────────── lip-sync ─────────────────────────
/** One key in a viseme track. Times are ms from the start of the audio clip. */
export interface VisemeFrame { t: number; v: VisemeId; w: number /* 0..1 peak weight */; d?: number /* ms, optional explicit duration */ }

/** Sidecar file /assets/voice/<voice_line_id>.visemes.json written by the voice factory (E34). */
export interface VisemeTrack {
  schemaVersion: 1;
  voice_line_id: string;
  lang: 'ar' | 'en';
  dialect?: 'ar-EG' | 'simplified-MSA';
  duration_ms: number;
  source: 'g2p_aligned' | 'rhubarb_phonetic' | 'headaudio_offline' | 'manual';
  audio_sha256: string;            // must equal the clip's hash; mismatch -> track ignored, runtime falls back
  frames: VisemeFrame[];           // sorted by t, quantized to lipsync.sidecar.fps_quantize_ms
  words?: { w: string; start: number; end: number }[];
  qa: { coverage_ratio: number; max_gap_ms: number; onset_offset_ms: number; pass: boolean };
}

export type LipsyncSource = 'baked_sidecar' | 'headaudio_runtime' | 'amplitude_jaw' | 'word_boundary_estimate' | 'none_captions_only';

// ───────────────────────── customization ─────────────────────────
export type CustomizationSlotId =
  | 'hair_style' | 'hair_color' | 'headwear' | 'headwear_color' | 'outfit_set' | 'outfit_palette'
  | 'accessory_face' | 'accessory_head' | 'accessory_ear' | 'accessory_body'
  | 'shell_palette' | 'screen_face_color' | 'background' | 'nickname';

export type AppliesTo = 'all' | 'human' | 'human_female' | 'human_male' | 'robot';

export type Unlock =
  | { type: 'free' }
  | { type: 'evidence'; rule: string; reason_ar: string; reason_en: string }; // never coins, never random (constitution P05/P16)

export interface CustomizationOption {
  id: string; ar: string; en: string;
  applies_to: AppliesTo;
  unlock: Unlock;
  asset?: string;                  // module path stem under /assets/avatars/modules/
  params?: Record<string, string>; // e.g. { hex } | { from_palette } | { primary, secondary }
  hides_slots?: string[];          // 'slot' or 'slot:option'
  requires?: string;               // simple expression 'slot == value' | 'slot != value'
}

export interface CustomizationSlot {
  id: CustomizationSlotId; ar: string; en: string;
  kind: 'mesh_swap' | 'material_param' | 'scene' | 'text';
  applies_to: AppliesTo;
  attach?: string; target?: string; asset_pattern?: string; visible_when?: string;
  options: CustomizationOption[];  // empty for 'nickname'
}

export type NicknameStatus = 'none' | 'approved' | 'rejected';
export type NicknameRejectCode =
  | 'length' | 'chars' | 'profanity' | 'other_character' | 'kinship_romance' | 'authority_impersonation'
  | 'public_figure_or_sacred' | 'pii' | 'rate_limited' | 'disabled_by_parent' | 'free_text_not_allowed_for_band';

export interface NicknameState {
  value: string;                   // stored normalized for display (tashkeel stripped), max 12 graphemes
  source: 'suggestion' | 'free_text';
  suggestion_id?: string;          // e.g. 'azouz_n1'
  status: NicknameStatus;
  set_at: string;                  // ISO
}

/** Saved per learner per companion. Unknown option ids are replaced by defaults on load (never crash). */
export interface CustomizationState {
  characterId: CompanionId;
  schemaVersion: 1;
  slots: Partial<Record<Exclude<CustomizationSlotId, 'nickname'>, string>>;
  nickname: NicknameState | null;
  parent_locks: Partial<Record<CustomizationSlotId, true>>;
  updated_at?: string;
}

export interface NicknameValidator {
  /** Pure + deterministic; same code runs on client (pre-check) and server (authoritative). No LLM. */
  validate(input: { raw: string; band: Band; characterId: CompanionId; profileTerms: string[]; parentAllowsFreeText: boolean; suggestionId?: string }):
    { ok: true; value: string } | { ok: false; code: NicknameRejectCode };
  normalize(raw: string): string;
}

/** Display name resolution. context decides whether the original name is forced. */
export function displayName(
  spec: AvatarSpec, state: CustomizationState | null, lang: 'ar' | 'en',
  context: 'child_ui' | 'caption_label' | 'parent_view' | 'safety' | 'disclosure' | 'report' | 'admin' | 'handoff'
): string; // parent_view => 'Nickname (Original)'; safety|disclosure|report|admin|handoff => original only

// ───────────────────────── character avatar spec (characters/<id>.avatar.json) ─────────────────────────
export interface AvatarPalette { primary: string; secondary: string; light: string; accent: string; neutral: string; source: string }

export interface AvatarSpec {
  version: string;
  id: CompanionId;
  names: Bi;
  is_human: boolean;               // false only for byte
  source: {
    app_data_js: { roleAr: string; roleEn: string; emoji: string; color: string; tone: string };
    character_file: string; archetype: string; role_per_band: Record<Band, 'hero' | 'host' | 'co' | 'cameo' | 'none'>;
    voice_timbre: string; signature_quirk_nonverbal: string;
  };
  look: {
    age_impression: string; age_band: AgeBand;
    body: { presentation: 'female' | 'male' | 'robot'; build: string; height_m: number; fit: 'f' | 'm' | 'robot'; head_to_height_ratio: string };
    face: string;
    skin_tone_id: 'ST1' | 'ST2' | 'ST3' | 'ST4' | 'ST5' | 'ST6' | 'ST7' | 'ST8' | null; // locked
    eye_color: string;
    default_hair: { style: string; color: string } | null;
    default_headwear: string | null;
    signature_outfit: string;
    palette: AvatarPalette;
    signature_item: { id: string; ar: string; en: string; attach_bone: string; description: string; always_visible: true; asset: string };
    silhouette_key: string;
  };
  locked: string[];                // dotted paths that never change at runtime
  locked_slots: CustomizationSlotId[];
  customizable_slots: Partial<Record<CustomizationSlotId, string[] | '*'>>;
  default_customization: CustomizationState;
  art_direction_prompt: string;
  reaction: {
    personality_summary: string;
    wink: { side: 'Left' | 'Right'; multiplier: number; style: string };
    celebrate: { style: string; clip: string };
    think: string; encourage: string; calm: string; surprised: string;
    signature_quirk: { style: string; clip: string };
    idle_flavour: string;
    emotion_bias: Record<EmotionId, number>; // multiplier on preset intensity, caps still apply
    never: string[];
  };
  nickname_suggestions: { id: string; ar: string; en: string }[];
  roles_on_screens: string[];
  bands_visible: Band[];           // derived from _band_matrix (role != 'none'); renderer refuses others
  safety: { disclosure: string; likeness: string; realism_ceiling: string };
}

// ───────────────────────── capability detection & fallback ─────────────────────────
export interface CapabilityReport {
  tier: AvatarTier;
  reason: 'setting' | 'data_saver' | 'slow_network' | 'no_webgl2' | 'low_memory' | 'weak_gpu' | '3g_not_cached'
        | 'mid_device' | 'default' | 'fps_watchdog' | 'context_lost' | 'battery' | 'asset_error';
  motionMode: MotionMode;          // from prefers-reduced-motion + settings
  webgl2: boolean; deviceMemoryGb: number | null; cores: number | null;
  saveData: boolean; effectiveType: string | null; gpuRenderer: string | null;
  ts: string;                      // cached in localStorage 'usam.avatar.tier.v1'
}
export function detectCapabilities(setting: CompanionStyleSetting): Promise<CapabilityReport>; // rules in avatar_tokens.capability_detection

// ───────────────────────── renderer ─────────────────────────
export interface PlayOptions {
  intensity?: number;              // default 1; final = intensity * band_intensity * emotion_bias
  gesture?: GestureId | null;      // overrides the cue's gesture; null = none
  holdMs?: number | 'until_next';
  allowWink?: boolean;
}

export interface SpeakOptions {
  lang: 'ar' | 'en';
  caption?: Bi;                    // shown via the caption region; always provided for voice lines
  cue?: ReactionCue;               // emotion/gesture during the line
  onEnd?: () => void;
}

export interface AvatarRendererEvents {
  ready: { tier: AvatarTier; lod: Lod | null };
  tierChanged: { from: AvatarTier; to: AvatarTier; reason: CapabilityReport['reason'] };
  speakStart: { voiceLineId: string; lipsync: LipsyncSource };
  speakEnd: { voiceLineId: string; interrupted: boolean };
  error: { code: 'asset_load' | 'decode' | 'context_lost' | 'audio'; detail?: string };
}

/**
 * One interface, implemented by Avatar3DRenderer (three.js), RiveAvatarRenderer, SpriteAvatarRenderer, StillAvatarRenderer, BadgeAvatarRenderer.
 * A renderer never decides content: it only shows the cue it is given (orchestrator + feedback engine decide).
 */
export interface AvatarRenderer {
  readonly tier: AvatarTier;
  readonly characterId: CompanionId;
  /** Mount into a container, load assets for the tier, apply customization. Resolves after first frame. */
  load(input: { spec: AvatarSpec; customization: CustomizationState; band: Band; container: HTMLElement; sizeCssPx: number; motionMode: MotionMode; lang: 'ar' | 'en' }): Promise<Result<{ tier: AvatarTier; lod: Lod | null }>>;
  /** Play an emotion preset (+ optional gesture). Emotions outside EmotionId are rejected with error 'emotion_forbidden'. */
  play(emotion: EmotionId, opts?: PlayOptions): void;
  /** Convenience: apply a mapped cue (voice_event_map / feedback_state_map / orchestrator_state_map). */
  react(source: { kind: 'voice_event'; id: VoiceEventId } | { kind: 'feedback'; id: FeedbackStateId } | { kind: 'state'; id: OrchestratorState }): void;
  /** Play pre-rendered audio with lip-sync. visemes: baked track, or null -> runtime fallback chain (lipsync.source_priority). */
  speak(audioUrl: string, visemes: VisemeTrack | null, opts: SpeakOptions): Promise<{ played: boolean; lipsync: LipsyncSource; fallback?: 'captions' }>;
  stopSpeaking(): void;
  /** Swap modules/material params. Validates against spec.customizable_slots + parent_locks; invalid -> Result error, state unchanged. */
  setCustomization(state: CustomizationState): Promise<Result<CustomizationState>>;
  /** Only updates labels (caption speaker label, aria text). Never changes voice or behaviour. */
  setNickname(nickname: NicknameState | null): void;
  setMotionMode(mode: MotionMode): void;
  setGazeTarget(target: 'camera' | 'content' | { x: number; y: number } /* CSS px in container */): void;
  setSize(sizeCssPx: number): void; // may switch LOD (>=220 LOD0, <220 LOD1, <=120 LOD2 on 3D tiers)
  pause(): void; resume(): void;   // called on visibility/intersection/modal changes
  /** Downgrade along tiers.order; returns the new renderer instance already mounted in the same container (state carried over). */
  fallback2D(reason: CapabilityReport['reason']): Promise<AvatarRenderer>;
  on<K extends keyof AvatarRendererEvents>(event: K, cb: (e: AvatarRendererEvents[K]) => void): () => void;
  /** Free GPU memory, audio nodes, listeners, workers. Idempotent. */
  dispose(): void;
}

export interface AvatarRendererFactory {
  /** Picks the tier from CapabilityReport, enforces tiers.max_live_3d_avatars_on_screen (=1; extra requests get sprite2d/still2d). */
  create(characterId: CompanionId, report: CapabilityReport, placement: 'stage' | 'corner' | 'card' | 'list'): AvatarRenderer;
  live3dCount(): number;
}

// ───────────────────────── persistence ─────────────────────────
/** Client mirror: localStorage 'usam.avatar.custom.v1.<learnerId>'. Server table companion_customization is the source of truth. */
export interface AvatarStore {
  schemaVersion: 1;
  learnerId: string;
  companionStyle: CompanionStyleSetting;      // child setting; parent setting overrides
  parentCompanionStyle?: CompanionStyleSetting;
  parentAllowsNicknameFreeText: boolean;
  parentDisabledNicknames: boolean;
  byCharacter: Partial<Record<CompanionId, CustomizationState>>;
  unlocked: string[];                         // option ids unlocked by evidence (mirrors avatar_unlocks rows with part_id = 'companion:<option_id>')
  capability?: CapabilityReport;
  updated_at: string;
}

/** GET /api/companions/customization-catalog */
export interface CustomizationCatalogResponse { version: string; slots: CustomizationSlot[]; unlocked: string[] }
/** GET/PUT /api/companions/:id/customization (PUT body has no nickname; server re-validates, returns stored state) */
export type CustomizationPut = Omit<CustomizationState, 'nickname' | 'updated_at'>;
/** PUT /api/companions/:id/nickname — exactly one of value | suggestion_id; null clears */
export type NicknamePut = { value: string } | { suggestion_id: string } | null;
export type NicknamePutResult = { ok: true; nickname: NicknameState | null } | { ok: false; code: NicknameRejectCode; suggestions: { id: string; ar: string; en: string }[] };

// ───────────────────────── asset checker (scripts/check-avatar-assets.mjs) ─────────────────────────
export interface AvatarAssetCheckResult { file: string; check_id: `AV${number}`; critical: boolean; pass: boolean; detail?: string }
export function checkAvatarAssets(root: string): Promise<{ results: AvatarAssetCheckResult[]; criticalFailures: number }>;
