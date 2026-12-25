// T019 (P-37): generated practice for a child. Flag OFF = 404; learner only; no key or seed in any response; scoring on the server; the answer is learning
// evidence (event, mastery, Elo); one answer per item; another child cannot answer; a reload gives the same item; time limits and the rate limit apply.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {startAdminApp} from './admin-test-kit.mjs';
import {REQUIRED_SEEDS} from '../server/engines/generators/generator-registry.mjs';
import {GENERATOR_BY_ID} from '../server/engines/generators/index.mjs';
import {bandOfSkill} from '../server/engines/generators/framework.mjs';

const SKILL = 'math.L05.s2', GEN = 'gen.math.mult_arrays';
const switchOn = (t, id = GEN) => {
  t.app.generators.recordPropertyRun(id, {version: 1, seeds: REQUIRED_SEEDS, passed: true}, 'runner');
  t.app.generators.setEnabled(id, true, {actor: 'owner', reason: 'tests are green, go'});
};
const next = (t, who, skill = SKILL) => t.call('/api/learner/practice/next?skill=' + encodeURIComponent(skill), {cookie: who.learner});
const answer = (t, who, token, body) => t.call('/api/learner/practice/' + token + '/answer', {method: 'POST', cookie: who.learner, body});
/** The letter of the right option, found the way the server does: the same seed, the same item (the test reads the database, the child cannot). */
const rightLetter = (t, token) => {
  const row = t.app.db.prepare('SELECT * FROM practice_items WHERE token=?').get(token), g = GENERATOR_BY_ID.get(row.generator_id);
  const item = g.generate({seed: row.seed, targetDifficulty: row.target, band: bandOfSkill(row.skill_id), skillId: row.skill_id});
  return {right: item.key.correct_ids[0], wrong: item.public.options.find(o => o.id !== item.key.correct_ids[0]).id, item};
};

test('the flag is OFF by default: both endpoints answer 404, even for a signed-in child', async () => {
  const t = await startAdminApp();
  try {
    switchOn(t);
    const kid = t.mintLearner();
    assert.equal(t.app.db.prepare("SELECT enabled FROM feature_flags WHERE key='GENERATED_PRACTICE'").get().enabled, 0);
    assert.equal((await next(t, kid)).status, 404);
    assert.equal((await answer(t, kid, 'a'.repeat(32), {optionId: 'a'})).status, 404);
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM practice_items').get().n, 0);
  } finally { await t.stop(); }
});

test('learner only: no session 401, a guardian or staff 403; and a skill nobody serves is 404', async () => {
  const t = await startAdminApp();
  try {
    t.flag('GENERATED_PRACTICE', true); switchOn(t);
    const kid = t.mintLearner();
    assert.equal((await t.call('/api/learner/practice/next?skill=' + SKILL)).status, 401);
    assert.equal((await t.call('/api/learner/practice/next?skill=' + SKILL, {cookie: kid.guardian})).status, 403);
    assert.equal((await t.call('/api/learner/practice/next?skill=' + SKILL, {cookie: await t.staff('ADMIN')})).status, 403);
    assert.equal((await t.call('/api/learner/practice/' + 'a'.repeat(32) + '/answer', {method: 'POST', body: {optionId: 'a'}})).status, 401);
    assert.equal((await answer(t, {learner: kid.guardian}, 'a'.repeat(32), {optionId: 'a'})).status, 403);
    for (const bad of ['', 'math', 'math.L99.s9', 'math.L05.s9', '../../etc', 'math.L05.s2%00', 'MATH.L05.s2']) assert.equal((await next(t, kid, bad)).status, 400, JSON.stringify(bad));
    assert.equal((await t.call('/api/learner/practice/next', {cookie: kid.learner})).status, 400);
    assert.equal((await next(t, kid, 'math.L01.s1')).status, 404, 'no generator serves this skill');
    assert.equal((await next(t, kid, 'math.L09.s2')).status, 404, 'a generator exists but is not switched on');
    assert.equal((await t.call('/api/learner/practice/next?skill=' + SKILL, {method: 'POST', cookie: kid.learner, body: {}})).status, 404, 'POST on next');
  } finally { await t.stop(); }
});

test('a generator that is not switched on, or that has no passing run, is never served', async () => {
  const t = await startAdminApp();
  try {
    t.flag('GENERATED_PRACTICE', true);
    const kid = t.mintLearner();
    assert.equal((await next(t, kid)).status, 404, 'not run, not on');
    t.app.generators.recordPropertyRun(GEN, {version: 1, seeds: REQUIRED_SEEDS, passed: true}, 'runner');
    assert.equal((await next(t, kid)).status, 404, 'passing but not switched on by a person');
    t.app.generators.setEnabled(GEN, true, {actor: 'owner', reason: 'tests are green, go'});
    assert.equal((await next(t, kid)).status, 200);
    t.app.generators.setEnabled(GEN, false, {actor: 'owner', reason: 'pulled for a fix'});
    assert.equal((await next(t, kid)).status, 404, 'switched off again');
  } finally { await t.stop(); }
});

test('the response holds the public item only: no key, no seed, no misconception, no difficulty, no generator id; the headers forbid caching', async () => {
  const t = await startAdminApp();
  try {
    t.flag('GENERATED_PRACTICE', true); switchOn(t);
    const kid = t.mintLearner();
    const r = await next(t, kid);
    assert.equal(r.status, 200);
    assert.deepEqual(Object.keys(r.data).sort(), ['item', 'itemToken', 'skillId']);
    assert.match(r.data.itemToken, /^[a-f0-9]{32}$/);
    assert.equal(r.data.skillId, SKILL);
    assert.equal(r.data.item.type, 'choose_one');
    assert.equal(r.headers.get('cache-control'), 'no-store');
    const row = t.app.db.prepare('SELECT * FROM practice_items WHERE token=?').get(r.data.itemToken);
    const text = JSON.stringify(r.data);
    for (const secret of [row.seed, row.generator_id, 'misconception', 'correct', 'canon', 'params', 'distractor', 'difficulty', 'mult_arrays']) assert.ok(!text.toLowerCase().includes(secret.toLowerCase()), secret);
    assert.deepEqual(Object.keys(row).sort(), ['answered_at', 'azouz', 'correct', 'counter', 'created_at', 'day_index', 'difficulty', 'generator_id', 'generator_version', 'layout_hash', 'learner_id', 'misconception_id', 'public_hash', 'seed', 'skill_id', 'target', 'token'], 'the key is not stored');
  } finally { await t.stop(); }
});

test('a right answer: scored on the server, recorded as an event, the rating of the skill moves up, the response says only correct', async () => {
  const t = await startAdminApp();
  try {
    t.flag('GENERATED_PRACTICE', true); switchOn(t);
    const kid = t.mintLearner();
    const q = (await next(t, kid)).data, {right} = rightLetter(t, q.itemToken);
    const before = t.app.db.prepare('SELECT rating FROM elo_learner_skills WHERE learner_id=? AND skill_id=?').get(kid.learnerId, SKILL)?.rating ?? null;
    const a = await answer(t, kid, q.itemToken, {optionId: right});
    assert.equal(a.status, 200); assert.deepEqual(a.data, {correct: true});
    const row = t.app.db.prepare('SELECT * FROM practice_items WHERE token=?').get(q.itemToken);
    assert.equal(row.correct, 1); assert.equal(row.misconception_id, null); assert.ok(row.answered_at);
    const ev = t.app.db.prepare('SELECT * FROM learning_events WHERE learner_id=?').all(kid.learnerId);
    assert.equal(ev.length, 1);
    assert.deepEqual([ev[0].verb, ev[0].object_type, ev[0].object_id, ev[0].source, ev[0].success, ev[0].score, ev[0].total], ['answered', 'activity', 'practice:' + GEN, 'generated_practice', 1, 1, 1]);
    assert.equal(JSON.parse(ev[0].skill_ids)[0], SKILL);
    assert.equal(ev[0].dedupe_key, 'practice:' + q.itemToken);
    const after = t.app.db.prepare('SELECT rating FROM elo_learner_skills WHERE learner_id=? AND skill_id=?').get(kid.learnerId, SKILL).rating;
    assert.ok(before === null || after > before, 'the rating went up: ' + before + ' -> ' + after);
    const mastery = t.app.db.prepare('SELECT evidence_count FROM skill_mastery WHERE learner_id=? AND skill_id=?').get(kid.learnerId, SKILL);
    assert.ok(mastery && mastery.evidence_count >= 1, 'mastery evidence was written by the server');
  } finally { await t.stop(); }
});

test('a wrong answer: scored wrong, the misconception is kept on the server only, the rating goes down, the child learns nothing about the right letter', async () => {
  const t = await startAdminApp();
  try {
    t.flag('GENERATED_PRACTICE', true); switchOn(t);
    const kid = t.mintLearner();
    const q = (await next(t, kid)).data, {wrong, right} = rightLetter(t, q.itemToken);
    const before = t.app.db.prepare('SELECT rating FROM elo_learner_skills WHERE learner_id=? AND skill_id=?').get(kid.learnerId, SKILL)?.rating ?? null;
    const a = await answer(t, kid, q.itemToken, {optionId: wrong});
    assert.equal(a.status, 200); assert.deepEqual(a.data, {correct: false});
    assert.ok(!JSON.stringify(a.data).includes(right + '"'));
    const row = t.app.db.prepare('SELECT correct, misconception_id FROM practice_items WHERE token=?').get(q.itemToken);
    assert.equal(row.correct, 0); assert.match(row.misconception_id, /^[a-z]+_[a-z0-9_]+$/);
    const ev = t.app.db.prepare('SELECT success, score FROM learning_events WHERE learner_id=?').get(kid.learnerId);
    assert.deepEqual([ev.success, ev.score], [0, 0]);
    const after = t.app.db.prepare('SELECT rating FROM elo_learner_skills WHERE learner_id=? AND skill_id=?').get(kid.learnerId, SKILL).rating;
    assert.ok(before === null || after < before);
  } finally { await t.stop(); }
});

test('one answer per item: a second answer is 409 and changes nothing; a bad body is 400; a letter that is not an option is 400; an unknown token is 404', async () => {
  const t = await startAdminApp();
  try {
    t.flag('GENERATED_PRACTICE', true); switchOn(t);
    const kid = t.mintLearner();
    const q = (await next(t, kid)).data, {right, item} = rightLetter(t, q.itemToken);
    for (const bad of [{}, {optionId: 5}, {optionId: ''}, {optionId: 'z'}, {optionId: 'ab'}, {optionId: ['a']}, {optionId: null}, {option: 'a'}]) assert.equal((await answer(t, kid, q.itemToken, bad)).status, 400, JSON.stringify(bad));
    const missing = 'abcde'.split('').find(l => !item.public.options.some(o => o.id === l));
    if (missing) assert.equal((await answer(t, kid, q.itemToken, {optionId: missing})).status, 400, 'a letter this item does not have');
    assert.equal(t.app.db.prepare('SELECT answered_at FROM practice_items WHERE token=?').get(q.itemToken).answered_at, null, 'bad bodies do not close the item');
    assert.equal((await answer(t, kid, 'f'.repeat(32), {optionId: right})).status, 404);
    assert.equal((await t.call('/api/learner/practice/not-a-token/answer', {method: 'POST', cookie: kid.learner, body: {optionId: 'a'}})).status, 404);
    assert.equal((await answer(t, kid, q.itemToken, {optionId: right})).status, 200);
    assert.equal((await answer(t, kid, q.itemToken, {optionId: right})).status, 409);
    assert.equal((await answer(t, kid, q.itemToken, {optionId: item.public.options.find(o => o.id !== right).id})).status, 409);
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM learning_events WHERE learner_id=?').get(kid.learnerId).n, 1, 'one event only');
    assert.equal(t.app.db.prepare('SELECT correct FROM practice_items WHERE token=?').get(q.itemToken).correct, 1, 'the first answer stands');
    const noOrigin = await t.call('/api/learner/practice/' + q.itemToken + '/answer', {method: 'POST', cookie: kid.learner, body: {optionId: right}, origin: 'https://evil.example'});
    assert.ok([403, 409].includes(noOrigin.status), 'a foreign origin never scores: ' + noOrigin.status);
  } finally { await t.stop(); }
});

test("another child's token is 404 and does not score; a guardian's session cannot answer", async () => {
  const t = await startAdminApp();
  try {
    t.flag('GENERATED_PRACTICE', true); switchOn(t);
    const a = t.mintLearner(), b = t.mintLearner();
    const q = (await next(t, a)).data, {right} = rightLetter(t, q.itemToken);
    assert.equal((await answer(t, b, q.itemToken, {optionId: right})).status, 404);
    assert.equal((await answer(t, {learner: a.guardian}, q.itemToken, {optionId: right})).status, 403);
    assert.equal(t.app.db.prepare('SELECT answered_at FROM practice_items WHERE token=?').get(q.itemToken).answered_at, null);
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM learning_events').get().n, 0);
    assert.equal((await answer(t, a, q.itemToken, {optionId: right})).status, 200);
  } finally { await t.stop(); }
});

test('a reload gives the same open item; after the answer the next item is different; one child never gets a repeat in 30 items', async () => {
  const t = await startAdminApp();
  try {
    t.flag('GENERATED_PRACTICE', true); switchOn(t);
    const kid = t.mintLearner();
    const first = (await next(t, kid)).data, again = (await next(t, kid)).data;
    assert.deepEqual(again, first);
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM practice_items').get().n, 1);
    const seen = new Set();
    let cur = first;
    for (let i = 0; i < 30; i++) {
      const row = t.app.db.prepare('SELECT public_hash FROM practice_items WHERE token=?').get(cur.itemToken);
      assert.ok(!seen.has(row.public_hash), 'repeat at ' + i); seen.add(row.public_hash);
      assert.equal((await answer(t, kid, cur.itemToken, {optionId: rightLetter(t, cur.itemToken).right})).status, 200);
      cur = (await next(t, kid)).data;
    }
    assert.equal(seen.size, 30);
    const counters = t.app.db.prepare('SELECT counter FROM practice_items ORDER BY created_at, counter').all().map(r => r.counter);
    assert.equal(new Set(counters).size, counters.length, 'every item has its own counter');
  } finally { await t.stop(); }
});

test('two children get different items for the same skill and day (the seed holds the child id)', async () => {
  const t = await startAdminApp();
  try {
    t.flag('GENERATED_PRACTICE', true); switchOn(t);
    const a = t.mintLearner(), b = t.mintLearner();
    await next(t, a); await next(t, b);
    const seeds = t.app.db.prepare('SELECT seed FROM practice_items').all().map(r => r.seed);
    assert.equal(seeds.length, 2); assert.notEqual(seeds[0], seeds[1]);
  } finally { await t.stop(); }
});

test('the difficulty follows the child: after right answers the target goes up', async () => {
  const t = await startAdminApp();
  try {
    t.flag('GENERATED_PRACTICE', true); switchOn(t);
    const kid = t.mintLearner();
    let cur = (await next(t, kid)).data;
    for (let i = 0; i < 25; i++) { await answer(t, kid, cur.itemToken, {optionId: rightLetter(t, cur.itemToken).right}); cur = (await next(t, kid)).data; }
    const targets = t.app.db.prepare('SELECT target FROM practice_items ORDER BY created_at, counter').all().map(r => r.target);
    assert.ok(targets.at(-1) > targets[0], targets[0] + ' -> ' + targets.at(-1));
    assert.ok(targets.every(x => x >= 400 && x <= 1300), 'the target stays inside the generator range');
  } finally { await t.stop(); }
});

test('the learning time limits apply: a child who is out of time gets 403 on both endpoints', async () => {
  const t = await startAdminApp();
  try {
    t.flag('GENERATED_PRACTICE', true); switchOn(t);
    const kid = t.mintLearner();
    const q = (await next(t, kid)).data;
    t.app.db.prepare('INSERT INTO learner_time_limits(learner_id,daily_minutes,weekly_minutes,bedtime_hour,updated_at) VALUES(?,?,?,?,?)').run(kid.learnerId, 10, 30, 0, new Date().toISOString());
    const r = await next(t, kid);
    assert.equal(r.status, 403); assert.equal(r.data.error, 'learning_time_paused');
    assert.equal((await answer(t, kid, q.itemToken, {optionId: 'a'})).status, 403);
  } finally { await t.stop(); }
});

test('the rate limit: the 91st call in a minute is 429, and another child is not affected', async () => {
  const t = await startAdminApp();
  try {
    t.flag('GENERATED_PRACTICE', true); switchOn(t);
    const a = t.mintLearner(), b = t.mintLearner();
    let last = 0;
    for (let i = 0; i < 91; i++) last = (await next(t, a)).status;
    assert.equal(last, 429);
    assert.equal((await next(t, b)).status, 200);
  } finally { await t.stop(); }
});

test('when the generator version changes the open item is expired, not mis-scored', async () => {
  const t = await startAdminApp();
  try {
    t.flag('GENERATED_PRACTICE', true); switchOn(t);
    const kid = t.mintLearner();
    const q = (await next(t, kid)).data;
    t.app.db.prepare('UPDATE practice_items SET generator_version=2 WHERE token=?').run(q.itemToken);
    assert.equal((await answer(t, kid, q.itemToken, {optionId: 'a'})).status, 409);
    t.app.db.prepare('UPDATE practice_items SET generator_version=1, public_hash=? WHERE token=?').run('0'.repeat(32), q.itemToken);
    const r = await answer(t, kid, q.itemToken, {optionId: 'a'});
    assert.equal(r.status, 409); assert.equal(r.data.error, 'item_expired');
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM learning_events').get().n, 0);
  } finally { await t.stop(); }
});

test('deleting a child removes the practice items with it (data rights)', async () => {
  const t = await startAdminApp();
  try {
    t.flag('GENERATED_PRACTICE', true); switchOn(t);
    const kid = t.mintLearner();
    await next(t, kid);
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM practice_items WHERE learner_id=?').get(kid.learnerId).n, 1);
    t.app.db.prepare('DELETE FROM learners WHERE id=?').run(kid.learnerId);
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM practice_items').get().n, 0);
  } finally { await t.stop(); }
});

test('a generator switched off after the item was given stops scoring it: 409, no event, no rating change', async () => {
  const t = await startAdminApp();
  try {
    t.flag('GENERATED_PRACTICE', true); switchOn(t);
    const kid = t.mintLearner();
    const q = (await next(t, kid)).data, {right} = rightLetter(t, q.itemToken);
    t.app.generators.setEnabled(GEN, false, {actor: 'owner', reason: 'pulled for a defect'});
    const r = await answer(t, kid, q.itemToken, {optionId: right});
    assert.equal(r.status, 409); assert.equal(r.data.error, 'item_expired');
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM learning_events').get().n, 0);
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM elo_learner_skills').get().n, 0);
    assert.equal(t.app.db.prepare('SELECT answered_at FROM practice_items WHERE token=?').get(q.itemToken).answered_at, null);
  } finally { await t.stop(); }
});

test('an item older than 6 hours is not scored (a forgotten token does not move the rating); the open item is not re-served after 30 minutes', async () => {
  const t = await startAdminApp();
  try {
    t.flag('GENERATED_PRACTICE', true); switchOn(t);
    const kid = t.mintLearner();
    const q = (await next(t, kid)).data, {right} = rightLetter(t, q.itemToken);
    const ago = ms => new Date(Date.now() - ms).toISOString();
    t.app.db.prepare('UPDATE practice_items SET created_at=? WHERE token=?').run(ago(40 * 60 * 1000), q.itemToken);
    const fresh = (await next(t, kid)).data;
    assert.notEqual(fresh.itemToken, q.itemToken, 'after 30 minutes a new item is made');
    t.app.db.prepare('UPDATE practice_items SET created_at=? WHERE token=?').run(ago(7 * 3600 * 1000), q.itemToken);
    const r = await answer(t, kid, q.itemToken, {optionId: right});
    assert.equal(r.status, 409); assert.equal(r.data.error, 'item_expired');
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM learning_events').get().n, 0);
    t.app.db.prepare('UPDATE practice_items SET created_at=? WHERE token=?').run(ago(5 * 3600 * 1000), q.itemToken);
    assert.equal((await answer(t, kid, q.itemToken, {optionId: right})).status, 200, 'inside 6 hours it still scores');
  } finally { await t.stop(); }
});

test('the letters are checked too: if the stored layout no longer matches the item made from the seed, the answer is refused', async () => {
  const t = await startAdminApp();
  try {
    t.flag('GENERATED_PRACTICE', true); switchOn(t);
    const kid = t.mintLearner();
    const q = (await next(t, kid)).data, {right} = rightLetter(t, q.itemToken);
    t.app.db.prepare('UPDATE practice_items SET layout_hash=? WHERE token=?').run('0'.repeat(32), q.itemToken);
    const r = await answer(t, kid, q.itemToken, {optionId: right});
    assert.equal(r.status, 409); assert.equal(r.data.error, 'item_expired');
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM learning_events').get().n, 0);
  } finally { await t.stop(); }
});

test('every response says no-store and uses the error envelope, also 401, 403, 404 and 429', async () => {
  const t = await startAdminApp();
  try {
    const kid = t.mintLearner();
    const off = await next(t, kid);
    assert.equal(off.status, 404); assert.equal(off.headers.get('cache-control'), 'no-store'); assert.equal(typeof off.data.error, 'string');
    t.flag('GENERATED_PRACTICE', true); switchOn(t);
    const anon = await t.call('/api/learner/practice/next?skill=' + SKILL);
    assert.equal(anon.status, 401); assert.equal(anon.headers.get('cache-control'), 'no-store'); assert.equal(typeof anon.data.error, 'string');
    const guardian = await t.call('/api/learner/practice/next?skill=' + SKILL, {cookie: kid.guardian});
    assert.equal(guardian.headers.get('cache-control'), 'no-store');
    assert.equal(guardian.status, 403); assert.equal(typeof guardian.data.error, 'string');
    const q = (await next(t, kid)).data;
    const foreign = await t.call('/api/learner/practice/' + q.itemToken + '/answer', {method: 'POST', cookie: kid.learner, body: {optionId: 'a'}, origin: 'https://evil.example'});
    assert.ok(foreign.status >= 400 && typeof foreign.data.error === 'string', 'a foreign origin is refused: ' + foreign.status);
    let limited = null;
    for (let i = 0; i < 95 && !limited; i++) { const r = await next(t, kid); if (r.status === 429) limited = r; }
    assert.ok(limited, 'the rate limit answers 429'); assert.equal(limited.headers.get('cache-control'), 'no-store'); assert.equal(typeof limited.data.error, 'string');
    assert.equal(t.app.db.prepare('SELECT answered_at FROM practice_items WHERE token=?').get(q.itemToken).answered_at, null);
  } finally { await t.stop(); }
});

test('migration 25 rolls back: the table goes and the older tables stay; applied again, the table is back', async () => {
  const {openDatabase} = await import('../server/db.mjs');
  const {rollbackMigration} = await import('../server/migrate.mjs');
  const db = openDatabase(':memory:');
  try {
    assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE name='practice_items'").get());
    assert.throws(() => db.prepare("INSERT INTO practice_items(token,learner_id,skill_id,generator_id,generator_version,seed,difficulty,day_index,counter,public_hash,layout_hash,created_at) VALUES('x','nobody','s','g',1,'s',1,0,0,'h','l','t')").run(), /CHECK|FOREIGN/);
    rollbackMigration(db, 25);
    assert.equal(db.prepare("SELECT 1 FROM sqlite_master WHERE name='practice_items'").get(), undefined);
    assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE name='generator_state'").get(), 'migration 24 is untouched');
    assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE name='learning_events'").get(), 'older tables are untouched');
    const {migrations} = await import('../server/migrate.mjs');
    migrations.find(m => m.version === 25).up(db);
    assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE name='practice_items'").get(), 'applied again');
  } finally { db.close(); }
});

const itemOf = (t, token) => {
  const row = t.app.db.prepare('SELECT * FROM practice_items WHERE token=?').get(token), g = GENERATOR_BY_ID.get(row.generator_id);
  return g.generate({seed: row.seed, targetDifficulty: row.target, band: bandOfSkill(row.skill_id), skillId: row.skill_id});
};

test('typed output practice (code.L07.s3): the public item is a program, the answer is {text}, it is scored on the server, and other answer shapes are 400', async () => {
  const t = await startAdminApp();
  try {
    t.flag('GENERATED_PRACTICE', true); switchOn(t, 'gen.code.predict_output');
    const kid = t.mintLearner();
    const q = (await next(t, kid, 'code.L07.s3')).data;
    assert.equal(q.item.type, 'predict_output');
    assert.deepEqual(Object.keys(q.item).sort(), ['starter', 'stem', 'surface', 'type']);
    assert.doesNotMatch(JSON.stringify(q), /hidden|expected|wrong|misconception|seed/i);
    const expected = itemOf(t, q.itemToken).key.hidden_tests[0].expected;
    for (const bad of [{}, {optionId: 'a'}, {text: 5}, {text: ''}, {text: 'x'.repeat(201)}, {text: '1', extra: true}, {program: {}}]) assert.equal((await answer(t, kid, q.itemToken, bad)).status, 400, JSON.stringify(bad));
    assert.equal(t.app.db.prepare('SELECT answered_at FROM practice_items WHERE token=?').get(q.itemToken).answered_at, null);
    const wrong = await answer(t, kid, q.itemToken, {text: expected + '999'});
    assert.deepEqual([wrong.status, wrong.data], [200, {correct: false}]);
    const ev = t.app.db.prepare('SELECT success FROM learning_events WHERE learner_id=?').get(kid.learnerId);
    assert.equal(ev.success, 0);
    const q2 = (await next(t, kid, 'code.L07.s3')).data;
    const right = await answer(t, kid, q2.itemToken, {text: '  ' + itemOf(t, q2.itemToken).key.hidden_tests[0].expected + '\n'});
    assert.deepEqual([right.status, right.data], [200, {correct: true}]);
    assert.equal((await answer(t, kid, q2.itemToken, {text: 'again'})).status, 409);
  } finally { await t.stop(); }
});

test('fix-the-bug practice (code.L03.s1, code.L16.s2): a choose_one with a program picture; the right letter scores right; the typed bug is never in the response', async () => {
  const t = await startAdminApp();
  try {
    t.flag('GENERATED_PRACTICE', true); switchOn(t, 'gen.code.debug_fix');
    const kid = t.mintLearner();
    for (const skill of ['code.L03.s1', 'code.L16.s2']) {
      const q = (await next(t, kid, skill)).data;
      assert.equal(q.item.type, 'choose_one');
      assert.ok(q.item.visual.program || q.item.visual.lines);
      assert.doesNotMatch(JSON.stringify(q), /wrong_turn|missing_step|extra_step|swapped|misconception|"bug"/);
      const item = itemOf(t, q.itemToken);
      assert.deepEqual((await answer(t, kid, q.itemToken, {optionId: item.key.correct_ids[0]})).data, {correct: true});
      const q2 = (await next(t, kid, skill)).data;
      const item2 = itemOf(t, q2.itemToken);
      assert.deepEqual((await answer(t, kid, q2.itemToken, {optionId: item2.public.options.find(o => o.id !== item2.key.correct_ids[0]).id})).data, {correct: false});
    }
  } finally { await t.stop(); }
});

test('a maze cannot be played yet: even switched on it is never served, and an old row for it is not scored', async () => {
  const t = await startAdminApp();
  try {
    t.flag('GENERATED_PRACTICE', true); switchOn(t, 'gen.code.maze');
    assert.equal(t.app.generators.eligible().some(d => d.id === 'gen.code.maze'), true, 'the registry counts it');
    const kid = t.mintLearner();
    const r = await next(t, kid, 'code.L02.s2');
    assert.equal(r.status, 404); assert.equal(r.data.error, 'no_generator');
    const token = 'b'.repeat(32), at = new Date().toISOString();
    t.app.db.prepare('INSERT INTO practice_items(token,learner_id,skill_id,generator_id,generator_version,seed,target,difficulty,day_index,counter,public_hash,layout_hash,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run(token, kid.learnerId, 'code.L02.s2', 'gen.code.maze', 1, 'a'.repeat(64), 800, 800, 1, 0, 'h', 'l', at);
    const a = await answer(t, kid, token, {program: {main: []}});
    assert.equal(a.status, 409); assert.equal(a.data.error, 'item_expired');
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM learning_events').get().n, 0);
  } finally { await t.stop(); }
});
