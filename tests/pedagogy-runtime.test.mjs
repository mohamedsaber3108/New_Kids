// T012 gap (P-42): the mission runtime asks the pedagogy engine for the mode and plays the steps in that order.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {stepOrder} from '../server/engines/pedagogy.mjs';
import {setMissionCatalog, resumeStep, getMission} from '../server/engines/activities/runtime.mjs';
import {pedagogyFor} from '../server/routes/missions-v2.mjs';

const steps = list => list.map((step, i) => ({n: i + 1, step}));
const GRAMMAR = ['hook', 'predict', 'explore', 'try', 'try', 'hint', 'apply', 'explain', 'make', 'reflect'];

test('stepOrder: productive_failure puts the attempts before the explanation, every other mode keeps the grammar order', () => {
  const s = steps(GRAMMAR);
  const canonical = s.map(x => x.n);
  for (const mode of ['worked_example', 'guided_explore', 'practice', 'interleaved', 'project', 'nope']) assert.deepEqual(stepOrder(mode, s), canonical, mode);
  assert.deepEqual(stepOrder('productive_failure', s), [1, 2, 4, 5, 3, 6, 7, 8, 9, 10]);
});

test('stepOrder: never adds or drops a step, handles missing steps and unsorted input', () => {
  const s = steps(GRAMMAR);
  const out = stepOrder('productive_failure', [...s].reverse());
  assert.deepEqual([...out].sort((a, b) => a - b), s.map(x => x.n), 'a permutation of the steps');
  assert.deepEqual(stepOrder('productive_failure', steps(['hook', 'explore', 'apply'])), [1, 2, 3], 'no try step: unchanged');
  assert.deepEqual(stepOrder('productive_failure', steps(['hook', 'try', 'apply'])), [1, 2, 3], 'no explore step: unchanged');
  assert.deepEqual(stepOrder('productive_failure', []), []);
  assert.deepEqual(stepOrder('productive_failure', undefined), []);
});

test('resumeStep: follows a valid order, ignores an order that is not a permutation', () => {
  const m = {steps: steps(['hook', 'explore', 'try', 'apply'])};
  assert.equal(resumeStep(m, []), 1);
  assert.equal(resumeStep(m, [{step: 1, correct: 1}], [1, 3, 2, 4]), 3);
  assert.equal(resumeStep(m, [{step: 1, correct: 1}, {step: 3, correct: 1}], [1, 3, 2, 4]), 2);
  assert.equal(resumeStep(m, [{step: 1, correct: 1}], [1, 3]), 2, 'too short: grammar order');
  assert.equal(resumeStep(m, [{step: 1, correct: 1}], [1, 3, 3, 9]), 2, 'not a permutation: grammar order');
  assert.equal(resumeStep(m, [1, 2, 3, 4].map(step => ({step, correct: 1})), [4, 3, 2, 1]), null);
});

const mission = id => ({
  id, schema_version: 2, version: 1, domain: 'code', level: 2, band: 'C', kind: 'practice', conceptual: true,
  skill_ids: ['code.L02.s1'], title: {ar: 'اختبار', en: 'Test'}, objective: {ar: 'يتعلم', en: 'Learn'}, companion: 'codey', estimated_minutes: 5,
  steps: ['hook', 'explore', 'try', 'apply'].map((step, i) => ({n: i + 1, step, say: {ar: 'خطوة', en: 'Step'}, activity: {type: 'choose_one', payload: {type: 'choose_one', stem: {ar: 'س', en: 'q'}, options: [{id: 'o1', text: {ar: 'أ', en: 'a'}}, {id: 'o2', text: {ar: 'ب', en: 'b'}}], multi: false}, answer_key_ref: 'k' + (i + 1), hints: [{ar: 'فكّر', en: 'Think'}]}})),
  keys: {k1: {correct_ids: ['o1']}, k2: {correct_ids: ['o1']}, k3: {correct_ids: ['o1']}, k4: {correct_ids: ['o1']}},
  provenance: {source: 'authored', license: 'owner'}, review: {status: 'published'},
});

async function start(ageYear) {
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, cookie} = {}) => {
    const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
    return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
  };
  const login = async (email, password) => (await call('/api/auth/login', {method: 'POST', body: {email, password}})).cookie;
  const admin = await login('admin@example.test', 'Admin-Password-Long-123');
  await call('/api/auth/register', {method: 'POST', body: {email: 'ped@example.test', password: 'Guardian-Password-123', displayName: 'Parent'}});
  const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === 'ped@example.test').id;
  await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
  const guardian = await login('ped@example.test', 'Guardian-Password-123');
  const learnerId = (await call('/api/guardians/learners', {method: 'POST', cookie: guardian, body: {nickname: 'Ped Kid', ageYear}})).data.id;
  const kid = (await call('/api/guardians/learners/' + learnerId + '/enter', {method: 'POST', cookie: await login('ped@example.test', 'Guardian-Password-123'), body: {}})).cookie;
  return {app, call, kid, learnerId, stop: () => new Promise(r => app.server.close(() => { app.db.close(); r(); }))};
}
const setFlag = (t, key, on) => t.app.db.prepare('UPDATE feature_flags SET enabled=? WHERE key=?').run(on ? 1 : 0, key);
const answer = (t, id, n, optionId = 'o1') => t.call('/api/learner/missions/' + id + '/steps/' + n + '/answer', {method: 'POST', cookie: t.kid, body: {response: {optionId}}});
const ped = (t, id) => pedagogyFor(t.app.db, t.learnerId, getMission(id));

test('runtime: mode flags OFF means practice and the grammar order', async () => {
  setMissionCatalog([mission('code.L02.ped-off')]);
  const t = await start(12);
  try {
    const m = await t.call('/api/learner/missions/code.L02.ped-off', {cookie: t.kid});
    assert.equal(m.status, 200);
    assert.deepEqual(m.data.pedagogy, {order: [1, 2, 3, 4]}, 'the child gets the order only, never the mode label');
    assert.deepEqual(ped(t, 'code.L02.ped-off'), {mode: 'practice', order: [1, 2, 3, 4]});
    const a = await answer(t, 'code.L02.ped-off', 1);
    assert.equal(a.data.resume, 2);
  } finally { await t.stop(); setMissionCatalog([]); }
});

test('runtime: band C, new skill, conceptual mission, flag ON: the attempt comes before the explanation', async () => {
  setMissionCatalog([mission('code.L02.ped-on')]);
  const t = await start(12);
  try {
    setFlag(t, 'PEDAGOGY_PRODUCTIVE_FAILURE', true);
    const m = await t.call('/api/learner/missions/code.L02.ped-on', {cookie: t.kid});
    assert.deepEqual(m.data.pedagogy, {order: [1, 3, 2, 4]});
    assert.deepEqual(ped(t, 'code.L02.ped-on'), {mode: 'productive_failure', order: [1, 3, 2, 4]});
    assert.equal((await t.call('/api/learner/missions/code.L02.ped-on/progress', {cookie: t.kid})).data.resume, 1);
    const a = await answer(t, 'code.L02.ped-on', 1);
    assert.equal(a.data.resume, 3, 'the child tries (step 3) before the explanation (step 2)');
    const b = await answer(t, 'code.L02.ped-on', 3);
    assert.equal(b.data.resume, 2, 'then the explanation');
    assert.equal((await t.call('/api/learner/missions/code.L02.ped-on/progress', {cookie: t.kid})).data.resume, 2, 'a reload agrees with the answer');
    const c = await answer(t, 'code.L02.ped-on', 2);
    assert.equal(c.data.resume, 4);
    assert.equal((await answer(t, 'code.L02.ped-on', 4)).data.resume, null, 'the mission completes');
  } finally { await t.stop(); setMissionCatalog([]); }
});

test('runtime: band A gets a worked example mode and the grammar order; the mode never reaches another child', async () => {
  setMissionCatalog([mission('code.L02.ped-a')]);
  const t = await start(8);
  try {
    setFlag(t, 'PEDAGOGY_WORKED_EXAMPLE', true);
    setFlag(t, 'PEDAGOGY_PRODUCTIVE_FAILURE', true);
    const m = await t.call('/api/learner/missions/code.L02.ped-a', {cookie: t.kid});
    assert.deepEqual(m.data.pedagogy, {order: [1, 2, 3, 4]});
    assert.deepEqual(ped(t, 'code.L02.ped-a'), {mode: 'worked_example', order: [1, 2, 3, 4]});
    assert.equal((await t.call('/api/learner/missions/code.L02.ped-a', {})).status, 401, 'signed out callers get nothing');
    assert.ok(!JSON.stringify(m.data).includes('correct_ids'), 'no answer keys');
  } finally { await t.stop(); setMissionCatalog([]); }
});

test('runtime: evidence from another mission makes the skill no longer new, so no productive failure order', async () => {
  setMissionCatalog([mission('code.L02.first'), mission('code.L02.second')]);
  const t = await start(12);
  try {
    setFlag(t, 'PEDAGOGY_PRODUCTIVE_FAILURE', true);
    assert.equal(ped(t, 'code.L02.second').mode, 'productive_failure', 'new skill');
    await answer(t, 'code.L02.first', 1);
    assert.deepEqual(ped(t, 'code.L02.second'), {mode: 'practice', order: [1, 2, 3, 4]}, 'the skill has evidence from another mission');
    assert.equal(ped(t, 'code.L02.first').mode, 'productive_failure', 'the mission that made the evidence keeps its mode');
  } finally { await t.stop(); setMissionCatalog([]); }
});

test('safety: a child who keeps answering the attempt wrongly still reaches the explanation, with no mastery credit and no completion', async () => {
  setMissionCatalog([mission('code.L02.ped-rescue')]);
  const t = await start(12);
  try {
    setFlag(t, 'PEDAGOGY_PRODUCTIVE_FAILURE', true);
    assert.equal((await answer(t, 'code.L02.ped-rescue', 1)).data.resume, 3);
    const first = await answer(t, 'code.L02.ped-rescue', 3, 'o2');
    assert.equal(first.data.correct, false);
    assert.equal(first.data.resume, 3, 'one wrong try: the child tries again');
    assert.equal(first.data.rescued, false);
    const second = await answer(t, 'code.L02.ped-rescue', 3, 'o2');
    assert.equal(second.data.rescued, true, 'two wrong tries: the rescue');
    assert.match(second.data.feedback.en, /hard one/, 'the move to the explanation is not framed as failure');
    assert.equal(first.data.feedback.en.includes('hard one'), false);
    assert.equal(second.data.resume, 2, 'the explanation comes next');
    const prog = await t.call('/api/learner/missions/code.L02.ped-rescue/progress', {cookie: t.kid});
    assert.equal(prog.data.resume, 2, 'a reload agrees');
    assert.equal(prog.data.steps.find(x => x.step === 3).correct, false, 'progress still shows the attempt as not correct');
    assert.equal((await answer(t, 'code.L02.ped-rescue', 2)).data.resume, 4);
    const last = await answer(t, 'code.L02.ped-rescue', 4);
    assert.equal(last.data.resume, null, 'the mission ends for the child');
    const step3 = t.app.db.prepare("SELECT correct FROM mission_step_progress WHERE mission_id='code.L02.ped-rescue' AND step=3").get();
    assert.equal(step3.correct, 0, 'the attempt stays wrong: no credit');
    assert.equal(t.app.db.prepare("SELECT count(*) AS n FROM learning_events WHERE verb='completed' AND object_id='code.L02.ped-rescue'").get().n, 0, 'no completion credit');
  } finally { await t.stop(); setMissionCatalog([]); }
});

test('safety: a mission whose attempt steps have no hint is never played attempt-first', async () => {
  const m = mission('code.L02.ped-nohint');
  m.steps[2].activity.hints = [];
  setMissionCatalog([m]);
  const t = await start(12);
  try {
    setFlag(t, 'PEDAGOGY_PRODUCTIVE_FAILURE', true);
    assert.deepEqual(ped(t, 'code.L02.ped-nohint'), {mode: 'practice', order: [1, 2, 3, 4]});
  } finally { await t.stop(); setMissionCatalog([]); }
});

test('runtime: a mission that is not marked conceptual is not played attempt-first, and a broken mission falls back instead of failing', async () => {
  const m = mission('code.L02.ped-plain');
  delete m.conceptual;
  setMissionCatalog([m]);
  const t = await start(12);
  try {
    setFlag(t, 'PEDAGOGY_PRODUCTIVE_FAILURE', true);
    assert.equal(ped(t, 'code.L02.ped-plain').mode, 'practice', 'band C, new skill, not conceptual: guided exploration is OFF, so practice');
    setFlag(t, 'PEDAGOGY_GUIDED_EXPLORE', true);
    assert.equal(ped(t, 'code.L02.ped-plain').mode, 'guided_explore');
    assert.deepEqual(ped(t, 'code.L02.ped-plain').order, [1, 2, 3, 4], 'grammar order');
    assert.deepEqual(pedagogyFor(t.app.db, t.learnerId, {id: 'x', steps: 'not a list', skill_ids: 5}), {mode: 'practice', order: []}, 'bad input never throws');
  } finally { await t.stop(); setMissionCatalog([]); }
});
