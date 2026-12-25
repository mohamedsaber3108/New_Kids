// VP-22 (steps 09 and 10): why an answer is right or wrong, and one more item like the one a child missed twice.
// `explain` and `explain_items` stay on the server: missionPublic sends named fields only. They are read here, after an answer.
import {loadedMissions, missionPublic, stepOf} from './runtime.mjs';

const LIMIT = 3; // a child reads at most three reasons at once
const firstSentence = text => (String(text).match(/^.*?[.!؟?](?=\s|$)/) || [String(text)])[0];
const bi = v => (v && typeof v.ar === 'string' && typeof v.en === 'string' ? v : null);

/** The ids a child put in the wrong box of a sort step. */
function misplaced(mission, step, response) {
  const bins = mission.keys?.[step.activity.answer_key_ref]?.solution?.bins;
  if (!bins || !response?.bins || typeof response.bins !== 'object') return [];
  const out = [];
  for (const [target, ids] of Object.entries(response.bins)) for (const id of Array.isArray(ids) ? ids : []) if (!(bins[target] || []).includes(id)) out.push(id);
  return out;
}

/** One short line after a right answer; the whole reason from the second wrong answer on; null before that. */
export function reasonFor(mission, n, {correct, attempts = 1, response} = {}) {
  const step = stepOf(mission, n);
  const explain = bi(step?.explain);
  if (!explain) return null;
  if (correct) return {ar: firstSentence(explain.ar), en: firstSentence(explain.en)};
  if (attempts < 2) return null;
  const items = step.activity.payload?.items || [];
  const wrong = misplaced(mission, step, response).slice(0, LIMIT).map(id => ({why: bi(step.explain_items?.[id]), text: bi(items.find(i => i.id === id)?.text)})).filter(x => x.why && x.text);
  if (!wrong.length) return explain;
  const clean = t => t.replace(/[.؟?!]+$/, '');
  return {ar: wrong.map(x => `«${clean(x.text.ar)}»: ${x.why.ar}`).join('\n'), en: wrong.map(x => `“${clean(x.text.en)}”: ${x.why.en}`).join('\n')};
}

/** A step of another mission with the same skill, the same kind of answer and another question. The same step always gets the same one. */
export function similarTo(mission, n) {
  const step = stepOf(mission, n), skill = mission.skill_ids?.length === 1 ? mission.skill_ids[0] : null;
  if (!skill || !['choose_one', 'true_false_why', 'odd_one_out'].includes(step?.activity?.type)) return null;
  const stem = step.activity.payload?.stem?.en, found = [];
  for (const m of loadedMissions()) {
    if (m.id === mission.id || m.level !== mission.level || m.skill_ids?.length !== 1 || m.skill_ids[0] !== skill) continue;
    for (const s of m.steps) if (s.activity.type === step.activity.type && s.activity.payload?.stem?.en !== stem) found.push({mission: m, n: s.n});
  }
  return found.length ? found[Number(n) % found.length] : null;
}

/** The public shape of that step: no key, no explanation. */
export function similarPublic(mission, n) {
  const other = similarTo(mission, n);
  if (!other) return null;
  const {activity, visual} = missionPublic(other.mission).steps.find(s => s.n === other.n);
  return {activity: {...activity, hints_count: 0}, ...(visual ? {visual} : {})};
}
