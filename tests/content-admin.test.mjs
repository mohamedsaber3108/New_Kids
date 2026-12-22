// VP-8: the content dashboard and the preview as a child. Staff only; the preview scores and forgets; the dashboard adds up.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {startAdminApp} from './admin-test-kit.mjs';
import {loadedMissions, isV2, getMission} from '../server/engines/activities/runtime.mjs';

const mission = () => loadedMissions().filter(isV2).find(m => m.steps[0].activity.type === 'choose_one');
const answerFor = (m, step) => ({optionId: m.keys[step.activity.answer_key_ref].correct_ids[0]});

test('the dashboard: staff only, and the numbers add up', async () => {
  const t = await startAdminApp();
  try {
    const kid = t.mintLearner();
    assert.equal((await t.call('/api/admin/curriculum/dashboard')).status, 401);
    assert.equal((await t.call('/api/admin/curriculum/dashboard', {cookie: kid.learner})).status, 403);
    assert.equal((await t.call('/api/admin/curriculum/dashboard', {cookie: kid.guardian})).status, 403);
    const admin = await t.staff('ADMIN');
    const r = await t.call('/api/admin/curriculum/dashboard', {cookie: admin});
    assert.equal(r.status, 200);
    const d = r.data;
    assert.equal(d.total, 2688, 'every brief is a row');
    assert.equal(Object.values(d.byStatus).reduce((a, b) => a + b, 0), d.total);
    assert.equal(d.published, d.byStatus.published);
    assert.deepEqual(d.worlds.map(w => w.domain), ['ai', 'code', 'eng', 'ent', 'ct', 'math', 'life']);
    assert.equal(d.worlds.reduce((n, w) => n + w.total, 0), d.total);
    assert.equal(Object.values(d.byBand).reduce((n, b) => n + b.total, 0), d.total);
    assert.equal(Object.values(d.byKind).reduce((n, b) => n + b.total, 0), d.total);
    const steps = loadedMissions().filter(isV2).reduce((n, m) => n + m.steps.length, 0);
    assert.equal(d.steps, steps);
    assert.equal(Object.values(d.byActivityType).reduce((a, b) => a + b, 0), steps);
    assert.ok(d.byActivityType.choose_one > 0);
    assert.equal(d.gaps.levelsTotal, 168);
    assert.ok(d.gaps.levelsEmpty >= 0 && d.gaps.levelsEmpty <= 168);
    for (const w of d.worlds) assert.equal(w.levels, 24);
    assert.ok(!/answer|keys|correct_ids/i.test(JSON.stringify(d)));
  } finally { await t.stop(); }
});

test('the preview: staff only, any band, scored on the server, nothing is stored', async () => {
  const t = await startAdminApp();
  try {
    const m = mission();
    const kid = t.mintLearner();
    const admin = await t.staff('ADMIN');
    const path = '/api/admin/preview/missions/' + encodeURIComponent(m.id);
    assert.equal((await t.call(path)).status, 401);
    assert.equal((await t.call(path, {cookie: kid.learner})).status, 403);
    assert.equal((await t.call(path, {cookie: kid.guardian})).status, 403);
    const before = {p: t.app.db.prepare('SELECT count(*) AS n FROM mission_step_progress').get().n, e: t.app.db.prepare('SELECT count(*) AS n FROM learning_events').get().n};
    const own = (await t.call(path, {cookie: admin})).data;
    assert.equal(own.mission.band, m.band);
    for (const band of ['A', 'B', 'C', 'D']) assert.equal((await t.call(path + '?band=' + band, {cookie: admin})).data.mission.band, band);
    assert.equal((await t.call(path + '?band=Z', {cookie: admin})).status, 400);
    assert.equal((await t.call('/api/admin/preview/missions/nope', {cookie: admin})).status, 404);
    assert.ok(!/correct_ids|correct_why|"keys"|solution/.test(JSON.stringify(own)), 'no key in the public view');
    const step = m.steps[0];
    const wrong = await t.call(path + '/steps/1/answer', {method: 'POST', cookie: admin, body: {response: {optionId: '__none__'}}});
    assert.equal(wrong.status, 200);
    assert.equal(wrong.data.correct, false);
    const right = await t.call(path + '/steps/1/answer', {method: 'POST', cookie: admin, body: {response: answerFor(m, step), hintsUsed: 0}});
    assert.equal(right.data.correct, true);
    assert.equal(right.data.resume, m.steps[1].n);
    const hint = await t.call('/api/admin/preview/hint', {method: 'POST', cookie: admin, body: {mission_id: m.id, step: 1, used: 0}});
    assert.equal(hint.status, 200);
    assert.equal((await t.call('/api/admin/preview/hint', {method: 'POST', cookie: admin, body: {mission_id: m.id, step: 99, used: 0}})).status, 400);
    assert.equal((await t.call(path + '/steps/99/answer', {method: 'POST', cookie: admin, body: {response: {}}})).status, 400);
    assert.equal((await t.call(path + '/steps/1/answer', {method: 'POST', cookie: kid.learner, body: {response: {}}})).status, 403);
    const after = {p: t.app.db.prepare('SELECT count(*) AS n FROM mission_step_progress').get().n, e: t.app.db.prepare('SELECT count(*) AS n FROM learning_events').get().n};
    assert.deepEqual(after, before, 'a preview writes no progress row and no event');
    assert.ok(getMission(m.id));
  } finally { await t.stop(); }
});
