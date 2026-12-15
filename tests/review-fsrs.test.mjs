// T008 (P-05): FSRS review with ts-fsrs. Scheduler tests with a fixed clock, cap tests per band, and no card from a
// hint-only path.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createApp} from '../server/app.mjs';
import {openDatabase} from '../server/db.mjs';
import {migrations, rollbackMigration} from '../server/migrate.mjs';
import {ratingFor, firstCard, reviewCard, dueList, DAILY_CAP, FAST_MS, Rating} from '../server/engines/review.mjs';
import {ensureSkillCard, ensureWordCards, dueForLearner, recordReview, getCard, dueSkillIds} from '../server/engines/review-store.mjs';
import {recordEvent} from '../server/engines/events.mjs';
import {missions} from '../src/data.js';
import {skillMap} from '../server/routes/skills.mjs';
import {seedSkills} from '../server/content/skills.seed.mjs';
import {masteryRecords, writeRecord} from '../server/engines/mastery-store.mjs';

const T0 = new Date('2026-03-01T09:00:00.000Z');
const days = n => new Date(T0.getTime() + n * 864e5);

test('rating: wrong = Again, right with a hint = Hard, right = Good, right and fast = Easy (per band threshold)', () => {
  assert.equal(ratingFor({correct: false}), Rating.Again);
  assert.equal(ratingFor({correct: false, durationMs: 100}), Rating.Again, 'fast but wrong is still Again');
  assert.equal(ratingFor({correct: true, hintsUsed: 1, durationMs: 100}), Rating.Hard, 'a hint wins over speed');
  assert.equal(ratingFor({correct: true}), Rating.Good, 'no time given: Good');
  assert.equal(ratingFor({correct: true, durationMs: 7000, band: 'A'}), Rating.Easy, 'band A has 8 s');
  assert.equal(ratingFor({correct: true, durationMs: 7000, band: 'D'}), Rating.Good, 'band D has 4 s');
  assert.deepEqual(FAST_MS, {A: 8000, B: 6000, C: 5000, D: 4000});
});

test('scheduler with a fixed clock: the same inputs give the same dates; Again comes back sooner than Good, Good sooner than Easy', () => {
  const a = firstCard(T0, Rating.Good), b = firstCard(T0, Rating.Good);
  assert.deepEqual(a, b, 'deterministic (fuzz off)');
  const later = days(3);
  const again = reviewCard(a, later, Rating.Again), good = reviewCard(a, later, Rating.Good), easy = reviewCard(a, later, Rating.Easy);
  assert.ok(new Date(again.due) < new Date(good.due) && new Date(good.due) < new Date(easy.due), [again.due, good.due, easy.due].join(' '));
  // a card in the review state lapses on Again
  let rc = a; while (rc.state !== 2) rc = reviewCard(rc, new Date(rc.due), Rating.Good);
  assert.equal(reviewCard(rc, new Date(rc.due), Rating.Again).lapses, rc.lapses + 1, 'Again on a review card counts a lapse');
  // a run of Good reviews spaces out: each interval is longer than the one before
  let card = firstCard(T0, Rating.Good), at = T0, last = 0;
  for (let i = 0; i < 6; i++) {
    at = new Date(card.due);
    card = reviewCard(card, at, Rating.Good);
    const gap = new Date(card.due) - at;
    assert.ok(gap > last, `review ${i}: ${gap} > ${last}`);
    last = gap;
  }
  assert.ok(last > 7 * 864e5, 'after six good reviews the next one is more than a week away');
});

test('caps: the due list is ordered by due date and never longer than the band cap (A 5, B 8, C 12, D 20)', () => {
  assert.deepEqual(DAILY_CAP, {A: 5, B: 8, C: 12, D: 20});
  const rows = Array.from({length: 30}, (_, i) => ({item_type: 'word', item_id: 'w' + String(i).padStart(2, '0'), due: days(-1 - (i % 7)).toISOString()}));
  for (const [band, cap] of Object.entries(DAILY_CAP)) {
    const list = dueList(rows, T0, band);
    assert.equal(list.items.length, cap, band);
    assert.equal(list.total, 30);
    for (let i = 1; i < list.items.length; i++) assert.ok(list.items[i - 1].due <= list.items[i].due, 'ordered by due');
  }
  assert.equal(dueList([{item_type: 'word', item_id: 'x', due: days(1).toISOString()}], T0, 'A').items.length, 0, 'a future card is not due');
});

function freshDb() {
  const db = openDatabase(':memory:');
  db.prepare("INSERT INTO users(id,email,password_hash,role,display_name,created_at) VALUES('g1','g@x.test','x','GUARDIAN','G',?)").run(T0.toISOString());
  db.prepare("INSERT INTO learners(id,guardian_id,nickname,age_band,created_at,experience_band) VALUES('l1','g1','K','7-9',?,'explorer')").run(T0.toISOString());
  return db;
}

test('store: the daily cap counts the reviews already done today; cards are made once', () => {
  const db = freshDb();
  try {
    const words = Array.from({length: 9}, (_, i) => ({word: 'word' + i, correct: false}));
    assert.equal(ensureWordCards(db, 'l1', words, T0), 9);
    assert.equal(ensureWordCards(db, 'l1', words, T0), 0, 'a word is met once');
    const at = days(1);
    let due = dueForLearner(db, 'l1', at);
    assert.equal(due.band, 'A'); assert.equal(due.cap, 5); assert.equal(due.items.length, 5); assert.equal(due.total, 9);
    assert.deepEqual(Object.keys(due.items[0]).sort(), ['due', 'id', 'type'], 'no stability or difficulty numbers for the child');
    for (const it of due.items.slice(0, 3)) recordReview(db, 'l1', 'word', it.id, Rating.Good, at);
    due = dueForLearner(db, 'l1', at);
    assert.equal(due.doneToday, 3);
    assert.equal(due.items.length, 2, 'five a day in band A: three done, two left');
    assert.ok(getCard(db, 'l1', 'word', 'word0'));
  } finally { db.close(); }
});

test('no card from a hint-only path; a card when a skill reaches NEARLY_MASTERED through graded answers', () => {
  const db = freshDb();
  try {
    let n = 0;
    const opts = at => ({id: () => 'e' + (++n), now: () => at});
    for (let i = 0; i < 12; i++) recordEvent(db, {learnerId: 'l1', verb: 'hinted', objectType: 'hint', objectId: 'h' + i, skillIds: ['code.L01.s1'], hintsUsed: 1, dedupeKey: 'h' + i}, opts(T0.toISOString()));
    assert.equal(db.prepare('SELECT COUNT(*) n FROM review_items').get().n, 0, 'hints only: no card');
    assert.equal(ensureSkillCard(db, 'l1', 'code.L01.s1', 'STRENGTHENING', T0), false, 'not before NEARLY_MASTERED');
    for (let i = 0; i < 10; i++) recordEvent(db, {learnerId: 'l1', verb: 'answered', objectType: 'mission', objectId: 'm1', skillIds: ['code.L01.s1'], success: 1, dedupeKey: 'a' + i}, opts(days(0).toISOString()));
    const card = getCard(db, 'l1', 'skill', 'code.L01.s1');
    assert.ok(card, 'the graded answers made the skill NEARLY_MASTERED and created its card');
    assert.equal(db.prepare("SELECT COUNT(*) n FROM review_items WHERE item_type='skill'").get().n, 1, 'one card, not one per answer');
    assert.ok(dueSkillIds(db, 'l1', days(400)).has('code.L01.s1'));
    // NEEDS_REVIEW: only for a skill mastered before, and only when its card is due
    seedSkills(db);
    const mapAt = at => skillMap(db, 'l1', {now: () => at}).skills.find(x => x.id === 'code.L01.s1').mastery;
    assert.notEqual(mapAt(days(400)), 'NEEDS_REVIEW', 'nearly mastered, never mastered: no review word');
    writeRecord(db, 'l1', 'code.L01.s1', {...masteryRecords(db, 'l1')['code.L01.s1'], everMastered: true, state: 'MASTERED'}, days(1).toISOString());
    assert.equal(mapAt(new Date(T0.getTime() + 60000)), 'MASTERED', 'card not due yet (one minute after it was made)');
    assert.equal(mapAt(days(400)), 'NEEDS_REVIEW', 'card due');
  } finally { db.close(); }
});

test('migration 14: the table, its checks, down and re-apply', () => {
  const db = freshDb();
  try {
    assert.throws(() => db.prepare("INSERT INTO review_items(learner_id,item_type,item_id,due,stability,difficulty,state,created_at) VALUES('l1','card','x','t',1,1,0,'t')").run(), /CHECK/);
    const m14 = migrations.find(m => m.version === 14);
    assert.equal(m14.name, 'review_items');
    rollbackMigration(db, 14);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name='review_items'").get().n, 0);
    assert.deepEqual(dueForLearner(db, 'l1', T0).items, [], 'without the table nothing breaks');
    m14.up(db);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name='review_items'").get().n, 1);
  } finally { db.close(); }
});

test('http: a vocabulary activity makes word cards; GET due is learner only; POST review goes through the scoring path', async () => {
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, cookie} = {}) => { const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined}); let data = null; try { data = await res.json(); } catch { data = null; } return {status: res.status, data, cookie: res.headers.get('set-cookie')?.split(';')[0]}; };
  try {
    const admin = (await call('/api/auth/login', {method: 'POST', body: {email: 'admin@example.test', password: 'Admin-Password-Long-123'}})).cookie;
    const email = 'review@example.test', password = 'Guardian-Password-123';
    await call('/api/auth/register', {method: 'POST', body: {email, password, displayName: 'Parent'}});
    const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === email).id;
    await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
    let g = (await call('/api/auth/login', {method: 'POST', body: {email, password}})).cookie;
    const id = (await call('/api/guardians/learners', {method: 'POST', cookie: g, body: {nickname: 'Kid', ageYear: 8}})).data.id;
    const kid = (await call('/api/guardians/learners/' + id + '/enter', {method: 'POST', cookie: g, body: {}})).cookie;
    g = (await call('/api/auth/login', {method: 'POST', body: {email, password}})).cookie;
    assert.equal((await call('/api/activities', {method: 'POST', cookie: kid, body: {kind: 'ENGLISH_SKILL', payload: {track: 'vocabulary', level: 1, answers: [0, 2, 2]}}})).status, 201);
    const cards = app.db.prepare("SELECT item_id FROM review_items WHERE learner_id=? AND item_type='word' ORDER BY item_id").all(id).map(r => r.item_id);
    assert.deepEqual(cards, ['bag', 'book', 'pen'], 'one card per word met');
    assert.equal((await call('/api/review/due')).status, 401);
    assert.equal((await call('/api/review/due', {cookie: g})).status, 403, 'a guardian is not the reviewer');
    const due = await call('/api/review/due', {cookie: kid});
    assert.equal(due.status, 200);
    assert.ok(due.data.items.length <= 5, 'band A cap');
    // 'pen' was wrong (Again): it is due within minutes; force the clock forward by moving the card due date
    app.db.prepare("UPDATE review_items SET due='2000-01-01T00:00:00.000Z' WHERE learner_id=? AND item_id='pen'").run(id);
    assert.ok((await call('/api/review/due', {cookie: kid})).data.items.some(x => x.id === 'pen'));
    const before = app.db.prepare("SELECT COUNT(*) n FROM activities WHERE learner_id=?").get(id).n;
    const r = await call('/api/review/word/pen', {method: 'POST', cookie: kid, body: {kind: 'ENGLISH_SKILL', payload: {track: 'vocabulary', level: 1, answers: [0, 1, 2]}, durationMs: 3000}});
    assert.equal(r.status, 201);
    assert.ok(new Date(r.data.nextDue) > new Date(), 'the next review is in the future');
    assert.equal(app.db.prepare("SELECT COUNT(*) n FROM activities WHERE learner_id=?").get(id).n, before + 1, 'recorded as a normal activity');
    assert.equal(app.db.prepare("SELECT reps FROM review_items WHERE learner_id=? AND item_id='pen'").get(id).reps, 2);
    // refusals
    assert.equal((await call('/api/review/word/zebra', {method: 'POST', cookie: kid, body: {kind: 'ENGLISH_SKILL', payload: {track: 'vocabulary', level: 1, answers: [0, 1, 2]}}})).status, 404, 'no card for that word');
    assert.equal((await call('/api/review/word/pen', {method: 'POST', cookie: kid, body: {kind: 'ENGLISH_SKILL', payload: {track: 'grammar', level: 1, answers: [0, 1, 2]}}})).status, 400, 'a different activity');
    assert.equal((await call('/api/review/card/pen', {method: 'POST', cookie: kid, body: {}})).status, 404, 'unknown type');
    assert.equal((await call('/api/review/word/pen', {method: 'POST', cookie: g, body: {}})).status, 403);
    // a mission attempt with all answers right makes graded evidence; the skill map may later show NEEDS_REVIEW
    const q = missions.find(m => m.id === 'coding-square');
    await call('/api/attempts', {method: 'POST', cookie: kid, body: {missionId: 'coding-square', answers: q.questions.map(x => x.answer)}});
  } finally { await new Promise(r => app.server.close(() => { app.db.close(); r(); })); }
});

test('old attempts keep their fixed nextReviewAt (the FSRS cards are new items only)', () => {
  const src = readFileSync(new URL('../src/engine.js', import.meta.url), 'utf8');
  assert.ok(src.includes('export function nextReviewAt('), 'the old interval function is still there and still used');
});
