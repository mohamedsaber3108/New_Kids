// VP-16 (steps 16 and 17): three stages of help, mistake cards and Azouz's mistake. All behind flags that are off.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {startAdminApp} from './admin-test-kit.mjs';
import {setMissionCatalog} from '../server/engines/activities/runtime.mjs';
import {givesAway, ladderFor, nearExample} from '../server/engines/activities/help.mjs';
import {REQUIRED_SEEDS} from '../server/engines/generators/generator-registry.mjs';
import {GENERATOR_BY_ID} from '../server/engines/generators/index.mjs';
import {bandOfSkill} from '../server/engines/generators/framework.mjs';

const dir = new URL('../server/content/missions-v2/', import.meta.url);
const all = readdirSync(dir).filter(n => /^[a-z]+\.L\d\d\.json$/.test(n)).flatMap(n => JSON.parse(readFileSync(new URL(n, dir), 'utf8')));
const ID = 'math.L01.s1-learn-1', URL_ = '/api/learner/missions/' + ID + '/steps/1/answer';
const wrongOf = m => { const s = m.steps[0], right = m.keys[s.activity.answer_key_ref].correct_ids[0]; return {right, wrong: s.activity.payload.options.find(o => o.id !== right).id}; };

test('no hint and no example says the right answer of its step', () => {
  setMissionCatalog(all);
  const bad = []; let examples = 0;
  for (const m of all) for (const s of m.steps) {
    for (const [i, h] of (s.activity.hints || []).slice(0, 2).entries()) if (givesAway(h, m, s.n)) bad.push(`${m.id}#${s.n} hint ${i + 1}: ${h.en}`);
    if (s.activity.type === 'reflect') continue;
    const near = nearExample(m, s.n);
    if (near) { examples++; if (givesAway(near.text, m, s.n) || givesAway(near.stem, m, s.n)) bad.push(`${m.id}#${s.n} example`); }
  }
  assert.deepEqual(bad.slice(0, 20), []);
  assert.ok(examples > 3000, 'most steps have a near example: ' + examples);
});

test('the stages: an idea, an example, then the reason after a try', () => {
  setMissionCatalog(all);
  const m = all.find(x => x.id === ID);
  assert.equal(ladderFor(m, 1, 0).stage, 'idea');
  assert.equal(ladderFor(m, 1, 1).stage, 'example');
  assert.equal(ladderFor(m, 1, 2, 0).tryFirst, true);
  const last = ladderFor(m, 1, 2, 1);
  assert.equal(last.stage, 'reason'); assert.deepEqual(last.text, m.steps[0].explain);
  assert.equal(ladderFor(m, 1, 3, 1), null);
});

test('the help route follows the stages with the flag, and answers as before without it', async () => {
  const t = await startAdminApp();
  try {
    const kid = t.mintLearner(), hint = b => t.call('/api/hints', {method: 'POST', cookie: kid.learner, body: {mission_id: ID, step: 1, ...b}});
    assert.deepEqual(Object.keys((await hint()).data).sort(), ['rung', 'text']);
    t.flag('PLAYER_V3', true); t.flag('HINT_LADDER', true);
    assert.equal((await hint()).data.stage, 'example');
    assert.equal((await hint()).data.tryFirst, true);
    const {wrong} = wrongOf(all.find(x => x.id === ID));
    await t.call(URL_, {method: 'POST', cookie: kid.learner, body: {response: {optionId: wrong}}});
    assert.ok((await hint({another: true})).data.stem.ar);
    assert.equal((await hint()).data.stage, 'reason');
    assert.equal((await hint()).data.rung, null);
  } finally { await t.stop(); }
});

test('a mistake card: kept, back on its day, moved by a review, private, deletable and deleted with the child', async () => {
  const t = await startAdminApp();
  try {
    const kid = t.mintLearner(), other = t.mintLearner(), {right, wrong} = wrongOf(all.find(x => x.id === ID)), db = t.app.db;
    const cards = (who, path = '', o = {}) => t.call('/api/learner/mistakes' + path, {cookie: who.learner, ...o});
    const keep = optionId => cards(kid, '', {method: 'POST', body: {missionId: ID, step: 1, response: {optionId}}});
    assert.equal((await cards(kid)).status, 404, 'off by default');
    t.flag('MISTAKE_CARDS', true);
    assert.equal((await keep(wrong)).data.error, 'not_tried');
    await t.call(URL_, {method: 'POST', cookie: kid.learner, body: {response: {optionId: wrong}}});
    assert.equal((await keep(right)).data.error, 'not_a_mistake');
    const made = await keep(wrong);
    assert.equal(made.status, 201);
    assert.ok(Date.parse(made.data.due) - Date.now() > 12 * 36e5, 'it does not come back the same hour');
    assert.equal((await keep(wrong)).data.id, made.data.id, 'one card for a step');
    const [card] = (await cards(kid)).data.cards;
    assert.ok(card.given.ar && card.fix.ar && !card.isDue);
    assert.doesNotMatch(JSON.stringify(card), /correct_ids|answer_key_ref/);
    assert.deepEqual((await cards(other)).data.cards, []);
    for (const [path, method] of [['/' + card.id, 'DELETE'], ['/' + card.id + '/review', 'POST']]) assert.equal((await cards(other, path, {method, ...(method === 'POST' ? {body: {response: {optionId: right}}} : {})})).status, 404);
    // an early try is practice and leaves the day as it is
    const review = optionId => cards(kid, '/' + card.id + '/review', {method: 'POST', body: {response: {optionId}}});
    assert.equal((await review(right)).data.due, made.data.due);
    const past = new Date(Date.now() - 1000).toISOString();
    db.prepare('UPDATE mistake_cards SET due=?').run(past);
    assert.equal((await t.call('/api/learner/today', {cookie: kid.learner})).data.mistakes, 1);
    const events = () => db.prepare('SELECT COUNT(*) n FROM learning_events').get().n, before = events();
    const done = await review(right);
    assert.equal(done.data.correct, true); assert.ok(done.data.due > new Date().toISOString());
    assert.equal(events(), before, 'a review of a card is not learning evidence');
    assert.equal((await cards(kid, '/' + card.id, {method: 'DELETE'})).status, 200);
    await keep(wrong);
    db.prepare('DELETE FROM learners WHERE id=?').run(db.prepare('SELECT learner_id FROM mistake_cards').get().learner_id);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM mistake_cards').get().n, 0);
  } finally { await t.stop(); }
});

test("Azouz's mistake: a wrong option from a known misconception, and no evidence from the game", async () => {
  const t = await startAdminApp();
  try {
    const kid = t.mintLearner(), SKILL = 'math.L05.s2', GEN = 'gen.math.mult_arrays', db = t.app.db;
    t.flag('GENERATED_PRACTICE', true);
    t.app.generators.recordPropertyRun(GEN, {version: 1, seeds: REQUIRED_SEEDS, passed: true}, 'runner');
    t.app.generators.setEnabled(GEN, true, {actor: 'owner', reason: 'tests are green, go'});
    const next = q => t.call('/api/learner/practice/next?skill=' + SKILL + q, {cookie: kid.learner});
    assert.equal((await next('&azouz=1')).status, 404);
    t.flag('AZOUZ_MISTAKE', true);
    const plain = await next(''), game = await next('&azouz=1');
    assert.equal(plain.data.azouz, undefined);
    assert.notEqual(game.data.itemToken, plain.data.itemToken);
    const row = db.prepare('SELECT * FROM practice_items WHERE token=?').get(game.data.itemToken), g = GENERATOR_BY_ID.get(row.generator_id);
    const item = g.generate({seed: row.seed, targetDifficulty: row.target, band: bandOfSkill(SKILL), skillId: SKILL}), check = g.check(item.key, game.data.azouz);
    const known = JSON.parse(readFileSync(new URL('../server/content/misconceptions.json', import.meta.url))).items.map(m => m.id);
    assert.equal(check.correct, false); assert.ok(known.includes(check.misconception_id));
    assert.equal((await next('&azouz=1')).data.itemToken, game.data.itemToken, 'a reload gives the same game');
    const before = db.prepare('SELECT COUNT(*) n FROM learning_events').get().n;
    const r = await t.call('/api/learner/practice/' + game.data.itemToken + '/answer', {method: 'POST', cookie: kid.learner, body: {optionId: item.key.correct_ids[0]}});
    assert.equal(r.data.correct, true);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM learning_events').get().n, before);
  } finally { await t.stop(); }
});
