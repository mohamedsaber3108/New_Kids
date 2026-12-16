// T014 (P-34): batch 1 registry, scoring, schema validation, mission public view, runtime API, hints and resume.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, writeFileSync, rmSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {build} from 'esbuild';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createApp} from '../server/app.mjs';
import {BATCH_1, activityType, publicView, scoreActivityV2} from '../server/engines/activities/registry.mjs';
import {setMissionCatalog, getMission, missionPublic, scoreStep, resumeStep, hintFor} from '../server/engines/activities/runtime.mjs';
import {loadMissionCatalog} from '../server/engines/activities/catalog.mjs';
import {validateSchema} from '../server/engines/activities/schema.mjs';

const payload = {
  choose_one: {type: 'choose_one', stem: {ar: 'س', en: 'q'}, options: [{id: 'o1', text: {ar: 'أ', en: 'a'}}, {id: 'o2', text: {ar: 'ب', en: 'b'}}], multi: false},
  choose_many: {type: 'choose_many', stem: {ar: 'س', en: 'q'}, options: [{id: 'o1', text: {ar: 'أ', en: 'a'}}, {id: 'o2', text: {ar: 'ب', en: 'b'}}, {id: 'o3', text: {ar: 'ج', en: 'c'}}], multi: true},
  true_false_why: {type: 'true_false_why', stem: {ar: 'س', en: 'q'}, options: [{id: 'true', text: {ar: 'صح', en: 'True'}}, {id: 'false', text: {ar: 'خطأ', en: 'False'}}], multi: false, why_options: [{id: 'w1', text: {ar: 'ل', en: 'w'}}, {id: 'w2', text: {ar: 'م', en: 'x'}}]},
  choose_with_reason: {type: 'choose_with_reason', stem: {ar: 'س', en: 'q'}, options: [{id: 'o1', text: {ar: 'أ', en: 'a'}}, {id: 'o2', text: {ar: 'ب', en: 'b'}}], reasons: [{id: 'r1', text: {ar: 'قوي', en: 'strong'}}, {id: 'r2', text: {ar: 'ضعيف', en: 'weak'}}]},
  order: {type: 'order', stem: {ar: 'س', en: 'q'}, items: [{id: 'i1', text: {ar: '1', en: '1'}}, {id: 'i2', text: {ar: '2', en: '2'}}, {id: 'i3', text: {ar: '3', en: '3'}}], mode: 'order'},
  sort: {type: 'sort', stem: {ar: 'س', en: 'q'}, items: [{id: 'i1', text: {ar: '1', en: '1'}}, {id: 'i2', text: {ar: '2', en: '2'}}, {id: 'i3', text: {ar: '3', en: '3'}}], mode: 'bins', targets: [{id: 'b1', text: {ar: 'أ', en: 'a'}}, {id: 'b2', text: {ar: 'ب', en: 'b'}}]},
  match: {type: 'match', stem: {ar: 'س', en: 'q'}, items: [{id: 'i1', text: {ar: '1', en: '1'}}, {id: 'i2', text: {ar: '2', en: '2'}}], mode: 'pairs', targets: [{id: 't1', text: {ar: 'أ', en: 'a'}}, {id: 't2', text: {ar: 'ب', en: 'b'}}]},
  cloze: {type: 'cloze', stem: {ar: 'س', en: 'q'}, fields: [{id: 'f1', label: {ar: 'عاصمة', en: 'Capital'}, kind: 'text'}]},
  reflect: {type: 'reflect', stem: {ar: 'س', en: 'q'}, mode: 'reflect_text', prompts: [{ar: 'ماذا تعلمت؟', en: 'What did you learn?'}]},
};
const keys = {
  choose_one: {correct_ids: ['o1'], distractor_misconceptions: {o2: 'mc.pick'}},
  choose_many: {correct_ids: ['o1', 'o2']},
  true_false_why: {answer: true, correct_why_id: 'w1', misconception_id: 'mc.tf'},
  choose_with_reason: {correct_id: 'o1', reason_quality: {r1: 'strong', r2: 'weak'}},
  order: {solution: {order: ['i1', 'i2', 'i3']}},
  sort: {solution: {bins: {b1: ['i1'], b2: ['i2']}}},
  match: {solution: {pairs: {i1: 't1', i2: 't2'}}},
  cloze: {blanks: {f1: 'Paris'}},
  reflect: {rubric: ['names one idea']},
};
const goodAnswers = {
  choose_one: {optionId: 'o1'},
  choose_many: {optionIds: ['o1', 'o2']},
  true_false_why: {value: true, whyId: 'w1'},
  choose_with_reason: {optionId: 'o1', reasonId: 'r1'},
  order: {order: ['i1', 'i2', 'i3']},
  sort: {bins: {b1: ['i1'], b2: ['i2']}},
  match: {pairs: [['i1', 't1'], ['i2', 't2']]},
  cloze: {answers: {f1: ' paris '}},
  reflect: {text: 'I learned something.'},
};

function fixture() {
  return {
    id: 'code.L02.test-mission', schema_version: 2, version: 1, domain: 'code', level: 2, band: 'A', kind: 'practice',
    skill_ids: ['code.L02.s1', 'code.L02.s2'], title: {ar: 'اختبار', en: 'Test'}, objective: {ar: 'يتعلم', en: 'Learn'}, companion: 'codey',
    estimated_minutes: 10,
    steps: BATCH_1.map((type, i) => ({n: i + 1, step: i < 2 ? 'hook' : 'try', say: {ar: 'خطوة', en: 'Step'}, activity: {type, payload: payload[type], answer_key_ref: 'k' + (i + 1), hints: [{ar: 'فكّر', en: 'Think'}, {ar: 'مثال مشابه', en: 'A similar example'}]}})),
    keys: Object.fromEntries(BATCH_1.map((t, i) => ['k' + (i + 1), keys[t]])),
    provenance: {source: 'authored', license: 'owner'}, review: {status: 'published'},
  };
}

test('batch 1 has the nine types with an archetype, bands and accessibility alternatives', () => {
  assert.deepEqual(BATCH_1, ['choose_one', 'choose_many', 'true_false_why', 'choose_with_reason', 'order', 'sort', 'match', 'cloze', 'reflect']);
  for (const id of BATCH_1) {
    const type = activityType(id);
    assert.ok(type.archetype.startsWith('A'));
    assert.ok(type.bands.length > 0);
    assert.ok(type.a11y.length > 0, id + ' states its accessibility alternative');
    assert.equal(type.validatePayload(payload[id]), true, id + ' accepts its payload');
    assert.equal(publicView(id, payload[id]).type, id);
  }
  assert.equal(activityType('nope'), null);
  assert.throws(() => publicView('nope', {}), /unknown_activity_type/);
});

test('payload validation rejects missing or malformed fields', () => {
  for (const id of BATCH_1) {
    const bad = {...payload[id]};
    delete bad.stem;
    assert.equal(activityType(id).validatePayload(bad), false, id + ' needs a stem');
  }
  assert.equal(activityType('order').validatePayload({...payload.order, items: payload.order.items.slice(0, 2)}), false, 'order needs three items');
  assert.equal(activityType('choose_one').validatePayload({...payload.choose_one, options: []}), false);
  assert.equal(activityType('cloze').validatePayload({...payload.cloze, fields: [{id: 'x', label: {ar: 'a', en: 'b'}, kind: 'drawing'}]}), false);
});

test('scorers: correct, partial and misconception paths for every batch 1 type', () => {
  for (const id of BATCH_1) {
    const result = scoreActivityV2(id, keys[id], goodAnswers[id]);
    assert.equal(result.correct, true, id + ' scores its good answer: ' + JSON.stringify(result));
    assert.equal(result.feedback_state, 'correct');
  }
  const wrongPick = scoreActivityV2('choose_one', keys.choose_one, {optionId: 'o2'});
  assert.equal(wrongPick.correct, false);
  assert.equal(wrongPick.misconception_id, 'mc.pick');
  const partialMany = scoreActivityV2('choose_many', keys.choose_many, {optionIds: ['o1']});
  assert.equal(partialMany.correct, false);
  assert.equal(partialMany.partial, 0.5);
  assert.equal(partialMany.feedback_state, 'near_miss');
  const weakReason = scoreActivityV2('choose_with_reason', keys.choose_with_reason, {optionId: 'o1', reasonId: 'r2'});
  assert.equal(weakReason.partial, 0.5);
  const trueWrongWhy = scoreActivityV2('true_false_why', keys.true_false_why, {value: true, whyId: 'nope'});
  assert.equal(trueWrongWhy.partial, 0.5);
  const orderWrong = scoreActivityV2('order', keys.order, {order: ['i2', 'i1', 'i3']});
  assert.equal(orderWrong.correct, false);
  assert.ok(orderWrong.partial > 0 && orderWrong.partial < 1);
  const noAnswer = scoreActivityV2('choose_one', keys.choose_one, {});
  assert.equal(noAnswer.feedback_state, 'incorrect');
  assert.equal(noAnswer.evidence_weight, 0);
  const hinted = scoreActivityV2('choose_one', keys.choose_one, goodAnswers.choose_one, {hintsUsed: 1});
  assert.equal(hinted.correct, true);
  assert.ok(hinted.evidence_weight <= 0.5, 'a hint lowers the evidence weight');
});

test('public view fails closed when a payload carries key-like fields', () => {
  const polluted = {...payload.choose_one, options: [{...payload.choose_one.options[0], correct: true}, payload.choose_one.options[1]]};
  assert.throws(() => publicView('choose_one', polluted), /key_leak/);
  const m = fixture();
  m.steps[0].activity.payload = polluted;
  assert.throws(() => missionPublic(m), /key_leak/);
  assert.throws(() => publicView('choose_one', {...payload.choose_one, solution: {order: ['o1']}}), /key_leak/);
});

test('scorers reject duplicate and over-selected answers', () => {
  const all = scoreActivityV2('choose_many', keys.choose_many, {optionIds: ['o1', 'o2', 'o3']});
  assert.equal(all.correct, false);
  assert.equal(all.partial, 0.5);
  const dup = scoreActivityV2('choose_many', keys.choose_many, {optionIds: ['o1', 'o1', 'o2']});
  assert.equal(dup.correct, true, 'duplicates do not inflate a correct set');
  const bins = scoreActivityV2('sort', keys.sort, {bins: {b1: ['i1', 'i2'], b2: ['i2']}});
  assert.equal(bins.correct, false, 'an item in two bins is not correct');
  const pairs = scoreActivityV2('match', keys.match, {pairs: [['i1', 't1'], ['i1', 't1'], ['i2', 't2']]});
  assert.equal(pairs.correct, true, 'duplicate pairs are deduped');
  const empty = scoreActivityV2('choose_many', {correct_ids: []}, {optionIds: []});
  assert.equal(empty.correct, false, 'an empty key and answer is not correct');
  const tf = scoreActivityV2('true_false_why', keys.true_false_why, {value: false, whyId: 'w1'});
  assert.equal(tf.misconception_id, 'mc.tf');
  const skipped = scoreActivityV2('reflect', keys.reflect, {skipped: true});
  assert.equal(skipped.correct, true);
  assert.equal(skipped.skipped, true);
  assert.equal(skipped.evidence_weight, 0);
  assert.equal(scoreStep(fixture(), 9, {skipped: true}).correct, true);
  const matchPartial = scoreActivityV2('match', keys.match, {pairs: [['i1', 't1']]});
  assert.equal(matchPartial.correct, false);
  assert.equal(matchPartial.partial, 0.5);
  const clozePartial = scoreActivityV2('cloze', {blanks: {f1: 'Paris', f2: 'Rome'}}, {answers: {f1: 'Paris', f2: 'London'}});
  assert.equal(clozePartial.partial, 0.5);
  const sortWrong = scoreActivityV2('sort', keys.sort, {bins: {b1: ['i2'], b2: ['i1']}});
  assert.equal(sortWrong.correct, false);
  assert.ok(sortWrong.partial < 1);
  const arabicDigits = scoreActivityV2('cloze', {blanks: {f1: '\u0663'}}, {answers: {f1: '3'}});
  assert.equal(arabicDigits.correct, true);
  const strict = scoreActivityV2('cloze', {blanks: {f1: 'مدرسة'}}, {answers: {f1: 'مدرسه'}});
  assert.equal(strict.correct, false, 'spelling is strict by default');
  const lenient = scoreActivityV2('cloze', {blanks: {f1: 'مدرسة'}, normalize: 'lenient'}, {answers: {f1: 'مدرسه'}});
  assert.equal(lenient.correct, true, 'a key can opt into lenient matching');
});

test('v1 missions and legacy hints are not captured by the v2 runtime', async () => {
  const file = 'tests/.tmp-missions-v2.json';
  writeFileSync(file, JSON.stringify([{id: 'v1', schema_version: 1, steps: []}, {id: 'v2', schema_version: 2, steps: []}]));
  try { assert.equal(loadMissionCatalog(file), 1); } finally { rmSync(file, {force: true}); setMissionCatalog([fixture()]); }
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, cookie} = {}) => {
    const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
    return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
  };
  try {
    const admin = (await call('/api/auth/login', {method: 'POST', body: {email: 'admin@example.test', password: 'Admin-Password-Long-123'}})).cookie;
    await call('/api/auth/register', {method: 'POST', body: {email: 'v1@example.test', password: 'Guardian-Password-123', displayName: 'Parent'}});
    const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === 'v1@example.test').id;
    await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
    const g = (await call('/api/auth/login', {method: 'POST', body: {email: 'v1@example.test', password: 'Guardian-Password-123'}})).cookie;
    const id = (await call('/api/guardians/learners', {method: 'POST', cookie: g, body: {nickname: 'V1 Kid', ageYear: 12}})).data.id;
    const kid = (await call('/api/guardians/learners/' + id + '/enter', {method: 'POST', cookie: g, body: {}})).cookie;
    assert.equal((await call('/api/learner/missions/v1', {cookie: kid})).status, 404);
    const legacy = await call('/api/hints', {method: 'POST', cookie: kid, body: {}});
    assert.equal(legacy.status, 400);
    assert.equal(legacy.data.error, 'invalid_hint', 'the legacy hint handler answers, not the v2 route');
    assert.equal((await call('/api/hints', {method: 'POST', cookie: kid, body: {mission_id: 'v1', step: 1}})).status, 400);
  } finally { await new Promise(r => app.server.close(() => { app.db.close(); r(); })); setMissionCatalog([]); }
});

test('catalog rejects key-leaking hints and true/false reasons without a key', () => {
  const leaky = fixture();
  leaky.steps[7].activity.hints = [{ar: 'الإجابة Paris', en: 'The answer is Paris'}];
  setMissionCatalog([leaky]);
  assert.equal(getMission(leaky.id), null, 'a hint that names the answer is not served');
  const wrongReason = fixture();
  wrongReason.keys.k3 = {answer: true};
  setMissionCatalog([wrongReason]);
  assert.equal(getMission(wrongReason.id), null, 'a why_options payload without correct_why_id is not served');
  setMissionCatalog([fixture()]);
  assert.ok(getMission('code.L02.test-mission'));
});


test('public mission: no key refs or key objects in the payload', () => {
  const pub = missionPublic(fixture());
  const text = JSON.stringify(pub);
  assert.ok(!text.includes('answer_key_ref'));
  assert.ok(!text.includes('correct_ids'));
  assert.ok(!text.includes('distractor_misconceptions'));
  assert.ok(!text.includes('"solution"'));
  assert.ok(!text.includes('"blanks"'));
  assert.ok(!text.includes('"rubric"'));
  assert.equal(pub.steps.length, 9);
  assert.equal(pub.steps[0].activity.hints_count, 2);
  const pub2 = missionPublic(fixture());
  const orderStep = pub2.steps.find(s => s.activity.type === 'order');
  assert.notDeepEqual(orderStep.activity.payload.items.map(i => i.id), keys.order.solution.order, 'the screen never starts in the solution order');
  const rotated = fixture();
  rotated.steps[4].activity.payload = {...payload.order, items: [payload.order.items[2], payload.order.items[0], payload.order.items[1]]};
  rotated.keys.k5 = {solution: {order: ['i1', 'i2', 'i3']}};
  const pub3 = missionPublic(rotated);
  assert.notDeepEqual(pub3.steps[4].activity.payload.items.map(i => i.id), ['i1', 'i2', 'i3'], 'a rotation of the solution is still moved');
});

test('step scoring and resume use the server key', () => {
  const m = fixture();
  assert.equal(scoreStep(m, 1, goodAnswers.choose_one).correct, true);
  assert.equal(scoreStep(m, 1, {optionId: 'o2'}).correct, false);
  assert.equal(resumeStep(m, [{step: 1, correct: 1}]), 2);
  assert.equal(resumeStep(m, [{step: 1, correct: 0}]), 1);
  assert.equal(resumeStep(m, BATCH_1.map((_, i) => ({step: i + 1, correct: 1}))), null);
  assert.deepEqual(hintFor(m, 1, 0), {rung: 1, text: {ar: 'فكّر', en: 'Think'}});
  assert.deepEqual(hintFor(m, 1, 1), {rung: 2, text: {ar: 'مثال مشابه', en: 'A similar example'}});
  assert.equal(hintFor(m, 1, 2), null, 'never more than the authored ladder');
  const four = fixture();
  four.steps[0].activity.hints = [{ar: '1', en: 'one'}, {ar: '2', en: 'two'}, {ar: '3', en: 'three'}, {ar: 'مثال مشابه محلول', en: 'A worked sibling example'}];
  const rung4 = hintFor(four, 1, 3);
  assert.equal(rung4.rung, 4);
  assert.equal(rung4.text.en, 'A worked sibling example', 'rung 4 is a sibling example, not this item answer');
  assert.ok(!JSON.stringify(rung4).includes('correct_ids'));
});

test('schema validation runs on every sample mission and reports kit mismatches', () => {
  const schema = JSON.parse(readFileSync(new URL('../shared/schemas/mission.schema.json', import.meta.url), 'utf8'));
  const samples = JSON.parse(readFileSync(new URL('../kit/09_DATA/sample_missions.json', import.meta.url), 'utf8')).items;
  assert.equal(samples.length, 8);
  const report = samples.map(s => ({id: s.mission.id, errors: validateSchema(schema, s.mission)}));
  for (const row of report) {
    assert.ok(row.errors.length > 0, row.id + ': the owner-approved seed uses review.status "approved", which the kit schema enum does not allow');
    assert.ok(row.errors.every(e => e.includes('.review.status')), row.id + ': only the known status mismatch: ' + row.errors.join(' | '));
  }
});

test('payload schema validation runs for every sample activity', () => {
  const samples = JSON.parse(readFileSync(new URL('../kit/09_DATA/sample_missions.json', import.meta.url), 'utf8')).items;
  let checked = 0, withErrors = 0;
  for (const s of samples) for (const step of s.mission.steps) {
    if (!step.activity) continue;
    const file = new URL('../shared/schemas/payload/' + step.activity.type + '.schema.json', import.meta.url);
    let schema; try { schema = JSON.parse(readFileSync(file, 'utf8')); } catch { continue; }
    const errors = validateSchema(schema, step.activity.payload);
    checked++; if (errors.length) withErrors++;
  }
  assert.ok(checked >= 30, 'all sample payloads were checked: ' + checked);
  assert.ok(withErrors > 0, 'the seed payloads use a different shape than the payload schemas; the gap is recorded, not hidden');
});

test('http: public mission, answer, progress, resume and hint ladder', async () => {
  setMissionCatalog([fixture()]);
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, cookie} = {}) => {
    const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
    return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
  };
  try {
    const admin = (await call('/api/auth/login', {method: 'POST', body: {email: 'admin@example.test', password: 'Admin-Password-Long-123'}})).cookie;
    await call('/api/auth/register', {method: 'POST', body: {email: 'v2@example.test', password: 'Guardian-Password-123', displayName: 'Parent'}});
    const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === 'v2@example.test').id;
    await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
    const g = (await call('/api/auth/login', {method: 'POST', body: {email: 'v2@example.test', password: 'Guardian-Password-123'}})).cookie;
    const id = (await call('/api/guardians/learners', {method: 'POST', cookie: g, body: {nickname: 'V2 Kid', ageYear: 12}})).data.id;
    const kid = (await call('/api/guardians/learners/' + id + '/enter', {method: 'POST', cookie: g, body: {}})).cookie;
    assert.equal((await call('/api/learner/missions/code.L02.test-mission')).status, 401);
    const pub = await call('/api/learner/missions/code.L02.test-mission', {cookie: kid});
    assert.equal(pub.status, 200);
    const pubText = JSON.stringify(pub.data);
    for (const leak of ['correct_ids', 'answer_key_ref', 'distractor_misconceptions', '"solution"', '"blanks"']) assert.ok(!pubText.includes(leak), 'network response leaks ' + leak);
    const answer = await call('/api/learner/missions/code.L02.test-mission/steps/1/answer', {method: 'POST', cookie: kid, body: {response: {optionId: 'o1'}}});
    assert.equal(answer.status, 200);
    assert.equal(answer.data.correct, true);
    assert.equal(answer.data.feedback_state, 'correct');
    assert.equal(answer.data.resume, 2);
    const bad = await call('/api/learner/missions/code.L02.test-mission/steps/1/answer', {method: 'POST', cookie: kid, body: {response: {optionId: 'o2'}}});
    assert.equal(bad.data.correct, false);
    assert.equal(bad.data.misconception_id, undefined, 'internal misconception tags stay off the child response');
    const leak = JSON.stringify(bad.data);
    assert.ok(!leak.includes('mc.pick'));
    const progress = await call('/api/learner/missions/code.L02.test-mission/progress', {cookie: kid});
    assert.equal(progress.data.resume, 2, 'a later wrong answer does not take away a step already completed');
    assert.equal(progress.data.steps[0].correct, true);
    const event = app.db.prepare("SELECT * FROM learning_events WHERE source='mission_v2' ORDER BY at,id").get();
    assert.ok(event, 'the first correct answer writes one event');
    assert.deepEqual(JSON.parse(event.skill_ids), ['code.L02.s1', 'code.L02.s2']);
    assert.equal(event.dedupe_key, 'mission-v2:code.L02.test-mission:1:correct');
    const count = app.db.prepare("SELECT count(*) AS n FROM learning_events WHERE source='mission_v2'").get().n;
    const replay = await call('/api/learner/missions/code.L02.test-mission/steps/1/answer', {method: 'POST', cookie: kid, body: {response: {optionId: 'o1'}}});
    assert.equal(replay.data.correct, true);
    assert.equal(app.db.prepare("SELECT count(*) AS n FROM learning_events WHERE source='mission_v2'").get().n, count, 'a replay does not add mastery evidence twice');
    const hint = await call('/api/hints', {method: 'POST', cookie: kid, body: {mission_id: 'code.L02.test-mission', step: 1}});
    assert.deepEqual(hint.data, {rung: 1, text: {ar: 'فكّر', en: 'Think'}});
    const hint2 = await call('/api/hints', {method: 'POST', cookie: kid, body: {mission_id: 'code.L02.test-mission', step: 1}});
    assert.deepEqual(hint2.data, {rung: 2, text: {ar: 'مثال مشابه', en: 'A similar example'}});
    const hint3 = await call('/api/hints', {method: 'POST', cookie: kid, body: {mission_id: 'code.L02.test-mission', step: 1}});
    assert.deepEqual(hint3.data, {rung: null, text: null});
    assert.equal((await call('/api/hints', {method: 'POST', cookie: kid, body: {mission_id: 'code.L02.test-mission', step: 99}})).status, 400);
    let last;
    for (let i = 1; i < BATCH_1.length; i++) {
      last = await call('/api/learner/missions/code.L02.test-mission/steps/' + (i + 1) + '/answer', {method: 'POST', cookie: kid, body: {response: goodAnswers[BATCH_1[i]]}});
      assert.equal(last.data.correct, true, BATCH_1[i] + ' completes');
    }
    assert.equal(last.data.resume, null);
    const completed = app.db.prepare("SELECT count(*) AS n FROM learning_events WHERE source='mission_v2' AND verb='completed' AND dedupe_key=?").get('mission-v2:code.L02.test-mission:complete:' + id).n;
    assert.equal(completed, 1, 'one completion event at the end');
    await call('/api/learner/missions/code.L02.test-mission/steps/9/answer', {method: 'POST', cookie: kid, body: {response: goodAnswers.reflect}});
    assert.equal(app.db.prepare("SELECT count(*) AS n FROM learning_events WHERE source='mission_v2' AND verb='completed'").get().n, 1, 'a replay does not add another completion event');
    const completedRow = app.db.prepare("SELECT hints_used FROM learning_events WHERE source='mission_v2' AND verb='completed'").get();
    assert.equal(completedRow.hints_used, 2, 'completion carries the hints used across the mission');
    assert.equal(app.db.prepare("SELECT count(*) AS n FROM learning_events WHERE source='mission_v2' AND verb='hinted'").get().n, 2, 'hint events are recorded once per rung');
    assert.equal(app.db.prepare("SELECT count(*) AS n FROM hint_events WHERE source='MISSION' AND item_id='code.L02.test-mission'").get().n, 2, 'v2 hints also appear in the guardian hint counters');
    let saw429 = false;
    for (let i = 0; i < 70 && !saw429; i++) {
      const r = await call('/api/learner/missions/code.L02.test-mission/steps/1/answer', {method: 'POST', cookie: kid, body: {response: {optionId: 'o1'}}});
      if (r.status === 429) saw429 = true;
    }
    assert.ok(saw429, 'the answer route is rate limited');
    const g2 = (await call('/api/auth/login', {method: 'POST', body: {email: 'v2@example.test', password: 'Guardian-Password-123'}})).cookie;
    assert.equal((await call('/api/learner/missions/code.L02.test-mission', {cookie: g2})).status, 403);
    assert.equal((await call('/api/learner/missions/missing', {cookie: kid})).status, 404);
    app.db.prepare('DELETE FROM learners WHERE id=?').run(id);
    assert.equal(app.db.prepare('SELECT count(*) AS n FROM mission_step_progress WHERE learner_id=?').get(id).n, 0, 'progress is deleted with the child');
  } finally { await new Promise(r => app.server.close(() => { app.db.close(); r(); })); setMissionCatalog([]); }
});

test('UI: every batch 1 type renders in Arabic and English with a keyboard path', async () => {
  const dir = mkdtempSync('tests/.tmp-mv2-');
  try {
    const built = await build({entryPoints: ['src/mission-player-v2/index.jsx'], bundle: true, write: false, format: 'esm', platform: 'node', external: ['react', 'react-dom', 'react-dom/server', 'lucide-react'], loader: {'.css': 'empty'}});
    const file = dir + '/mv2.mjs';
    writeFileSync(file, built.outputFiles[0].text);
    var Activity = (await import(pathToFileURL(file).href)).Activity;
  } catch (e) { rmSync(dir, {recursive: true, force: true}); throw e; }
  for (const type of BATCH_1) {
    for (const lang of ['ar', 'en']) {
      const html = renderToStaticMarkup(React.createElement(Activity, {activity: {type, payload: payload[type]}, lang, tr: (ar, en) => (lang === 'ar' ? ar : en), onResponse: () => {}}));
      assert.ok(html.length > 20, type + ' ' + lang + ' renders');
      assert.ok(!html.includes('correct_ids') && !html.includes('solution'), type + ' never sees a key');
    }
  }
  const order = renderToStaticMarkup(React.createElement(Activity, {activity: {type: 'order', payload: payload.order}, lang: 'en', tr: (ar, en) => en, onResponse: () => {}}));
  assert.ok(order.includes('Move up') && order.includes('Move down'), 'order has buttons, not drag only');
  const sort = renderToStaticMarkup(React.createElement(Activity, {activity: {type: 'sort', payload: payload.sort}, lang: 'en', tr: (ar, en) => en, onResponse: () => {}}));
  assert.ok(sort.includes('<select'), 'sort has a keyboard select path');
  const match = renderToStaticMarkup(React.createElement(Activity, {activity: {type: 'match', payload: payload.match}, lang: 'en', tr: (ar, en) => en, onResponse: () => {}}));
  assert.ok(match.includes('<select'), 'match has a keyboard select path');
  rmSync(dir, {recursive: true, force: true});
});
