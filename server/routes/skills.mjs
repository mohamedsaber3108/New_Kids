// T003 (P-03): GET /api/skills/map. The skill graph with the learner's state.
// Until the mastery engine (T006) fills the state, a skill is LEARNING when the child has at least one
// answered or completed event for it, and NOT_STARTED otherwise (a hint alone does not count). Nothing here claims
// a skill is mastered.
//
// The links from content to skills are coarse (see docs/execution/plans/T003.md): the response says so.

/** Skill ids that the child has worked on (answered or completed events), with how many events each. */
// shortcut: reads every such event of the child on each call; add an index or a summary table when children have thousands of events.
export function skillEvidence(db, learnerId) {
  const counts = new Map();
  for (const row of db.prepare('SELECT skill_ids FROM learning_events WHERE learner_id=? AND skill_ids IS NOT NULL AND verb IN (\'answered\',\'completed\')').all(learnerId)) {
    let ids = [];
    try { ids = JSON.parse(row.skill_ids); } catch { ids = []; }
    if (!Array.isArray(ids)) ids = [];
    for (const id of new Set(ids)) counts.set(id, (counts.get(id) || 0) + 1);
  }
  return counts;
}

const bandOf = text => { try { const list = JSON.parse(text); return Array.isArray(list) ? list[0] ?? null : null; } catch { return null; } };

export const MAPPING_NOTE = 'The links from content to skills are approximate. Content made for all ages uses the same few question templates at every age, so a skill shown as LEARNING means the child worked on an item linked to it, not that the child learned it. evidenceCount counts answered and completed events, so a mission played in a session counts once per answer plus once for the end. Most skills have no content yet.';

import {masteryRecords, learnerView, guardianView} from '../engines/mastery-store.mjs';
import {dueSkillIds} from '../engines/review-store.mjs';
import {stateOf} from '../engines/mastery-skill.mjs';

/**
 * T006: `mastery` is the state word from the skill mastery engine (blueprint 10.3). A learner gets the word only;
 * a guardian also gets a rounded confidence band. No p value is ever sent. `state` keeps its T003 meaning.
 */
export function skillMap(db, learnerId, {viewer = 'learner', now = () => new Date()} = {}) {
  const prerequisites = new Map();
  for (const r of db.prepare('SELECT skill_id,requires_id FROM skill_prerequisites WHERE skill_id IN (SELECT id FROM skills WHERE retired_at IS NULL) AND requires_id IN (SELECT id FROM skills WHERE retired_at IS NULL) ORDER BY skill_id,requires_id').all()) {
    if (!prerequisites.has(r.skill_id)) prerequisites.set(r.skill_id, []);
    prerequisites.get(r.skill_id).push(r.requires_id);
  }
  const evidence = learnerId ? skillEvidence(db, learnerId) : null;
  const records = learnerId ? masteryRecords(db, learnerId) : null;
  // T008: a skill mastered before whose FSRS review is due reads NEEDS_REVIEW
  if (records) for (const id of dueSkillIds(db, learnerId, now())) if (records[id]?.everMastered) records[id] = {...records[id], state: stateOf({...records[id], reviewDue: true})};
  const view = viewer === 'guardian' ? guardianView : learnerView;
  const skills = db.prepare('SELECT id,pillar,world,name_ar,name_en,bands,level,framework_ref FROM skills WHERE retired_at IS NULL ORDER BY pillar,level,id').all().map(s => ({
    id: s.id, pillar: s.pillar, world: s.world, band: bandOf(s.bands), level: s.level,
    nameAr: s.name_ar, nameEn: s.name_en, frameworkRef: s.framework_ref, prerequisites: prerequisites.get(s.id) || [],
    ...(evidence ? {state: evidence.has(s.id) ? 'LEARNING' : 'NOT_STARTED', evidenceCount: evidence.get(s.id) || 0} : {}),
    ...(records ? (viewer === 'guardian' ? {mastery: view(records[s.id]).state, confidence: view(records[s.id]).confidence} : {mastery: view(records[s.id]).state}) : {}),
  }));
  const summary = evidence ? {
    learning: skills.filter(s => s.state === 'LEARNING').length,
    notStarted: skills.filter(s => s.state === 'NOT_STARTED').length,
    total: skills.length,
  } : {total: skills.length};
  return {skills, summary, stateSource: evidence ? 'events' : null, mapping: {quality: 'approximate', note: MAPPING_NOTE}};
}

/** Returns true when the request was handled. `h` carries the shared helpers from server/app.mjs. */
export async function handleSkillRoutes(h) {
  const {db, s, method, p, url, res, json, fail, requireRole, linked} = h;
  if (method === 'GET' && p === '/api/skills/map') {
    if (!requireRole(res, s, ['LEARNER', 'GUARDIAN', 'ADMIN'])) return true;
    const askedAll = url.searchParams.getAll('learnerId');
    if (askedAll.length > 1) return fail(res, 400, 'repeated_parameter'), true;
    const asked = askedAll.length ? askedAll[0] : null;
    if (s.learner_id) {
      if (asked && asked !== s.learner_id) return fail(res, 403, 'learner_not_linked'), true;
      return json(res, 200, skillMap(db, s.learner_id)), true;
    }
    if (s.role === 'GUARDIAN') {
      if (!asked) return fail(res, 400, 'learner_required'), true;
      if (!linked(res, s, asked)) return true;
      return json(res, 200, skillMap(db, asked, {viewer: 'guardian'})), true;
    }
    return json(res, 200, skillMap(db, null)), true; // ADMIN: the graph only, no child's state
  }
  return false;
}
