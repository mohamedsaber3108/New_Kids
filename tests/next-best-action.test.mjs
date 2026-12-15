// T009 (P-06): the next best action. Table-driven tests for each rule (with remediation of a missing
// prerequisite), never locked or retired content, reason codes in both languages, the route and the home UI.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {build} from 'esbuild';
import {mkdtempSync, mkdirSync, writeFileSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL, fileURLToPath} from 'node:url';
import {createApp} from '../server/app.mjs';
import {nextBestAction, candidates, REASONS, REASONS_YOUNG, reasonFor, ZPD, FAILING} from '../server/engines/next-best-action.mjs';
import {lintCopy} from '../scripts/ui-gate/copy-lint.mjs';
import {missions as realMissions} from '../src/data.js';

// a small world: a1 -> a2 -> a3 (a3 needs a2, a2 needs a1); b1 alone in world b; r1 retired
const skills = new Map([
  ['a1', {world: 'w1', level: 1, retired: false, prerequisites: []}],
  ['a2', {world: 'w1', level: 2, retired: false, prerequisites: ['a1']}],
  ['a3', {world: 'w1', level: 3, retired: false, prerequisites: ['a2']}],
  ['b1', {world: 'w2', level: 1, retired: false, prerequisites: []}],
  ['b2', {world: 'w2', level: 2, retired: false, prerequisites: []}],
  ['b3', {world: 'w2', level: 3, retired: false, prerequisites: []}],
  ['r1', {world: 'w1', level: 1, retired: true, prerequisites: []}],
  ['c1', {world: 'w3', level: 1, retired: false, prerequisites: []}],
]);
const missions = [
  {id: 'm-a1', world: 'w1', level: 1, skills: ['a1']},
  {id: 'm-a2', world: 'w1', level: 2, skills: ['a2']},
  {id: 'm-a3', world: 'w1', level: 3, skills: ['a3']},
  {id: 'm-b1', world: 'w2', level: 1, skills: ['b1']},
  {id: 'm-b2', world: 'w2', level: 2, skills: ['b2']},
  {id: 'm-r1', world: 'w1', level: 1, skills: ['r1']},
  {id: 'm-mixed', world: 'w3', level: 1, skills: ['c1', 'r1']},
  {id: 'm-c1', world: 'w3', level: 1, skills: ['c1']},
];
const base = {missions, skills, states: {}, accuracy: {}, dueReviews: [], completed: {}, projectWorlds: new Set(), currentWorld: null, interestWorld: null, missionsSinceInterest: 0, shouldLevelUp: false};

const fail4 = {right: 1, total: 4};
const cases = [
  ['1 review due (skill)', {dueReviews: [{type: 'skill', id: 'a1'}], states: {a1: 'NEEDS_REVIEW'}}, {type: 'REVIEW', targetId: 'm-a1', reasonCode: 'REVIEW_DUE', skillId: 'a1'}],
  ['1 review due (word)', {dueReviews: [{type: 'word', id: 'pen'}]}, {type: 'REVIEW_WORD', targetId: 'pen', reasonCode: 'REVIEW_DUE'}],
  ['1 a retired skill review is skipped', {dueReviews: [{type: 'skill', id: 'r1'}], currentWorld: 'w2'}, {type: 'NEXT_SKILL', targetId: 'm-b1'}],
  ['2 remediation: failing a2 with a1 not strong -> a1', {states: {a1: 'PRACTISING', a2: 'PRACTISING'}, accuracy: {a2: fail4}, currentWorld: 'w1'}, {type: 'REMEDIATE', targetId: 'm-a1', reasonCode: 'REMEDIATE_PREREQUISITE', skillId: 'a1', forSkillId: 'a2'}],
  ['2 remediation goes to the deepest gap: failing a3, a2 and a1 weak -> a1', {states: {a1: 'PRACTISING', a2: 'PRACTISING', a3: 'PRACTISING'}, accuracy: {a3: fail4}, currentWorld: 'w1'}, {type: 'REMEDIATE', targetId: 'm-a1', skillId: 'a1', forSkillId: 'a3'}],
  ['2 the worst failing skill first', {states: {a1: 'PRACTISING', a2: 'PRACTISING', a3: 'PRACTISING'}, accuracy: {a2: {right: 2, total: 4}, a3: {right: 0, total: 4}}, currentWorld: 'w1'}, {type: 'REMEDIATE', forSkillId: 'a3'}],
  ['2 no remediation when the prerequisite is strong', {states: {a1: 'STRENGTHENING', a2: 'PRACTISING'}, accuracy: {a2: fail4}, currentWorld: 'w1'}, {type: 'NEXT_SKILL', targetId: 'm-a1', skillId: 'a1'}],
  ['2 three answers are too few to call it failing', {states: {a1: 'PRACTISING', a2: 'PRACTISING'}, accuracy: {a2: {right: 0, total: 3}}, currentWorld: 'w1'}, {type: 'NEXT_SKILL'}],
  ['3 next skill: lowest ready level in the current world', {currentWorld: 'w1'}, {type: 'NEXT_SKILL', targetId: 'm-a1', skillId: 'a1'}],
  ['3 next skill skips mastered skills and waits for prerequisites', {currentWorld: 'w1', states: {a1: 'MASTERED'}}, {type: 'NEXT_SKILL', targetId: 'm-a2', skillId: 'a2'}],
  ['3 ZPD: a skill at 70-85 % comes first', {currentWorld: 'w2', accuracy: {b2: {right: 4, total: 5}}, states: {b2: 'PRACTISING'}}, {type: 'NEXT_SKILL', targetId: 'm-b2', skillId: 'b2'}],
  ['3 ZPD: a skill above 85 % is too easy and is left out', {currentWorld: 'w2', accuracy: {b1: {right: 5, total: 5}}, states: {b1: 'STRENGTHENING'}}, {type: 'NEXT_SKILL', targetId: 'm-b2', skillId: 'b2'}],
  ['4 project after 3 mastered skills in a world with no project', {states: {b1: 'MASTERED', b2: 'MASTERED', b3: 'NEEDS_REVIEW'}}, {type: 'PROJECT', targetId: 'w2', reasonCode: 'PROJECT'}],
  ['4 no project when the world has one', {states: {b1: 'MASTERED', b2: 'MASTERED', b3: 'MASTERED'}, projectWorlds: new Set(['w2'])}, null],
  ['5 interest every 3 missions breaks the routine (before the next skill)', {currentWorld: 'w1', interestWorld: 'w2', missionsSinceInterest: 3}, {type: 'INTEREST', targetId: 'm-b1', reasonCode: 'INTEREST'}],
  ['5 not before 3 missions', {interestWorld: 'w2', missionsSinceInterest: 2}, null],
  ['5 not for the world the child is in', {currentWorld: 'w2', interestWorld: 'w2', missionsSinceInterest: 5}, {type: 'NEXT_SKILL'}],
  ['6 optional challenge one level up (m-a2 is locked: a1 not started in the states)', {shouldLevelUp: true, completed: {'m-a1': 2}}, {type: 'CHALLENGE', targetId: 'm-b2', reasonCode: 'CHALLENGE', optional: true}],
  ['6 challenge opens once the prerequisite is started', {shouldLevelUp: true, completed: {'m-a1': 2}, states: {a1: 'LEARNING'}}, {type: 'CHALLENGE', targetId: 'm-a2'}],
  ['retired: a mission that also teaches a retired skill is never offered', {currentWorld: 'w3'}, {type: 'NEXT_SKILL', targetId: 'm-c1'}],
  ['no rule applies -> null (the route then uses recommendNext)', {}, null],
];

test('rules: one row per rule, in the order of blueprint 10.5', () => {
  for (const [name, patch, want] of cases) {
    const got = nextBestAction({...base, ...patch});
    if (want === null) { assert.equal(got, null, name); continue; }
    for (const [k, v] of Object.entries(want)) assert.deepEqual(got?.[k], v, `${name}: ${k}`);
  }
});

test('order: a due review beats remediation, remediation beats the next skill, the next skill beats a project', () => {
  const all = {dueReviews: [{type: 'skill', id: 'b1'}], states: {a1: 'PRACTISING', a2: 'PRACTISING', b1: 'MASTERED', b2: 'MASTERED', b3: 'MASTERED'}, accuracy: {a2: fail4}, currentWorld: 'w1'};
  assert.equal(nextBestAction({...base, ...all}).type, 'REVIEW');
  assert.equal(nextBestAction({...base, ...all, dueReviews: []}).type, 'REMEDIATE');
  assert.equal(nextBestAction({...base, ...all, dueReviews: [], accuracy: {}}).type, 'NEXT_SKILL');
  assert.equal(nextBestAction({...base, ...all, dueReviews: [], accuracy: {}, currentWorld: null}).type, 'PROJECT');
});

test('never retired or locked content, and the child gets choices', () => {
  // across every case and every candidate (not only the first): no retired or locked mission
  const LOCKED_WHEN_A1_NOT_STARTED = 'm-a2', LOCKED_WHEN_A2_NOT_STARTED = 'm-a3';
  for (const [name, patch] of cases) {
    const ctx = {...base, ...patch};
    for (const c of candidates(ctx)) {
      assert.ok(!['m-r1', 'm-mixed'].includes(c.targetId), name + ': retired content ' + c.targetId);
      const st = ctx.states || {};
      if (c.targetId === LOCKED_WHEN_A1_NOT_STARTED && !ctx.completed[c.targetId]) assert.ok(st.a1, name + ': m-a2 offered while a1 is not started');
      if (c.targetId === LOCKED_WHEN_A2_NOT_STARTED && !ctx.completed[c.targetId]) assert.ok(st.a2, name + ': m-a3 offered while a2 is not started');
    }
  }
  // choices: the first action plus up to two others, all different
  const many = nextBestAction({...base, currentWorld: 'w1', shouldLevelUp: true, completed: {'m-a1': 1}, states: {a1: 'STRENGTHENING', b1: 'MASTERED', b2: 'MASTERED', b3: 'MASTERED'}});
  assert.ok(many.alternatives.length >= 1 && many.alternatives.length <= 2, JSON.stringify(many));
  assert.equal(new Set([many.targetId, ...many.alternatives.map(a => a.targetId)]).size, 1 + many.alternatives.length);
  assert.ok(many.alternatives.every(a => a.reasonAr && a.reasonEn));
  assert.deepEqual(FAILING, {minAnswers: 4, belowAccuracy: 0.6});
});

test('reason codes: every code has Arabic and English words for older and younger bands, and none is banned copy', () => {
  for (const table of [REASONS, REASONS_YOUNG]) for (const [code, r] of Object.entries(table)) {
    assert.ok(r.ar && r.en, code);
    assert.match(r.ar, /[\u0600-\u06ff]/, code + ' Arabic');
    assert.doesNotMatch(r.en, /[\u0600-\u06ff]/, code + ' English');
    assert.deepEqual(lintCopy(r.ar + ' ' + r.en), [], code);
  }
  assert.deepEqual(Object.keys(REASONS).sort(), Object.keys(REASONS_YOUNG).sort());
  assert.equal(reasonFor('NEXT_SKILL', 'A'), REASONS_YOUNG.NEXT_SKILL);
  assert.equal(reasonFor('NEXT_SKILL', 'D'), REASONS.NEXT_SKILL);
  assert.deepEqual(ZPD, {low: 0.7, high: 0.85});
});

test('http: GET /api/next-best-action is learner only; a new child gets the fallback; after work, a rule', async () => {
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base2 = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, cookie} = {}) => { const res = await fetch(base2 + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base2} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined}); let data = null; try { data = await res.json(); } catch { data = null; } return {status: res.status, data, cookie: res.headers.get('set-cookie')?.split(';')[0]}; };
  try {
    const admin = (await call('/api/auth/login', {method: 'POST', body: {email: 'admin@example.test', password: 'Admin-Password-Long-123'}})).cookie;
    const email = 'nba@example.test', password = 'Guardian-Password-123';
    await call('/api/auth/register', {method: 'POST', body: {email, password, displayName: 'Parent'}});
    const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === email).id;
    await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
    let g = (await call('/api/auth/login', {method: 'POST', body: {email, password}})).cookie;
    const id = (await call('/api/guardians/learners', {method: 'POST', cookie: g, body: {nickname: 'Kid', ageYear: 8}})).data.id;
    const kid = (await call('/api/guardians/learners/' + id + '/enter', {method: 'POST', cookie: g, body: {}})).cookie;
    g = (await call('/api/auth/login', {method: 'POST', body: {email, password}})).cookie;
    assert.equal((await call('/api/next-best-action')).status, 401);
    assert.equal((await call('/api/next-best-action', {cookie: g})).status, 403);
    assert.equal((await call('/api/next-best-action', {cookie: admin})).status, 403);
    const first = await call('/api/next-best-action', {cookie: kid});
    assert.equal(first.status, 200);
    assert.equal(first.data.source, 'fallback', 'no skill data yet: the old recommender');
    assert.ok(first.data.reasonAr && first.data.reasonEn && first.data.targetId);
    const q = realMissions.find(m => m.id === 'coding-square');
    await call('/api/attempts', {method: 'POST', cookie: kid, body: {missionId: 'coding-square', answers: q.questions.map(x => x.answer)}});
    const next = await call('/api/next-best-action', {cookie: kid});
    assert.equal(next.data.source, 'rules');
    assert.equal(next.data.type, 'NEXT_SKILL', 'the current world is coding');
    assert.ok(realMissions.find(m => m.id === next.data.targetId)?.world === 'coding');
    assert.equal(next.data.reasonEn, REASONS_YOUNG.NEXT_SKILL.en, 'an 8-year-old (band A) gets the short wording');
    assert.ok(!JSON.stringify(next.data).match(/p_known|pKnown|probab/), 'no numbers about the child');
  } finally { await new Promise(r => app.server.close(() => { app.db.close(); r(); })); }
});

test('home: one primary action and the "why this now" line, in both languages; nothing while loading', async () => {
  const cache = fileURLToPath(new URL('../node_modules/.cache/', import.meta.url));
  mkdirSync(cache, {recursive: true});
  const dir = mkdtempSync(join(cache, 'usam-nba-'));
  try {
    const out = await build({entryPoints: [fileURLToPath(new URL('../src/next-best-action.jsx', import.meta.url))], bundle: true, format: 'esm', platform: 'node', write: false, external: ['react'], loader: {'.jsx': 'jsx'}, jsx: 'automatic'});
    const file = join(dir, 'nba.mjs'); writeFileSync(file, out.outputFiles[0].text);
    const {NextBestAction, actionHref} = await import(pathToFileURL(file).href);
    const tr = lang => (ar, en) => (lang === 'ar' ? ar : en);
    const act = {type: 'NEXT_SKILL', targetId: 'coding-square', reasonCode: 'NEXT_SKILL', reasonAr: REASONS.NEXT_SKILL.ar, reasonEn: REASONS.NEXT_SKILL.en, alternatives: [{type: 'PROJECT', targetId: 'coding', reasonCode: 'PROJECT', reasonAr: 'x', reasonEn: 'x'}]};
    const render = (lang, a) => renderToStaticMarkup(React.createElement(NextBestAction, {tr: tr(lang), nav: () => {}, load: async () => a, enabled: true, missionTitle: () => ({ar: 'مهمة', en: 'Mission'}), initialAction: a}));
    const en = render('en', act), ar = render('ar', act);
    assert.equal((en.match(/data-variant="primary"/g) || []).length, 1);
    assert.match(en, /href="\/app\/missions\/coding-square"/);
    assert.match(en, /Try: Mission/); assert.match(ar, /جرّب: مهمة/);
    assert.match(en, /Or choose:.*Try a project/, 'the other choices are offered as plain links');
    assert.match(ar, /أو اختر:/);
    assert.match(en, new RegExp(REASONS.NEXT_SKILL.en)); assert.match(ar, new RegExp(REASONS.NEXT_SKILL.ar));
    assert.equal(render('en', null), '', 'nothing until the action is known');
    assert.equal(actionHref({type: 'PROJECT', targetId: 'coding'}), '/app/projects');
    assert.equal(actionHref({type: 'REVIEW_WORD', targetId: 'pen'}), '/app/english');
    assert.equal(actionHref({type: 'SOMETHING'}), '/app/worlds');
  } finally { rmSync(dir, {recursive: true, force: true}); }
});

test('a cycle in the prerequisite graph does not hang and still gives a step', () => {
  const cyc = new Map([
    ['x1', {world: 'w9', level: 1, retired: false, prerequisites: ['x2']}],
    ['x2', {world: 'w9', level: 1, retired: false, prerequisites: ['x1']}],
  ]);
  const ms = [{id: 'm-x1', world: 'w9', level: 1, skills: ['x1']}, {id: 'm-x2', world: 'w9', level: 1, skills: ['x2']}];
  const got = nextBestAction({...base, missions: ms, skills: cyc, states: {x1: 'PRACTISING', x2: 'PRACTISING'}, accuracy: {x1: {right: 0, total: 4}}, completed: {'m-x1': 1, 'm-x2': 1}});
  assert.equal(got.type, 'REMEDIATE');
  assert.ok(['m-x1', 'm-x2'].includes(got.targetId));
});
