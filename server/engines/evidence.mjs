// T007 (P-57): evidence-centred design and stealth assessment.
// A model lists observables: a fixed rule computed by the server from learning events, a skill, a direction (+ or -)
// and a weight. Observables never read free text or ask a language model. Their weight is lower than a graded item
// (low = 0.25, medium = 0.5 of a strong item) until calibration says otherwise. A child is not punished for exploring:
// negative observables are ignored on the first attempt.
import {readFileSync} from 'node:fs';

export const WEIGHTS = Object.freeze({low: 0.25, medium: 0.5});
export const RULE_TYPES = Object.freeze(['scene_right', 'scene_wrong', 'all_scenes_right', 'improved_on_retry']);
const OBSERVABLE = /^[a-z][a-z0-9_]{2,63}$/;

export class ModelError extends Error { constructor(code) { super(code); this.name = 'ModelError'; this.code = code; } }

/** Checks one model. `skillIds` is the set of known skills; `scenes` the number of scenes of the item. */
export function validateModel(model, {skillIds, scenes}) {
  if (!model || !Array.isArray(model.evidence_model) || !model.evidence_model.length) throw new ModelError('evidence_model_required');
  if (!Array.isArray(model.competency_model) || model.competency_model.some(s => !skillIds.has(s))) throw new ModelError('unknown_competency_skill');
  const names = new Set();
  for (const o of model.evidence_model) {
    if (!OBSERVABLE.test(o.observable || '') || names.has(o.observable)) throw new ModelError('bad_observable_name');
    names.add(o.observable);
    if (!skillIds.has(o.skill) || !model.competency_model.includes(o.skill)) throw new ModelError('observable_skill_not_in_competency_model');
    if (o.direction !== '+' && o.direction !== '-') throw new ModelError('bad_direction');
    if (!(o.weight in WEIGHTS)) throw new ModelError('bad_weight');
    if (!o.rule || !RULE_TYPES.includes(o.rule.type)) throw new ModelError('bad_rule');
    if (o.rule.type.startsWith('scene_') && !(Number.isInteger(o.rule.scene) && o.rule.scene >= 0 && o.rule.scene < scenes)) throw new ModelError('bad_scene');
  }
  return true;
}

/** Loads the models file and checks it: every simulation needs a model; a mission may have one. */
export function loadModels({simulations, missions = [], skillIds, file = new URL('../content/evidence-models.json', import.meta.url)}) {
  const data = JSON.parse(readFileSync(file, 'utf8'));
  for (const sim of simulations) {
    const model = data.simulations?.[sim.id];
    if (!model) throw new ModelError('simulation_without_evidence_model:' + sim.id);
    validateModel(model, {skillIds, scenes: sim.scenes.length});
  }
  for (const [id, model] of Object.entries(data.missions || {})) {
    const m = missions.find(x => x.id === id);
    if (!m) throw new ModelError('model_for_unknown_mission:' + id);
    validateModel(model, {skillIds, scenes: m.questions.length});
  }
  for (const id of Object.keys(data.simulations || {})) if (!simulations.some(s => s.id === id)) throw new ModelError('model_for_unknown_simulation:' + id);
  return data;
}

/**
 * The observables an attempt shows. `events` are the per-scene answer events of ONE attempt, as stored rows
 * ({step, success}); `previous` are the same for the attempt before (or null). Pure and deterministic.
 * Returns the observables that fired, with their numeric weight. Negative ones are dropped on the first attempt.
 */
export function computeObservables(events, model, {attemptNo = 1, previous = null} = {}) {
  const byScene = new Map(events.filter(e => Number.isInteger(e.step)).map(e => [e.step, e.success === 1]));
  const right = [...byScene.values()].filter(Boolean).length;
  const prevRight = previous ? previous.filter(e => e.success === 1).length : null;
  const fired = [];
  for (const o of model.evidence_model) {
    let hit = false;
    if (o.rule.type === 'scene_right') hit = byScene.get(o.rule.scene) === true;
    else if (o.rule.type === 'scene_wrong') hit = byScene.get(o.rule.scene) === false;
    else if (o.rule.type === 'all_scenes_right') hit = byScene.size > 0 && right === byScene.size;
    else if (o.rule.type === 'improved_on_retry') hit = attemptNo > 1 && prevRight !== null && right > prevRight;
    if (!hit) continue;
    if (o.direction === '-' && attemptNo === 1) continue; // exploring is not punished
    fired.push({observable: o.observable, skill: o.skill, direction: o.direction, weight: WEIGHTS[o.weight]});
  }
  return fired;
}

/**
 * Pearson correlation between two lists of numbers, or null when it is not defined (fewer than 2 values,
 * or a list with no spread).
 */
export function pearson(xs, ys) {
  const n = xs.length;
  if (n < 2 || n !== ys.length) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) { sxy += (xs[i] - mx) * (ys[i] - my); sxx += (xs[i] - mx) ** 2; syy += (ys[i] - my) ** 2; }
  if (!sxx || !syy) return null;
  return sxy / Math.sqrt(sxx * syy);
}
