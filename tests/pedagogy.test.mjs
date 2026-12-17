// T012 (P-42): pedagogy mode engine (E30). Table-driven chooseMode, rescue timing, interleave only mastered,
// flags respected, determinism, aggregate-only admin report with auth checks, no autostart.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {PRIVACY_MIN_COHORT} from '../server/analytics.mjs';
import {SKILLS} from '../server/content/skills.seed.mjs';
import {chooseMode, wantedMode, MODES, MODE_FLAGS, fadedExampleStage, productiveFailureRescue, RESCUE_AFTER, interleaveSet, freeChoiceSet, inquiryCircleViews} from '../server/engines/pedagogy.mjs';
import {STATES} from '../server/engines/mastery-skill.mjs';

const ALL_ON = Object.fromEntries(Object.values(MODE_FLAGS).map(k => [k, true]));
const NONE_ON = {};

test('chooseMode follows the critical review table (all modes on)', () => {
  const table = [
    ['NOT_STARTED', 'A', {}, 'worked_example'],
    ['NOT_STARTED', 'B', {conceptual: true}, 'worked_example'],
    ['NOT_STARTED', 'C', {conceptual: true}, 'productive_failure'],
    ['NOT_STARTED', 'D', {conceptual: true}, 'productive_failure'],
    ['NOT_STARTED', 'C', {}, 'guided_explore'],
    ['NOT_STARTED', 'D', {conceptual: false}, 'guided_explore'],
    ['LEARNING', 'A', {}, 'practice'],
    ['LEARNING', 'D', {conceptual: true}, 'practice'],
    ['PRACTISING', 'B', {}, 'practice'],
    ['STRENGTHENING', 'C', {}, 'practice'],
    ['NEARLY_MASTERED', 'D', {}, 'practice'],
    ['NEEDS_REVIEW', 'A', {}, 'practice'],
    ['MASTERED', 'A', {}, 'interleaved'],
    ['MASTERED', 'D', {projectDue: true}, 'project'],
  ];
  for (const [state, band, meta, want] of table) assert.equal(chooseMode(state, band, meta, ALL_ON), want, state + ' ' + band + ' ' + JSON.stringify(meta));
  for (const st of STATES) for (const b of ['A', 'B', 'C', 'D']) assert.ok(MODES.includes(chooseMode(st, b, {}, ALL_ON)), 'every state has a mode');
});

test('flags: a mode that is off is never chosen; practice is the last stop', () => {
  assert.equal(chooseMode('NOT_STARTED', 'A', {}, NONE_ON), 'practice', 'production default: everything off');
  assert.equal(chooseMode('NOT_STARTED', 'A', {}), 'practice', 'missing flags fail closed');
  for (const k of Object.values(MODE_FLAGS)) assert.equal(chooseMode('NOT_STARTED', 'A', {}, {[k]: false}), 'practice', 'explicitly off');
  assert.equal(chooseMode('NOT_STARTED', 'A', {}, {[MODE_FLAGS.worked_example]: 'yes'}), 'practice', 'a truthy non-boolean is not on');
  for (const st of STATES) for (const b of ['A','B','C','D']) for (const meta of [{}, {conceptual:true}, {projectDue:true}, {priorKnowledge:true}])
    assert.equal(chooseMode(st, b, meta), 'practice', 'no mode leaks without flags');
  assert.equal(chooseMode('MASTERED', 'A', {}, NONE_ON), 'practice');
  const noPF = {...ALL_ON, [MODE_FLAGS.productive_failure]: false};
  assert.equal(chooseMode('NOT_STARTED', 'D', {conceptual: true}, noPF), 'worked_example', 'falls back to the worked example');
  const noPFnoWE = {...noPF, [MODE_FLAGS.worked_example]: false};
  assert.equal(chooseMode('NOT_STARTED', 'D', {conceptual: true}, noPFnoWE), 'practice');
  assert.equal(chooseMode('NOT_STARTED', 'D', {conceptual: true}, {...ALL_ON, [MODE_FLAGS.productive_failure]: false, [MODE_FLAGS.worked_example]: false}), 'practice');
  const noProject = {...ALL_ON, [MODE_FLAGS.project]: false};
  assert.equal(chooseMode('MASTERED', 'D', {projectDue: true}, {...noProject, [MODE_FLAGS.interleaved]: false}), 'practice');
  assert.equal(chooseMode('NOT_STARTED', 'D', {}, {...ALL_ON, [MODE_FLAGS.guided_explore]: false}), 'practice');
  assert.equal(chooseMode('NOT_STARTED', 'C', {}, ALL_ON), 'guided_explore', 'band C/D, not conceptual');
  assert.equal(chooseMode('NOT_STARTED', 'A', {priorKnowledge: true}, ALL_ON), 'practice', 'expertise reversal');
  assert.equal(chooseMode('NOT_STARTED', 'X', {}, ALL_ON), 'worked_example', 'unknown band takes the lower-load path');
  assert.equal(chooseMode('MASTERED', 'D', {projectDue: true}, noProject), 'interleaved');
  for (const mode of Object.keys(MODE_FLAGS)) {
    const flags = {...ALL_ON, [MODE_FLAGS[mode]]: false};
    for (const st of STATES) for (const b of ['A', 'B', 'C', 'D']) for (const meta of [{}, {conceptual: true}, {projectDue: true}])
      assert.notEqual(chooseMode(st, b, meta, flags), mode, mode + ' is off but was chosen for ' + st + b);
  }
  assert.equal(wantedMode('NOT_STARTED', 'A', {}), 'worked_example', 'wantedMode ignores flags');
});

test('faded example stages and productive failure rescue timing', () => {
  assert.deepEqual([0, 1, 2, 5].map(fadedExampleStage), ['full_example', 'completion', 'independent', 'independent']);
  assert.equal(fadedExampleStage(-1), 'full_example');
  assert.equal(fadedExampleStage(1.5), 'full_example');
  assert.equal(fadedExampleStage({done: 2}), 'independent');
  assert.equal(fadedExampleStage({done: 2, lastCorrect: false}), 'completion', 'failure holds the stage');
  assert.equal(fadedExampleStage({done: 2, hintsUsed: 1}), 'completion', 'a hinted step holds the stage');
  assert.equal(fadedExampleStage({done: 1, hintsUsed: 1}), 'full_example', 'a hint on the first step holds at the full example');
  assert.equal(fadedExampleStage({done: 1, lastCorrect: true}), 'completion', 'one clear step is not enough for independent');
  assert.equal(RESCUE_AFTER, 2);
  const canonical = {steps: ['a', 'b']};
  assert.deepEqual(productiveFailureRescue({failedAttempts: 2, attempt: 'x', canonical}), {rescue: false, reason: 'mode_off'}, 'mode off without flags');
  assert.deepEqual(productiveFailureRescue({failedAttempts: 0, attempt: 'x', canonical}, ALL_ON), {rescue: false});
  assert.deepEqual(productiveFailureRescue({failedAttempts: 1, attempt: 'x', canonical}, ALL_ON), {rescue: false}, 'not after one failure');
  assert.deepEqual(productiveFailureRescue({failedAttempts: 2, attempt: 'x', canonical}, ALL_ON), {rescue: true, framing: 'compare', comparison: {attempt: 'x', canonical}}, 'after two');
  assert.equal(productiveFailureRescue({failedAttempts: 3, attempt: 'x', canonical}, ALL_ON).rescue, true);
  assert.deepEqual(productiveFailureRescue({failedAttempts: 5, attempt: 'x'}, ALL_ON), {rescue: false, reason: 'no_canonical'}, 'no canonical solution, no rescue');
});

test('interleaveSet: three mastered skills of the domain, never an unmastered one', () => {
  const sk = (skillId, domain, state, lastAt) => ({skillId, domain, state, lastAt});
  const learner = {skills: [
    sk('c1', 'coding', 'MASTERED', '2026-03-01'), sk('c2', 'coding', 'MASTERED', '2026-01-01'), sk('c3', 'coding', 'MASTERED', '2026-02-01'),
    sk('c4', 'coding', 'MASTERED', '2026-04-01'), sk('c5', 'coding', 'NEARLY_MASTERED', '2025-01-01'), sk('c6', 'coding', 'NEEDS_REVIEW', '2025-01-01'),
    sk('c7', 'coding', 'LEARNING', '2025-01-01'), sk('a1', 'ai', 'MASTERED', '2025-01-01'),
  ]};
  assert.deepEqual(interleaveSet(learner, 'coding'), [], 'mode off without flags');
  const set = interleaveSet(learner, 'coding', ALL_ON);
  assert.deepEqual(set, ['c2', 'c3', 'c1'], 'oldest practice first, three skills');
  assert.ok(set.every(id => learner.skills.find(s => s.skillId === id).state === 'MASTERED'));
  assert.deepEqual(interleaveSet(learner, 'ai', ALL_ON), [], 'fewer than three mastered: no set');
  assert.deepEqual(interleaveSet({skills: learner.skills.filter(s => s.state !== 'MASTERED')}, 'coding', ALL_ON), []);
  assert.deepEqual(interleaveSet({skills: [...learner.skills, {domain: 'coding', state: 'MASTERED'}]}, 'coding', ALL_ON), set, 'an entry without an id does not break it');
  assert.deepEqual(interleaveSet(learner, 'coding', ALL_ON), set, 'deterministic');
  const dup = {skills: [...learner.skills, {skillId: 'c1', domain: 'coding', state: 'MASTERED', lastAt: '2026-05-01'}]};
  assert.deepEqual(interleaveSet(dup, 'coding', ALL_ON), ['c2', 'c3', 'c1'], 'the same skill never appears twice');
});

test('freeChoiceSet: three open missions, different worlds first, no locked or retired, never started', () => {
  const learner = {skills: [{skillId: 's1', state: 'MASTERED'}]};
  const ms = [
    {id: 'm1', world: 'w1', skillIds: ['s1']},
    {id: 'm2', world: 'w1', skillIds: ['s2']},
    {id: 'm3', world: 'w1', skillIds: ['s3']},
    {id: 'm4', world: 'w2', skillIds: ['s4']},
    {id: 'm5', world: 'w3', skillIds: ['s5'], locked: true},
    {id: 'm6', world: 'w3', skillIds: ['s6'], retired: true},
    {id: 'm7', world: 'w4', skillIds: ['s7']},
    {id: 'm8', world: 'w5', skillIds: []},
  ];
  assert.deepEqual(freeChoiceSet(learner, ms), ['m2', 'm4', 'm7']);
  assert.ok(!freeChoiceSet(learner, ms).includes('m8'), 'a mission with no skills is not offered');
  assert.deepEqual(freeChoiceSet(learner, ms.slice(0, 3)), ['m2', 'm3'], 'fewer than three suitable: returns what exists');
  assert.deepEqual(freeChoiceSet({skills: []}, []), []);
});

test('inquiryCircleViews: only authored viewpoints, exactly three', () => {
  const v = n => Array.from({length: n}, (_, i) => ({companion: 'c' + i, text: {ar: 'ا', en: 'a' + i}, extra: 'x'}));
  assert.equal(inquiryCircleViews({viewpoints: v(3)}).length, 3);
  assert.equal(inquiryCircleViews({viewpoints: v(5)}).length, 3);
  assert.deepEqual(inquiryCircleViews({viewpoints: v(2)}), [], 'fewer than three authored: none, nothing is generated');
  assert.deepEqual(inquiryCircleViews({}), []);
  assert.deepEqual(Object.keys(inquiryCircleViews({viewpoints: v(3)})[0]), ['companion', 'text']);
});

test('the engine has no clock, randomness, database or autostart', async () => {
  const {readFileSync} = await import('node:fs');
  const src = readFileSync(new URL('../server/engines/pedagogy.mjs', import.meta.url), 'utf8');
  assert.ok(!/^import\s/m.test(src), 'the module imports nothing');
  assert.deepEqual(Object.keys(await import('../server/engines/pedagogy.mjs')).sort(), ['FREE_CHOICE_SIZE','INTERLEAVE_SIZE','MODE_FLAGS','MODES','RESCUE_AFTER','chooseMode','fadedExampleStage','freeChoiceSet','inquiryCircleViews','interleaveSet','productiveFailureRescue','stepOrder','wantedMode'].sort());
  assert.deepEqual(chooseMode('NOT_STARTED', 'A', {}, ALL_ON), chooseMode('NOT_STARTED', 'A', {}, ALL_ON));
  assert.ok(!/Math\.random|Date\.now|new Date|autostart/i.test(src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')));
});

test('http: mode distribution is admin only, aggregate, hides small cohorts; flags are admin-toggled and audited', async () => {
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, cookie} = {}) => {
    const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
    return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
  };
  const path = '/api/admin/analytics/pedagogy-modes';
  try {
    assert.equal(app.db.prepare("SELECT count(*) AS n FROM feature_flags WHERE key LIKE 'PEDAGOGY_%' AND enabled=0").get().n, 5, 'five flags, all off');
    assert.equal((await call(path)).status, 401);
    const admin = (await call('/api/auth/login', {method: 'POST', body: {email: 'admin@example.test', password: 'Admin-Password-Long-123'}})).cookie;
    const email = 'ped@example.test', password = 'Guardian-Password-123';
    await call('/api/auth/register', {method: 'POST', body: {email, password, displayName: 'Parent'}});
    const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === email).id;
    await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
    const g = (await call('/api/auth/login', {method: 'POST', body: {email, password}})).cookie;
    assert.equal((await call(path, {cookie: g})).status, 403, 'a guardian is refused');
    assert.equal((await call('/api/admin/feature-flags/PEDAGOGY_PROJECT', {method: 'PATCH', cookie: g, body: {enabled: true}})).status, 403);
    // seed mastery rows: one band-A skill with enough learners, one with too few
    const a = SKILLS.find(s => s.band === 'A'), b = SKILLS.find(s => s.band === 'B');
    const ins = app.db.prepare("INSERT INTO learners(id,guardian_id,nickname,age_band,created_at) VALUES(?,?,?,?,?)");
    const mast = app.db.prepare("INSERT INTO skill_mastery(learner_id,skill_id,p_known,state,updated_at) VALUES(?,?,?,?,?)");
    for (let i = 0; i < PRIVACY_MIN_COHORT; i++) { ins.run('p' + i, gid, 'P' + i, '7-9', '2026-01-01'); mast.run('p' + i, a.id, 0.1, 'NOT_STARTED', '2026-01-01'); }
    mast.run('p0', b.id, 0.1, 'NOT_STARTED', '2026-01-01');
    const c = SKILLS.find(s => s.band === 'C');
    for (let i = 0; i < PRIVACY_MIN_COHORT - 1; i++) mast.run('p' + i, c.id, 0.99, 'MASTERED', '2026-01-01');
    const d = SKILLS.find(s => s.band === 'D');
    for (let i = 0; i < PRIVACY_MIN_COHORT; i++) mast.run('p' + i, d.id, 0.99, 'MASTERED', '2026-01-01');
    const off = (await call(path, {cookie: admin})).data;
    const cellA = off.rows.find(r => r.domain === a.pillar && r.band === a.band);
    assert.equal(cellA.counts.practice, PRIVACY_MIN_COHORT, 'flags off: everything is practice');
    assert.equal(cellA.counts.worked_example, 0);
    const small = off.rows.find(r => r.domain === b.pillar && r.band === b.band && r.hidden);
    assert.ok(small && small.counts === null && small.learners === null, 'a cell under the cohort is hidden');
    const edge = off.rows.find(r => r.domain === c.pillar && r.band === 'C');
    assert.ok(edge && edge.hidden, 'cohort - 1 is still hidden');
    assert.equal(off.unit, 'learner-skill pairs');
    assert.ok(!JSON.stringify(off).match(/"p\d"/) && !JSON.stringify(off).includes(gid), 'no learner id');
    // turn the worked example on: the distribution moves, the change is audited
    assert.equal((await call('/api/admin/feature-flags/PEDAGOGY_WORKED_EXAMPLE', {method: 'PATCH', cookie: admin, body: {enabled: 'yes'}})).status, 400);
    assert.equal((await call('/api/admin/feature-flags/PEDAGOGY_NOPE', {method: 'PATCH', cookie: admin, body: {enabled: true}})).status, 404, 'only the five known flags');
    assert.equal((await call('/api/admin/feature-flags/PEDAGOGY_PROJECT', {method: 'PATCH', body: {enabled: true}})).status, 401, 'no session');
    assert.equal((await call('/api/admin/feature-flags/PEDAGOGY_WORKED_EXAMPLE', {method: 'PATCH', cookie: admin, body: {enabled: true}})).status, 200);
    const on = (await call(path, {cookie: admin})).data;
    const cellOn = on.rows.find(r => r.domain === a.pillar && r.band === a.band);
    assert.equal(cellOn.counts.worked_example, PRIVACY_MIN_COHORT, 'the flag changes the result');
    assert.equal((await call('/api/admin/feature-flags/PEDAGOGY_INTERLEAVED', {method: 'PATCH', cookie: admin, body: {enabled: true}})).status, 200);
    const on2 = (await call(path, {cookie: admin})).data;
    const cellD = on2.rows.find(r => r.domain === d.pillar && r.band === 'D');
    assert.ok(cellD && !cellD.hidden && cellD.counts.interleaved === PRIVACY_MIN_COHORT, 'mastered skills show interleaved');
    const au = app.db.prepare("SELECT actor_id,target_id FROM audit WHERE action='FEATURE_PEDAGOGY_WORKED_EXAMPLE_ON'").get();
    assert.ok(au && au.actor_id && au.target_id === 'PEDAGOGY_WORKED_EXAMPLE', 'the audit names the actor and flag');
    assert.equal(app.db.prepare("SELECT enabled FROM feature_flags WHERE key='PEDAGOGY_WORKED_EXAMPLE'").get().enabled, 1, 'flag is on in the database');
    assert.equal((await call('/api/admin/feature-flags/PEDAGOGY_WORKED_EXAMPLE', {method: 'PATCH', cookie: admin, body: {enabled: false}})).status, 200);
    assert.ok(app.db.prepare("SELECT 1 FROM audit WHERE action='FEATURE_PEDAGOGY_WORKED_EXAMPLE_OFF'").get(), 'off is audited');
    let last = 200;
    for (let i = 0; i < 12 && last !== 429; i++) last = (await call(path, {cookie: admin})).status;
    assert.equal(last, 429, 'the report is rate limited like other full scans');
  } finally { await new Promise(r => app.server.close(() => { app.db.close(); r(); })); }
});
