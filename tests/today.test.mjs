// VP-7: GET /api/learner/today, the one answer behind the child home.
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {loadedMissions, isV2} from '../server/engines/activities/runtime.mjs';
import {today} from '../server/routes/today.mjs';

let app, base, kid, kidId, guardian;
const call = async (path, {method = 'GET', body, cookie} = {}) => {
  const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
  let data = null; try { data = await res.json(); } catch { data = null; }
  return {status: res.status, data, cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
};
async function signUpGuardian(admin, email) {
  await call('/api/auth/register', {method: 'POST', body: {email, password: 'Guardian-Password-123', displayName: 'Parent'}});
  const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === email).id;
  await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
  return (await call('/api/auth/login', {method: 'POST', body: {email, password: 'Guardian-Password-123'}})).cookie;
}

before(async () => {
  app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + app.server.address().port;
  const admin = (await call('/api/auth/login', {method: 'POST', body: {email: 'admin@example.test', password: 'Admin-Password-Long-123'}})).cookie;
  guardian = await signUpGuardian(admin, 'today@example.test');
  await signUpGuardian(admin, 'other@example.test');
  kidId = (await call('/api/guardians/learners', {method: 'POST', cookie: guardian, body: {nickname: 'Today Kid', ageYear: 8}})).data.id;
  kid = (await call('/api/guardians/learners/' + kidId + '/enter', {method: 'POST', cookie: guardian, body: {}})).cookie;
  await call('/api/learner/preferences', {method: 'POST', cookie: kid, body: {language: 'en', interest: 'coding', goal: 'make', build: 'game', companion: 'azouz'}});
  await call('/api/placement', {method: 'POST', cookie: kid, body: {answers: [1, 2, 0, 1, 2, 0, 1, 2, 0, 1]}});
});
after(async () => { await new Promise(r => app.server.close(() => { app.db.close(); r(); })); });

test('only a learner can ask; a guardian and a visitor cannot', async () => {
  assert.equal((await call('/api/learner/today')).status, 401);
  const again = (await call('/api/auth/login', {method: 'POST', body: {email: 'today@example.test', password: 'Guardian-Password-123'}})).cookie;
  assert.equal((await call('/api/learner/today', {cookie: again})).status, 403);
  assert.equal((await call('/api/learner/today', {cookie: kid})).status, 200);
});

test('the plan is a real playable mission, with a reason in both languages', async () => {
  const t = (await call('/api/learner/today', {cookie: kid})).data;
  assert.ok(t.plan, 'a plan');
  const mission = loadedMissions().filter(isV2).find(m => m.id === t.plan.id);
  assert.ok(mission, 'the plan names a loaded v2 mission');
  assert.equal(t.plan.level, mission.level);
  assert.equal(t.plan.domain, mission.domain);
  assert.ok(t.plan.world, 'the id of the world page');
  assert.ok(t.plan.reason.ar && t.plan.reason.en);
  assert.equal(t.plan.level, 1, 'a new child starts at level 1');
});

test('seven worlds with real counts, and the totals add up', async () => {
  const t = (await call('/api/learner/today', {cookie: kid})).data;
  assert.deepEqual(t.worlds.map(w => w.id), ['ai', 'code', 'eng', 'ent', 'ct', 'math', 'life']);
  const playable = loadedMissions().filter(isV2).length;
  assert.equal(t.totals.playable, playable);
  assert.equal(t.worlds.reduce((n, w) => n + w.total, 0), playable);
  assert.deepEqual(t.worlds.map(w => w.world), ['ai', 'coding', 'english', 'entrepreneurship', 'thinking', 'math', 'life']);
  assert.ok(t.worlds.every(w => w.total >= 16 && w.done === 0 && w.next), 'every world has missions and a next one');
  assert.ok(Number.isInteger(t.streak) && t.streak >= 0);
  assert.equal(t.goal.count, 0);
  assert.ok(t.goal.target >= 1);
  assert.ok(Number.isInteger(t.reviews.due));
});

test('nothing secret leaves: no answer keys and no step content', async () => {
  const raw = JSON.stringify((await call('/api/learner/today', {cookie: kid})).data);
  assert.ok(!/"keys"|answer|correct_ids|solution|steps|payload|hint/i.test(raw), raw.slice(0, 300));
});

test('finishing a mission moves the plan, the world count, the goal and the streak', async () => {
  const before = (await call('/api/learner/today', {cookie: kid})).data;
  const mission = loadedMissions().find(m => m.id === before.plan.id);
  const at = new Date().toISOString();
  for (const step of mission.steps) app.db.prepare('INSERT INTO mission_step_progress(learner_id,mission_id,step,response_json,correct,hints_used,attempts,updated_at) VALUES(?,?,?,?,1,0,1,?)').run(kidId, mission.id, step.n, '{}', at);
  app.db.prepare("INSERT INTO learning_events(id,learner_id,at,verb,object_type,object_id,dedupe_key) VALUES('e1',?,?,'answered','mission',?,'e1')").run(kidId, at, mission.id);
  app.db.prepare("INSERT INTO learning_events(id,learner_id,at,verb,object_type,object_id,dedupe_key) VALUES('e2',?,?,'completed','mission',?,'e2')").run(kidId, at, mission.id);
  const after = (await call('/api/learner/today', {cookie: kid})).data;
  assert.notEqual(after.plan.id, mission.id, 'the plan moves on');
  assert.equal(after.totals.done, 1);
  assert.equal(after.worlds.find(w => w.id === mission.domain).done, 1);
  assert.equal(after.goal.count, 1);
  assert.ok(after.streak >= 1);
});

test('another family sees only its own child (no id is accepted)', async () => {
  const again = (await call('/api/auth/login', {method: 'POST', body: {email: 'other@example.test', password: 'Guardian-Password-123'}})).cookie;
  const t = await call('/api/learner/today?learner=' + kidId, {cookie: again});
  assert.equal(t.status, 403, 'a guardian is not a learner, whatever the query says');
});

test('generated practice is offered only for a skill that has a generator switched on', async () => {
  const snap = {placement: null};
  const off = today(app.db, kidId, snap, new Date(), null, () => false);
  assert.equal(off.practice, null);
  const none = today(app.db, kidId, snap, new Date(), null, undefined);
  assert.equal(none.practice, null);
  const on = today(app.db, kidId, snap, new Date(), null, () => true);
  assert.ok(on.plan && /^[a-z]+\.L\d\d\.s\d$/.test(on.practice), on.practice);
  const mission = loadedMissions().find(m => m.id === on.plan.id);
  assert.ok(mission.skill_ids.includes(on.practice));
});

test('a replayed step of a finished mission does not count again, and "gated" tells a closed plan from a finished child', async () => {
  const before = (await call('/api/learner/today', {cookie: kid})).data;
  const finished = loadedMissions().find(m => before.totals.done === 1 && app.db.prepare("SELECT 1 FROM learning_events WHERE verb='completed' AND object_id=?").get(m.id));
  assert.ok(finished);
  app.db.prepare('UPDATE mission_step_progress SET updated_at=? WHERE mission_id=?').run(new Date(Date.now() + 1000).toISOString(), finished.id);
  assert.equal((await call('/api/learner/today', {cookie: kid})).data.goal.count, before.goal.count, 'the goal does not grow by a replay');
  assert.equal(before.gated, false);
  const closed = today(app.db, kidId, {placement: null}, new Date(), () => ({ok: false}));
  assert.equal(closed.plan, null);
  assert.equal(closed.gated, true);
});
