// T014 (P-34): load authored schema_version >= 2 missions. The factory writes this file; it starts empty.
import {readFileSync, readdirSync} from 'node:fs';
import {setMissionCatalog} from './runtime.mjs';
import {activityType, BATCH_3} from './registry.mjs';

/** A mission may only use activity types allowed for its band (the type's declared bands). Returns the first offending type or null. */
export function bandViolation(mission) {
  for (const step of mission?.steps || []) {
    const plugin = activityType(step?.activity?.type);
    if (plugin && typeof mission.band === 'string' && !plugin.bands.includes(mission.band)) return step.activity.type;
  }
  return null;
}

const sameText = (a, b) => String(a ?? '').replace(/\s+/g, ' ').trim() === String(b ?? '').replace(/\s+/g, ' ').trim();

/**
 * Authoring problems that the registry cannot see because it never has the payload and the key together.
 * A mission with any problem is not loaded. Returns a list of {step, problem}.
 */
export function missionProblems(mission) {
  const found = [];
  const add = (step, problem) => found.push({step: step?.n, problem});
  const violation = bandViolation(mission);
  if (violation) add(null, 'band_not_allowed:' + violation);
  for (const step of mission?.steps || []) {
    const type = step?.activity?.type;
    const payload = step?.activity?.payload;
    const key = step?.activity?.answer_key_ref ? mission.keys?.[step.activity.answer_key_ref] : step?.activity?.keys;
    // A puzzle with one right answer needs at least one authored hint, so a child is never stuck.
    if (BATCH_3.includes(type) && !(Array.isArray(step.activity.hints) && step.activity.hints.length >= 1)) add(step, 'hint_missing');
    if (['sentence_puzzle', 'argument_puzzle', 'equation_build', 'pattern_build'].includes(type) && key) {
      const palette = new Set((payload?.palette || []).map(p => p.id));
      for (const list of [key.solution, ...(Array.isArray(key.accepted_alternatives) ? key.accepted_alternatives : [])]) {
        if (!Array.isArray(list) || list.length !== payload?.slots || new Set(list).size !== list.length || !list.every(id => palette.has(id))) add(step, 'key_does_not_fit_payload');
      }
    }
    if (type === 'predict_output' && key) {
      const hidden = (Array.isArray(key.hidden_tests) ? key.hidden_tests : []).map(t => t?.expected).filter(x => typeof x === 'string');
      if (!hidden.length) add(step, 'key_without_expected_output');
      for (const t of payload?.visible_tests || []) if (hidden.some(x => sameText(x, t.expected))) add(step, 'visible_test_shows_the_answer');
    }
  }
  return found;
}

// VP-10: the missions built from the kit briefs live in one file per domain and level, in server/content/missions-v2/. They are loaded with the main file.
const DEFAULT_FILE = new URL('../../content/missions-v2.json', import.meta.url), DEFAULT_DIR = new URL('../../content/missions-v2/', import.meta.url);
// A caller that names its own file gets that file alone (a test, a trial); the folder is read with the default file.
export function loadMissionCatalog(file = DEFAULT_FILE, dir = file === DEFAULT_FILE ? DEFAULT_DIR : null) {
  let items = [];
  const read = f => { try { const parsed = JSON.parse(readFileSync(f, 'utf8')); return Array.isArray(parsed) ? parsed : []; } catch { return []; } };
  items = read(file);
  try { if (dir) for (const name of readdirSync(dir).filter(n => n.endsWith('.json')).sort()) items = items.concat(read(new URL(name, dir))); } catch { /* no folder yet */ }
  const v2 = items.filter(m => m && m.id && Number(m.schema_version) >= 2 && missionProblems(m).length === 0);
  setMissionCatalog(v2);
  return v2.length;
}
