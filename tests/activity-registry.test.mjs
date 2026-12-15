// T010 (P-07): the activity registry (parity with scoreActivity for every kind) and the anti-gaming rules.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {register, kinds, describe, scoreRegistered, gamingFlags, minAnswerMs, BAND_READ_FACTOR, SAME_DAY_XP, DAILY_COIN_CAP, FLAGS, EVERY_OPTION} from '../server/engines/activity-registry.mjs';
import {SAME_DAY_XP as ENGINE_SAME_DAY_XP, activityItemKey as engineKey} from '../src/engine.js';
import {activityItemKey as seedKey} from '../server/content/skills.seed.mjs';
import {EVENT_FLAGS, recordEvent} from '../server/engines/events.mjs';
import {openDatabase} from '../server/db.mjs';
import {scoreActivity, xpFromActivities} from '../src/engine.js';
import {gamificationSummary} from '../src/platform-engines.js';
import {ageChallenges} from '../src/age-challenges.js';
import {aiTopics} from '../src/ai-content.js';
import {thinkingCases} from '../src/thinking-content.js';
import {stories, simulations} from '../src/narratives.js';
import {codingChallenges} from '../src/coding-content.js';
import {englishSkillContent} from '../src/english-content.js';

// many payloads per kind: valid ones from the content, plus invalid ones
function payloads() {
  const out = [];
  for (const c of ageChallenges.slice(0, 60)) for (const choice of [0, 1, 2, 9]) out.push(['AGE_CHALLENGE', {id: c.id, choice}]);
  for (const [topic, levels] of Object.entries(aiTopics)) levels.forEach((_, i) => { for (const choice of [0, 1, 3]) out.push(['AI_TOPIC', {topic, level: i + 1, choice}]); });
  for (const c of Object.values(thinkingCases).flat()) for (const choice of [0, 1, 5]) out.push(['THINKING_CASE', {caseId: c.id, choice}]);
  for (const choices of [[0, 0, 0], [0, 1, 0], [1, 1, 1], [9, 9, 9]]) { out.push(['AI_TRUTH', {choices}]); out.push(['SIMULATION', {choices}]); out.push(['STORY', {choices}]); }
  for (const s of simulations) out.push(['SIMULATION_CASE', {id: s.id, choices: s.scenes.map(x => x.right), reflection: 'We measured first and compared numbers.'}]);
  for (const s of stories) out.push(['STORY_PATH', {id: s.id, choices: s.scenes.map(() => 0), reflection: 'I chose to share and explain.', comprehension: 0}]);
  for (const c of codingChallenges) for (const steps of [['move', 'move', 'left', 'move', 'move'], ['eval']]) out.push(['CODE_CHALLENGE', {challengeId: c.id, steps}]);
  for (const steps of [['move', 'move', 'left', 'move'], [], ['jump']]) out.push(['CODE_LAB', {steps}]);
  for (const [track, lessons] of Object.entries(englishSkillContent)) lessons.forEach((l, i) => { out.push(['ENGLISH_SKILL', {track, level: i + 1, answers: l.items.map(it => ['writing', 'dictation'].includes(track) ? it.target : 0)}]); });
  out.push(['NOT_A_KIND', {}]);
  return out;
}
const outcome = fn => { try { return {ok: fn()}; } catch (e) { return {error: String(e.message)}; } };

test('registry: every existing kind is registered and scores exactly as scoreActivity (parity)', () => {
  assert.deepEqual(kinds().sort(), ['AGE_CHALLENGE', 'AI_TOPIC', 'AI_TRUTH', 'CODE_CHALLENGE', 'CODE_LAB', 'ENGLISH_SKILL', 'SIMULATION', 'SIMULATION_CASE', 'STORY', 'STORY_PATH', 'THINKING_CASE']);
  const list = payloads();
  assert.ok(list.length > 300, list.length + ' payloads');
  let valid = 0;
  for (const [kind, p] of list) {
    const a = outcome(() => scoreActivity(kind, p)), b = outcome(() => scoreRegistered(kind, p));
    if (a.ok) valid++;
    assert.deepEqual(b.ok ? {ok: b.ok} : {error: 'invalid_activity'}, a.ok ? {ok: a.ok} : {error: 'invalid_activity'}, kind + ' ' + JSON.stringify(p));
    if (kind !== 'NOT_A_KIND') assert.equal(describe(kind).validate(p), !!a.ok, 'validate agrees for ' + kind);
  }
  assert.ok(valid > 150, valid + ' valid payloads scored');
  assert.throws(() => register('AGE_CHALLENGE', {validate: () => true, score: () => ({})}), /already_registered/);
  for (const k of kinds()) assert.ok(describe(k).evidenceKind && describe(k).bands.length === 4, k);
});

test('anti-gaming 1: an item already done fully right that day gives 100 %, 50 %, then 0 % XP; retries after a miss keep full XP', () => {
  assert.deepEqual(SAME_DAY_XP, [1, 0.5, 0]);
  assert.equal(SAME_DAY_XP, ENGINE_SAME_DAY_XP, 'one constant, shared');
  for (const [kind, p] of payloads().slice(0, 200)) assert.equal(seedKey(kind, p), engineKey(kind, p), 'one item key for XP and the skill map');
  const miss = (at) => ({kind: 'AGE_CHALLENGE', score: 0, total: 1, detail: {id: 'age-10-english-1', choice: 1}, at});
  const hit = (at) => ({kind: 'AGE_CHALLENGE', score: 1, total: 1, detail: {id: 'age-10-english-1', choice: 0}, at});
  assert.equal(xpFromActivities([miss('2026-05-01T10:00:00Z'), hit('2026-05-01T10:01:00Z')]), 15, 'wrong, then right after feedback: full XP for the right one');
  const act = (at, id = 'age-10-english-1') => ({kind: 'AGE_CHALLENGE', score: 1, total: 1, detail: {id, choice: 0}, at});
  assert.equal(xpFromActivities([act('2026-05-01T10:00:00Z')]), 15);
  assert.equal(xpFromActivities([act('2026-05-01T10:00:00Z'), act('2026-05-01T10:05:00Z')]), 15 + 8);
  assert.equal(xpFromActivities([act('2026-05-01T10:00:00Z'), act('2026-05-01T10:05:00Z'), act('2026-05-01T10:09:00Z'), act('2026-05-01T11:00:00Z')]), 15 + 8, 'third and later: nothing');
  assert.equal(xpFromActivities([act('2026-05-01T10:00:00Z'), act('2026-05-02T10:00:00Z')]), 30, 'a new day starts again');
  assert.equal(xpFromActivities([act('2026-05-01T10:00:00Z'), act('2026-05-01T10:01:00Z', 'age-10-english-2')]), 30, 'another item is full');
  // order does not matter: the earliest of the day is the full one
  assert.equal(xpFromActivities([act('2026-05-01T12:00:00Z'), act('2026-05-01T09:00:00Z')]), 23);
});

test('XP totals for existing fixtures are unchanged when there is no gaming pattern', () => {
  // the old rule: 15 x score / total per activity, summed
  const old = list => list.reduce((s, a) => s + Math.round(15 * Math.max(0, Number(a.score) || 0) / Math.max(1, Number(a.total) || 1)), 0);
  const fixtures = [
    [],
    [{kind: 'CODE_LAB', score: 1, total: 1, at: '2026-01-01T10:00:00Z'}],
    [{kind: 'AI_TRUTH', score: 2, total: 3, at: '2026-01-01T10:00:00Z'}, {kind: 'AI_TRUTH', score: 3, total: 3, at: '2026-01-01T11:00:00Z'}], // no item id: never reduced
    payloads().filter(([k]) => k === 'AGE_CHALLENGE').slice(0, 40).map(([kind, detail], i) => ({kind, detail, score: 1, total: 1, at: `2026-02-${String(1 + (i % 28)).padStart(2, '0')}T10:00:00Z`})).filter((a, i, all) => all.findIndex(b => b.detail.id === a.detail.id && b.at.slice(0, 10) === a.at.slice(0, 10)) === i),
    [{kind: 'ENGLISH_SKILL', score: 3, total: 3}], // no date: never reduced
  ];
  for (const f of fixtures) assert.equal(xpFromActivities(f), old(f), JSON.stringify(f).slice(0, 80));
  const summary = gamificationSummary({completed: {m1: 3}, projects: [], activities: [], attempts: [{missionId: 'm1', at: '2026-10-26T08:00:00Z'}]}, new Date('2026-10-26T12:00:00Z'));
  assert.deepEqual([summary.xp, summary.coins], [30, 1], 'the old summary fixture');
});

test('anti-gaming 2: an answer faster than the plausible time per kind and band is flagged and not independent', () => {
  assert.deepEqual(BAND_READ_FACTOR, {A: 2, B: 1.5, C: 1.2, D: 1});
  assert.equal(minAnswerMs('AGE_CHALLENGE', 'D'), 1500);
  assert.equal(minAnswerMs('AGE_CHALLENGE', 'A'), 3000);
  assert.ok(gamingFlags({kind: 'AGE_CHALLENGE', payload: {id: 'x', choice: 0}, durationMs: 1000, band: 'D'}).includes('too_fast'));
  assert.ok(!gamingFlags({kind: 'AGE_CHALLENGE', payload: {id: 'x', choice: 0}, durationMs: 2000, band: 'D'}).includes('too_fast'));
  assert.ok(gamingFlags({kind: 'AGE_CHALLENGE', payload: {id: 'x', choice: 0}, durationMs: 2000, band: 'A'}).includes('too_fast'), 'band A needs 3 s');
  assert.ok(!gamingFlags({kind: 'AGE_CHALLENGE', payload: {id: 'x', choice: 0}, band: 'A'}).includes('too_fast'), 'no time sent: no flag');
});

test('anti-gaming 3: trying every option of a single-choice item on one day is flagged', () => {
  const T = '2026-05-01T10:00:30.000Z';
  const p = c => ({id: 'age-10-english-1', choice: c});
  const today = [{kind: 'AGE_CHALLENGE', detail: p(0), at: '2026-05-01T10:00:00.000Z'}, {kind: 'AGE_CHALLENGE', detail: p(1), at: '2026-05-01T10:00:15.000Z'}];
  assert.ok(gamingFlags({kind: 'AGE_CHALLENGE', payload: p(2), today, now: new Date(T)}).includes('tried_every_option'));
  assert.ok(!gamingFlags({kind: 'AGE_CHALLENGE', payload: p(1), today: [today[0]]}).includes('tried_every_option'), 'two of three: not yet');
  assert.ok(!gamingFlags({kind: 'AGE_CHALLENGE', payload: p(1), today: [{kind: 'AGE_CHALLENGE', detail: p(1)}, {kind: 'AGE_CHALLENGE', detail: p(1)}]}).includes('tried_every_option'), 'the same option again is not every option');
  assert.ok(!gamingFlags({kind: 'AI_TOPIC', payload: {topic: 'privacy-mission', level: 1, choice: 1}, today: [{kind: 'AI_TOPIC', detail: {topic: 'privacy-mission', level: 1, choice: 0}, at: T}], now: new Date(T)}).includes('tried_every_option'), 'two options: a retry after feedback is never flagged');
  const old = new Date(Date.parse(T) - EVERY_OPTION.windowMs - 1000).toISOString();
  assert.ok(!gamingFlags({kind: 'AGE_CHALLENGE', payload: p(2), today: [{kind: 'AGE_CHALLENGE', detail: p(0), at: old}, {kind: 'AGE_CHALLENGE', detail: p(1), at: T}], now: new Date(T)}).includes('tried_every_option'), 'outside the two-minute window: not flagged');
  for (const kind of ['AI_TRUTH', 'CODE_LAB', 'STORY', 'SIMULATION']) assert.deepEqual(gamingFlags({kind, payload: {choices: [0, 0, 0]}, today: [{kind, detail: {choices: [1, 1, 1]}, at: T}], now: new Date(T)}), [], kind + ' names no item: no repeat flag');
  assert.ok(gamingFlags({kind: 'AGE_CHALLENGE', payload: p(2), today, now: new Date(T)}).includes('repeat_same_day'));
  assert.deepEqual(gamingFlags({kind: 'AGE_CHALLENGE', payload: p(2), today: [{kind: 'AGE_CHALLENGE', detail: {id: 'other', choice: 0}}]}), [], 'another item: nothing');
});

test('anti-gaming 4: coins are capped per day and per band', () => {
  assert.deepEqual(DAILY_COIN_CAP, {A: 6, B: 8, C: 10, D: 12});
  const acts = Array.from({length: 200}, (_, i) => ({kind: 'AGE_CHALLENGE', score: 1, total: 1, detail: {id: 'item-' + i, choice: 0}, at: '2026-05-01T10:00:00Z'}));
  const free = gamificationSummary({activities: acts}, new Date('2026-05-01T12:00:00Z'));
  assert.equal(free.coins, Math.floor(200 * 15 / 25), 'no cap given: the old rule');
  const capped = gamificationSummary({activities: acts}, new Date('2026-05-01T12:00:00Z'), {dailyCoinCap: DAILY_COIN_CAP.A});
  assert.equal(capped.coins, 6, 'one day in band A');
  assert.equal(capped.xp, free.xp, 'the cap changes coins, not XP');
  const twoDays = gamificationSummary({activities: acts.map((a, i) => ({...a, at: i % 2 ? '2026-05-02T10:00:00Z' : a.at}))}, new Date('2026-05-02T12:00:00Z'), {dailyCoinCap: 6});
  assert.equal(twoDays.coins, 12, 'each day on its own');
  // a busy day does not cover a quiet one: 200 activities on day 1, 2 on day 2 -> 6 + 1
  const lop = [...acts, ...[0, 1].map(i => ({kind: 'AGE_CHALLENGE', score: 1, total: 1, detail: {id: 'x' + i, choice: 0}, at: '2026-05-02T10:00:00Z'}))];
  assert.equal(gamificationSummary({activities: lop}, new Date('2026-05-02T12:00:00Z'), {dailyCoinCap: 6}).coins, 6 + 1);
  const small = gamificationSummary({activities: acts.slice(0, 5)}, new Date('2026-05-01T12:00:00Z'), {dailyCoinCap: 6});
  assert.equal(small.coins, Math.floor(5 * 15 / 25), 'under the cap nothing changes');
});

test('flags are stored on learning events as codes only', () => {
  assert.deepEqual([...FLAGS].sort(), [...EVENT_FLAGS].sort());
  const db = openDatabase(':memory:');
  try {
    db.prepare("INSERT INTO users(id,email,password_hash,role,display_name,created_at) VALUES('g1','g@x.test','x','GUARDIAN','G','t')").run();
    db.prepare("INSERT INTO learners(id,guardian_id,nickname,age_band,created_at) VALUES('l1','g1','K','7-9','t')").run();
    let n = 0; const opts = {id: () => 'e' + (++n), now: () => '2026-05-01T10:00:00.000Z'};
    recordEvent(db, {learnerId: 'l1', verb: 'completed', objectType: 'activity', objectId: 'a1', success: 1, flags: ['too_fast', 'repeat_same_day'], independent: false, dedupeKey: 'k1'}, opts);
    assert.equal(db.prepare("SELECT flags FROM learning_events WHERE dedupe_key='k1'").get().flags, '["repeat_same_day","too_fast"]');
    assert.throws(() => recordEvent(db, {learnerId: 'l1', verb: 'completed', objectType: 'activity', objectId: 'a1', flags: ['looked cheeky'], dedupeKey: 'k2'}, opts), /invalid_flags/);
    assert.throws(() => recordEvent(db, {learnerId: 'l1', verb: 'completed', objectType: 'activity', objectId: 'a1', flags: ['too_fast', 'too_fast'], dedupeKey: 'k3'}, opts), /invalid_flags/);
  } finally { db.close(); }
});

test('http: a quick repeat is flagged on the event and in the reply; a guess pattern suggests a worked example', async () => {
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, cookie} = {}) => { const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined}); let data = null; try { data = await res.json(); } catch { data = null; } return {status: res.status, data, cookie: res.headers.get('set-cookie')?.split(';')[0]}; };
  try {
    const admin = (await call('/api/auth/login', {method: 'POST', body: {email: 'admin@example.test', password: 'Admin-Password-Long-123'}})).cookie;
    const email = 'gaming@example.test', password = 'Guardian-Password-123';
    await call('/api/auth/register', {method: 'POST', body: {email, password, displayName: 'Parent'}});
    const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === email).id;
    await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
    const g = (await call('/api/auth/login', {method: 'POST', body: {email, password}})).cookie;
    const id = (await call('/api/guardians/learners', {method: 'POST', cookie: g, body: {nickname: 'Kid', ageYear: 10}})).data.id;
    const kid = (await call('/api/guardians/learners/' + id + '/enter', {method: 'POST', cookie: g, body: {}})).cookie;
    const post = (choice, durationMs) => call('/api/activities', {method: 'POST', cookie: kid, body: {kind: 'AGE_CHALLENGE', payload: {id: 'age-10-english-1', choice}, ...(durationMs ? {durationMs} : {})}});
    const first = await post(0, 5000);
    assert.equal(first.status, 201);
    const second = await post(1, 200);
    const third = await post(2, 5000);
    for (const r of [first, second, third]) assert.ok(!('flags' in r.data) && !JSON.stringify(r.data).includes('too_fast'), 'a child never gets the codes');
    assert.equal(third.data.suggestExample, true, 'a neutral offer of an example instead');
    assert.equal(first.data.suggestExample, undefined);
    const rows = app.db.prepare("SELECT flags, independent FROM learning_events WHERE learner_id=? AND object_type='activity' ORDER BY at, id").all(id);
    assert.deepEqual(rows.map(r => [r.flags, r.independent]), [[null, 1], ['["repeat_same_day","too_fast"]', 0], ['["repeat_same_day","tried_every_option"]', 0]]);
    const exported = await call('/api/guardian/children/' + id + '/export', {cookie: (await call('/api/auth/login', {method: 'POST', body: {email, password}})).cookie});
    assert.ok(exported.data.childData.learningEvents.some(e => e.flags.includes('too_fast')), 'the export carries the flags');
  } finally { await new Promise(r => app.server.close(() => { app.db.close(); r(); })); }
});
