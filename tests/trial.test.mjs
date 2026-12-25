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
  return {app, base, call, stop: () => new Promise(r => app.server.close(() => { app.db.close?.(); r(); }))};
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

test('the free set is an explicit list of 21 ids, it matches the catalog link rule, and no step of it takes free text', async () => {
  const {TRIAL_IDS} = await import('../server/routes/trial.mjs');
  assert.equal(TRIAL_IDS.length, 21); assert.equal(new Set(TRIAL_IDS).size, 21);
  const catalogRule = /^[a-z]+\.L01\.s[123]-learn-1$/;   // the same rule is in src/catalog.jsx (the "Try it without an account" link)
  assert.ok(TRIAL_IDS.every(id => catalogRule.test(id)), 'every free id passes the catalog rule');
  loadMissionCatalog();
  const allowedTypes = new Set(['choose_one', 'true_false_why', 'sort', 'order', 'odd_one_out', 'match', 'sentence_puzzle', 'pattern_build', 'estimate', 'listen_choose']);   // cards and numbers only: a visitor types no words
  for (const id of TRIAL_IDS) {
    const m = getMission(id);
    assert.ok(m, id + ' is loaded and published');
    for (const s of m.steps) {
      const t = s.activity.type;
      if (t === 'reflect') assert.equal(m.band, 'A', 'a reflect step in the trial is faces only (band A)');
      else assert.ok(allowedTypes.has(t), id + ' step ' + s.n + ' has a free-text type: ' + t);
    }
  }
});

test('no key leaves the server on any of the 21 trial missions (mission, wrong answer, hint), and odd ids find nothing', async () => {
  const t = await start();
  try {
    const {TRIAL_IDS} = await import('../server/routes/trial.mjs');
    const FORBIDDEN = /answer_key_ref|"keys"|correct_ids|correct_why_id|"solution"|distractor_misconceptions|reason_quality|accepted_alternatives/;
    for (const id of TRIAL_IDS) {
      const one = await t.call('/api/trial/missions/' + id);
      assert.equal(one.status, 200, id); assert.ok(!FORBIDDEN.test(JSON.stringify(one.data)), id + ' mission');
      const bad = await t.call('/api/trial/missions/' + id + '/steps/1/answer', {method: 'POST', body: {response: {optionId: 'zzz', value: true, whyId: 'zzz'}}});
      assert.equal(bad.status, 200, id); assert.ok(!FORBIDDEN.test(JSON.stringify(bad.data)), id + ' answer');
      const hint = await t.call('/api/trial/hint', {method: 'POST', body: {mission_id: id, step: 1, used: 0}});
      assert.equal(hint.status, 200, id); assert.ok(!FORBIDDEN.test(JSON.stringify(hint.data)), id + ' hint');
    }
    // an id taken from the request that is an Object.prototype name finds nothing (own entries only)
    const m = getMission('life.L01.s1-learn-1');
    const tf = m.steps.find(s => s.activity.type === 'true_false_why');
    const res = await t.call('/api/trial/missions/' + m.id + '/steps/' + tf.n + '/answer', {method: 'POST', body: {response: {value: true, whyId: 'constructor'}}});
    assert.ok([200, 400].includes(res.status)); if (res.status === 200) assert.equal(res.data.correct, false);
    const pick = m.steps.find(s => s.activity.type === 'choose_one');
    const res2 = await t.call('/api/trial/missions/' + m.id + '/steps/' + pick.n + '/answer', {method: 'POST', body: {response: {optionId: '__proto__'}}});
    assert.equal(res2.status, 200); assert.equal(res2.data.correct, false); assert.ok(!('misconception_id' in res2.data));
  } finally { await t.stop(); }
});

test('bad requests get a clear error: broken JSON, a string response, a fractional hint count, other methods', async () => {
  const t = await start();
  try {
    const url = '/api/trial/missions/life.L01.s1-learn-1/steps/1/answer';
    const raw = await fetch(t.base + url, {method: 'POST', headers: {'Content-Type': 'application/json', Origin: t.base}, body: '{not json'});
    assert.ok([400, 413].includes(raw.status), 'broken JSON is refused: ' + raw.status);
    const str = await t.call(url, {method: 'POST', body: {response: 'abc'}});
    assert.equal(str.status, 400); assert.equal(str.data.error, 'invalid_response');
    const frac = await t.call(url, {method: 'POST', body: {response: {optionId: 'a'}, hintsUsed: 1.5}});
    assert.equal(frac.status, 200); assert.equal(typeof frac.data.next_hint_available, 'boolean');
    for (const method of ['PUT', 'DELETE']) assert.equal((await t.call('/api/trial/worlds', {method, body: {}})).status, 405);
    assert.equal((await t.call('/api/trial/missions/life.L01.s1-learn-1', {method: 'PUT', body: {}})).status, 405);
    // reads and writes keep separate rate buckets: a burst of reads does not block an answer
    for (let i = 0; i < 245; i++) await t.call('/api/trial/worlds');
    assert.equal((await t.call('/api/trial/worlds')).status, 429);
    assert.equal((await t.call(url, {method: 'POST', body: {response: {optionId: 'a'}}})).status, 200);
  } finally { await t.stop(); }
});
