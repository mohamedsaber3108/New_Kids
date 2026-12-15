// T011 (P-41): Elo (E07) and item analysis (E23). Convergence on simulated learners, threshold flagging,
// aggregate only.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {openDatabase} from '../server/db.mjs';
import {migrations, rollbackMigration} from '../server/migrate.mjs';
import {update, expected, kFactor, chooseNext, targetItemRating, START, TARGET, K} from '../server/engines/elo.mjs';
import {applyEloForEvent, learnerRating, nextItemFor, itemIdOf} from '../server/engines/elo-store.mjs';
import {analyseItems, THRESHOLDS} from '../server/engines/item-analysis.mjs';
import {pearson} from '../server/engines/evidence.mjs';
import {recordEvent} from '../server/engines/events.mjs';
import {missions} from '../src/data.js';

function rng(seed) { let x = seed >>> 0; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 2 ** 32); }

test('Elo: expected score, K decays with answers, a hint moves half as far', () => {
  assert.equal(expected(1000, 1000), 0.5);
  assert.ok(expected(1200, 1000) > 0.75 && expected(800, 1000) < 0.25);
  assert.equal(kFactor(0), K.start);
  assert.ok(kFactor(10) < kFactor(1) && kFactor(1000) < K.floor + 1);
  const a = update({rating: 1000, n: 0}, {rating: 1000, n: 0}, true);
  const h = update({rating: 1000, n: 0}, {rating: 1000, n: 0}, true, {hinted: true});
  assert.equal(a.learner.rating - 1000, 20);
  assert.equal(h.learner.rating - 1000, 10, 'half weight after a hint');
  assert.equal(a.item.rating, 980, 'the item gets easier when answered right');
  assert.equal(a.learner.n, 1);
});

test('Elo convergence on simulated learners: ratings order learners and items like their true values', () => {
  const r = rng(11);
  const trueLearner = Array.from({length: 40}, (_, i) => 700 + i * 15);
  const trueItem = Array.from({length: 30}, (_, i) => 750 + i * 18);
  const L = trueLearner.map(() => ({rating: START, n: 0}));
  const I = trueItem.map(() => ({rating: START, n: 0}));
  for (let round = 0; round < 60; round++) {
    for (let l = 0; l < L.length; l++) {
      const i = Math.floor(r() * I.length);
      const correct = r() < expected(trueLearner[l], trueItem[i]);
      const next = update(L[l], I[i], correct);
      L[l] = next.learner; I[i] = next.item;
    }
  }
  const rl = pearson(L.map(x => x.rating), trueLearner), ri = pearson(I.map(x => x.rating), trueItem);
  assert.ok(rl > 0.9, 'learners: ' + rl.toFixed(3));
  assert.ok(ri > 0.85, 'items: ' + ri.toFixed(3));
  // settled ratings move less than new ones
  assert.ok(kFactor(L[0].n) < K.start / 2);
});

test('next difficulty: the target is 70 to 85 % expected success', () => {
  assert.deepEqual(TARGET, {low: 0.7, high: 0.85});
  const mid = targetItemRating(1000);
  assert.ok(Math.abs(expected(1000, mid) - 0.775) < 1e-9);
  const pick = chooseNext(1000, [{id: 'hard', rating: 1200}, {id: 'fit', rating: 800}, {id: 'easy', rating: 500}, {id: 'close', rating: 780}]);
  assert.ok(expected(1000, {fit: 800, close: 780}[pick.id]) >= 0.7 && expected(1000, {fit: 800, close: 780}[pick.id]) <= 0.85, pick.id);
  assert.equal(chooseNext(1000, [{id: 'a', rating: 1400}, {id: 'b', rating: 1300}]).id, 'b', 'none in the band: the nearest');
  assert.equal(chooseNext(1000, []), null);
});

function freshDb() {
  const db = openDatabase(':memory:');
  db.prepare("INSERT INTO users(id,email,password_hash,role,display_name,created_at) VALUES('g1','g@x.test','x','GUARDIAN','G','t')").run();
  db.prepare("INSERT INTO learners(id,guardian_id,nickname,age_band,created_at) VALUES('l1','g1','K','7-9','t')").run();
  return db;
}

test('store: a mission step answer moves the ratings in the event savepoint; a duplicate does not; a hint is half', () => {
  const db = freshDb();
  try {
    let n = 0; const opts = {id: () => 'e' + (++n), now: () => '2026-06-01T10:00:00.000Z'};
    const evt = {learnerId: 'l1', verb: 'answered', objectType: 'mission', objectId: 'coding-square', step: 0, skillIds: ['code.L01.s1'], success: 1, dedupeKey: 's1'};
    recordEvent(db, evt, opts);
    assert.equal(learnerRating(db, 'l1', 'code.L01.s1'), START + 20);
    assert.equal(db.prepare('SELECT rating FROM elo_items WHERE item_id=?').get(itemIdOf('coding-square', 0)).rating, START - 20);
    recordEvent(db, evt, opts);
    assert.equal(learnerRating(db, 'l1', 'code.L01.s1'), START + 20, 'the same event twice moves nothing');
    recordEvent(db, {...evt, step: 1, dedupeKey: 's2', hintsUsed: 1, independent: false}, opts);
    const after = db.prepare('SELECT rating FROM elo_items WHERE item_id=?').get(itemIdOf('coding-square', 1)).rating;
    assert.ok(START - after < 15, 'a hinted answer moves the item about half as far: ' + (START - after));
    assert.equal(applyEloForEvent(db, {verb: 'hinted', objectType: 'hint', skillIds: '["a"]'}), false, 'hints alone do not rate');
    assert.equal(nextItemFor(db, 'l1', 'code.L01.s1', [itemIdOf('coding-square', 0), itemIdOf('coding-square', 1)]).id.startsWith('mission:coding-square:'), true);
    db.prepare("DELETE FROM learners WHERE id='l1'").run();
    assert.equal(db.prepare('SELECT COUNT(*) n FROM elo_learner_skills').get().n, 0, 'deleting the child removes its ratings');
    const m16 = migrations.find(m => m.version === 16);
    assert.equal(m16.name, 'elo_ratings');
    rollbackMigration(db, 16);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name IN ('elo_items','elo_learner_skills')").get().n, 0);
    m16.up(db);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name IN ('elo_items','elo_learner_skills')").get().n, 2);
  } finally { db.close(); }
});

const m3 = {id: 'm', questions: [{answer: 0, optionsEn: ['a', 'b', 'c']}, {answer: 1, optionsEn: ['a', 'b', 'c']}, {answer: 2, optionsEn: ['a', 'b', 'c']}]};
const attemptsFor = (n, f) => Array.from({length: n}, (_, i) => ({learnerId: 'L' + i, missionId: 'm', answers: f(i)}));

test('item analysis: each threshold flags the step that crosses it, and only that one', () => {
  assert.equal(THRESHOLDS.pMin, 0.2); assert.equal(THRESHOLDS.pMax, 0.95); assert.equal(THRESHOLDS.minDiscrimination, 0.2); assert.equal(THRESHOLDS.maxDistractorShare, 0.5);
  // step 0: everyone right (too easy); step 1: almost nobody right, one distractor dominant (too hard, dominant);
  // step 2: right for half, matching the total (discriminating)
  const rows = analyseItems({missions: [m3], minCohort: 5, firstAttempts: attemptsFor(40, i => [0, i < 4 ? 1 : 0, i < 20 ? 2 : 0])});
  const by = Object.fromEntries(rows.map(r => [r.step, r]));
  assert.deepEqual(by[0].flags, ['too_easy']);
  assert.deepEqual(by[1].flags.sort(), ['dominant_distractor', 'too_hard']);
  assert.deepEqual(by[2].flags, []);
  assert.equal(by[2].pValue, 0.5);
  assert.ok(by[2].discrimination > THRESHOLDS.minDiscrimination);
  // low discrimination: the step is right at random, unrelated to the rest
  const r = rng(5);
  const flat = analyseItems({missions: [m3], minCohort: 5, firstAttempts: attemptsFor(60, () => [r() < 0.5 ? 0 : 1, r() < 0.5 ? 1 : 0, r() < 0.5 ? 2 : 0])});
  assert.ok(flat.some(x => x.flags.includes('low_discrimination')), JSON.stringify(flat.map(x => [x.step, x.discrimination])));
  // under 30 learners there is no discrimination number
  assert.equal(analyseItems({missions: [m3], minCohort: 5, firstAttempts: attemptsFor(10, () => [0, 1, 2])})[0].discrimination, null);
  // hint rate and abandonment
  const hints = Array.from({length: 7}, (_, i) => ({missionId: 'm', step: 2, learnerId: 'L' + i}));
  const sessions = [...Array.from({length: 4}, (_, i) => ({missionId: 'm', learnerId: 'S' + i, answered: 1, complete: false, stale: true})), ...Array.from({length: 6}, (_, i) => ({missionId: 'm', learnerId: 'T' + i, answered: 3, complete: true, stale: false}))];
  const hr = analyseItems({missions: [m3], minCohort: 5, firstAttempts: attemptsFor(10, i => [0, 1, i % 2 ? 2 : 0]), hints, sessions});
  assert.ok(hr[2].flags.includes('high_hint_rate'), JSON.stringify(hr[2]));
  assert.ok(hr[1].flags.includes('high_abandonment'), JSON.stringify(hr[1]));
});

test('item analysis is aggregate only: no learner id; a small step is suppressed', () => {
  const rows = analyseItems({missions: [m3], minCohort: 5, firstAttempts: attemptsFor(4, () => [0, 1, 2])});
  assert.ok(rows.every(r => r.suppressed && r.learners === null && !('pValue' in r)));
  const big = analyseItems({missions: [m3], minCohort: 5, firstAttempts: attemptsFor(40, () => [0, 1, 2])});
  assert.ok(!JSON.stringify(big).match(/"L\d+"/), 'no learner id');
  assert.deepEqual(Object.keys(big[0]).sort(), ['abandonment', 'discrimination', 'distractors', 'flags', 'hintRate', 'itemId', 'learners', 'link', 'missionId', 'pValue', 'step', 'suppressed', 'wrongReports']);
  assert.equal(big[0].link, '/admin/missions/m'); // the admin studio mission page (src/admin-studio.jsx)
});

test('http: the item analysis is admin only and suppressed with one child', async () => {
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, cookie} = {}) => { const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined}); let data = null; try { data = await res.json(); } catch { data = null; } return {status: res.status, data, cookie: res.headers.get('set-cookie')?.split(';')[0]}; };
  try {
    const admin = (await call('/api/auth/login', {method: 'POST', body: {email: 'admin@example.test', password: 'Admin-Password-Long-123'}})).cookie;
    assert.equal((await call('/api/admin/analytics/item-analysis')).status, 401);
    const email = 'items@example.test', password = 'Guardian-Password-123';
    await call('/api/auth/register', {method: 'POST', body: {email, password, displayName: 'Parent'}});
    const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === email).id;
    await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
    const g = (await call('/api/auth/login', {method: 'POST', body: {email, password}})).cookie;
    const id = (await call('/api/guardians/learners', {method: 'POST', cookie: g, body: {nickname: 'Kid', ageYear: 10}})).data.id;
    const kid = (await call('/api/guardians/learners/' + id + '/enter', {method: 'POST', cookie: g, body: {}})).cookie;
    const q = missions.find(m => m.id === 'coding-square');
    await call('/api/attempts', {method: 'POST', cookie: kid, body: {missionId: 'coding-square', answers: q.questions.map(x => x.answer)}});
    assert.equal((await call('/api/admin/analytics/item-analysis', {cookie: kid})).status, 403);
    const rep = await call('/api/admin/analytics/item-analysis', {cookie: admin});
    assert.equal(rep.status, 200);
    assert.ok(rep.data.items.length > 50, 'every authored step is listed');
    assert.ok(rep.data.items.every(i => i.suppressed), 'one child: everything suppressed');
    assert.ok(!JSON.stringify(rep.data).includes(id));
  } finally { await new Promise(r => app.server.close(() => { app.db.close(); r(); })); }
});
