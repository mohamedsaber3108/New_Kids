// VP-8: what the owner and the content team see of the content, without a child account.
//   GET  /api/admin/curriculum/dashboard                  counts by world, level, band, kind, activity type and status, and the gaps
//   GET  /api/admin/preview/missions/:id?band=A|B|C|D     the public view of any playable mission (the band only changes how the player draws it)
//   POST /api/admin/preview/missions/:id/steps/:n/answer  {response, hintsUsed} -> scored on the server, nothing stored, no event
//   POST /api/admin/preview/hint                          {mission_id, step, used} -> the next hint
// Staff only (the permission gate maps these to catalog.read). A preview never writes: no progress row, no learning event, no cookie.
import {getMission, isV2, missionPublic, scoreStep, hintFor, stepOf, loadedMissions} from '../engines/activities/runtime.mjs';
import {FEEDBACK} from './trial.mjs';
import {STATUSES, LEVELS_PER_DOMAIN, isDomain} from '../content/curriculum/catalog.mjs';

const BANDS = ['A', 'B', 'C', 'D'];
const DOMAINS = ['ai', 'code', 'eng', 'ent', 'ct', 'math', 'life'];
const zero = () => Object.fromEntries(STATUSES.map(x => [x, 0]));

export function contentDashboard(db) {
  const rows = db.prepare('SELECT domain, level, band, kind, slot, status, count(*) AS n FROM catalog_missions GROUP BY domain, level, band, kind, slot, status').all();
  const byStatus = zero(), byBand = {}, byKind = {}, byWorld = new Map(), levels = new Map();
  for (const r of rows) {
    byStatus[r.status] += r.n;
    const band = (byBand[r.band] ||= {total: 0, ...zero()}); band.total += r.n; band[r.status] += r.n;
    const kind = (byKind[r.slot] ||= {total: 0, ...zero()}); kind.total += r.n; kind[r.status] += r.n;
    const w = byWorld.get(r.domain) || {domain: r.domain, total: 0, ...zero()}; w.total += r.n; w[r.status] += r.n; byWorld.set(r.domain, w);
    const key = r.domain + ':' + r.level; const l = levels.get(key) || {domain: r.domain, level: r.level, total: 0, published: 0}; l.total += r.n; if (r.status === 'published') l.published += r.n; levels.set(key, l);
  }
  const total = Object.values(byStatus).reduce((a, b) => a + b, 0);
  // the activity types of the missions a child can play now (every step counts once)
  const byActivityType = {};
  let steps = 0;
  for (const m of loadedMissions().filter(isV2)) for (const st of m.steps) { const t = st.activity?.type || 'unknown'; byActivityType[t] = (byActivityType[t] || 0) + 1; steps++; }
  const worlds = DOMAINS.filter(d => byWorld.has(d)).map(d => {
    const mine = [...levels.values()].filter(l => l.domain === d).sort((a, b) => a.level - b.level);
    const empty = mine.filter(l => l.published === 0);
    const done = mine.filter(l => l.total > 0 && l.published === l.total);
    return {...byWorld.get(d), levels: mine.length, levelsComplete: done.length, levelsEmpty: empty.length, nextLevel: empty.length ? empty[0].level : null};
  });
  const emptyLevels = worlds.reduce((n, w) => n + w.levelsEmpty, 0);
  return {
    total, published: byStatus.published, byStatus, byBand, byKind, byActivityType, steps, worlds,
    gaps: {levelsEmpty: emptyLevels, levelsTotal: worlds.reduce((n, w) => n + w.levels, 0), nextPerWorld: worlds.filter(w => w.nextLevel).map(w => ({domain: w.domain, level: w.nextLevel}))},
  };
}

/** h: db, s, method, p, url, req, res, json, fail, body, requireRole, limited */
export async function handleContentAdminRoutes(h) {
  const {db, s, method, p, url, req, res, json, fail, body, requireRole, limited} = h;
  if (p !== '/api/admin/curriculum/dashboard' && !p.startsWith('/api/admin/preview/')) return false;
  if (!requireRole(res, s, ['ADMIN'])) return true;
  res.setHeader('Cache-Control', 'no-store');
  if (limited('content-admin:' + s.user_id, 600)) return fail(res, 429, 'rate_limited'), true;

  if (p === '/api/admin/curriculum/dashboard') {
    if (method !== 'GET') return fail(res, 405, 'method_not_allowed'), true;
    return json(res, 200, contentDashboard(db)), true;
  }

  if (method === 'POST' && p === '/api/admin/preview/hint') {
    const b = await body(req);
    const mission = getMission(b?.mission_id);
    if (!mission || !isV2(mission)) return fail(res, 404, 'mission_not_found'), true;
    const stepN = Number(b.step), used = Number(b.used);
    if (!Number.isInteger(stepN) || !stepOf(mission, stepN)) return fail(res, 400, 'invalid_step'), true;
    if (!Number.isInteger(used) || used < 0 || used > 4) return fail(res, 400, 'invalid_hint_count'), true;
    return json(res, 200, hintFor(mission, stepN, used) || {rung: null, text: null}), true;
  }

  const match = p.match(/^\/api\/admin\/preview\/missions\/([^/]+)(?:\/steps\/(\d+)\/(answer))?$/);
  if (!match) return fail(res, 404, 'not_found'), true;
  const mission = getMission(match[1]);
  if (!mission || !isV2(mission)) return fail(res, 404, 'mission_not_found'), true;

  if (method === 'GET' && !match[2]) {
    const asked = url.searchParams.get('band');
    if (asked !== null && !BANDS.includes(asked)) return fail(res, 400, 'invalid_band'), true;
    let pub;
    try { pub = missionPublic(mission); } catch { return fail(res, 422, 'mission_not_supported'), true; }
    return json(res, 200, {mission: {...pub, band: asked || pub.band}, title: mission.title, ownBand: mission.band, level: mission.level, domain: mission.domain}), true;
  }

  if (method === 'POST' && match[2]) {
    const stepN = Number(match[2]);
    if (!stepOf(mission, stepN)) return fail(res, 400, 'invalid_step'), true;
    const b = await body(req);
    if (!b || typeof b !== 'object' || !('response' in b)) return fail(res, 400, 'invalid_response'), true;
    const hintsUsed = Number.isInteger(b.hintsUsed) && b.hintsUsed >= 0 && b.hintsUsed <= 4 ? b.hintsUsed : 0;
    let result;
    try { result = scoreStep(mission, stepN, b.response, hintsUsed); } catch (e) {
      if (e.message === 'missing_key') return fail(res, 422, 'mission_key_missing'), true;
      if (e.message === 'invalid_response') return fail(res, 400, 'invalid_response'), true;
      return fail(res, 400, 'invalid_step'), true;
    }
    const after = mission.steps.map(x => x.n).filter(n => n > stepN);
    return json(res, 200, {correct: result.correct, feedback_state: result.feedback_state, feedback: FEEDBACK[result.feedback_state], next_hint_available: !!hintFor(mission, stepN, hintsUsed), resume: result.correct ? (after.length ? after[0] : null) : stepN}), true;
  }
  return fail(res, 405, 'method_not_allowed'), true;
}

export {isDomain, LEVELS_PER_DOMAIN};
