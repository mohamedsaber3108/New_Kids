/**
 * USAM Kids — module contracts (v4.1). TYPE SIGNATURES ONLY, no implementation.
 * Kiro implements these exact names and shapes (JS + JSDoc in the app; this file is the reference).
 * Changing a signature = a "Decisions needed" item, never a silent change.
 * Each section names the prompt(s) that implement it; the matching T### is in 12_EXECUTION/task_index.json.
 */

// ───────────────────────── shared primitives ─────────────────────────
export type Band = 'A' | 'B' | 'C' | 'D';
export type Domain = 'ai' | 'code' | 'eng' | 'ent' | 'ct' | 'math' | 'life';
export type Bi = { ar: string; en: string };
export type Result<T> = { ok: true; value: T } | { ok: false; error: { code: string; message: string; details?: unknown } };

// ───────────────────────── E01 presentation (P-01) ─────────────────────────
export interface PresentationContract {
  band: Band; ages: [number, number]; voiceFirst: boolean; maxChoices: 3 | 4 | 5 | 6;
  minTargetPx: 64 | 56 | 48 | 44; copyBudget: number; characterMode: string; missionMinutes: [number, number];
}
export function getPresentation(childId: string): PresentationContract; // derives band from stored age (see amendment D6)

// ───────────────────────── E02 learning events (P-02) ─────────────────────────
export interface LearningEvent {
  id: string; child_id: string; ts: string; type: 'attempt' | 'hint' | 'complete' | 'reflect' | 'voice' | 'sim_observe' | 'submit';
  mission_id?: string; step?: number; activity_type?: string; skill_ids: string[];
  correct?: boolean; independent?: boolean; hints_used?: number; duration_ms?: number; payload_hash?: string;
}
export function recordEvent(e: Omit<LearningEvent, 'id' | 'ts'>): Result<{ id: string }>; // append-only, never updated

// ───────────────────────── E04/E05/E06/E07 learning engines (P-04, P-05, P-06, P-41) ─────────────────────────
export interface Mastery { skill_id: string; p_known: number; evidence_count: number; independent_days: number; mastered: boolean }
export interface MasteryEngine { update(childId: string, e: LearningEvent): Mastery[]; get(childId: string, skillId: string): Mastery }
export interface ReviewScheduler { due(childId: string, now: Date): { skill_id: string; due: string }[]; review(childId: string, skillId: string, grade: 1 | 2 | 3 | 4): void } // FSRS (ts-fsrs)
export interface Recommender { next(childId: string, k: 2 | 3): { mission_id: string; reason: 'review' | 'next_skill' | 'interest' | 'challenge' }[] } // offers choice, never autostarts
export interface Difficulty { itemRating(itemId: string): number; childRating(childId: string, domain: Domain): number; update(e: LearningEvent): void } // Elo

// ───────────────────────── activity types & player (P-34) ─────────────────────────
export type ArchetypeId = 'A1_pick' | 'A2_pick_reason' | 'A3_arrange' | 'A4_assemble' | 'A5_manipulate' | 'A6_code_run' | 'A7_lab' | 'A8_scene' | 'A9_make' | 'A10_submit_reflect';
/** Client plug-in. Renders inside the shared frame; never sees keys. */
export interface ActivityTypePlugin<P = unknown, R = unknown> {
  type: string;                    // one of the 66 catalog ids
  archetype: ArchetypeId;          // must equal 09_DATA/layout_archetypes.json type_to_archetype[type]
  bands: Band[];
  render(payload: P, ctx: { band: Band; lang: 'ar' | 'en'; rtl: boolean; onChange(r: R): void }): unknown; // React element
  response(r: R): unknown;         // serialisable response sent to the server
}
/** Server scorer. Only place where keys are read. */
export interface ActivityScorer<R = unknown, K = unknown> {
  type: string;
  score(response: R, key: K): { correct: boolean; partial?: number; misconception_id?: string; feedback_state: 'correct' | 'near_miss' | 'incorrect' };
}

// ───────────────────────── vault & bindings (P-63, P-67) ─────────────────────────
export interface Vault {
  put(name: string, plaintext: string, actorId: string): Promise<{ secret_id: string; last4: string }>; // write-only; step-up 2FA enforced by route
  use<T>(secretId: string, fn: (plaintext: string) => Promise<T>): Promise<T>;                          // plaintext never leaves fn
  rotateKek(): Promise<{ rewrapped: number }>;
}
export interface Binding { engine_id: string; role: string; provider: { id: string; base_url: string }; model: { id: string; name: string; quantization: string | null }; secret_id: string | null; params: Record<string, unknown>; daily_cap_usd: number; enabled: boolean; qualified_tuple: string | null /* factory roles: set only by Qualifier */ }
/** Every external call goes through this. Returns null when: no row, enabled=false, factory role without qualified_tuple, or today's spend >= daily_cap_usd. null => caller runs the engine's documented fallback. */
export function getBinding(engineId: string, role: string): Binding | null;

// ───────────────────────── model gateway (P-71) ─────────────────────────
export interface GatewayRequest {
  binding: Binding; role: 'writer' | 'verifier' | 'reviewer' | 'critic' | 'sim_learner' | 'guardian' | 'enhancer' | 'variant_deriver';
  prefix: string[];          // fixed-order cached prefix: constitution → contract → schema → gold (amendment B6)
  input: unknown; json_schema: object; temperature: number; top_p?: number; seed: number; max_tokens: number;
}
export interface GatewayResponse { output: unknown; usage: { in: number; out: number; cached_in: number }; cost_usd: number; prompt_hash: string; provider_tuple: string; latency_ms: number }
export interface ModelGateway { call(r: GatewayRequest): Promise<Result<GatewayResponse>> } // budget check BEFORE the call; strict JSON; no provider fallbacks
/** F3: every paid call is written here; getBinding reads spentToday for the cap. */
export interface CostLedger { record(e: { engine_id: string; role: string; tuple: string; cost_usd: number; batch_id?: string }): void; spentToday(engineId: string, role: string): number; spentBatch(batchId: string): number }

// ───────────────────────── factory (P-69, P-37…P-40, P-50…P-52, P-71) ─────────────────────────
export type Stage = 'skeleton' | 'fill' | 'code_gates' | 'council' | 'arbiter' | 'freeze' | 'voice' | 'done' | 'pending' | 'rejected';
export interface FactoryJob { id: string; batch_id: string; spec_id: string; stage: Stage; status: 'queued' | 'leased' | 'done' | 'failed'; attempts: number; lease_until: string | null; cost_usd: number; last_error?: string }
export interface Skeleton { spec_id: string; template_id: string | null; steps: { n: number; step: string; activity_type: string | null; fixed: Record<string, unknown>; holes: string[] }[] }
export interface SkeletonBuilder { build(specId: string): Skeleton }                 // pure, deterministic, no model
/** Output shape = 04_MISSION_ENGINE/schemas/generated_item.schema.json ({public, key, solver_proof, checks, ...}). Seeded RNG only. */
export interface ConstructiveGenerator { id: string; generate(spec: unknown, seed: string): { generator_id: string; generator_version: number; seed: string; skill_id: string; activity_type: string; difficulty: number; public: unknown; key: unknown; solver_proof: unknown; checks: { solvable: true; unique_or_all_accepted: true; within_band_limits: true } } }
export type Verdict = 'yes' | 'no' | 'not_applicable' | 'unsure';
export interface GateResult { gate_id: string; critical: boolean; verdict: Verdict; quote?: string; note?: string }
export interface Gate { id: string; kind: 'code' | 'llm_yes_no'; critical: boolean; run(item: unknown, key: unknown, ctx: unknown): Promise<GateResult> }
/** Code only (amendments B8/B9). Verifies every 'no' quote is a verbatim substring of item; unverifiable -> 'unsure' -> 'reask' once. */
export interface Arbiter {
  decide(i: { item: unknown; schema_ok: boolean; results: GateResult[]; attempts: { repairs: number; regens: number; reasks: number } }):
    { action: 'accept' | 'repair' | 'regenerate' | 'reask' | 'pending' | 'reject'; failed_ids: string[] };
}
/** F2 repair path: receives only failed gate ids; may not touch code_fixed fields or keys' structure. */
export interface Enhancer { repair(item: unknown, key: unknown, failed_ids: string[], spec_id: string): Promise<Result<{ item: unknown; key: unknown }>> }
/** TDR-002 queue in factory.db. */
export interface JobQueue {
  enqueue(batchId: string, specIds: string[]): number;
  lease(workerId: string, leaseSeconds: number): FactoryJob | null; heartbeat(jobId: string): void;
  checkpoint(jobId: string, stage: Stage, state: unknown): void; complete(jobId: string): void; fail(jobId: string, error: string, retryable: boolean): void;
  pause(batchId: string): void; resume(batchId: string): void; cancel(batchId: string): void;
}
export interface Freezer { freeze(specId: string, item: unknown, key: unknown, provenance: FrozenItem['provenance']): FrozenItem } // content-addressed, immutable
export interface Promoter { promote(hashes: string[]): { promoted: number } }   // factory.db -> app.db, one short transaction, flag OFF
/** F5 role exam (P-52, after P-71). Sets Binding.qualified_tuple on pass. */
export interface Qualifier {
  examine(binding: Binding, role: GatewayRequest['role'], seeds: [number, number]): Promise<{ pass: boolean; n: number; metrics: Record<string, number>; wilson_lower: number; reasons: string[] }>;
  canary(binding: Binding, role: GatewayRequest['role']): Promise<{ critical_miss: boolean }>;
}
export interface FrozenItem { content_hash: string; spec_id: string; item: unknown; key_ref: string; provenance: { tuple: string; prompt_hash: string; gates_passed: string[] } }

// ───────────────────────── voice (P-58, P-59, P-61) ─────────────────────────
/** Factory/server only: talks to the RAWI sidecar via the E34 binding. Children never trigger it for fixed lines. */
export interface VoiceClient {
  speak(text: string, voice: { model: string; voice_id: string }, opts?: { speed?: number; seed?: number; format?: 'opus' | 'wav' }): Promise<Result<{ audio: Uint8Array; duration_s: number }>>;
  transcribe(audio: Uint8Array, opts?: { model?: string; language?: 'ar' | 'en' }): Promise<Result<{ text: string; words?: { w: string; start: number; end: number }[] }>>; // factory QA only
}
/** Deterministic Arabic diacritization for tts_ar (RAWI CATT front end). Never the LLM. */
export interface Diacritizer { diacritize(text: string): Promise<string> }
/** Client: plays pre-rendered clips; falls back to captions. */
export interface VoicePlayer { play(voiceLineId: string): Promise<{ played: boolean; fallback?: 'captions' }>; stop(): void }
export interface VoiceQa { check(line: { text: string; audio: Uint8Array; voice: string }): Promise<{ cer: number; similarity: number; lufs: number; true_peak_db: number; pass: boolean }> }

// ───────────────────────── engines registry (P-67) ─────────────────────────
export interface EngineModule {
  id: `E${number}` | 'F00'; name: string;
  health(): Promise<{ ok: boolean; detail?: string; last_run?: string }>;
  start?(opts?: unknown): Promise<void>; stop?(): Promise<void>; // only engines with run/stop controls in engine_registry.json
  fallback?(role: string): { mode: string; detail: string };      // required when binding_slots is non-empty; mode matches engine_registry fallback text
}
export function registerEngine(m: EngineModule): void; // boot fails if an engine in engine_registry.json is not registered

// ───────────────────────── HTTP routes used by F1 (P-34) ─────────────────────────
/** GET /api/missions/:id -> public mission (no keys, no key refs resolved). */
export interface MissionPublic { id: string; band: Band; steps: { n: number; step: string; say?: Bi; activity: { type: string; prompt?: Bi; payload: unknown; hints_count: number } }[]; voice_line_ids: string[] }
/** POST /api/attempts {mission_id, step, response} -> scored result; server reads keys. */
export interface AttemptResult { correct: boolean; feedback_state: 'correct' | 'near_miss' | 'incorrect'; feedback: Bi; misconception_id?: string; next_hint_available: boolean }
/** POST /api/hints {mission_id, step} -> next rung (1..4); rung 4 = worked sibling example, never this answer. */
export interface HintLadder { next(childId: string, missionId: string, step: number): { rung: 1 | 2 | 3 | 4; text: Bi } | null }

// ───────────────────────── flags & audit ─────────────────────────
export function isEnabled(flag: string, ctx: { childId?: string; band?: Band; role?: string }): boolean;
export function audit(actorId: string, action: string, target: string, diff?: unknown): void; // every admin write
