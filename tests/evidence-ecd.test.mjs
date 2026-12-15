// T007 (P-57): evidence-centred design and stealth assessment.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync, mkdtempSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createApp} from '../server/app.mjs';
import {openDatabase} from '../server/db.mjs';
import {migrations, rollbackMigration} from '../server/migrate.mjs';
import {computeObservables, validateModel, loadModels, pearson, WEIGHTS, ModelError} from '../server/engines/evidence.mjs';
import {recordObservations, calibrationReport} from '../server/engines/evidence-store.mjs';
import {applyObservation, emptyRecord, update, DEFAULT_PARAMS} from '../server/engines/mastery-skill.mjs';
import {masteryRecords, rebuildMastery} from '../server/engines/mastery-store.mjs';
import {recordEvent} from '../server/engines/events.mjs';
import {SKILL_IDS} from '../server/content/skills.seed.mjs';
import {simulations} from '../src/narratives.js';
import {missions} from '../src/data.js';

const models = JSON.parse(readFileSync(new URL('../server/content/evidence-models.json', import.meta.url), 'utf8'));
const paper = models.simulations['paper-waste'];
const scenes = rights => rights.map((r, i) => ({step: i, success: r ? 1 : 0}));
const names = list => list.map(o => o.observable).sort();

test('models: every simulation has a valid model; a damaged file stops loading', () => {
  const data = loadModels({simulations, missions, skillIds: SKILL_IDS});
  for (const s of simulations) assert.ok(data.simulations[s.id], s.id);
  const dir = mkdtempSync(join(tmpdir(), 'usam-ecd-'));
  const bad = (mutate, code) => {
    const copy = JSON.parse(JSON.stringify(models)); mutate(copy);
    const file = join(dir, 'm.json'); writeFileSync(file, JSON.stringify(copy));
    assert.throws(() => loadModels({simulations, missions, skillIds: SKILL_IDS, file}), e => e instanceof ModelError && e.code.startsWith(code), code);
  };
  bad(c => { delete c.simulations['fair-robot']; }, 'simulation_without_evidence_model');
  bad(c => { c.simulations['paper-waste'].evidence_model[0].skill = 'no.such.skill'; }, 'observable_skill_not_in_competency_model');
  bad(c => { c.simulations['paper-waste'].evidence_model[0].weight = 'high'; }, 'bad_weight');
  bad(c => { c.simulations['paper-waste'].evidence_model[0].rule = {type: 'llm_judgement'}; }, 'bad_rule');
  bad(c => { c.simulations['paper-waste'].evidence_model[0].rule.scene = 9; }, 'bad_scene');
  bad(c => { c.simulations['ghost'] = c.simulations['paper-waste']; }, 'model_for_unknown_simulation');
  bad(c => { c.missions['no-mission'] = c.simulations['paper-waste']; }, 'model_for_unknown_mission');
  assert.throws(() => validateModel({competency_model: [], evidence_model: []}, {skillIds: SKILL_IDS, scenes: 3}), /evidence_model_required/);
});

test('observables: computed from the per-scene events only, by fixed rules', () => {
  assert.deepEqual(names(computeObservables(scenes([1, 1, 1]), paper)), ['chose_a_small_reversible_test', 'compared_before_and_after', 'measured_before_acting']);
  assert.deepEqual(names(computeObservables(scenes([1, 0, 0]), paper)), ['measured_before_acting'], 'scene 1 and 2 wrong: no positive for them, negatives ignored on attempt 1');
  assert.deepEqual(names(computeObservables(scenes([0, 1, 0]), paper, {attemptNo: 2, previous: scenes([0, 0, 0])})), ['acted_before_measuring', 'chose_a_small_reversible_test', 'claimed_success_without_numbers']);
  const garden = models.simulations['garden-sensor'];
  assert.ok(names(computeObservables(scenes([1, 1, 1]), garden, {attemptNo: 2, previous: scenes([1, 0, 1])})).includes('improved_on_a_later_attempt'));
  assert.ok(!names(computeObservables(scenes([1, 1, 1]), garden, {attemptNo: 1})).includes('improved_on_a_later_attempt'), 'no retry on a first attempt');
  assert.deepEqual(computeObservables([], paper), [], 'no events, no observables');
  // the rules read only step and success: extra fields (even text) change nothing
  assert.deepEqual(computeObservables(scenes([1, 1, 1]).map(e => ({...e, note: 'free text'})), paper), computeObservables(scenes([1, 1, 1]), paper));
});

test('first attempt: negative observables are ignored (exploring is not punished); from attempt 2 they count', () => {
  const first = computeObservables(scenes([0, 0, 0]), paper, {attemptNo: 1});
  assert.ok(first.every(o => o.direction === '+'), JSON.stringify(first));
  assert.deepEqual(first, []);
  const second = computeObservables(scenes([0, 0, 0]), paper, {attemptNo: 2, previous: scenes([0, 0, 0])});
  assert.deepEqual(names(second), ['acted_before_measuring', 'claimed_success_without_numbers']);
  assert.ok(second.every(o => o.direction === '-' && o.weight === WEIGHTS.low));
});

test('weights: low = 0.25 and medium = 0.5 of a strong item; an observable moves p less than a graded answer and never masters alone', () => {
  assert.deepEqual(WEIGHTS, {low: 0.25, medium: 0.5});
  const p0 = DEFAULT_PARAMS.pInit;
  const strong = update(p0, true, {pGuess: DEFAULT_PARAMS.pGuessOpen}, 1);
  const medium = applyObservation(emptyRecord(), {positive: true, weight: 0.5, at: 't'}).pKnown;
  const low = applyObservation(emptyRecord(), {positive: true, weight: 0.25, at: 't'}).pKnown;
  assert.ok(strong > medium && medium > low && low > p0, [strong, medium, low].join(' '));
  let r = emptyRecord();
  for (let i = 0; i < 60; i++) r = applyObservation(r, {positive: true, weight: 0.5, at: '2026-01-0' + (1 + (i % 9)) + 'T00:00:00Z'});
  assert.ok(r.pKnown > 0.95);
  assert.notEqual(r.state, 'MASTERED', 'observables are never independent successes or a second kind');
  assert.deepEqual(r.independentDays, []);
  assert.deepEqual(r.successKinds, []);
  const neg = applyObservation({...emptyRecord(), pKnown: 0.8, evidenceCount: 4, evidenceWeight: 4}, {positive: false, weight: 0.25, at: 't'});
  assert.ok(neg.pKnown < 0.8 && neg.pKnown > update(0.8, false, {pGuess: 0.1}, 1), 'a low negative moves p down a little');
});

function freshDb() {
  const db = openDatabase(':memory:');
  db.prepare("INSERT INTO users(id,email,password_hash,role,display_name,created_at) VALUES('g1','g@x.test','x','GUARDIAN','G',?)").run(new Date().toISOString());
  for (let i = 1; i <= 7; i++) db.prepare("INSERT INTO learners(id,guardian_id,nickname,age_band,created_at) VALUES(?,'g1','K','7-9',?)").run('l' + i, new Date().toISOString());
  return db;
}

test('store: observations are stored and applied once per attempt; the attempt number counts; replay gives the same mastery', () => {
  const db = freshDb();
  try {
    const at = '2026-06-01T10:00:00.000Z';
    const first = recordObservations(db, {learnerId: 'l1', attemptRef: 'a1', itemId: 'paper-waste', model: paper, sceneEvents: scenes([0, 0, 0]), at});
    assert.deepEqual(first, [], 'first attempt, all wrong: nothing counts');
    assert.deepEqual(recordObservations(db, {learnerId: 'l1', attemptRef: 'a1', itemId: 'paper-waste', model: paper, sceneEvents: scenes([0, 0, 0]), at}), [], 'the same attempt twice changes nothing');
    assert.equal(db.prepare("SELECT attempt_no FROM evidence_attempts WHERE attempt_ref='a1'").get().attempt_no, 1);
    const second = recordObservations(db, {learnerId: 'l1', attemptRef: 'a2', itemId: 'paper-waste', model: paper, sceneEvents: scenes([1, 1, 1]), at: '2026-06-01T10:05:00.000Z'});
    assert.equal(second.length, 3);
    assert.equal(db.prepare("SELECT attempt_no FROM evidence_attempts WHERE attempt_ref='a2'").get().attempt_no, 2);
    const live = masteryRecords(db, 'l1');
    assert.ok(live['ct.L12.s3'].pKnown > DEFAULT_PARAMS.pInit && live['ent.L08.s2'].pKnown > DEFAULT_PARAMS.pInit);
    rebuildMastery(db, 'l1');
    assert.deepEqual(masteryRecords(db, 'l1'), live, 'the replay merges events and observations in time order');
    db.prepare("DELETE FROM learners WHERE id='l1'").run();
    assert.equal(db.prepare('SELECT COUNT(*) n FROM evidence_observations').get().n + db.prepare('SELECT COUNT(*) n FROM evidence_attempts').get().n, 0, 'deleting the child removes them');
  } finally { db.close(); }
});

test('calibration: correlation per observable against DIRECT mastery; aggregate only; small groups suppressed', () => {
  const db = freshDb();
  try {
    let n = 0;
    const opts = at => ({id: () => 'e' + (++n), now: () => at});
    // learners l1..l6: more direct right answers on ct.L12.s3 go with more "compared_before_and_after"
    for (let i = 1; i <= 6; i++) {
      for (let k = 0; k < 6; k++) recordEvent(db, {learnerId: 'l' + i, verb: 'answered', objectType: 'mission', objectId: 'm1', skillIds: ['ct.L12.s3', 'ent.L08.s2'], success: k < i ? 1 : 0, dedupeKey: 'd' + i + '-' + k}, opts('2026-06-0' + (1 + (k % 5)) + 'T09:00:00.000Z'));
      recordObservations(db, {learnerId: 'l' + i, attemptRef: 's' + i, itemId: 'paper-waste', model: paper, sceneEvents: scenes([1, 1, i >= 4]), at: '2026-06-06T10:00:00.000Z'});
    }
    const report = calibrationReport(db, 5);
    const row = report.observables.find(o => o.observable === 'compared_before_and_after');
    assert.equal(row.learners, 6);
    assert.ok(row.correlation > 0.5, 'convergent: ' + row.correlation);
    const flat = report.observables.find(o => o.observable === 'measured_before_acting');
    assert.equal(flat.correlation, null, 'every learner showed it: no spread, no correlation');
    // privacy: no learner id or per-learner value anywhere in the report
    const text = JSON.stringify(report);
    for (let i = 1; i <= 7; i++) assert.ok(!text.includes('"l' + i + '"'), 'no learner id');
    assert.deepEqual(Object.keys(row).sort(), ['correlation', 'direction', 'itemId', 'learners', 'observable', 'skillId', 'suppressed']);
    // a group under the minimum cohort reports no correlation and no count
    const small = calibrationReport(db, 10).observables.find(o => o.observable === 'compared_before_and_after');
    assert.deepEqual([small.suppressed, small.learners, small.correlation], [true, null, null]);
    assert.equal(pearson([1, 2, 3], [2, 4, 6]).toFixed(6), '1.000000');
    assert.equal(pearson([1], [1]), null);
  } finally { db.close(); }
});

test('migration 13: tables, checks, down and re-apply', () => {
  const db = freshDb();
  try {
    assert.throws(() => db.prepare("INSERT INTO evidence_observations(learner_id,attempt_ref,item_id,observable,skill_id,direction,weight,attempt_no,at) VALUES('l1','a','i','o','s','x',0.5,1,'t')").run(), /CHECK/);
    assert.throws(() => db.prepare("INSERT INTO evidence_observations(learner_id,attempt_ref,item_id,observable,skill_id,direction,weight,attempt_no,at) VALUES('l1','a','i','o','s','+',1,1,'t')").run(), /CHECK/, 'an observable never has a full weight');
    const m13 = migrations.find(m => m.version === 13);
    assert.equal(m13.name, 'evidence_observations');
    rollbackMigration(db, 13);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name IN ('evidence_observations','evidence_attempts')").get().n, 0);
    m13.up(db);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name IN ('evidence_observations','evidence_attempts')").get().n, 2);
  } finally { db.close(); }
});

test('http: a simulation attempt writes scene events and observables; the admin report is aggregate only and admin only', async () => {
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, cookie} = {}) => { const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined}); let data = null; try { data = await res.json(); } catch { data = null; } return {status: res.status, data, cookie: res.headers.get('set-cookie')?.split(';')[0]}; };
  try {
    const admin = (await call('/api/auth/login', {method: 'POST', body: {email: 'admin@example.test', password: 'Admin-Password-Long-123'}})).cookie;
    const email = 'ecd@example.test', password = 'Guardian-Password-123';
    await call('/api/auth/register', {method: 'POST', body: {email, password, displayName: 'Parent'}});
    const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === email).id;
    await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
    let g = (await call('/api/auth/login', {method: 'POST', body: {email, password}})).cookie;
    const id = (await call('/api/guardians/learners', {method: 'POST', cookie: g, body: {nickname: 'Kid', ageYear: 10}})).data.id;
    const kid = (await call('/api/guardians/learners/' + id + '/enter', {method: 'POST', cookie: g, body: {}})).cookie;
    const post = choices => call('/api/activities', {method: 'POST', cookie: kid, body: {kind: 'SIMULATION_CASE', payload: {id: 'paper-waste', choices, reflection: 'We measured and compared the numbers.'}}});
    assert.equal((await post([1, 1, 1])).status, 201);
    const scenesStored = app.db.prepare("SELECT step,success,skill_ids FROM learning_events WHERE learner_id=? AND source='sim_scene' ORDER BY step").all(id);
    assert.deepEqual(scenesStored.map(r => [r.step, r.success, r.skill_ids]), [[0, 0, null], [1, 0, null], [2, 0, null]], 'one answered event per scene, no skills (they are not direct evidence)');
    assert.equal(app.db.prepare('SELECT COUNT(*) n FROM evidence_observations WHERE learner_id=?').get(id).n, 0, 'first attempt all wrong: nothing counts');
    assert.equal((await post([0, 0, 0])).status, 201);
    assert.equal(app.db.prepare('SELECT COUNT(*) n FROM evidence_observations WHERE learner_id=?').get(id).n, 3);
    assert.equal((await call('/api/admin/analytics/evidence-calibration', {cookie: kid})).status, 403, 'a child cannot read it');
    assert.equal((await call('/api/admin/analytics/evidence-calibration')).status, 401);
    const report = await call('/api/admin/analytics/evidence-calibration', {cookie: admin});
    assert.equal(report.status, 200);
    assert.ok(report.data.observables.every(o => o.suppressed && o.learners === null && o.correlation === null), 'one learner: everything suppressed');
    assert.ok(!JSON.stringify(report.data).includes(id), 'no learner id');
  } finally { await new Promise(r => app.server.close(() => { app.db.close(); r(); })); }
});
