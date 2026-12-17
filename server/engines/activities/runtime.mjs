// T014 (P-34): Mission Public view, step scoring, resume and hints for schema_version >= 2 missions.
// Keys stay here. `publicView` builds the only shape a browser may receive.
import {activityType, publicView, scoreActivityV2, SUPPORTED_TYPES, assertNoKeys} from './registry.mjs';

const catalog = new Map();

function hintLeaksKey(mission) {
  const values = [];
  for (const step of mission.steps || []) {
    const ref = step.activity?.answer_key_ref;
    const key = ref ? mission.keys?.[ref] : step.activity?.keys;
    if (!key) continue;
    const collect = v => {
      if (Array.isArray(v)) { for (const x of v) collect(x); return; }
      if (v && typeof v === 'object') { for (const x of Object.values(v)) collect(x); return; }
      if (typeof v === 'string' && v.length > 2) values.push(v.toLowerCase());
    };
    collect(key);
  }
  for (const step of mission.steps || []) {
    for (const hint of step.activity?.hints || []) {
      for (const text of [hint?.ar, hint?.en]) {
        if (typeof text !== 'string') continue;
        const lower = text.toLowerCase();
        if (values.some(v => lower.includes(v))) return true;
      }
    }
  }
  return false;
}

export function setMissionCatalog(missions) {
  catalog.clear();
  for (const m of missions || []) {
    if (!m || !m.id) continue;
    const steps = [...(m.steps || [])].map((s, i) => ({...s, n: Number.isInteger(s.n) ? s.n : i + 1})).sort((a, b) => a.n - b.n);
    const normalized = {...m, steps};
    const valid = steps.every(s => {
      if (s.activity?.type !== 'true_false_why') return true;
      const key = s.activity.answer_key_ref ? m.keys?.[s.activity.answer_key_ref] : s.activity.keys;
      const reasons = s.activity.payload?.why_options;
      return Array.isArray(reasons) && typeof key?.correct_why_id === 'string' && reasons.some(r => r.id === key.correct_why_id);
    });
    if (valid && !hintLeaksKey(normalized)) catalog.set(m.id, normalized);
  }
}

export function getMission(id) {
  return catalog.get(id) || null;
}

export function isV2(mission) {
  return !!mission && Number(mission.schema_version) >= 2;
}

/** MissionPublic (contracts.d.ts): no keys, no answer_key_ref, no key fields in payloads. */
function orderSolution(key) {
  const s = key?.solution ?? key;
  if (Array.isArray(s)) return s;
  return Array.isArray(s?.order) ? s.order : null;
}

function avoidSolvedOrder(payload, key) {
  const solution = orderSolution(key);
  if (!solution || !Array.isArray(payload?.items) || payload.items.length < 2) return;
  const ids = payload.items.map(i => i.id);
  if (ids.length === solution.length && ids.every((id, i) => id === solution[i])) {
    [payload.items[0], payload.items[1]] = [payload.items[1], payload.items[0]];
  }
}

export function missionPublic(mission) {
  if (!isV2(mission)) throw new Error('not_v2');
  assertNoKeys(mission.say || {}, 'mission.say');
  const steps = [...(mission.steps || [])].sort((a, b) => (a.n || 0) - (b.n || 0)).map((s, i) => {
    const type = s.activity?.type;
    if (!SUPPORTED_TYPES.includes(type)) throw new Error('unsupported_activity_type:' + type);
    assertNoKeys(s.say || {}, 'step.say');
    if (s.activity.prompt) assertNoKeys(s.activity.prompt, 'step.prompt');
    const payload = publicView(type, s.activity.payload);
    if (type === 'order' || type === 'timeline' || type === 'rank' || type === 'parsons') {
      const ref = s.activity.answer_key_ref;
      avoidSolvedOrder(payload, ref ? mission.keys?.[ref] : s.activity.keys);
    }
    return {
      n: s.n || i + 1,
      step: s.step,
      ...(s.say ? {say: s.say} : {}),
      activity: {
        type,
        ...(s.activity.prompt ? {prompt: s.activity.prompt} : {}),
        payload,
        hints_count: Array.isArray(s.activity.hints) ? Math.min(4, s.activity.hints.length) : 0,
      },
    };
  });
  return {id: mission.id, band: mission.band, steps, voice_line_ids: Array.isArray(mission.voice_line_ids) ? mission.voice_line_ids : []};
}

export function stepOf(mission, n) {
  return (mission?.steps || []).find(s => (Number.isInteger(s.n) ? s.n : (mission.steps.indexOf(s) + 1)) === Number(n)) || null;
}

export function scoreStep(mission, n, response, hintsUsed = 0) {
  const step = stepOf(mission, n);
  if (!step) throw new Error('unknown_step');
  const ref = step.activity?.answer_key_ref;
  const key = ref ? mission.keys?.[ref] : step.activity?.keys;
  if (!key) throw new Error('missing_key');
  if (step.activity.type === 'true_false_why' && Array.isArray(step.activity.payload?.why_options) && !key.correct_why_id) throw new Error('missing_key');
  return scoreActivityV2(step.activity.type, key, response, {hintsUsed, payload: step.activity.payload});
}

/** Resume: the first step without a correct answer; null when every step is done. */
export function resumeStep(mission, progressRows, order = null) {
  const done = new Set((progressRows || []).filter(r => r.correct).map(r => Number(r.step)));
  const numbers = (mission.steps || []).map((step, i) => step.n || i + 1);
  // order (from the pedagogy engine) must be a permutation of the step numbers; anything else is ignored.
  const valid = Array.isArray(order) && order.length === numbers.length && numbers.every(n => order.includes(n));
  for (const n of valid ? order : numbers) if (!done.has(n)) return n;
  return null;
}

/** Rung 1..4, never beyond the authored hints. Rung 4 is a worked sibling example, not this item's answer. */
export function hintFor(mission, n, used = 0) {
  const step = stepOf(mission, n);
  const hints = Array.isArray(step?.activity?.hints) ? step.activity.hints : [];
  const max = Math.min(4, hints.length);
  if (!max || used >= max) return null;
  return {rung: used + 1, text: hints[used]};
}

export {activityType};
