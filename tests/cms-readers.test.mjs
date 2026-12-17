// T015 gap G10: search, the admin curriculum list, the project curriculum context and the item analysis see the live CMS content,
// not only the JS mission list. A CMS-only mission appears; a retired JS mission disappears.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {missions} from '../src/data.js';

async function start() {
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, cookie} = {}) => {
    const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
    return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
  };
  const login = async (email, password) => (await call('/api/auth/login', {method: 'POST', body: {email, password}})).cookie;
  const admin = await login('admin@example.test', 'Admin-Password-Long-123');
  await call('/api/auth/register', {method: 'POST', body: {email: 'rd@example.test', password: 'Guardian-Password-123', displayName: 'Parent'}});
  const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === 'rd@example.test').id;
  await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
  const guardian = await login('rd@example.test', 'Guardian-Password-123');
  const learnerId = (await call('/api/guardians/learners', {method: 'POST', cookie: guardian, body: {nickname: 'Reader Kid', ageYear: 10}})).data.id;
  const kid = (await call('/api/guardians/learners/' + learnerId + '/enter', {method: 'POST', cookie: await login('rd@example.test', 'Guardian-Password-123'), body: {}})).cookie;
  return {app, call, admin, kid, guardian, learnerId, stop: () => new Promise(r => app.server.close(() => { app.db.close(); r(); }))};
}

const mission = id => ({id, world: 'coding', level: 1, ar: 'رحلة المريخ الفريدة', en: 'Unique Mars Trip', objectiveAr: 'هدف', objectiveEn: 'Goal', skillEn: 'Loops', questions: [
  {ar: 'س1', en: 'Q1', optionsAr: ['أ', 'ب'], optionsEn: ['A', 'B'], answer: 1, hintAr: 'ت', hintEn: 'h', explainAr: 'ش', explainEn: 'e'},
]});

async function publish(t, id, payload) {
  const made = await t.call('/api/admin/content', {method: 'POST', cookie: t.admin, body: {id, kind: 'mission', titleAr: 'عنوان', titleEn: 'Title', payload, source: 'authored', license: 'owner', attribution: 'USAM', reviewedBy: 'reviewer'}});
  assert.equal(made.status, 201, JSON.stringify(made.data));
  for (const to of ['PEDAGOGY_REVIEW', 'SAFETY_REVIEW', 'PUBLISHED']) assert.equal((await t.call('/api/admin/content/' + id + '/transition', {method: 'POST', cookie: t.admin, body: {to}})).status, 200, to);
}

test('search finds a CMS-only mission and stops finding a retired one', async () => {
  const t = await start();
  try {
    await publish(t, 'mars-cms', mission('mars-cms'));
    const found = await t.call('/api/search?q=' + encodeURIComponent('Unique Mars Trip'), {cookie: t.kid});
    assert.equal(found.status, 200);
    assert.ok(found.data.results.some(r => r.id === 'mars-cms' && r.type === 'MISSION'), 'the CMS-only mission is found');
    const js = missions[0];
    assert.ok((await t.call('/api/search?q=' + encodeURIComponent(js.en), {cookie: t.kid})).data.results.some(r => r.id === js.id));
    assert.equal((await t.call('/api/admin/content/' + js.id + '/transition', {method: 'POST', cookie: t.admin, body: {to: 'RETIRED'}})).status, 200);
    assert.ok(!(await t.call('/api/search?q=' + encodeURIComponent(js.en), {cookie: t.kid})).data.results.some(r => r.id === js.id), 'a retired mission is not searchable');
  } finally { await t.stop(); }
});

test('the admin curriculum list shows CMS content and edited text', async () => {
  const t = await start();
  try {
    await publish(t, 'mars-adm', mission('mars-adm'));
    let list = (await t.call('/api/admin/curriculum', {cookie: t.admin})).data.missions;
    const one = list.find(m => m.id === 'mars-adm');
    assert.ok(one, 'listed');
    assert.equal(one.questionsCount, 1);
    assert.ok(!('questions' in one), 'the list carries the count, not the questions');
    const js = missions[0];
    const edited = JSON.parse(JSON.stringify(js)); edited.en = 'Edited in the CMS';
    await t.call('/api/admin/content/' + js.id + '/fork', {method: 'POST', cookie: t.admin, body: {}});
    assert.equal((await t.call('/api/admin/content/' + js.id, {method: 'PATCH', cookie: t.admin, body: {payload: edited}})).status, 200);
    for (const to of ['PEDAGOGY_REVIEW', 'SAFETY_REVIEW', 'PUBLISHED']) await t.call('/api/admin/content/' + js.id + '/transition', {method: 'POST', cookie: t.admin, body: {to}});
    list = (await t.call('/api/admin/curriculum', {cookie: t.admin})).data.missions;
    assert.equal(list.find(m => m.id === js.id).en, 'Edited in the CMS');
  } finally { await t.stop(); }
});

test('wrong-answer insights count a wrong answer on a CMS-only mission, and item analysis runs', async () => {
  const t = await start();
  try {
    await publish(t, 'mars-an', mission('mars-an'));
    const attempt = await t.call('/api/attempts', {method: 'POST', cookie: t.kid, body: {missionId: 'mars-an', answers: [0]}});
    assert.equal(attempt.status, 201, JSON.stringify(attempt.data));
    const insights = await t.call('/api/admin/insights', {cookie: t.admin});
    assert.equal(insights.status, 200);
    assert.ok(insights.data.misconceptions.some(m => m.missionId === 'mars-an' && m.questionIndex === 0 && m.wrongCount === 1), 'the wrong answer is counted');
    assert.equal((await t.call('/api/admin/analytics/item-analysis', {cookie: t.admin})).status, 200);
  } finally { await t.stop(); }
});

test('the project curriculum context lists CMS missions of the project world', async () => {
  const t = await start();
  try {
    await publish(t, 'mars-ctx', mission('mars-ctx'));
    const made = await t.call('/api/projects', {method: 'POST', cookie: t.kid, body: {title: 'My coding project', body: 'A small plan for a coding game about space', world: 'coding'}});
    assert.equal(made.status, 201, JSON.stringify(made.data));
    const id = made.data.project?.id || made.data.id;
    const ctx = await t.call('/api/projects/' + id + '/curriculum-context', {cookie: t.kid});
    assert.equal(ctx.status, 200, JSON.stringify(ctx.data));
    assert.ok(ctx.data.missions.some(m => m.id === 'mars-ctx'));
    assert.ok(!JSON.stringify(ctx.data).includes('"answer"'), 'no answer keys');
  } finally { await t.stop(); }
});

test('the monthly report and the guardian dashboard count work on a CMS-only mission in its world', async () => {
  const t = await start();
  try {
    await publish(t, 'mars-rep', mission('mars-rep'));
    assert.equal((await t.call('/api/attempts', {method: 'POST', cookie: t.kid, body: {missionId: 'mars-rep', answers: [1]}})).status, 201);
    const report = await t.call('/api/parents/children/' + t.learnerId + '/monthly-report', {cookie: t.guardian});
    assert.equal(report.status, 200);
    const coding = report.data.byWorld.find(w => w.worldId === 'coding');
    assert.equal(coding.activities, 1, 'the CMS-only mission is counted in its world');
    assert.equal(coding.averageScore, 1);
    const dash = await t.call('/api/parents/children/' + t.learnerId + '/dashboard', {cookie: t.guardian});
    assert.equal(dash.status, 200);
    assert.notEqual((dash.data.insights?.worlds || dash.data.worlds).coding.status, 'NOT_STARTED', 'the dashboard sees the evidence too');
  } finally { await t.stop(); }
});

test('learner responses built from live missions never carry an answer, a solution or an explanation', async () => {
  const t = await start();
  try {
    await publish(t, 'mars-leak', mission('mars-leak'));
    const made = await t.call('/api/projects', {method: 'POST', cookie: t.kid, body: {title: 'My coding project', body: 'A small plan for a coding game about space', world: 'coding'}});
    const id = made.data.project?.id || made.data.id;
    const responses = [await t.call('/api/search?q=Mars', {cookie: t.kid}), await t.call('/api/projects/' + id + '/curriculum-context', {cookie: t.kid}), await t.call('/api/assist', {method: 'POST', cookie: t.kid, body: {message: 'hint please', companionId: 'azouz', missionId: 'mars-leak'}})];
    for (const r of responses) {
      assert.equal(r.status, 200, JSON.stringify(r.data));
      assert.doesNotMatch(JSON.stringify(r.data), /"(answer|correct\w*|solution|rubric|explain\w*)"\s*:/i);
    }
  } finally { await t.stop(); }
});
