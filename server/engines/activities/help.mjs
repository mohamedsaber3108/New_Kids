// VP-16 (step 16, flag HINT_LADDER): three stages of help. 1: the authored line that points to the idea. 2: a near example, which is another item of the
// same skill with its reason. 3: the full reason of this step and one like it to try. Only authored text is used: nothing is written by a model.
import {loadedMissions, stepOf, hintFor, missionPublic} from './runtime.mjs';
import {similarPublic} from './reason.mjs';

export const STAGES = 3;
const bi = v => (v && typeof v.ar === 'string' && typeof v.en === 'string' ? v : null);
const plain = s => ' ' + String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() + ' ';

/** The texts of the right choice of a step (none for an activity whose answer is an order or a pairing). */
export function rightTexts(mission, n) {
  const step = stepOf(mission, n), key = mission.keys?.[step?.activity?.answer_key_ref] || {};
  const ids = [...(key.correct_ids || []), ...(key.correct_id ? [key.correct_id] : []), ...(key.correct_why_id ? [key.correct_why_id] : [])], p = step?.activity?.payload || {};
  return [...(p.options || []), ...(p.why_options || [])].filter(o => ids.includes(o.id)).map(o => o.text);
}
/** True when a text says the right answer of the step in one of the two languages. */
export function givesAway(text, mission, n) {
  // "true" and "false" are ordinary words of a hint about conditions
  return rightTexts(mission, n).filter(t => !/^(true|false)$/i.test(t.en)).some(t => ['ar', 'en'].some(l => plain(text[l]).includes(plain(t[l]))));
}

/** Another item of the same skill with its reason: {stem, text, visual}. `turn` 0 is the near example, 1 is "another way". */
export function nearExample(mission, n, turn = 0) {
  const step = stepOf(mission, n), skill = mission.skill_ids?.length === 1 ? mission.skill_ids[0] : null;
  if (!skill || !step) return null;
  const own = step.activity.payload?.stem?.en, found = [], seen = new Set([own]);
  for (const m of loadedMissions()) {
    if (m.id === mission.id || m.level !== mission.level || m.skill_ids?.length !== 1 || m.skill_ids[0] !== skill) continue;
    for (const s of m.steps) {
      const stem = bi(s.activity.payload?.stem), text = bi(s.explain);
      if (s.activity.type !== 'choose_one' || !stem || !text || seen.has(stem.en)) continue;
      seen.add(stem.en);
      if (givesAway(stem, mission, n) || givesAway(text, mission, n)) continue;
      found.push({m, s, stem, text});
    }
  }
  // an example with a drawing comes first: a child sees the idea before reading it
  found.sort((a, b) => !!b.s.visual - !!a.s.visual);
  const hit = found[turn];
  if (!hit) return null;
  const visual = hit.s.visual && missionPublic(hit.m).steps.find(x => x.n === hit.s.n)?.visual;
  return {stem: hit.stem, text: hit.text, ...(visual ? {visual} : {})};
}

/** The stage after `used` stages, or null. The last one opens only after a try of the child. */
export function ladderFor(mission, n, used = 0, attempts = 0) {
  const step = stepOf(mission, n);
  if (!step || !hintFor(mission, n, 0) || used >= STAGES) return null;
  const more = {another: !!nearExample(mission, n, 1)};
  if (used === 0) return {...hintFor(mission, n, 0), stage: 'idea', ...more};
  if (used === 1) {
    const near = nearExample(mission, n);
    if (near) return {rung: 2, stage: 'example', text: near.text, stem: near.stem, ...(near.visual ? {visual: near.visual} : {}), ...more};
    const second = hintFor(mission, n, 1);
    return second ? {...second, stage: 'idea', ...more} : null;
  }
  const why = bi(step.explain);
  if (!attempts || !why) return {rung: null, text: null, tryFirst: !!why && !attempts};
  return {rung: 3, stage: 'reason', text: why, similar: similarPublic(mission, n), ...more};
}
