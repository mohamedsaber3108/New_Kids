// VP-7: GET /api/parents/week, the parent's summary of the week.
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {loadedMissions, isV2} from '../server/engines/activities/runtime.mjs';
import {minutesWorked} from '../server/routes/week-summary.mjs';

let app, base, admin, kid, kidId;
const call = async (path, {method = 'GET', body, cookie} = {}) => {
  const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
  let data = null; try { data = await res.json(); } catch { data = null; }
  return {status: res.status, data, cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
};
const login = async email => (await call('/api/auth/login', {method: 'POST', body: {email, password: 'Guardian-Password-123'}})).cookie;
async function guardian(email) {
  await call('/api/auth/register', {method: 'POST', body: {email, password: 'Guardian-Password-123', displayName: 'Parent'}});
  const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === email).id;
  await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
}
const event = (id, at, verb = 'answered') => app.db.prepare("INSERT INTO learning_events(id,learner_id,at,verb,object_type,object_id,dedupe_key) VALUES(?,?,?,?,'mission','m',?)").run(id, kidId, at, verb, id);

before(async () => {
  app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + app.server.address().port;
  admin = (await call('/api/auth/login', {method: 'POST', body: {email: 'admin@example.test', password: 'Admin-Password-Long-123'}})).cookie;
  await guardian('week@example.test');
  await guardian('stranger@example.test');
  const g = await login('week@example.test');
  kidId = (await call('/api/guardians/learners', {method: 'POST', cookie: g, body: {nickname: 'Week Kid', ageYear: 9}})).data.id;
  kid = (await call('/api/guardians/learners/' + kidId + '/enter', {method: 'POST', cookie: g, body: {}})).cookie;
  await call('/api/learner/preferences', {method: 'POST', cookie: kid, body: {language: 'en', interest: 'coding', goal: 'make', build: 'game', companion: 'azouz'}});
  await call('/api/placement', {method: 'POST', cookie: kid, body: {answers: [1, 2, 0, 1, 2, 0, 1, 2, 0, 1]}});
});
after(async () => { await new Promise(r => app.server.close(() => { app.db.close(); r(); })); });

test('a visitor and a child cannot read it', async () => {
  assert.equal((await call('/api/parents/week')).status, 401);
  assert.equal((await call('/api/parents/week', {cookie: kid})).status, 403);
});

test('a parent sees only their own children', async () => {
  const mine = (await call('/api/parents/week', {cookie: await login('week@example.test')})).data;
  assert.equal(mine.children.length, 1);
  assert.equal(mine.children[0].nickname, 'Week Kid');
  const theirs = (await call('/api/parents/week', {cookie: await login('stranger@example.test')})).data;
  assert.deepEqual(theirs.children, []);
});

test('a fresh week: nothing finished, a next step, no secrets', async () => {
  const c = (await call('/api/parents/week', {cookie: await login('week@example.test')})).data.children[0];
  assert.equal(c.finished.count, 0);
  assert.ok(c.next && c.next.id && c.next.title.ar && c.next.title.en);
  assert.ok(Number.isInteger(c.review.due) && Array.isArray(c.review.skills));
  assert.ok(!/"keys"|answer|correct_ids|solution|payload|response/i.test(JSON.stringify(c)));
});

test('finished missions and minutes show up; old work does not', async () => {
  const mission = loadedMissions().filter(isV2)[0];
  const recent = new Date().toISOString();
  const old = new Date(Date.now() - 20 * 864e5).toISOString();
  for (const step of mission.steps) app.db.prepare('INSERT INTO mission_step_progress(learner_id,mission_id,step,response_json,correct,hints_used,attempts,updated_at) VALUES(?,?,?,?,1,0,1,?)').run(kidId, mission.id, step.n, '{}', recent);
  const older = loadedMissions().filter(isV2)[1];
  for (const step of older.steps) app.db.prepare('INSERT INTO mission_step_progress(learner_id,mission_id,step,response_json,correct,hints_used,attempts,updated_at) VALUES(?,?,?,?,1,0,1,?)').run(kidId, older.id, step.n, '{}', old);
  app.db.prepare("INSERT INTO learning_events(id,learner_id,at,verb,object_type,object_id,dedupe_key) VALUES('c1',?,?,'completed','mission',?,'c1')").run(kidId, recent, mission.id);
  app.db.prepare("INSERT INTO learning_events(id,learner_id,at,verb,object_type,object_id,dedupe_key) VALUES('c2',?,?,'completed','mission',?,'c2')").run(kidId, old, older.id);
  const base0 = Date.now() - 3600e3;
  [0, 60e3, 120e3, 180e3].forEach((d, i) => event('w' + i, new Date(base0 + d).toISOString()));
  event('far', new Date(base0 + 3600e3 / 2).toISOString()); // a long pause before it: not counted
  app.db.prepare('UPDATE mission_step_progress SET updated_at=? WHERE mission_id=?').run(recent, older.id); // a replayed step of an old mission
  const c = (await call('/api/parents/week', {cookie: await login('week@example.test')})).data.children[0];
  assert.equal(c.finished.count, 1);
  assert.equal(c.finished.items[0].id, mission.id);
  assert.ok(c.minutes >= 3 && c.minutes <= 4, 'three one-minute gaps: ' + c.minutes);
  assert.notEqual(c.next.id, mission.id);
});

test('minutesWorked ignores a long pause and counts short gaps', () => {
  const t = Date.now();
  const rows = [0, 120e3, 200e3, 200e3 + 20 * 60e3].map((d, i) => ({id: 'x' + i, at: new Date(t + d).toISOString()}));
  const fake = {prepare: () => ({all: () => rows})};
  assert.equal(minutesWorked(fake, 'l', new Date(t - 1)), Math.round((120e3 + 80e3) / 60e3));
});
