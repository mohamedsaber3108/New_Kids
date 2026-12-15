// T006 (P-04): skill-level mastery. Property tests on the BKT update, one test per state rule, the store and
// its transaction, learner vs guardian payloads, and the world comparison with engine.js masteryStatus().
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {openDatabase} from '../server/db.mjs';
import {migrations, rollbackMigration} from '../server/migrate.mjs';
import {update, evidenceWeight, stateOf, applyEvent, emptyRecord, confidenceBand, toContract, worldFromSkills, isEvidence, evidenceKind, DEFAULT_PARAMS, WORKED_EXAMPLE_HINTS} from '../server/engines/mastery-skill.mjs';
import {recordEvent} from '../server/engines/events.mjs';
import {masteryRecords, learnerView, guardianView, masteryEngine, rebuildMastery} from '../server/engines/mastery-store.mjs';
import {masteryStatus} from '../src/engine.js';
import {missions} from '../src/data.js';
import {skillsForKey} from '../server/content/skills.seed.mjs';

// a small deterministic generator (no Math.random in the engine; the tests use a fixed seed too)
function rng(seed) { let x = seed >>> 0; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

test('BKT property: p stays in [0,1] for any start, answer and weight (10 000 cases)', () => {
  const r = rng(42);
  for (let i = 0; i < 10000; i++) {
    const p = update(r(), r() < 0.5, {pGuess: r() < 0.5 ? 0.2 : 0.1}, [1, 0.5, 0.25][i % 3]);
    assert.ok(p >= 0 && p <= 1 && Number.isFinite(p), String(p));
  }
  for (const bad of [NaN, -1, 2, Infinity]) { const p = update(bad, true); assert.ok(p >= 0 && p <= 1); }
});

test('BKT property: a correct answer never lowers p, and more correct answers give more p (monotonic)', () => {
  const r = rng(7);
  for (let i = 0; i < 2000; i++) {
    const p = r(), w = [1, 0.5, 0.25][i % 3];
    assert.ok(update(p, true, {}, w) >= p - 1e-12, `p=${p} w=${w}`);
  }
  let p = DEFAULT_PARAMS.pInit;
  for (let i = 0; i < 20; i++) { const next = update(p, true); assert.ok(next >= p); p = next; }
  assert.ok(p > 0.95, 'twenty correct answers reach the mastery threshold');
  assert.ok(update(0.5, false) < update(0.5, true), 'a wrong answer gives less than a right one');
  for (const pGuess of [0.1, 0.2, 0.3]) for (const pSlip of [0.05, 0.1, 0.2]) for (let i = 0; i < 200; i++) {
    const q = i / 200;
    assert.ok(update(q, true, {pGuess, pSlip}) >= q - 1e-12, `pGuess=${pGuess} pSlip=${pSlip} p=${q}`);
  }
});

test('evidence weight: 1 with no hint, 0.5 after a hint, 0.25 after a worked example; a hinted answer moves p less', () => {
  assert.equal(evidenceWeight({}), 1);
  assert.equal(evidenceWeight({hintsUsed: 1}), 0.5);
  assert.equal(evidenceWeight({hintsUsed: 1, workedExample: true}), 0.25);
  const p = 0.3;
  assert.ok(update(p, true, {}, 1) > update(p, true, {}, 0.5) && update(p, true, {}, 0.5) > update(p, true, {}, 0.25));
  // a miss after help counts in full (applyEvent weights a wrong answer 1), so help never hides a wrong answer
  const miss = h => applyEvent({...emptyRecord(), pKnown: 0.9, evidenceCount: 3, evidenceWeight: 3}, {verb: 'answered', objectType: 'mission', success: 0, hintsUsed: h, independent: 0, at: '2026-01-01T00:00:00Z', skillIds: ['s']}).pKnown;
  assert.equal(miss(0), miss(3));
  assert.equal(WORKED_EXAMPLE_HINTS, 3, 'the worked-example threshold is pinned');
});

test('state rules: one test per row of the blueprint 10.3 table', () => {
  const base = {pKnown: 0.5, evidenceCount: 5, independentDays: [], successKinds: ['choice']};
  assert.equal(stateOf({...base, evidenceCount: 0}), 'NOT_STARTED');
  assert.equal(stateOf({...base, evidenceCount: 1, pKnown: 0.99}), 'LEARNING', 'fewer than two pieces of evidence');
  assert.equal(stateOf({...base, pKnown: 0.59}), 'PRACTISING');
  assert.equal(stateOf({...base, pKnown: 0.6}), 'STRENGTHENING');
  assert.equal(stateOf({...base, pKnown: 0.9}), 'STRENGTHENING', 'p >= 0.85 but no independent success');
  assert.equal(stateOf({...base, pKnown: 0.85, independentDays: ['2026-01-01']}), 'NEARLY_MASTERED');
  assert.equal(stateOf({...base, pKnown: 0.97, independentDays: ['2026-01-01', '2026-01-01'], successKinds: ['choice', 'make']}), 'NEARLY_MASTERED', 'two successes on the SAME day are not enough');
  assert.equal(stateOf({...base, pKnown: 0.97, independentDays: ['2026-01-01', '2026-01-02'], successKinds: ['choice']}), 'NEARLY_MASTERED', 'one evidence kind is not enough');
  assert.equal(stateOf({...base, pKnown: 0.94, independentDays: ['2026-01-01', '2026-01-02'], successKinds: ['choice', 'make']}), 'NEARLY_MASTERED', 'p must reach 0.95');
  assert.equal(stateOf({...base, pKnown: 0.95, independentDays: ['2026-01-01', '2026-01-02'], successKinds: ['choice', 'make']}), 'MASTERED');
  assert.equal(stateOf({...base, pKnown: 0.95, everMastered: true, reviewDue: true}), 'NEEDS_REVIEW');
  assert.notEqual(stateOf({...base, pKnown: 0.95, everMastered: false, reviewDue: true}), 'NEEDS_REVIEW', 'a due review alone, without earlier mastery, is not NEEDS_REVIEW');
  assert.equal(stateOf({...base, evidenceCount: 3, evidenceWeight: 1.5, pKnown: 0.7}), 'LEARNING', 'three hinted answers are 1.5 pieces of evidence');
  assert.equal(stateOf({...base, pKnown: 0.97, independentDays: ['2026-01-01', '2026-01-02'], successKinds: ['choice', 'activity']}), 'NEARLY_MASTERED', 'a generic activity is not a second kind');
});

test('applyEvent: deterministic, does not change its input, and needs two days and two kinds to master', () => {
  const evt = (at, kind = 'mission', extra = {}) => ({verb: 'answered', objectType: kind, success: 1, hintsUsed: 0, independent: 1, at, skillIds: ['s'], ...extra});
  let r = emptyRecord();
  const frozen = JSON.stringify(r);
  for (let i = 0; i < 15; i++) r = applyEvent(r, evt('2026-03-01T10:00:0' + (i % 10) + 'Z'));
  assert.equal(JSON.stringify(emptyRecord()), frozen);
  assert.equal(r.state, 'NEARLY_MASTERED', 'many right answers on one day, one kind');
  r = applyEvent(r, evt('2026-03-02T10:00:00Z'));
  assert.equal(r.state, 'NEARLY_MASTERED', 'two days but one kind');
  const failedMake = applyEvent(r, evt('2026-03-02T11:00:00Z', 'activity', {source: 'code_challenge', success: 0, independent: 0}));
  assert.equal(failedMake.state, 'NEARLY_MASTERED', 'a failed second kind does not count');
  r = applyEvent(r, evt('2026-03-02T11:00:00Z', 'activity', {source: 'code_challenge'}));
  assert.equal(r.state, 'MASTERED');
  const again = [...Array(15)].map((_, i) => evt('2026-03-01T10:00:0' + (i % 10) + 'Z')).concat([evt('2026-03-02T10:00:00Z'), evt('2026-03-02T11:00:00Z', 'activity', {source: 'code_challenge'})]).reduce(applyEvent, emptyRecord());
  assert.deepEqual(again, r, 'the same events give the same record');
  const hinted = applyEvent(emptyRecord(), evt('2026-03-03T10:00:00Z', 'mission', {hintsUsed: 1, independent: 0}));
  assert.deepEqual(hinted.independentDays, [], 'a hinted success is not independent');
  assert.equal(hinted.evidenceWeight, 0.5);
  assert.equal(applyEvent(emptyRecord(), evt('2026-03-03T10:00:00Z', 'mission', {hintsUsed: 3, independent: 0})).evidenceWeight, 0.25);
});

test('only scored answers and completions with skills are evidence; hints, starts and placement are not', () => {
  assert.ok(isEvidence({verb: 'answered', objectType: 'mission', success: 1, skillIds: ['a']}));
  assert.ok(!isEvidence({verb: 'completed', objectType: 'mission', success: 1, skillIds: ['a'], sessionId: 's1'}), 'a session mission counts through its answers only');
  assert.ok(isEvidence({verb: 'completed', objectType: 'mission', success: 1, skillIds: ['a']}), 'a direct attempt (no session) counts once');
  assert.equal(evidenceKind({objectType: 'activity', source: 'simple_quiz'}), 'activity', 'anchored: "simple" is not a simulation');
  assert.equal(evidenceKind({objectType: 'activity', source: 'code_challenge'}), 'code');
  // the real sources the server writes ('activity_' + kind)
  for (const [kind, want] of [['CODE_CHALLENGE', 'code'], ['CODE_LAB', 'code'], ['SIMULATION_CASE', 'simulation'], ['SIMULATION', 'simulation'], ['STORY_PATH', 'story'], ['STORY', 'story'], ['ENGLISH_SKILL', 'language'], ['AI_TOPIC', 'reasoning'], ['AI_TRUTH', 'reasoning'], ['THINKING_CASE', 'reasoning'], ['AGE_CHALLENGE', 'activity']]) {
    assert.equal(evidenceKind({objectType: 'activity', source: 'activity_' + kind.toLowerCase()}), want, kind);
  }
  for (const e of [{verb: 'hinted', objectType: 'hint', skillIds: ['a']}, {verb: 'answered', objectType: 'mission', success: null, skillIds: ['a']}, {verb: 'completed', objectType: 'placement', success: 1, skillIds: ['a']}, {verb: 'answered', objectType: 'mission', success: 1, skillIds: []}]) assert.ok(!isEvidence(e), JSON.stringify(e));
});

test('payloads: a learner sees a word, a guardian a word and a band, never a number; the contract shape is server side', () => {
  const r = {...emptyRecord(), pKnown: 0.9, evidenceCount: 4, state: 'STRENGTHENING'};
  assert.deepEqual(learnerView(r), {state: 'STRENGTHENING'});
  assert.deepEqual(guardianView(r), {state: 'STRENGTHENING', confidence: 'medium'}, 'high p without an independent success is not "high"');
  assert.deepEqual(guardianView({...r, state: 'NEARLY_MASTERED'}), {state: 'NEARLY_MASTERED', confidence: 'high'});
  assert.equal(confidenceBand({...r, pKnown: 0.59}), 'low');
  assert.equal(confidenceBand({...r, pKnown: 0.6}), 'medium');
  assert.equal(confidenceBand({...emptyRecord()}), null);
  for (const v of [learnerView(r), guardianView(r)]) assert.ok(!/\d/.test(JSON.stringify(v)), 'no digits at all');
  assert.deepEqual(Object.keys(toContract('s', r)).sort(), ['evidence_count', 'independent_days', 'mastered', 'p_known', 'skill_id']);
});

function freshDb() {
  const db = openDatabase(':memory:');
  db.prepare("INSERT INTO users(id,email,password_hash,role,display_name,created_at) VALUES('g1','g@x.test','x','GUARDIAN','G',?)").run(new Date().toISOString());
  db.prepare("INSERT INTO learners(id,guardian_id,nickname,age_band,created_at) VALUES('l1','g1','K','7-9',?)").run(new Date().toISOString());
  return db;
}

test('store: the event and its mastery change are one transaction; a duplicate changes nothing', () => {
  const db = freshDb();
  try {
    let n = 0;
    const opts = {id: () => 'e' + (++n), now: () => '2026-04-01T10:00:00.000Z'};
    const evt = {learnerId: 'l1', verb: 'answered', objectType: 'mission', objectId: 'm1', skillIds: ['code.L01.s1'], success: 1, dedupeKey: 'k1'};
    recordEvent(db, evt, opts);
    const first = masteryRecords(db, 'l1')['code.L01.s1'];
    assert.equal(first.evidenceCount, 1);
    assert.equal(recordEvent(db, evt, opts).duplicate, true);
    assert.equal(masteryRecords(db, 'l1')['code.L01.s1'].evidenceCount, 1, 'the duplicate did not count twice');
    // a mastery write that fails rolls the event back too
    db.exec("CREATE TRIGGER boom BEFORE INSERT ON skill_mastery WHEN NEW.skill_id='bad.skill' BEGIN SELECT RAISE(ABORT,'boom'); END");
    assert.throws(() => recordEvent(db, {...evt, skillIds: ['bad.skill'], dedupeKey: 'k2'}, opts), /boom/);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM learning_events WHERE dedupe_key='k2'").get().n, 0, 'no event without its mastery');
    // a hint event writes no mastery
    recordEvent(db, {learnerId: 'l1', verb: 'hinted', objectType: 'hint', objectId: 'h1', skillIds: ['ai.L01.s1'], hintsUsed: 1, dedupeKey: 'k3'}, opts);
    assert.equal(masteryRecords(db, 'l1')['ai.L01.s1'], undefined);
    // the contract object and the replay give the same record as the live writes
    const engine = masteryEngine(db);
    assert.deepEqual(Object.keys(engine.get('l1', 'code.L01.s1')).sort(), ['evidence_count', 'independent_days', 'mastered', 'p_known', 'skill_id']);
    assert.deepEqual(engine.update('l1', {id: 'x', child_id: 'l1', ts: '2026-04-02T10:00:00Z', type: 'submit', skill_ids: ['code.L01.s1']}), [], 'a contract submit with no correct flag is not evidence');
    const viaContract = engine.update('l1', {id: 'y', child_id: 'l1', ts: '2026-04-02T10:00:00Z', type: 'attempt', mission_id: 'm1', correct: true, independent: true, skill_ids: ['code.L01.s1']});
    assert.equal(viaContract.length, 1); assert.equal(viaContract[0].evidence_count, 2);
    rebuildMastery(db, 'l1');
    const live = JSON.stringify(masteryRecords(db, 'l1'));
    rebuildMastery(db, 'l1');
    assert.equal(JSON.stringify(masteryRecords(db, 'l1')), live, 'replaying the events rebuilds the same rows');
    // deleting the child removes its mastery
    db.prepare("DELETE FROM learners WHERE id='l1'").run();
    assert.equal(db.prepare('SELECT COUNT(*) n FROM skill_mastery').get().n, 0);
  } finally { db.close(); }
});

test('migration 12: the table, its checks, the down step and re-apply', () => {
  const db = freshDb();
  try {
    const cols = db.prepare('PRAGMA table_info(skill_mastery)').all().map(c => c.name);
    for (const c of ['learner_id', 'skill_id', 'p_known', 'evidence_count', 'state', 'ever_mastered']) assert.ok(cols.includes(c), c);
    assert.throws(() => db.prepare("INSERT INTO skill_mastery(learner_id,skill_id,p_known,state,updated_at) VALUES('l1','x',1.5,'LEARNING','t')").run(), /CHECK/);
    assert.throws(() => db.prepare("INSERT INTO skill_mastery(learner_id,skill_id,p_known,state,updated_at) VALUES('l1','x',0.5,'GENIUS','t')").run(), /CHECK/);
    const m12 = migrations.find(m => m.version === 12);
    assert.equal(m12.name, 'skill_mastery');
    rollbackMigration(db, 12);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name='skill_mastery'").get().n, 0);
    m12.up(db);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name='skill_mastery'").get().n, 1);
  } finally { db.close(); }
});

test('world comparison: worldFromSkills next to engine.js masteryStatus on fixtures (masteryStatus stays the authority)', () => {
  const world = 'coding';
  const ms = missions.filter(m => m.world === world);
  const skillIds = [...new Set(ms.flatMap(m => skillsForKey('mission:' + m.id)))];
  // Fixture 1: nothing done
  assert.equal(masteryStatus({attempts: [], projects: []}, world), 'LEARNING');
  assert.equal(worldFromSkills({}, skillIds), 'LEARNING');
  // Fixture 2: every mission perfect twice, 3 days apart, plus a project: the world rule says MASTERED
  const day = d => new Date(Date.UTC(2026, 0, d)).toISOString();
  const attempts = ms.flatMap(m => [{missionId: m.id, score: 3, total: 3, at: day(1)}, {missionId: m.id, score: 3, total: 3, at: day(5)}]);
  const world1 = masteryStatus({attempts, projects: [{world}]}, world, new Date(day(6)));
  // the same history as skill events: mission answers (choice) and one code activity (a second kind)
  let records = {};
  for (const a of attempts) for (const id of skillsForKey('mission:' + a.missionId)) records[id] = applyEvent(records[id] || emptyRecord(), {verb: 'completed', objectType: 'mission', success: 1, hintsUsed: 0, independent: 1, at: a.at, skillIds: [id]});
  const skills1 = worldFromSkills(records, skillIds);
  // Documented difference: the world rule counts whole missions and a project; the skill rule needs p >= 0.95 per
  // skill and two evidence kinds. A project carries no skill ids today (T003 map), so it cannot be the second kind.
  assert.equal(world1, 'MASTERED');
  assert.equal(skills1, 'LEARNING', 'missions alone are one evidence kind, so no skill is MASTERED');
  for (const id of skillIds) records[id] = applyEvent(records[id], {verb: 'completed', objectType: 'activity', source: 'code_challenge', success: 1, hintsUsed: 0, independent: 1, at: day(6), skillIds: [id]});
  assert.equal(worldFromSkills(records, skillIds), 'MASTERED', 'with a second evidence kind the two agree');
  // Fixture 3: half of the skills mastered -> the skill view says LEARNING (the world rule would too: not every mission done)
  const half = Object.fromEntries(skillIds.map((id, i) => [id, i % 2 ? records[id] : {...records[id], state: 'STRENGTHENING'}]));
  assert.equal(worldFromSkills(half, skillIds), 'LEARNING');
  // Fixture 4: a mastered skill that needs review -> REVIEW_NEEDED, the same word masteryStatus uses
  assert.equal(worldFromSkills({...records, [skillIds[0]]: {...records[skillIds[0]], state: 'NEEDS_REVIEW'}}, skillIds), 'REVIEW_NEEDED');
  // Fixture 5: a world whose content touches no skill
  assert.equal(worldFromSkills(records, []), 'LEARNING');
  // a second world gives the same agreement once both kinds exist
  const w2 = 'english', ms2 = missions.filter(m => m.world === w2), ids2 = [...new Set(ms2.flatMap(m => skillsForKey('mission:' + m.id)))];
  let rec2 = {};
  for (const m of ms2) for (const d of [1, 5]) for (const id of skillsForKey('mission:' + m.id)) rec2[id] = applyEvent(rec2[id] || emptyRecord(), {verb: 'completed', objectType: 'mission', success: 1, hintsUsed: 0, independent: 1, at: day(d), skillIds: [id]});
  for (const id of ids2) for (let i = 0; i < 3; i++) rec2[id] = applyEvent(rec2[id], {verb: 'completed', objectType: 'activity', source: 'english_skill', success: 1, hintsUsed: 0, independent: 1, at: day(6), skillIds: [id]});
  const a2 = ms2.flatMap(m => [{missionId: m.id, score: 3, total: 3, at: day(1)}, {missionId: m.id, score: 3, total: 3, at: day(5)}]);
  assert.equal(masteryStatus({attempts: a2, projects: [{world: w2}]}, w2, new Date(day(6))), 'MASTERED');
  assert.equal(worldFromSkills(rec2, ids2), 'MASTERED');
});

test('http: learners get the mastery word and no p value; guardians get a confidence band; an admin gets neither', async () => {
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, cookie} = {}) => { const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined}); let data = null; try { data = await res.json(); } catch { data = null; } return {status: res.status, data, cookie: res.headers.get('set-cookie')?.split(';')[0]}; };
  try {
    const admin = (await call('/api/auth/login', {method: 'POST', body: {email: 'admin@example.test', password: 'Admin-Password-Long-123'}})).cookie;
    const email = 'mastery@example.test', password = 'Guardian-Password-123';
    await call('/api/auth/register', {method: 'POST', body: {email, password, displayName: 'Parent'}});
    const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === email).id;
    await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
    let g = (await call('/api/auth/login', {method: 'POST', body: {email, password}})).cookie;
    const id = (await call('/api/guardians/learners', {method: 'POST', cookie: g, body: {nickname: 'Kid', ageYear: 10}})).data.id;
    const kid = (await call('/api/guardians/learners/' + id + '/enter', {method: 'POST', cookie: g, body: {}})).cookie;
    g = (await call('/api/auth/login', {method: 'POST', body: {email, password}})).cookie;
    const q = missions.find(m => m.id === 'coding-square');
    await call('/api/attempts', {method: 'POST', cookie: kid, body: {missionId: 'coding-square', answers: q.questions.map(x => x.answer)}});
    const mine = (await call('/api/skills/map', {cookie: kid})).data;
    const s = mine.skills.find(x => x.id === 'code.L01.s1');
    assert.equal(s.mastery, 'LEARNING', 'one piece of evidence');
    const text = JSON.stringify(mine);
    const keys = new Set(mine.skills.flatMap(x => Object.keys(x)));
    for (const k of ['p_known', 'pKnown', 'confidence', 'evidenceWeight', 'independentDays']) assert.ok(!keys.has(k), 'the child never gets ' + k);
    assert.ok(!/"p_known"|"pKnown"/.test(text));
    const theirs = (await call('/api/skills/map?learnerId=' + id, {cookie: g})).data;
    const gs = theirs.skills.find(x => x.id === 'code.L01.s1');
    assert.equal(gs.mastery, 'LEARNING');
    assert.ok(['low', 'medium', 'high'].includes(gs.confidence));
    assert.ok(!/p_known|pKnown/.test(JSON.stringify(theirs)), 'the guardian gets a band, not the number');
    const adminView = (await call('/api/skills/map', {cookie: admin})).data;
    assert.ok(adminView.skills.every(x => !('mastery' in x) && !('confidence' in x)), 'an admin sees the graph only');
    assert.equal(app.db.prepare('SELECT COUNT(*) n FROM skill_mastery WHERE learner_id=?').get(id).n >= 3, true);
  } finally { await new Promise(r => app.server.close(() => { app.db.close(); r(); })); }
});

test('migration 12 backfills mastery for children who already have events', () => {
  const db = freshDb();
  try {
    let n = 0;
    const opts = {id: () => 'b' + (++n), now: () => '2026-05-01T10:00:00.000Z'};
    for (let i = 0; i < 3; i++) recordEvent(db, {learnerId: 'l1', verb: 'answered', objectType: 'mission', objectId: 'm1', skillIds: ['ai.L01.s1'], success: 1, dedupeKey: 'bf' + i}, opts);
    const before = JSON.stringify(masteryRecords(db, 'l1'));
    rollbackMigration(db, 12);
    migrations.find(m => m.version === 12).up(db);
    assert.equal(JSON.stringify(masteryRecords(db, 'l1')), before, 'the replay gives the rows the live writes gave');
    assert.equal(masteryRecords(db, 'l1')['ai.L01.s1'].evidenceCount, 3);
  } finally { db.close(); }
});
