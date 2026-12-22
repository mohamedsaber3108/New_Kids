// VP-2: the free trial without an account. Three real missions per world, no sign-in, nothing stored, keys never sent.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {loadMissionCatalog} from '../server/engines/activities/catalog.mjs';
import {getMission} from '../server/engines/activities/runtime.mjs';

async function start() {
  loadMissionCatalog();
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, origin = base} = {}) => {
    const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' && origin ? {Origin: origin} : {})}, body: body ? JSON.stringify(body) : undefined});
    return {status: res.status, data: await res.json().catch(() => null), setCookie: res.headers.get('set-cookie')};
  };
  return {app, call, stop: () => new Promise(r => app.server.close(() => { app.db.close?.(); r(); }))};
}
const rowCount = (app, table) => app.db.prepare('SELECT COUNT(*) n FROM ' + table).get().n;

test('every world offers exactly three real learn missions, with no account', async () => {
  const t = await start();
  try {
    const {status, data, setCookie} = await t.call('/api/trial/worlds');
    assert.equal(status, 200); assert.equal(data.perWorld, 3);
    assert.deepEqual(data.worlds.map(w => w.domain), ['ai', 'code', 'eng', 'ent', 'ct', 'math', 'life']);
    for (const w of data.worlds) {
      assert.equal(w.missions.length, 3, w.domain);
      for (const m of w.missions) { assert.match(m.id, new RegExp('^' + w.domain + '\\.L01\\.s[123]-learn-1$')); assert.ok(m.title.ar && m.title.en); assert.ok(m.steps >= 4); }
    }
    assert.equal(setCookie, null, 'no cookie is set');
  } finally { await t.stop(); }
});

test('a trial mission is public, has no keys, and other missions are not reachable without an account', async () => {
  const t = await start();
  try {
    const one = await t.call('/api/trial/missions/life.L01.s1-learn-1');
    assert.equal(one.status, 200);
    const text = JSON.stringify(one.data);
    assert.ok(!/answer_key_ref|"keys"|correct_ids|correct_why_id|solution/.test(text), 'no key field');
    for (const id of ['life.L01.s1-practice-1', 'life.L02.s1-learn-1', 'life.L01.s4-learn-1', 'nope', '__proto__', 'constructor']) {
      assert.equal((await t.call('/api/trial/missions/' + id)).status, 404, id);
    }
    assert.equal((await t.call('/api/learner/missions/life.L01.s1-practice-1')).status, 401, 'the real route still needs a child');
  } finally { await t.stop(); }
});

test('answers are scored on the server, a wrong answer stays on the step, and nothing is stored', async () => {
  const t = await start();
  try {
    const before = ['learning_events', 'mission_step_progress', 'hint_events', 'sessions'].map(n => rowCount(t.app, n));
    const mission = getMission('life.L01.s1-learn-1');
    const first = mission.steps[0], key = mission.keys[first.activity.answer_key_ref];
    const right = key.correct_ids[0], wrong = first.activity.payload.options.find(o => o.id !== right).id;
    const bad = await t.call('/api/trial/missions/' + mission.id + '/steps/1/answer', {method: 'POST', body: {response: {optionId: wrong}}});
    assert.equal(bad.status, 200); assert.equal(bad.data.correct, false); assert.equal(bad.data.resume, 1);
    const good = await t.call('/api/trial/missions/' + mission.id + '/steps/1/answer', {method: 'POST', body: {response: {optionId: right}}});
    assert.equal(good.data.correct, true); assert.equal(good.data.resume, 2);
    assert.ok(good.data.feedback.ar && good.data.feedback.en);
    const hint = await t.call('/api/trial/hint', {method: 'POST', body: {mission_id: mission.id, step: 1, used: 0}});
    assert.equal(hint.status, 200); assert.equal(hint.data.rung, 1);
    const last = mission.steps.length;
    assert.equal((await t.call('/api/trial/missions/' + mission.id + '/steps/' + last + '/answer', {method: 'POST', body: {response: {text: 'x'}}})).status, 200);
    assert.deepEqual(['learning_events', 'mission_step_progress', 'hint_events', 'sessions'].map(n => rowCount(t.app, n)), before, 'no row written');
  } finally { await t.stop(); }
});

test('writes check the origin, bad input is refused, and the route is rate limited', async () => {
  const t = await start();
  try {
    const body = {response: {optionId: 'a'}};
    assert.equal((await t.call('/api/trial/missions/life.L01.s1-learn-1/steps/1/answer', {method: 'POST', body, origin: 'https://evil.example'})).status, 403);
    assert.equal((await t.call('/api/trial/missions/life.L01.s1-learn-1/steps/99/answer', {method: 'POST', body})).status, 400);
    assert.equal((await t.call('/api/trial/missions/life.L01.s1-learn-1/steps/1/answer', {method: 'POST', body: {}})).status, 400);
    assert.equal((await t.call('/api/trial/hint', {method: 'POST', body: {mission_id: 'life.L01.s1-learn-1', step: 1, used: 99}})).status, 400);
    assert.equal((await t.call('/api/trial/hint', {method: 'POST', body: {mission_id: 'life.L01.s1-practice-1', step: 1, used: 0}})).status, 404);
    assert.equal((await t.call('/api/trial/nothing')).status, 404);
    let limited = 0;
    for (let i = 0; i < 260; i++) if ((await t.call('/api/trial/worlds')).status === 429) { limited++; break; }
    assert.equal(limited, 1, 'the 241st call in a minute is refused');
  } finally { await t.stop(); }
});
