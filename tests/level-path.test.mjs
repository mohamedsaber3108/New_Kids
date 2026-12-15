// T013 (P-33): level path unlock rules, placement boundaries, the API, and guardian read-only positions.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {LEVELS} from '../server/content/curriculum/levels.mjs';
import {entryLevelFor, levelComplete, levelPath, startPlacement, answerPlacement, runPlacement, PLACEMENT_SPAN} from '../server/engines/level-path.mjs';
import {levelsView, levelPositions} from '../server/routes/curriculum.mjs';
import {questionsForDomain, domainAnswerIndices, placementQuestions} from '../src/placement.js';
import {migrations, rollbackMigration} from '../server/migrate.mjs';

const math = LEVELS.filter(l => l.domain === 'math');

test('domain placement banks: five existing worlds plus math and life, scored from option indexes', () => {
  for (const d of ['eng', 'code', 'ai', 'ct', 'ent', 'math', 'life']) {
    const qs = questionsForDomain(d);
    assert.ok(qs.length > 0 && qs.length <= 8, d);
    assert.ok(qs.every(q => q.optionsEn.length === q.optionsAr.length && q.answer < q.optionsEn.length));
  }
  const answers = placementQuestions.map(q => q.answer);
  assert.deepEqual(domainAnswerIndices(answers, 'math'), []);
  assert.deepEqual(domainAnswerIndices(answers, 'eng'), [1, 2], 'the English answers are the option indexes, not booleans');
});


const skillStatesFor = (level, states) => Object.fromEntries(level.skillIds.map((id, i) => [id, states[i] || 'NOT_STARTED']));

test('level completion: two of three skills mastered, or the level project', () => {
  assert.equal(levelComplete(['MASTERED', 'MASTERED', 'NOT_STARTED']), true);
  assert.equal(levelComplete(['MASTERED', 'LEARNING', 'NOT_STARTED']), false);
  assert.equal(levelComplete(['MASTERED', 'MASTERED', 'MASTERED'], false), true);
  assert.equal(levelComplete(['NOT_STARTED', 'NOT_STARTED', 'NOT_STARTED'], true), true);
});

test('entry levels: A starts at 1, C at 13, math band C', () => {
  assert.equal(entryLevelFor(LEVELS, 'math', 'A'), 1);
  assert.equal(entryLevelFor(LEVELS, 'math', 'C'), 13);
  assert.equal(entryLevelFor(LEVELS, 'math', 'D'), 19);
  assert.equal(entryLevelFor(LEVELS, 'math', 'X'), null, 'an unknown band has no entry, never a silent level 1');
});

test('unlock rules: placement opens earlier levels, next opens on complete, no autostart', () => {
  const placed = {current_level: 9};
  const path = levelPath({levels: math, position: placed, entryLevel: 13, skillStates: {}});
  assert.equal(path.nodes[8].level, 9);
  assert.equal(path.nodes[8].state, 'available', 'the placed level is open');
  assert.equal(path.nodes[7].state, 'available', 'an earlier level stays open for review');
  assert.equal(path.nodes[9].state, 'locked', 'the next level is locked');
  const l9 = math[8];
  const complete = levelPath({levels: math, position: placed, entryLevel: 13, skillStates: skillStatesFor(l9, ['MASTERED', 'MASTERED', 'NOT_STARTED'])});
  assert.equal(complete.nodes[8].state, 'complete');
  assert.equal(complete.nodes[9].state, 'available', 'completing level 9 opens level 10');
  const openTwo = levelPath({levels: math, position: placed, entryLevel: 13, skillStates: {...skillStatesFor(l9, ['MASTERED', 'MASTERED', 'NOT_STARTED']), ...skillStatesFor(math[9], ['MASTERED', 'MASTERED', 'NOT_STARTED'])}});
  assert.equal(openTwo.nodes[10].state, 'available', 'a chain of complete levels opens the next');
  const viaProject = levelPath({levels: math, position: placed, entryLevel: 13, skillStates: {}, projectPassed: {'math.L09': true}});
  assert.equal(viaProject.nodes[8].state, 'complete', 'a passed level project completes the level');
  assert.equal(viaProject.nodes[9].state, 'available', 'and opens the next');
  assert.equal(levelPath({levels: math, position: null, entryLevel: 13, skillStates: {}}).position.source, 'entry', 'no placement means the band entry');
  assert.throws(() => levelPath({levels: math, position: null, entryLevel: null, skillStates: {}}), /invalid_entry/);
  const retired = math.filter(l => l.level !== 10);
  const withGap = levelPath({levels: retired, position: {current_level: 9}, entryLevel: 13, skillStates: skillStatesFor(math[8], ['MASTERED', 'MASTERED', 'NOT_STARTED'])});
  assert.equal(withGap.nodes.find(n => n.level === 11).state, 'available', 'a retired level in the middle does not block the next');
  const above = levelPath({levels: math, position: {current_level: 15}, entryLevel: 13, skillStates: skillStatesFor(math[15], ['MASTERED', 'MASTERED', 'NOT_STARTED'])});
  assert.equal(above.nodes.find(n => n.level === 16).state, 'locked', 'finished work above the placed level stays locked');
});

test('node states show in progress only when a skill has started', () => {
  const path = levelPath({levels: math, position: {current_level: 1}, entryLevel: 1, skillStates: { [math[0].skillIds[0]]: 'LEARNING' }});
  assert.equal(path.nodes[0].state, 'in_progress');
  assert.deepEqual(path.nodes[0].skills.map(s => s.state), ['LEARNING', 'NOT_STARTED', 'NOT_STARTED']);
});

test('placement boundaries: never below 1 or above 24, and no more than +/-3 from entry', () => {
  const allWrong = Array(8).fill(false), allRight = Array(8).fill(true);
  for (const entry of [1, 2, 7, 12, 13, 18, 19, 24]) {
    for (const answers of [allWrong, allRight, [true, false, true, false, true, false, true, false]]) {
      const r = runPlacement(startPlacement({domain: 'math', entryLevel: entry}), answers);
      assert.ok(r.level >= Math.max(1, entry - PLACEMENT_SPAN) && r.level <= Math.min(24, entry + PLACEMENT_SPAN), entry + ' ' + r.level);
      assert.ok(r.level >= 1 && r.level <= 24);
      assert.ok(r.asked <= 8);
    }
  }
  assert.equal(runPlacement(startPlacement({domain: 'math', entryLevel: 1}), allWrong).level, 1);
  assert.equal(runPlacement(startPlacement({domain: 'math', entryLevel: 1}), allRight).level, 4);
  assert.equal(runPlacement(startPlacement({domain: 'math', entryLevel: 24}), allRight).level, 24);
  assert.equal(runPlacement(startPlacement({domain: 'math', entryLevel: 12}), allWrong).level, 9, 'the level-9 case in the acceptance test');
  assert.throws(() => runPlacement(startPlacement({domain: 'math', entryLevel: 13}), [true, 'yes']));
  assert.throws(() => runPlacement(startPlacement({domain: 'math', entryLevel: 13}), Array(9).fill(true)));
});

test('placement is adaptive and deterministic, one step per answer', () => {
  const s = startPlacement({domain: 'math', entryLevel: 13});
  const up = answerPlacement(s, true);
  assert.equal(up.level, 14);
  assert.equal(answerPlacement(up, false).level, 13);
  assert.equal(s.level, 13, 'the input is not mutated');
  assert.deepEqual(runPlacement(s, [true, false]), runPlacement(s, [true, false]));
});

test('migration 17 adds one row per child and domain, with a range check and cascade', () => {
  assert.ok(migrations.some(m => m.version === 17 && m.name === 'learner_level_position' && typeof m.down === 'function'));
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: ''});
  try {
    app.db.prepare("INSERT INTO users(id,role,email,password_hash,display_name,created_at) VALUES('g1','GUARDIAN','g1@x.test','x','G','2026-01-01')").run();
    app.db.prepare("INSERT INTO learners(id,guardian_id,nickname,age_band,created_at) VALUES('l1','g1','K','10-12','2026-01-01')").run();
    app.db.prepare("INSERT INTO learner_level_position VALUES('l1','math',9,'2026-01-01')").run();
    assert.throws(() => app.db.prepare("INSERT INTO learner_level_position VALUES('l1','eng',25,'2026-01-01')").run());
    assert.throws(() => app.db.prepare("INSERT INTO learner_level_position VALUES('l1','math',10,'2026-01-01')").run(), 'one row per domain');
    assert.deepEqual(levelPositions(app.db, 'l1'), {math: {currentLevel: 9, placedAt: '2026-01-01'}});
    assert.deepEqual(levelPositions(app.db, 'nobody'), {});
    const other = createApp({database: ':memory:', secureCookies: false, publicOrigin: ''});
    assert.equal(rollbackMigration(other.db, 17), true);
    assert.ok(!other.db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='learner_level_position'").get());
    assert.equal(rollbackMigration(other.db, 17), false);
    other.db.close();
  } finally { app.db.close(); }
});

test('http: learner placement, level states, and guardian read-only positions', async () => {
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, cookie} = {}) => {
    const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
    return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
  };
  try {
    const admin = (await call('/api/auth/login', {method: 'POST', body: {email: 'admin@example.test', password: 'Admin-Password-Long-123'}})).cookie;
    const email = 'levels@example.test', password = 'Guardian-Password-123';
    await call('/api/auth/register', {method: 'POST', body: {email, password, displayName: 'Parent'}});
    const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === email).id;
    await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
    const g = (await call('/api/auth/login', {method: 'POST', body: {email, password}})).cookie;
    const id = (await call('/api/guardians/learners', {method: 'POST', cookie: g, body: {nickname: 'Kid', ageYear: 12}})).data.id;
    const otherId = (await call('/api/guardians/learners', {method: 'POST', cookie: g, body: {nickname: 'Other Kid', ageYear: 10}})).data.id;
    const kid = (await call('/api/guardians/learners/' + id + '/enter', {method: 'POST', cookie: g, body: {}})).cookie;
    assert.equal((await call('/api/curriculum/levels?domain=math')).status, 401);
    const before = await call('/api/curriculum/levels?domain=math&path=1', {cookie: kid});
    assert.equal(before.status, 200);
    assert.equal(before.data.levels.length, 24);
    assert.equal(before.data.levels.find(l => l.level === 13).nodeState, 'available', 'band C starts at level 13');
    assert.equal(before.data.levels.find(l => l.level === 9).nodeState, 'available', 'an earlier level is open for review');
    const low = await call('/api/placement/domain', {method: 'POST', cookie: kid, body: {domain: 'math', answers: [1, 1]}});
    assert.equal(low.status, 201);
    assert.equal(low.data.currentLevel, 11, 'two wrong answers lower the start by two');
    const placed = await call('/api/placement/domain', {method: 'POST', cookie: kid, body: {domain: 'math', answers: [2, 0]}});
    assert.equal(placed.data.currentLevel, 15, 'the server scores both answers from entry 13');
    const lowerAgain = await call('/api/placement/domain', {method: 'POST', cookie: kid, body: {domain: 'math', answers: [1, 1]}});
    assert.equal(lowerAgain.data.currentLevel, 15, 'a later check never lowers the position');
    assert.equal(placed.data.band, 'C');
    const after = await call('/api/curriculum/levels?domain=math&path=1', {cookie: kid});
    assert.equal(after.data.positions.math.currentLevel, 15);
    assert.equal(after.data.levels.find(l => l.level === 15).nodeState, 'available');
    assert.equal(after.data.levels.find(l => l.level === 16).nodeState, 'locked');
    assert.equal((await call('/api/placement/domain', {method: 'POST', cookie: kid, body: {domain: 'nope', answers: []}})).status, 400);
    assert.equal((await call('/api/placement/domain', {method: 'POST', cookie: kid, body: {domain: 'math', answers: ['yes']}})).status, 400);
    const g2 = (await call('/api/auth/login', {method: 'POST', body: {email, password}})).cookie;
    assert.equal((await call('/api/placement/domain', {method: 'POST', cookie: g2, body: {domain: 'math', answers: []}})).status, 403, 'a guardian cannot place');
    assert.equal((await call('/api/guardians/learners/' + id + '/level-positions', {cookie: g2})).status, 200);
    const other = await call('/api/guardians/learners/' + id + '/level-positions', {cookie: kid});
    assert.equal(other.status, 403, 'a learner session cannot read the guardian route');
    assert.equal((await call('/api/curriculum/levels?learnerId=' + otherId + '&path=1', {cookie: kid})).status, 403, 'a learner cannot ask for another child');
    assert.deepEqual((await call('/api/guardians/learners/' + id + '/level-positions', {cookie: g2})).data.positions.math.currentLevel, 15);
    // A second guardian is not linked to this child.
    await call('/api/auth/register', {method: 'POST', body: {email: 'other@example.test', password, displayName: 'Other'}});
    const otherGid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(x => x.email === 'other@example.test').id;
    await call('/api/admin/guardians/' + otherGid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
    const otherG = (await call('/api/auth/login', {method: 'POST', body: {email: 'other@example.test', password}})).cookie;
    assert.equal((await call('/api/guardians/learners/' + id + '/level-positions', {cookie: otherG})).status, 403);
    assert.equal((await call('/api/curriculum/levels?learnerId=' + id + '&path=1', {cookie: otherG})).status, 403);
    const exported = await call('/api/guardian/children/' + id + '/export', {cookie: g2});
    assert.equal(exported.status, 200);
    assert.ok(exported.data.childData.levelPositions.some(p => p.domain === 'math' && p.currentLevel === 15), 'the export includes the position');
    const plain = await call('/api/curriculum/levels', {cookie: kid});
    assert.ok(!('positions' in plain.data) && !('nodeState' in plain.data.levels[0]), 'the original level contract is unchanged without path=1');
    app.db.prepare('DELETE FROM learners WHERE id=?').run(id);
    assert.equal(app.db.prepare('SELECT count(*) AS n FROM learner_level_position WHERE learner_id=?').get(id).n, 0, 'the position is deleted with the child');
  } finally { await new Promise(r => app.server.close(() => { app.db.close(); r(); })); }
});

test('placement is rate limited per child and domain', async () => {
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, cookie} = {}) => {
    const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
    return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
  };
  try {
    const admin = (await call('/api/auth/login', {method: 'POST', body: {email: 'admin@example.test', password: 'Admin-Password-Long-123'}})).cookie;
    await call('/api/auth/register', {method: 'POST', body: {email: 'limit@example.test', password: 'Guardian-Password-123', displayName: 'Parent'}});
    const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === 'limit@example.test').id;
    await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
    const g = (await call('/api/auth/login', {method: 'POST', body: {email: 'limit@example.test', password: 'Guardian-Password-123'}})).cookie;
    const id = (await call('/api/guardians/learners', {method: 'POST', cookie: g, body: {nickname: 'Limit Kid', ageYear: 12}})).data.id;
    const kid = (await call('/api/guardians/learners/' + id + '/enter', {method: 'POST', cookie: g, body: {}})).cookie;
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await call('/api/placement/domain', {method: 'POST', cookie: kid, body: {domain: 'math', answers: [2, 0]}})).status);
    assert.deepEqual(statuses, [201, 201, 201, 201, 201, 429]);
    const otherDomain = await call('/api/placement/domain', {method: 'POST', cookie: kid, body: {domain: 'eng', answers: [1, 2]}});
    assert.equal(otherDomain.status, 201, 'another domain has its own limit');
  } finally { await new Promise(r => app.server.close(() => { app.db.close(); r(); })); }
});

test('http: mastery rows complete a level and open the next one', async () => {
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, cookie} = {}) => {
    const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
    return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
  };
  try {
    const admin = (await call('/api/auth/login', {method: 'POST', body: {email: 'admin@example.test', password: 'Admin-Password-Long-123'}})).cookie;
    await call('/api/auth/register', {method: 'POST', body: {email: 'mastered@example.test', password: 'Guardian-Password-123', displayName: 'Parent'}});
    const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === 'mastered@example.test').id;
    await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
    const g = (await call('/api/auth/login', {method: 'POST', body: {email: 'mastered@example.test', password: 'Guardian-Password-123'}})).cookie;
    const id = (await call('/api/guardians/learners', {method: 'POST', cookie: g, body: {nickname: 'Master Kid', ageYear: 12}})).data.id;
    const kid = (await call('/api/guardians/learners/' + id + '/enter', {method: 'POST', cookie: g, body: {}})).cookie;
    app.db.prepare('INSERT INTO learner_level_position VALUES(?,?,?,?)').run(id, 'math', 14, '2026-01-01');
    const level14 = LEVELS.find(l => l.id === 'math.L14');
    const ins = app.db.prepare('INSERT INTO skill_mastery(learner_id,skill_id,p_known,state,updated_at) VALUES(?,?,?,?,?)');
    ins.run(id, level14.skillIds[0], 0.99, 'MASTERED', '2026-01-01');
    ins.run(id, level14.skillIds[1], 0.99, 'MASTERED', '2026-01-01');
    const view = await call('/api/curriculum/levels?domain=math&path=1', {cookie: kid});
    assert.equal(view.data.levels.find(l => l.level === 14).nodeState, 'complete');
    assert.equal(view.data.levels.find(l => l.level === 15).nodeState, 'available');
    assert.ok(view.data.levels.find(l => l.level === 14).skills.every(s => s.nameEn), 'skill names travel with the states');
    app.db.prepare("UPDATE levels SET retired_at='2026-01-01' WHERE id='math.L10'").run();
    const afterRetire = await call('/api/curriculum/levels?domain=math&path=1', {cookie: kid});
    assert.equal(afterRetire.data.levels.length, 23, 'a retired level is not offered');
    assert.ok(!afterRetire.data.levels.some(l => l.level === 10));
  } finally { await new Promise(r => app.server.close(() => { app.db.close(); r(); })); }
});

test('levelsView for a guardian includes positions and node states', () => {
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: ''});
  try {
    app.db.prepare("INSERT INTO users(id,role,email,password_hash,display_name,created_at) VALUES('g1','GUARDIAN','g1@x.test','x','G','2026-01-01')").run();
    app.db.prepare("INSERT INTO learners(id,guardian_id,nickname,age_band,created_at) VALUES('l1','g1','K','10-12','2026-01-01')").run();
    app.db.prepare("INSERT INTO learner_level_position VALUES('l1','math',9,'2026-01-01')").run();
    const view = levelsView(app.db, {domain: 'math', learnerId: 'l1', band: 'C', includePath: true});
    assert.equal(view.positions.math.currentLevel, 9);
    assert.equal(view.levels.find(l => l.level === 9).nodeState, 'available');
    assert.equal(view.levels.find(l => l.level === 10).nodeState, 'locked');
    assert.equal(view.levels.find(l => l.level === 9).band, 'B', 'level 9 content is band B, the presentation stays with the child (C)');
  } finally { app.db.close(); }
});
