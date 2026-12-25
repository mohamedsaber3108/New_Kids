// T019 (P-37): generated practice for a child. Two endpoints, behind the flag GENERATED_PRACTICE (OFF by default; with it OFF both answer 404):
//   GET  /api/learner/practice/next?skill=<skill id>       a public item (no key, no seed, no misconception)
//   POST /api/learner/practice/:itemToken/answer {optionId} (a choice) or {text} (a typed output) scored on the server; the generator says what an answer looks like; the answer is recorded as learning evidence
// A skill is served only by a generator that is switched on in the registry with a passing 10,000 seed run (the T018 gate). The client sends no seed and no
// difficulty. The item is made again from the stored seed when the answer comes, so the key is never stored.
import {randomBytes} from 'node:crypto';
import {GENERATOR_BY_ID, GENERATORS} from '../engines/generators/index.mjs';
import {nextDistinct, bandOfSkill, publicHash, layoutHash, RECENT_WINDOW} from '../engines/generators/framework.mjs';
import {learnerRating, applyGeneratedItemElo} from '../engines/elo-store.mjs';
import {targetItemRating} from '../engines/elo.mjs';

const SKILL = /^[a-z]+\.L\d\d\.s\d$/;
const OPEN_MS = 30 * 60 * 1000;          // an unanswered item is given again within this time
const ANSWER_MS = 6 * 60 * 60 * 1000;    // an answer later than this is refused: a forgotten token does not move the rating
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

/**
 * VP-16 (step 17, flag AZOUZ_MISTAKE): the option Azouz picks, always one that a known misconception of server/content/misconceptions.json leads to.
 * The item says "I made one mistake, can you find it?" and the child gives the right answer. It is a game: no learning evidence and no rating.
 */
function azouzOption(generator, item) {
  return (item.public.options || []).map(o => o.id).find(o => { const r = generator.check(item.key, o); return !r.correct && r.misconception_id; }) || null;
}

/** h: db, s, method, p, url, req, res, json, fail, body, limited, flagOn, generators, record, timeAllowed, now, practiceLimit (VP-3: items a day for this child, or null) */
export async function handlePracticeRoutes(h) {
  const {db, s, method, p, url, req, res, json, fail, body, limited, flagOn, generators, record, timeAllowed, now, practiceLimit} = h;
  const isNext = p === '/api/learner/practice/next';
  const answer = p.match(/^\/api\/learner\/practice\/([a-f0-9]{32})\/answer$/);
  if (!isNext && !answer) return false;
  res.setHeader('Cache-Control', 'no-store');
  if (!flagOn('GENERATED_PRACTICE')) return fail(res, 404, 'not_found'), true;
  if (!s) return fail(res, 401, 'sign_in_required'), true;
  if (!s.learner_id) return fail(res, 403, 'forbidden'), true;
  if (!timeAllowed(s.learner_id)) return fail(res, 403, 'learning_time_paused'), true;
  if (limited('practice:' + s.learner_id, 90)) return fail(res, 429, 'rate_limited'), true;
  const at = now(), dayIndex = Math.floor(Date.parse(at) / 86400000);

  if (isNext) {
    if (method !== 'GET') return false;
    const skillId = url.searchParams.get('skill') || '';
    if (!SKILL.test(skillId) || !bandOfSkill(skillId)) return fail(res, 400, 'invalid_skill'), true;
    const eligible = new Map(generators.eligible().filter(d => d.skills.includes(skillId)).map(d => [d.id, d]));
    const candidates = GENERATORS.filter(g => g.meta.playable && g.meta.skills.includes(skillId) && eligible.has(g.meta.id) && eligible.get(g.meta.id).version === g.meta.version);
    if (!candidates.length) return fail(res, 404, 'no_generator'), true;
    const band = bandOfSkill(skillId), game = url.searchParams.get('azouz') === '1';
    if (game && !flagOn('AZOUZ_MISTAKE')) return fail(res, 404, 'not_found'), true;
    // An item that was given and not answered is given again (a reload never makes a second item).
    const open = db.prepare('SELECT * FROM practice_items WHERE learner_id=? AND skill_id=? AND answered_at IS NULL AND created_at>=? AND (azouz IS NOT NULL)=? ORDER BY created_at DESC LIMIT 1').get(s.learner_id, skillId, new Date(Date.parse(at) - OPEN_MS).toISOString(), game ? 1 : 0);
    const openGen = open && candidates.find(g => g.meta.id === open.generator_id && g.meta.version === open.generator_version);
    if (openGen) {
      const item = openGen.generate({seed: open.seed, targetDifficulty: open.target, band, skillId});
      if (item && layoutHash(item) === open.layout_hash) return json(res, 200, {itemToken: open.token, skillId, item: item.public, ...(game ? {azouz: open.azouz} : {})}), true;
    }
    // VP-3: a free family (with payments open) gets a fixed number of new items a day. An item already given is never taken back, and an answer is always accepted.
    const cap = practiceLimit ? practiceLimit() : null;
    if (cap != null && db.prepare('SELECT COUNT(*) AS n FROM practice_items WHERE learner_id=? AND day_index=?').get(s.learner_id, dayIndex).n >= cap) return json(res, 403, {error: 'daily_limit', limit: cap}), true;
    const last = db.prepare('SELECT max(counter) AS c FROM practice_items WHERE learner_id=? AND skill_id=? AND day_index=?').get(s.learner_id, skillId, dayIndex).c;
    const counter = last === null ? 0 : last + 1;
    const generator = candidates[counter % candidates.length];
    const recent = new Set(db.prepare('SELECT public_hash FROM practice_items WHERE learner_id=? AND generator_id=? ORDER BY created_at DESC LIMIT ?').all(s.learner_id, generator.meta.id, RECENT_WINDOW).map(r => r.public_hash));
    const target = clamp(targetItemRating(learnerRating(db, s.learner_id, skillId)), generator.meta.difficulty.min, generator.meta.difficulty.max);
    let made;
    try { made = nextDistinct(generator, {learnerId: s.learner_id, skillId, dayIndex, counter, targetDifficulty: target, recent}); } catch { return fail(res, 503, 'practice_unavailable'), true; }
    const azouz = game ? azouzOption(generator, made.item) : null;
    if (game && !azouz) return fail(res, 404, 'no_generator'), true;
    const token = randomBytes(16).toString('hex');
    db.prepare('INSERT INTO practice_items(token,learner_id,skill_id,generator_id,generator_version,seed,target,difficulty,day_index,counter,public_hash,layout_hash,created_at,azouz) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(token, s.learner_id, skillId, generator.meta.id, generator.meta.version, made.seed, target, made.item.difficulty, dayIndex, made.counter, made.hash, layoutHash(made.item), at, azouz);
    return json(res, 200, {itemToken: token, skillId, item: made.item.public, ...(game ? {azouz} : {})}), true;
  }

  // ---- answer
  if (method !== 'POST') return false;
  const b = await body(req);
  if (!b || typeof b !== 'object' || Array.isArray(b)) return fail(res, 400, 'invalid_answer'), true;
  const row = db.prepare('SELECT * FROM practice_items WHERE token=? AND learner_id=?').get(answer[1], s.learner_id);
  if (!row) return fail(res, 404, 'not_found'), true;
  if (row.answered_at) return fail(res, 409, 'already_answered'), true;
  const generator = GENERATOR_BY_ID.get(row.generator_id);
  // An item is scored only while its generator is still switched on for that version, and only soon enough: a generator pulled for a defect stops scoring at once.
  const live = generators.eligible().some(d => d.id === row.generator_id && d.version === row.generator_version);
  if (!generator || !generator.meta.playable || generator.meta.version !== row.generator_version || !live || Date.parse(at) - Date.parse(row.created_at) > ANSWER_MS) return fail(res, 409, 'item_expired'), true;
  const item = generator.generate({seed: row.seed, targetDifficulty: row.target, band: bandOfSkill(row.skill_id), skillId: row.skill_id});
  if (!item || layoutHash(item) !== row.layout_hash || publicHash(item) !== row.public_hash) return fail(res, 409, 'item_expired'), true;
  const response = generator.parseAnswer(b);
  if (response === null || (item.public.options && !item.public.options.some(o => o.id === response))) return fail(res, 400, 'invalid_answer'), true;
  const result = generator.check(item.key, response);
  db.exec('BEGIN IMMEDIATE');
  try {
    const done = db.prepare('UPDATE practice_items SET answered_at=?, correct=?, misconception_id=? WHERE token=? AND answered_at IS NULL').run(at, result.correct ? 1 : 0, result.misconception_id || null, row.token);
    if (done.changes !== 1) { db.exec('ROLLBACK'); return fail(res, 409, 'already_answered'), true; }
    if (!row.azouz) record({
      learnerId: s.learner_id, verb: 'answered', objectType: 'activity', objectId: 'practice:' + row.generator_id, skillIds: [row.skill_id],
      score: result.correct ? 1 : 0, total: 1, success: result.correct ? 1 : 0, durationMs: Math.min(864e5, Math.max(0, Date.parse(at) - Date.parse(row.created_at))),
      source: 'generated_practice', contentVersion: 'gen-v' + row.generator_version, dedupeKey: 'practice:' + row.token,
    });
    if (!row.azouz) applyGeneratedItemElo(db, {learnerId: s.learner_id, skillId: row.skill_id, itemRating: row.difficulty, correct: result.correct});
    db.exec('COMMIT');
  } catch (e) { if (db.isTransaction) db.exec('ROLLBACK'); throw e; }
  return json(res, 200, {correct: result.correct}), true;
}
