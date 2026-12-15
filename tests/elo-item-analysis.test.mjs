// T011 (P-41): Elo (E07) and item analysis (E23). Convergence on simulated learners, adaptive selection inside the
// target band, threshold flagging at the rubric edges, aggregate only, replay, no autostart, admin UI.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdirSync, mkdtempSync, writeFileSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createApp} from '../server/app.mjs';
import {openDatabase} from '../server/db.mjs';
import {migrations, rollbackMigration} from '../server/migrate.mjs';
import {PRIVACY_MIN_COHORT} from '../server/analytics.mjs';
import {update, updateShared, expected, kFactor, chooseNext, targetItemRating, START, TARGET, K, RANGE} from '../server/engines/elo.mjs';
import {applyEloForEvent, learnerRating, nextItemFor, itemIdOf, RETRY_WEIGHT, forgetTables} from '../server/engines/elo-store.mjs';
import {analyseItems, itemAnalysisReport, THRESHOLDS} from '../server/engines/item-analysis.mjs';
import {pearson} from '../server/engines/evidence.mjs';
import {recordEvent} from '../server/engines/events.mjs';
import {missions} from '../src/data.js';

function rng(seed) { let x = seed >>> 0; return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 2 ** 32); }
const close = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, (msg || '') + ' ' + a + ' vs ' + b);

test('Elo: expected score, K decays with answers, a hint moves half as far, ratings stay in range', () => {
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
  let x = {rating: START, n: 0}, it = {rating: START, n: 0};
  for (let i = 0; i < 500; i++) ({learner: x, item: it} = update(x, it, true));
  assert.ok(x.rating <= RANGE.max && it.rating >= RANGE.min, 'clamped: ' + x.rating + ' ' + it.rating);
  // one skill: the shared update equals the plain one
  const s = updateShared([{rating: 1100, n: 3}], {rating: 950, n: 7}, false, {hinted: true});
  const p = update({rating: 1100, n: 3}, {rating: 950, n: 7}, false, {hinted: true});
  close(s.learners[0].rating, p.learner.rating); close(s.item.rating, p.item.rating);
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
  assert.ok(kFactor(L[0].n) < K.start / 2, 'settled ratings move less than new ones');
});

test('adaptive selection: learners who pick by chooseNext succeed 70 to 85 % once settled; late steps are smaller', () => {
  // items start with a noisy calibration (true rating plus or minus 100); learners start knowing nothing
  for (const seed of [3, 7, 11]) {
    const r = rng(seed);
    const trueL = Array.from({length: 30}, (_, i) => 700 + i * 20);
    const trueI = Array.from({length: 80}, (_, i) => 500 + i * 15);
    const L = trueL.map(() => ({rating: START, n: 0}));
    const I = trueI.map(t => ({rating: t + (r() - 0.5) * 200, n: 10}));
    let hits = 0, total = 0; const early = [], late = [];
    for (let round = 0; round < 80; round++) {
      for (let l = 0; l < L.length; l++) {
        const pick = chooseNext(L[l].rating, I.map((x, i) => ({id: i, rating: x.rating})));
        const ok = r() < expected(trueL[l], trueI[pick.id]);
        const before = L[l].rating;
        const next = update(L[l], I[pick.id], ok);
        if (round === 0) early.push(Math.abs(next.learner.rating - before));
        if (round === 79) late.push(Math.abs(next.learner.rating - before));
        L[l] = next.learner; I[pick.id] = next.item;
        if (round >= 50) { total++; hits += ok ? 1 : 0; }
      }
    }
    const rate = hits / total, mean = a => a.reduce((s, x) => s + x, 0) / a.length;
    assert.ok(rate >= TARGET.low && rate <= TARGET.high, 'seed ' + seed + ': ' + rate.toFixed(3));
    assert.ok(mean(late) < mean(early) / 2, 'seed ' + seed + ': K decays ' + mean(early).toFixed(1) + ' -> ' + mean(late).toFixed(1));
  }
});

test('next difficulty: the target is 70 to 85 % expected success', () => {
  assert.deepEqual(TARGET, {low: 0.7, high: 0.85});
  close(expected(1000, targetItemRating(1000)), 0.775);
  // expected: hard 0.24, fit 0.760, close 0.778, easy 0.95; the middle of the band is 0.775
  assert.equal(chooseNext(1000, [{id: 'hard', rating: 1200}, {id: 'fit', rating: 800}, {id: 'easy', rating: 500}, {id: 'close', rating: 780}]).id, 'close');
  assert.equal(chooseNext(1000, [{id: 'a', rating: 1400}, {id: 'b', rating: 1300}]).id, 'b', 'none in the band: the nearest');
  assert.equal(chooseNext(1000, [{id: 'z', rating: 800}, {id: 'y', rating: 800}]).id, 'y', 'ties by id');
  assert.equal(chooseNext(1000, []), null);
});

function freshDb() {
  const db = openDatabase(':memory:');
  db.prepare("INSERT INTO users(id,email,password_hash,role,display_name,created_at) VALUES('g1','g@x.test','x','GUARDIAN','G','t')").run();
  db.prepare("INSERT INTO learners(id,guardian_id,nickname,age_band,created_at) VALUES('l1','g1','K','7-9','t')").run();
  return db;
}
const itemRating = (db, id) => db.prepare('SELECT rating, n FROM elo_items WHERE item_id=?').get(id);
const skillRow = (db, s) => db.prepare("SELECT rating, n FROM elo_learner_skills WHERE learner_id='l1' AND skill_id=?").get(s);

test('store: a step answer moves the ratings in the savepoint; a duplicate does not; a hint is exactly half', () => {
  const db = freshDb();
  try {
    let n = 0; const opts = {id: () => 'e' + (++n), now: () => '2026-06-01T10:00:00.000Z'};
    const evt = {learnerId: 'l1', verb: 'answered', objectType: 'mission', objectId: 'coding-square', step: 0, skillIds: ['code.L01.s1'], success: 1, dedupeKey: 's1'};
    recordEvent(db, evt, opts);
    assert.equal(learnerRating(db, 'l1', 'code.L01.s1'), START + 20);
    assert.equal(itemRating(db, itemIdOf('coding-square', 0)).rating, START - 20);
    recordEvent(db, evt, opts);
    assert.equal(learnerRating(db, 'l1', 'code.L01.s1'), START + 20, 'the same event twice moves nothing');
    // hinted first answer to step 1: learner 1020 with 1 answer, item 1000 new
    const surprise = 1 - expected(START + 20, START);
    recordEvent(db, {...evt, step: 1, dedupeKey: 's2', hintsUsed: 1, independent: false}, opts);
    close(START - itemRating(db, itemIdOf('coding-square', 1)).rating, 0.5 * kFactor(0) * surprise, 'item: half of K 40');
    close(learnerRating(db, 'l1', 'code.L01.s1') - (START + 20), 0.5 * kFactor(1) * surprise, 'learner: half of K(1)');
    assert.equal(applyEloForEvent(db, {verb: 'hinted', objectType: 'hint', skillIds: '["a"]'}), false, 'hints alone do not rate');
    assert.equal(applyEloForEvent(db, {verb: 'answered', objectType: 'mission', objectId: 'x', step: 0, success: 1, skillIds: '[]'}), false, 'no skill: nothing');
    assert.equal(db.prepare("SELECT COUNT(*) n FROM elo_items WHERE item_id='mission:x:0'").get().n, 0);
    db.prepare("DELETE FROM learners WHERE id='l1'").run();
    assert.equal(db.prepare('SELECT COUNT(*) n FROM elo_learner_skills').get().n, 0, 'deleting the child removes its ratings');
    const m16 = migrations.find(m => m.version === 16);
    assert.equal(m16.name, 'elo_ratings');
    rollbackMigration(db, 16);
    forgetTables(db);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name IN ('elo_items','elo_learner_skills')").get().n, 0);
    assert.equal(applyEloForEvent(db, {verb: 'answered', objectType: 'mission', objectId: 'm', step: 0, success: 1, skillIds: '["a"]'}), false, 'no tables: nothing, no error');
    m16.up(db);
    forgetTables(db);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM sqlite_master WHERE name IN ('elo_items','elo_learner_skills')").get().n, 2);
  } finally { db.close(); }
});

test('store: a gamed answer moves nothing; a retry moves the learner at half and leaves the item; several skills share one surprise', () => {
  const db = freshDb();
  try {
    let n = 0; const opts = {id: () => 'e' + (++n), now: () => '2026-06-01T10:00:00.000Z'};
    const base = {learnerId: 'l1', verb: 'answered', objectType: 'mission', objectId: 'coding-square', step: 0, skillIds: ['s.a'], success: 1};
    recordEvent(db, {...base, dedupeKey: 'g1', flags: ['too_fast']}, opts);
    assert.equal(skillRow(db, 's.a'), undefined, 'flagged: no learner rating');
    assert.equal(itemRating(db, itemIdOf('coding-square', 0)), undefined, 'flagged: no item rating');
    recordEvent(db, {...base, dedupeKey: 'first'}, opts);
    const item1 = itemRating(db, itemIdOf('coding-square', 0)), l1 = skillRow(db, 's.a');
    assert.equal(item1.n, 1);
    // the same step again in a new session: a retry
    recordEvent(db, {...base, dedupeKey: 'retry', sessionId: 'other'}, opts);
    assert.deepEqual(itemRating(db, itemIdOf('coding-square', 0)), item1, 'the item does not move on a retry');
    close(skillRow(db, 's.a').rating - l1.rating, RETRY_WEIGHT * kFactor(l1.n) * (1 - expected(l1.rating, item1.rating)), 'learner: half weight');
    recordEvent(db, {...base, step: 2, dedupeKey: 'third', attemptNo: 2}, opts);
    assert.equal(itemRating(db, itemIdOf('coding-square', 2)), undefined, 'attemptNo above 1 is a retry too');
    // two skills at 800 and 1200: the item meets 1000; both skills get the same surprise
    db.prepare("INSERT INTO elo_learner_skills(learner_id,skill_id,rating,n) VALUES('l1','s.lo',800,0),('l1','s.hi',1200,0)").run();
    recordEvent(db, {...base, step: 1, skillIds: ['s.hi', 's.lo'], dedupeKey: 'multi'}, opts);
    close(skillRow(db, 's.lo').rating - 800, kFactor(0) * 0.5);
    close(skillRow(db, 's.hi').rating - 1200, kFactor(0) * 0.5);
    close(START - itemRating(db, itemIdOf('coding-square', 1)).rating, kFactor(0) * 0.5);
  } finally { db.close(); }
});

const sequence = () => {
  const r = rng(42), out = [];
  for (let i = 0; i < 60; i++) out.push({learnerId: 'l1', verb: 'answered', objectType: 'mission', objectId: 'coding-square', step: i % 3, skillIds: ['s.a', 's.b'].slice(0, 1 + (i % 2)), success: r() < 0.6 ? 1 : 0, hintsUsed: i % 5 === 0 ? 1 : 0, sessionId: 'sess' + Math.floor(i / 3), dedupeKey: 'k' + i});
  return out;
};
const dump = db => JSON.stringify([db.prepare('SELECT * FROM elo_items ORDER BY item_id').all(), db.prepare('SELECT * FROM elo_learner_skills ORDER BY learner_id, skill_id').all()]);

test('replay: the same events give the same ratings, on a fresh database and when replayed twice', () => {
  const a = freshDb(), b = freshDb();
  try {
    let n = 0; const opts = {id: () => 'e' + (++n), now: () => '2026-06-01T10:00:00.000Z'};
    for (const e of sequence()) recordEvent(a, e, opts);
    const once = dump(a);
    for (const e of sequence()) recordEvent(a, e, opts);
    assert.equal(dump(a), once, 'replaying the same events changes nothing');
    let m = 0; const optsB = {id: () => 'e' + (++m), now: () => '2026-06-01T10:00:00.000Z'};
    for (const e of sequence()) recordEvent(b, e, optsB);
    assert.equal(dump(b), once, 'a fresh database reaches the same ratings');
    const ms = missions.filter(x => x.id === 'coding-square');
    assert.deepEqual(itemAnalysisReport(a, ms, 1, new Date('2026-06-02T00:00:00Z')), itemAnalysisReport(b, ms, 1, new Date('2026-06-02T00:00:00Z')));
  } finally { a.close(); b.close(); }
});

test('no autostart: choosing the next item reads only; it writes no rating, event or session', () => {
  const db = freshDb();
  try {
    recordEvent(db, {learnerId: 'l1', verb: 'answered', objectType: 'mission', objectId: 'coding-square', step: 0, skillIds: ['s.a'], success: 1, dedupeKey: 'x'}, {id: () => 'e1', now: () => '2026-06-01T10:00:00.000Z'});
    const count = () => ['learning_events', 'learning_sessions', 'attempts', 'elo_items', 'elo_learner_skills'].map(t => db.prepare('SELECT COUNT(*) n FROM ' + t).get().n);
    const before = count(), ratings = dump(db);
    const pick = nextItemFor(db, 'l1', 's.a', [itemIdOf('coding-square', 0), itemIdOf('coding-square', 1), 'mission:unknown:0']);
    assert.ok(pick && pick.id.startsWith('mission:'));
    assert.deepEqual(count(), before);
    assert.equal(dump(db), ratings);
  } finally { db.close(); }
});

const m3 = {id: 'm', questions: [{answer: 0, optionsEn: ['a', 'b', 'c']}, {answer: 1, optionsEn: ['a', 'b', 'c']}, {answer: 2, optionsEn: ['a', 'b', 'c']}]};
const attemptsFor = (n, f) => Array.from({length: n}, (_, i) => ({learnerId: 'L' + i, missionId: 'm', answers: f(i)}));
const one = {id: 'one', questions: [{answer: 0, optionsEn: ['a', 'b', 'c', 'd']}]};
const oneAttempts = (n, wrong) => Array.from({length: n}, (_, i) => ({learnerId: 'L' + i, missionId: 'one', answers: [i < wrong ? 1 + (i % 3) : 0]}));

test('thresholds are the rubric table (02_quality_rubric.md, post-publication)', () => {
  const md = readFileSync(new URL('../kit/05_CONTENT_FACTORY/02_quality_rubric.md', import.meta.url), 'utf8');
  const table = md.slice(md.indexOf('مؤشرات ما بعد النشر'));
  const nums = (re) => (table.match(re) || []).slice(1).map(Number);
  assert.deepEqual(nums(/< ([\d.]+) أو > ([\d.]+)/), [THRESHOLDS.pMin, THRESHOLDS.pMax]);
  assert.deepEqual(nums(/\(discrimination\) \| < ([\d.]+)/), [THRESHOLDS.minDiscrimination]);
  assert.deepEqual(nums(/التلميحات \| > (\d+)%/), [THRESHOLDS.maxHintRate * 100]);
  assert.deepEqual(nums(/المنتصف \| > (\d+)%/), [THRESHOLDS.maxAbandonment * 100]);
  assert.deepEqual(nums(/بنسبة > (\d+)%/), [THRESHOLDS.maxDistractorShare * 100]);
  assert.deepEqual(nums(/≥ (\d+)/), [THRESHOLDS.maxWrongReports]);
  assert.ok(missions.every(m => m.questions.every(q => q.optionsEn.length >= 2 && q.optionsEn.length === q.optionsAr.length)), 'real missions name their options');
});

test('item analysis: each threshold flags the step that crosses it, and only that one', () => {
  // step 0: everyone right (too easy); step 1: almost nobody right, one distractor dominant (too hard, dominant);
  // step 2: right for half, matching the total (discriminating)
  const rows = analyseItems({missions: [m3], minCohort: 5, firstAttempts: attemptsFor(40, i => [0, i < 4 ? 1 : 0, i < 20 ? 2 : i % 2])});
  const by = Object.fromEntries(rows.map(r => [r.step, r]));
  assert.deepEqual(by[0].flags, ['too_easy']);
  assert.deepEqual(by[1].flags, ['too_hard', 'dominant_distractor']);
  assert.deepEqual(by[2].flags, []);
  assert.equal(by[2].pValue, 0.5);
  assert.ok(by[2].discrimination > THRESHOLDS.minDiscrimination);
  // low discrimination: the step is right at random, unrelated to the rest
  const r = rng(5);
  const flat = analyseItems({missions: [m3], minCohort: 5, firstAttempts: attemptsFor(60, () => [r() < 0.5 ? 0 : 1, r() < 0.5 ? 1 : 0, r() < 0.5 ? 2 : 0])});
  assert.ok(flat.some(x => x.flags.includes('low_discrimination')), JSON.stringify(flat.map(x => [x.step, x.discrimination])));
  // hint rate and abandonment, each alone
  const hints = Array.from({length: 14}, (_, i) => ({missionId: 'm', step: 2, learnerId: 'L' + i}));
  const sessions = [...Array.from({length: 8}, (_, i) => ({missionId: 'm', learnerId: 'S' + i, answered: 1, complete: false, stale: true})), ...Array.from({length: 12}, (_, i) => ({missionId: 'm', learnerId: 'T' + i, answered: 3, complete: true, stale: false}))];
  const hr = analyseItems({missions: [m3], minCohort: 5, firstAttempts: attemptsFor(20, i => [0, i < 16 ? 1 : i % 2 ? 0 : 2, i % 2 ? 2 : i % 4 ? 1 : 0]), hints, sessions});
  assert.deepEqual(hr[2].flags, ['high_hint_rate'], JSON.stringify(hr[2]));
  assert.deepEqual(hr[1].flags, ['high_abandonment'], JSON.stringify(hr[1]));
  assert.equal(hr[1].abandonment, 0.4);
});

test('item analysis: the edges of each threshold', () => {
  const p = wrong => analyseItems({missions: [one], minCohort: 5, firstAttempts: oneAttempts(100, wrong)})[0];
  assert.ok(!p(70).flags.includes('too_hard'), 'p 0.30 is not too hard');
  assert.ok(p(71).flags.includes('too_hard'), 'p 0.29 is too hard');
  assert.ok(!p(3).flags.includes('too_easy'), 'p 0.97 is not too easy');
  assert.ok(p(2).flags.includes('too_easy'), 'p 0.98 is too easy');
  // distractor share: 40 of 100 on option 1 is not over 0.40; 41 is
  const share = k => analyseItems({missions: [one], minCohort: 5, firstAttempts: Array.from({length: 100}, (_, i) => ({learnerId: 'L' + i, missionId: 'one', answers: [i < k ? 1 : 0]}))})[0].flags.includes('dominant_distractor');
  assert.equal(share(40), false); assert.equal(share(41), true);
  // hint rate: 6 of 10 is not over 0.60; 7 is
  const hint = k => analyseItems({missions: [one], minCohort: 5, firstAttempts: oneAttempts(20, 10), hints: Array.from({length: k}, (_, i) => ({missionId: 'one', step: 0, learnerId: 'L' + i}))})[0];
  assert.equal(hint(12).flags.includes('high_hint_rate'), false); assert.equal(hint(13).flags.includes('high_hint_rate'), true);
  // hints from learners outside the first-attempt group do not count; the rate never passes 1
  const outsiders = hint(0); const o2 = analyseItems({missions: [one], minCohort: 5, firstAttempts: oneAttempts(10, 5), hints: Array.from({length: 30}, (_, i) => ({missionId: 'one', step: 0, learnerId: 'X' + i}))})[0];
  assert.equal(outsiders.hintRate, 0); assert.equal(o2.hintRate, 0);
  // abandonment: 5 of 20 is not over 0.25; 6 is; under the cohort it is null
  const ab = (k, total) => analyseItems({missions: [one], minCohort: 5, firstAttempts: oneAttempts(10, 5), sessions: Array.from({length: total}, (_, i) => ({missionId: 'one', learnerId: 'S' + i, answered: i < k ? 0 : 1, complete: i >= k, stale: true}))})[0];
  assert.equal(ab(5, 20).flags.includes('high_abandonment'), false); assert.equal(ab(6, 20).flags.includes('high_abandonment'), true);
  assert.equal(ab(2, 4).abandonment, null, 'four learners reached it: no number');
  // a learner who finished the mission once is not counted as stopped by an older idle session
  const done = analyseItems({missions: [one], minCohort: 5, firstAttempts: oneAttempts(10, 5), sessions: Array.from({length: 10}, (_, i) => ({missionId: 'one', learnerId: 'L' + i, answered: 0, complete: false, stale: true}))})[0];
  assert.equal(done.abandonment, null);
  // fewer than 20 learners: numbers show, no flag
  const few = analyseItems({missions: [one], minCohort: 5, firstAttempts: oneAttempts(19, 19)})[0];
  assert.equal(few.pValue, 0); assert.deepEqual(few.flags, []); assert.equal(few.lowN, true);
  assert.deepEqual(analyseItems({missions: [one], minCohort: 5, firstAttempts: oneAttempts(20, 20)})[0].flags, ['too_hard']);
  // discrimination: 29 learners give no number, 30 do
  const d = n => analyseItems({missions: [m3], minCohort: 5, firstAttempts: attemptsFor(n, i => [i % 2 ? 0 : 1, i % 2 ? 1 : 0, i % 3 ? 2 : 0])})[0].discrimination;
  assert.equal(d(29), null); assert.notEqual(d(30), null);
  // answers outside the options are not responses
  const odd = analyseItems({missions: [one], minCohort: 5, firstAttempts: [...oneAttempts(5, 0), {learnerId: 'Z', missionId: 'one', answers: [9]}]})[0];
  assert.equal(odd.learners, 5); assert.equal(odd.distractors.length, 3);
});

test('item analysis is aggregate only: no learner id; a small step is suppressed', () => {
  const rows = analyseItems({missions: [m3], minCohort: 5, firstAttempts: attemptsFor(4, () => [0, 1, 2])});
  assert.ok(rows.every(r => r.suppressed && r.learners === null && !('pValue' in r)));
  assert.deepEqual(Object.keys(rows[0]).sort(), ['flags', 'itemId', 'learners', 'link', 'missionId', 'step', 'suppressed']);
  const big = analyseItems({missions: [m3], minCohort: 5, firstAttempts: attemptsFor(40, () => [0, 1, 2])});
  assert.ok(!JSON.stringify(big).match(/"L\d+"/), 'no learner id');
  assert.deepEqual(Object.keys(big[0]).sort(), ['abandonment', 'discrimination', 'distractors', 'flags', 'hintRate', 'itemId', 'learners', 'link', 'lowN', 'missionId', 'pValue', 'step', 'suppressed', 'wrongReports']);
  assert.equal(big[0].link, '/admin/missions/m'); // the admin studio mission page (src/admin-studio.jsx)
});

test('http: item analysis is admin only, uses the privacy cohort, and is rate limited', async () => {
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, cookie} = {}) => { const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined}); let data = null; try { data = await res.json(); } catch { data = null; } return {status: res.status, data, cookie: res.headers.get('set-cookie')?.split(';')[0]}; };
  const path = '/api/admin/analytics/item-analysis';
  try {
    const admin = (await call('/api/auth/login', {method: 'POST', body: {email: 'admin@example.test', password: 'Admin-Password-Long-123'}})).cookie;
    assert.equal((await call(path)).status, 401);
    const email = 'items@example.test', password = 'Guardian-Password-123';
    await call('/api/auth/register', {method: 'POST', body: {email, password, displayName: 'Parent'}});
    const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === email).id;
    await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
    const g = (await call('/api/auth/login', {method: 'POST', body: {email, password}})).cookie;
    const id = (await call('/api/guardians/learners', {method: 'POST', cookie: g, body: {nickname: 'Kid', ageYear: 10}})).data.id;
    const kid = (await call('/api/guardians/learners/' + id + '/enter', {method: 'POST', cookie: g, body: {}})).cookie;
    const q = missions.find(m => m.id === 'coding-square');
    await call('/api/attempts', {method: 'POST', cookie: kid, body: {missionId: 'coding-square', answers: q.questions.map(x => x.answer)}});
    assert.equal((await call(path, {cookie: kid})).status, 403, 'a learner is refused');
    const g2 = (await call('/api/auth/login', {method: 'POST', body: {email, password}})).cookie;
    assert.equal((await call(path, {cookie: g2})).status, 403, 'a guardian is refused');
    const rep = await call(path, {cookie: admin});
    assert.equal(rep.status, 200);
    assert.equal(rep.data.minCohort, PRIVACY_MIN_COHORT, 'the existing privacy cohort');
    assert.ok(rep.data.items.length > 50, 'every authored step is listed');
    assert.ok(rep.data.items.every(i => i.suppressed), 'one child: everything suppressed');
    assert.ok(!JSON.stringify(rep.data).includes(id));
    // enough children on one mission: that mission is shown, still without ids
    for (let i = 0; i < PRIVACY_MIN_COHORT; i++) {
      app.db.prepare("INSERT INTO learners(id,guardian_id,nickname,age_band,created_at) VALUES(?,?,?,?,?)").run('c' + i, gid, 'C' + i, '10-12', '2026-01-01');
      app.db.prepare('INSERT INTO attempts(id,learner_id,mission_id,score,total,answers_json,created_at,next_review_at) VALUES(?,?,?,?,?,?,?,?)').run('a' + i, 'c' + i, 'coding-square', 1, q.questions.length, JSON.stringify(q.questions.map(x => x.answer)), '2026-01-01', '2026-01-02');
    }
    const rep2 = await call(path, {cookie: admin});
    const shown = rep2.data.items.filter(i => i.missionId === 'coding-square');
    assert.ok(shown.every(i => !i.suppressed && i.learners === PRIVACY_MIN_COHORT + 1), JSON.stringify(shown[0]));
    assert.ok(!JSON.stringify(rep2.data).match(/"c\d"/), 'no learner id');
    let last = 200;
    for (let i = 0; i < 12 && last !== 429; i++) last = (await call(path, {cookie: admin})).status;
    assert.equal(last, 429, 'rate limited');
  } finally { await new Promise(r => app.server.close(() => { app.db.close(); r(); })); }
});

test('admin studio: flagged items show named numbers and a link to the mission, in both languages', async () => {
  const src = readFileSync(new URL('../src/admin-studio.jsx', import.meta.url), 'utf8');
  const line = src.split('\n').find(l => l.trimStart().startsWith("section==='analytics'?"));
  assert.ok(line && line.includes('<ItemFlags tr={tr} nav={nav}/>'), 'shown in the analytics section');
  const cache = fileURLToPath(new URL('../node_modules/.cache/', import.meta.url));
  mkdirSync(cache, {recursive: true});
  const dir = mkdtempSync(join(cache, 'usam-items-'));
  try {
    const out = await build({entryPoints: [fileURLToPath(new URL('../src/item-flags.jsx', import.meta.url))], bundle: true, format: 'esm', platform: 'node', write: false, external: ['react'], loader: {'.jsx': 'jsx'}, jsx: 'automatic'});
    const file = join(dir, 'items.mjs'); writeFileSync(file, out.outputFiles[0].text);
    const {ItemFlags, FLAG_WORDS} = await import(pathToFileURL(file).href);
    const rows = analyseItems({missions: [m3], minCohort: 5, firstAttempts: attemptsFor(40, i => [0, i < 4 ? 1 : 0, i < 20 ? 2 : i % 2])});
    const report = {minCohort: 5, items: rows};
    const tr = lang => (ar, en) => (lang === 'ar' ? ar : en);
    const render = lang => renderToStaticMarkup(React.createElement(ItemFlags, {tr: tr(lang), nav: () => {}, initialReport: report, load: async () => report}));
    const en = render('en'), ar = render('ar');
    assert.equal((en.match(/href="\/admin\/missions\/m"/g) || []).length, 2, 'one link per flagged step');
    assert.match(en, /Too easy/); assert.match(en, /Too hard · One wrong option draws many/);
    assert.match(en, /Right 10% · Discrimination/); assert.match(en, /Top wrong option 90%/); assert.match(en, /40 learners/);
    assert.match(en, /not active yet/); assert.match(en, /No flag shows before 20 learners/);
    assert.match(ar, /سهل جدًا/); assert.match(ar, /نسبة الصواب/); assert.match(ar, /غير مفعّلة بعد/);
    for (const f of ['too_hard', 'too_easy', 'low_discrimination', 'dominant_distractor', 'high_hint_rate', 'high_abandonment']) assert.ok(FLAG_WORDS[f], f);
    const none = renderToStaticMarkup(React.createElement(ItemFlags, {tr: tr('en'), nav: () => {}, initialReport: {minCohort: 5, items: []}}));
    assert.match(none, /No item crosses a threshold now/);
  } finally { rmSync(dir, {recursive: true, force: true}); }
});
