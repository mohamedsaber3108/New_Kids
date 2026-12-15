// T014 (P-34): Mission Public view, step scoring, resume and hints for schema_version >= 2 missions.
// Keys stay here. `publicView` builds the only shape a browser may receive.
import {activityType, publicView, scoreActivityV2, BATCH_1} from './registry.mjs';

const catalog = new Map();

export function setMissionCatalog(missions) {
  catalog.clear();
  for (const m of missions || []) if (m && m.id) catalog.set(m.id, m);
}

export function getMission(id) {
  return catalog.get(id) || null;
}

export function isV2(mission) {
  return !!mission && Number(mission.schema_version) >= 2;
}

/** MissionPublic (contracts.d.ts): no keys, no answer_key_ref, no key fields in payloads. */
export function missionPublic(mission) {
  if (!isV2(mission)) throw new Error('not_v2');
  const steps = [...(mission.steps || [])].sort((a, b) => (a.n || 0) - (b.n || 0)).map((s, i) => {
    const type = s.activity?.type;
    if (!BATCH_1.includes(type)) throw new Error('unsupported_activity_type:' + type);
    const payload = publicView(type, s.activity.payload);
    return {
      n: s.n || i + 1,
      step: s.step,
      ...(s.say ? {say: s.say} : {}),
      activity: {
        type,
        ...(s.activity.prompt ? {prompt: s.activity.prompt} : {}),
        payload,
        hints_count: Array.isArray(s.activity.hints) ? s.activity.hints.length : 0,
      },
    };
  });
  return {id: mission.id, band: mission.band, steps, voice_line_ids: Array.isArray(mission.voice_line_ids) ? mission.voice_line_ids : []};
}

export function stepOf(mission, n) {
  return (mission?.steps || []).find(s => (s.n || (mission.steps.indexOf(s) + 1)) === Number(n)) || null;
}

export function scoreStep(mission, n, response) {
  const step = stepOf(mission, n);
  if (!step) throw new Error('unknown_step');
  const ref = step.activity?.answer_key_ref;
  const key = ref ? mission.keys?.[ref] : step.activity?.keys;
  if (!key) throw new Error('missing_key');
  return scoreActivityV2(step.activity.type, key, response);
}

/** Resume: the first step without a correct answer; null when every step is done. */
export function resumeStep(mission, progressRows) {
  const done = new Set((progressRows || []).filter(r => r.correct).map(r => Number(r.step)));
  for (const [i, step] of (mission.steps || []).entries()) {
    const n = step.n || i + 1;
    if (!done.has(n)) return n;
  }
  return null;
}

/** Rung 1..4, never beyond the authored hints. Rung 4 is a worked sibling example, not this item's answer. */
export function hintFor(mission, n, used = 0) {
  const step = stepOf(mission, n);
  const hints = Array.isArray(step?.activity?.hints) ? step.activity.hints : [];
  if (!hints.length || used >= hints.length) return null;
  return {rung: Math.min(4, used + 1), text: hints[used]};
}

export {activityType};
