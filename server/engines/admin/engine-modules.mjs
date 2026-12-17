// T017 (P-67): the 35 engines of the kit (shared/data/engine_registry.json) as modules of the engine room.
// Each module says where its code lives (so "built" is a fact read from the disk and the database, not a claim), what the safe
// behaviour is when staff pause it, and whether that pause is already enforced in the running app.
//
// enforced: true  -> the app checks engineActive() at a real choke point and takes the fallback (tested).
// enforced: false -> the pause is recorded, audited and shown with its fallback; it takes effect when the engine is built or wired.
// The fallback of an engine with an external service comes from the registry file itself (its own words win over the ones below).

/** [id, {paths, tables, enforced, mode, detail}] */
const DEFS = {
  E01: {paths: ['src/presentation.js'], mode: 'default_presentation', detail: 'use the fixed default text limits and motion for the age band'},
  E02: {paths: ['server/engines/events.mjs'], mode: 'record_only', detail: 'keep writing events; stop the views built from them'},
  E03: {paths: ['server/routes/skills.mjs'], mode: 'static_map', detail: 'serve the last synced skills file as it is'},
  E04: {paths: ['server/engines/mastery-skill.mjs'], mode: 'freeze_mastery', detail: 'keep the current mastery states; stop moving them'},
  E05: {paths: ['server/engines/review.mjs'], mode: 'fixed_intervals', detail: 'keep existing due dates; plan no new reviews'},
  E06: {paths: ['server/engines/next-best-action.mjs'], mode: 'level_path_order', detail: 'suggest the next mission in level path order'},
  E07: {paths: ['server/engines/elo.mjs'], mode: 'band_default_difficulty', detail: 'use the fixed difficulty of the band; stop adjusting'},
  E08: {paths: ['server/engines/activities/runtime.mjs'], mode: 'static_hints', detail: 'show the written hints in order'},
  E09: {paths: ['server/engines/events.mjs'], mode: 'no_weighting', detail: 'count every attempt with full weight'},
  E10: {paths: ['server/routes/missions-v2.mjs'], mode: 'plain_questions', detail: 'show missions as the simple question list'},
  E11: {paths: ['server/engines/activities/registry.mjs'], mode: 'choice_only', detail: 'offer only the basic choice activity'},
  E12: {paths: [], mode: 'hide_situations', detail: 'hide situation missions; keep the rest'},
  E13: {paths: [], mode: 'quarantine', detail: 'hold uploads in quarantine'},
  E14: {paths: [], mode: 'no_new_batches', detail: 'start no new generation batches; published items stay'},
  E15: {paths: [], mode: 'hold_publish', detail: 'validate nothing and publish nothing new'},
  E16: {paths: [], mode: 'plain_character', detail: 'show a fixed character line, no switching'},
  E17: {paths: ['server/providers/ai.mjs'], enforced: true, mode: 'hint_ladder', detail: 'disable the live tutor; show the approved hint ladder'},
  E18: {paths: [], mode: 'queue_for_review', detail: 'block publish of new user content; queue for later review'},
  E19: {paths: [], mode: 'no_rewards_change', detail: 'keep balances; grant nothing new'},
  E20: {paths: [], mode: 'default_avatar', detail: 'show the default avatar'},
  E21: {paths: [], mode: 'read_only', detail: 'show saved portfolios; make no new certificates'},
  E22: {paths: ['server/engines/monthly-report.mjs'], mode: 'queue_email', detail: 'queue email; show in admin outbox'},
  E23: {paths: ['server/engines/item-analysis.mjs'], mode: 'last_report', detail: 'show the last report; run no new analysis'},
  E24: {tables: ['feature_flags', 'experiment_drafts'], mode: 'flags_only', detail: 'keep flags; run no experiment'},
  E25: {paths: ['server/routes/content.mjs'], enforced: true, mode: 'js_content_only', detail: 'serve the built-in missions only; ignore CMS versions (a session already started keeps its pinned copy)'},
  E26: {tables: ['feature_flags'], enforced: true, mode: 'captions_only', detail: 'play pre-rendered V0 clip; else captions only'},
  E27: {paths: [], mode: 'online_only', detail: 'no offline cache; the app works online'},
  E28: {paths: [], mode: 'default_contrast', detail: 'use the default contrast and size'},
  E29: {paths: [], mode: 'time_limits_only', detail: 'keep the guardian time limits; add no break prompts'},
  E30: {paths: ['server/engines/pedagogy.mjs'], mode: 'direct_teaching', detail: 'use the plain order: explain, then practise'},
  E31: {tables: ['ai_usage'], mode: 'count_only', detail: 'keep counting AI calls; show no estimate'},
  E32: {paths: [], mode: 'hide_quests', detail: 'hide grand quests; keep the missions'},
  E33: {paths: [], mode: 'static_picture', detail: 'show a still picture instead of a simulation'},
  E34: {paths: [], mode: 'captions_only', detail: 'play pre-rendered V0 clip; else captions only'},
  E35: {paths: ['server/engines/admin/permissions.mjs'], mode: 'read_only_panel', detail: 'the panel stays readable; changes need a restart of the engine'},
};

export const ENGINE_IDS = Object.freeze(Object.keys(DEFS));

/** The definition of one engine, joined with its registry entry (name, controls, external service, binding slots). */
export function moduleFor(entry) {
  const def = DEFS[entry.id];
  if (!def) return null;
  const slot = entry.binding_slots?.[0];
  return {
    id: entry.id,
    name: entry.name,
    ownerPrompt: entry.owner_prompt,
    controls: entry.controls,
    externalService: entry.external_service,
    paths: def.paths || [],
    tables: def.tables || [],
    enforced: def.enforced === true,
    // The registry's own fallback words win for engines that have an external service.
    fallback: {mode: slot ? 'unbound_fallback' : def.mode, detail: slot ? slot.fallback : def.detail},
  };
}
