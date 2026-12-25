// Kit v6.1, steps 03 and 04: a finished v2 mission counts in every place that counts missions, and a child starts at a level for their age.
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {loadedMissions, isV2} from '../server/engines/activities/runtime.mjs';
import {startLevel} from '../server/engines/level-path.mjs';
import {MISSION_XP} from '../src/platform-engines.js';
import {curriculumWorlds, worldOfPath} from '../src/learning-worlds.js';
import {DOMAIN_WORLD} from '../server/content/pillars.mjs';

let app, base;
const login = {email: 'finish@example.test', password: 'Guardian-Password-123'};
// entering a child's space ends the parent's session on that device, so the parent signs in again each time
const parent = async () => (await call('/api/auth/login', {method: 'POST', body: login})).cookie;
const call = async (path, {method = 'GET', body, cookie} = {}) => {
  const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body && JSON.stringify(body)});
  let data = null; try { data = await res.json(); } catch { data = null; }
  return {status: res.status, data, cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
};
async function child(nickname, ageYear) {
  const guardian = await parent();
  const {id} = (await call('/api/guardians/learners', {method: 'POST', cookie: guardian, body: {nickname, ageYear}})).data;
  return {id, cookie: (await call('/api/guardians/learners/' + id + '/enter', {method: 'POST', cookie: guardian, body: {}})).cookie};
}
/** What the player writes when every step is right on the first try. */
function finish(learnerId, mission, at = new Date().toISOString()) {
  mission.steps.forEach((s, i) => app.db.prepare('INSERT INTO mission_step_progress(learner_id,mission_id,step,response_json,correct,hints_used,attempts,updated_at) VALUES(?,?,?,?,1,0,1,?)').run(learnerId, mission.id, i + 1, '{}', at));
  app.db.prepare("INSERT INTO learning_events(id,learner_id,at,verb,object_type,object_id,success,hints_used,independent,source,dedupe_key) VALUES(?,?,?,'completed','mission',?,1,0,1,'mission_v2',?)").run(crypto.randomUUID(), learnerId, at, mission.id, 'test:' + learnerId + mission.id);
}

before(async () => {
  app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  base = 'http://127.0.0.1:' + app.server.address().port;
  const admin = (await call('/api/auth/login', {method: 'POST', body: {email: 'admin@example.test', password: 'Admin-Password-Long-123'}})).cookie;
  await call('/api/auth/register', {method: 'POST', body: {...login, displayName: 'Parent'}});
  const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === login.email).id;
  await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
});
after(async () => { await new Promise(r => app.server.close(() => { app.db.close(); r(); })); });

test('three finished missions are three everywhere', async () => {
  const kid = await child('Counter', 8);
  const three = ['ai', 'math', 'life'].map(d => loadedMissions().find(m => isV2(m) && m.domain === d && m.level === 1));
  three.forEach(m => finish(kid.id, m));
  const get = async (p, cookie = kid.cookie) => { const r = await call(p, {cookie}); assert.equal(r.status, 200, p); return r.data; };
  const home = await get('/api/learner/today');
  assert.equal(home.totals.done, 3);
  assert.equal(home.goal.count, 3);
  const xp = await get('/api/gamification/progression');
  assert.equal(xp.xp, 3 * MISSION_XP);
  assert.equal(xp.streak, 1);
  assert.equal(home.streak, xp.streak, 'one streak');
  const badges = Object.fromEntries((await get('/api/gamification/achievements')).achievements.map(a => [a.id, a.progress]));
  assert.deepEqual([badges['first-step'], badges['world-walker'], badges['evidence-builder']], [1, 3, 3]);
  assert.equal((await get('/api/daily-goals/me/progress')).progress.count, 3);
  const guardian = await parent();
  assert.equal((await get('/api/parents/family-summary', guardian)).children.find(c => c.id === kid.id).missions, 3);
  const month = await get('/api/parents/children/' + kid.id + '/monthly-report', guardian);
  assert.equal(month.hasData, true);
  assert.equal(month.missionsCompleted, 3);
  assert.equal(month.averageScore, 1);
  assert.deepEqual(month.byWorld.filter(w => w.activities).map(w => w.worldId).sort(), ['ai', 'life', 'math']);
  assert.equal((await get('/api/parents/children/' + kid.id + '/dashboard', guardian)).worldProgress.math.done, 1);
});

test('a replay is not a second mission, and a mission with a step left is not finished', async () => {
  const kid = await child('Replay', 8);
  const [one, two] = loadedMissions().filter(m => isV2(m) && m.domain === 'ct' && m.level === 1);
  finish(kid.id, one);
  app.db.prepare('UPDATE mission_step_progress SET attempts=attempts+1 WHERE learner_id=?').run(kid.id);
  app.db.prepare("INSERT INTO mission_step_progress(learner_id,mission_id,step,response_json,correct,hints_used,attempts,updated_at) VALUES(?,?,1,'{}',1,0,1,?)").run(kid.id, two.id, new Date().toISOString());
  assert.equal((await call('/api/gamification/progression', {cookie: kid.cookie})).data.xp, MISSION_XP);
});

test('the first mission fits the age, and a child with work done keeps their place', async () => {
  const published = [...new Set(loadedMissions().filter(m => isV2(m) && m.domain === 'eng').map(m => m.level))];
  const top = Math.max(...published);
  const first = async age => (await call('/api/learner/today', {cookie: (await child('Age ' + age, age)).cookie})).data.plan.level;
  assert.equal(await first(7), 1);
  assert.equal(await first(9), 7);
  assert.equal(await first(11), top >= 13 ? 13 : top - 2);
  assert.equal(await first(14), top >= 19 ? 19 : top - 2);
  const kid = await child('Started low', 14);
  const eng1 = loadedMissions().filter(m => isV2(m) && m.domain === 'eng' && m.level === 1);
  finish(kid.id, eng1[0]);
  const eng = (await call('/api/learner/today', {cookie: kid.cookie})).data.worlds.find(w => w.id === 'eng');
  assert.equal(eng.next, eng1[1].id);
});

test('startLevel: a level that is not published yet gives a near one, never level 1 for an older child', () => {
  const upTo = n => Array.from({length: n}, (_, i) => i + 1);
  assert.equal(startLevel({wanted: 13, published: upTo(12)}), 10);
  assert.equal(startLevel({wanted: 13, published: upTo(13)}), 13);
  assert.equal(startLevel({wanted: 19, published: upTo(14)}), 12);
  assert.equal(startLevel({wanted: 19, published: upTo(24), lastTouched: 12}), 12);
  assert.equal(startLevel({wanted: 7, published: [1]}), 1);
  assert.equal(startLevel({wanted: null, published: []}), 1);
});

test('the seven worlds of the pages are the seven worlds of the curriculum', () => {
  assert.deepEqual(curriculumWorlds.map(w => w.id), Object.values(DOMAIN_WORLD));
  assert.deepEqual(curriculumWorlds.map(w => w.domain), Object.keys(DOMAIN_WORLD));
  assert.equal(worldOfPath('code').id, 'coding');
  assert.equal(worldOfPath('math').id, 'math');
  assert.equal(worldOfPath('nowhere'), undefined);
});
