// T014 (P-34) batch 2: odd_one_out, estimate, timeline, categorize_table, rank, listen_choose, write_short, plan_builder.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BATCH_1, BATCH_2, BATCH_3, SUPPORTED_TYPES, activityType, publicView, scoreActivityV2} from '../server/engines/activities/registry.mjs';
import {setMissionCatalog, missionPublic, scoreStep} from '../server/engines/activities/runtime.mjs';
import {createApp} from '../server/app.mjs';

const bi = (ar, en) => ({ar, en});
const opts = prefix => [1, 2, 3].map(n => ({id: prefix + n, text: bi('خيار ' + n, 'Option ' + n)}));
const items = [1, 2, 3, 4].map(n => ({id: 'i' + n, text: bi('عنصر ' + n, 'Item ' + n)}));
const fields = [{id: 'f1', label: bi('فكرتك', 'Your idea'), kind: 'text', max_words: 5}, {id: 'f2', label: bi('كم؟', 'How many?'), kind: 'number'}];

const payload = {
  odd_one_out: {type: 'odd_one_out', stem: bi('س', 'q'), options: opts('o'), multi: false},
  listen_choose: {type: 'listen_choose', stem: bi('اسمع', 'Listen'), options: opts('o'), multi: false, audio_only: false},
  timeline: {type: 'timeline', stem: bi('رتب', 'Order'), items, mode: 'order'},
  rank: {type: 'rank', stem: bi('رتب', 'Rank'), items, mode: 'rank'},
  categorize_table: {type: 'categorize_table', stem: bi('صنف', 'Sort'), items, mode: 'bins', targets: [{id: 'i1', text: bi('أ', 'A')}, {id: 'i2', text: bi('ب', 'B')}]},
  estimate: {type: 'estimate', stem: bi('قدّر', 'Estimate'), tool: {kind: 'estimate_slider', min: 0, max: 100, step: 1}},
  write_short: {type: 'write_short', stem: bi('اكتب', 'Write'), fields},
  plan_builder: {type: 'plan_builder', stem: bi('خطط', 'Plan'), fields},
};
const keys = {
  odd_one_out: {correct_ids: ['o2'], distractor_misconceptions: {o1: 'mc.same'}},
  listen_choose: {correct_ids: ['o1'], distractor_misconceptions: {o2: 'mc.sound'}},
  timeline: {solution: {order: ['i1', 'i2', 'i3', 'i4']}},
  rank: {solution: {order: ['i4', 'i3', 'i2', 'i1']}},
  categorize_table: {solution: {bins: {i1: ['i1', 'i2'], i2: ['i3', 'i4']}}},
  estimate: {target: 50, tolerance: 5, equivalents: ['fifty']},
  write_short: {rubric: ['says one idea', 'gives a reason']},
  plan_builder: {rubric: ['names a goal', 'lists a step']},
};
const good = {
  odd_one_out: {optionId: 'o2'},
  listen_choose: {optionId: 'o1'},
  timeline: {order: ['i1', 'i2', 'i3', 'i4']},
  rank: {order: ['i4', 'i3', 'i2', 'i1']},
  categorize_table: {bins: {i1: ['i1', 'i2'], i2: ['i3', 'i4']}},
  estimate: {value: 52},
  write_short: {answers: {f1: 'A short idea', f2: '3'}},
  plan_builder: {answers: {f1: 'My first step', f2: '2'}},
};

test('batch 2 lists the eight types, batch 1 is unchanged, and every type has an archetype, bands and an accessibility path', () => {
  assert.deepEqual(BATCH_2, ['odd_one_out', 'estimate', 'timeline', 'categorize_table', 'rank', 'listen_choose', 'write_short', 'plan_builder']);
  assert.equal(BATCH_1.length, 9);
  assert.deepEqual(SUPPORTED_TYPES, [...BATCH_1, ...BATCH_2, ...BATCH_3]);
  for (const id of BATCH_2) {
    const type = activityType(id);
    assert.ok(type.archetype && type.bands.length > 0 && type.a11y.length > 0, id);
    assert.equal(type.validatePayload(payload[id]), true, id + ' accepts its payload');
    assert.equal(publicView(id, payload[id]).type, id);
  }
  assert.ok(activityType('listen_choose').a11y.includes('text transcript for every sound'), 'a sound always has a text alternative');
  assert.ok(activityType('listen_choose').a11y.includes('no autoplay'));
  assert.equal(activityType('debug_fix'), null, 'a type that is still deferred is not supported');
});

test('batch 2 payload validation rejects missing or malformed fields', () => {
  const bad = (id, change) => { const p = JSON.parse(JSON.stringify(payload[id])); change(p); return activityType(id).validatePayload(p); };
  assert.equal(bad('odd_one_out', p => { p.options = p.options.slice(0, 1); }), false, 'needs 2 or more options');
  assert.equal(bad('odd_one_out', p => { delete p.multi; }), false);
  assert.equal(bad('listen_choose', p => { p.options[0].text = {ar: 'x'}; }), false, 'bilingual text');
  assert.equal(bad('timeline', p => { p.items = p.items.slice(0, 2); }), false, 'needs 3 or more items');
  assert.equal(bad('timeline', p => { p.mode = 'bins'; }), false);
  assert.equal(bad('rank', p => { p.mode = 'pairs'; }), false);
  assert.equal(bad('categorize_table', p => { p.targets = [p.targets[0]]; }), false, 'needs 2 or more columns');
  assert.equal(bad('categorize_table', p => { delete p.targets; }), false);
  assert.equal(bad('estimate', p => { p.tool.min = 100; p.tool.max = 0; }), false, 'min below max');
  assert.equal(bad('estimate', p => { p.tool.kind = 'graph'; }), false, 'only the slider and number line are supported');
  assert.equal(bad('estimate', p => { p.tool.step = 0; }), false);
  assert.equal(bad('write_short', p => { p.fields = []; }), false);
  assert.equal(bad('write_short', p => { p.fields[0].kind = 'canvas'; }), false, 'drawing fields are not supported yet');
  assert.equal(bad('plan_builder', p => { p.fields[0].kind = 'table'; }), false);
  assert.equal(bad('plan_builder', p => { p.fields[0] = {id: 'f1', label: bi('ع', 'c'), kind: 'choice', options: [{id: 'o1', text: bi('أ', 'a')}]}; }), false, 'a choice field needs 2 or more options');
  assert.throws(() => publicView('estimate', {...payload.estimate, tool: {kind: 'estimate_slider', min: 0, max: 100, params: {correct: 50}}}), /key_leak/, 'a key name inside the tool is refused');
});

test('every batch 2 scorer: right answer, wrong answer, misconception and weights', () => {
  for (const id of BATCH_2) {
    const r = scoreActivityV2(id, keys[id], good[id], {payload: payload[id]});
    assert.equal(r.correct, true, id + ' right answer');
    assert.ok(r.evidence_weight > 0, id);
  }
  assert.equal(scoreActivityV2('odd_one_out', keys.odd_one_out, {optionId: 'o1'}).correct, false);
  assert.equal(scoreActivityV2('odd_one_out', keys.odd_one_out, {optionId: 'o1'}).misconception_id, 'mc.same');
  assert.equal(scoreActivityV2('listen_choose', keys.listen_choose, {optionId: 'o2'}).misconception_id, 'mc.sound');
  assert.equal(scoreActivityV2('timeline', keys.timeline, {order: ['i2', 'i1', 'i3', 'i4']}).correct, false);
  assert.equal(scoreActivityV2('timeline', keys.timeline, {order: ['i2', 'i1', 'i3', 'i4']}).feedback_state, 'near_miss');
  assert.equal(scoreActivityV2('rank', keys.rank, {order: ['i1', 'i2', 'i3', 'i4']}).correct, false);
  assert.equal(scoreActivityV2('categorize_table', keys.categorize_table, {bins: {i1: ['i1', 'i3'], i2: ['i2', 'i4']}}).correct, false);
  assert.equal(scoreActivityV2('categorize_table', keys.categorize_table, {bins: {i1: ['i1'], i2: ['i3', 'i4']}}).correct, false, 'a missing item is not correct');
});

test('estimate: inside the tolerance is right, up to twice it is near, further is wrong, text equivalents count, bad input is wrong', () => {
  const s = response => scoreActivityV2('estimate', keys.estimate, response);
  assert.equal(s({value: 50}).correct, true);
  assert.equal(s({value: 45}).correct, true, 'on the edge');
  assert.equal(s({value: 55}).correct, true);
  assert.equal(s({value: 56}).feedback_state, 'near_miss');
  assert.equal(s({value: 60}).feedback_state, 'near_miss', 'on twice the edge');
  assert.equal(s({value: 61}).feedback_state, 'incorrect');
  assert.equal(s({value: '50'}).correct, true, 'a number typed as text');
  assert.equal(s({value: '\u0665\u0660'}).correct, true, 'Arabic-Indic digits');
  assert.equal(s({text: ' Fifty '}).correct, true, 'an accepted equivalent');
  for (const value of ['', 'abc', null, NaN, Infinity]) assert.equal(s({value}).correct, false, String(value));
  assert.equal(scoreActivityV2('estimate', {target: 10}, {value: 10}).correct, true, 'no tolerance means exact');
  assert.equal(scoreActivityV2('estimate', {target: 10}, {value: 11}).correct, false);
  assert.equal(scoreActivityV2('estimate', {tolerance: 5}, {value: 1}).correct, false, 'a key without a target never marks right');
});

test('write_short and plan_builder: complete means every field answered inside its limit; never right or wrong by content; small weight', () => {
  for (const id of ['write_short', 'plan_builder']) {
    const s = answers => scoreActivityV2(id, keys[id], {answers}, {payload: payload[id]});
    const done = s(good[id].answers);
    assert.equal(done.correct, true);
    assert.equal(done.evidence_weight, 0.25, 'completion carries the weight of a reflection');
    assert.equal(s({f1: 'idea'}).correct, false, 'a missing field');
    assert.equal(s({f1: '   ', f2: '3'}).correct, false, 'blank text');
    assert.equal(s({f1: 'one two three four five six', f2: '3'}).correct, false, 'over the word limit');
    assert.equal(s({f1: 'idea', f2: 'many'}).correct, false, 'a number field needs a number');
    assert.equal(s({f1: 'idea', f2: '\u0663'}).correct, true, 'Arabic-Indic digit');
    assert.equal(scoreActivityV2(id, keys[id], {}, {payload: payload[id]}).correct, false);
    assert.equal(scoreActivityV2(id, keys[id], {answers: {f1: 'a', f2: '1'}}, {}).correct, false, 'no payload: nothing is complete');
  }
  const withBlank = {type: 'write_short', stem: bi('س', 'q'), fields: [{id: 'f1', label: bi('ع', 'c'), kind: 'blank'}]};
  const blankKey = {rubric: ['x', 'y'], blanks: {f1: ['paris', 'باريس']}};
  assert.equal(scoreActivityV2('write_short', blankKey, {answers: {f1: ' Paris '}}, {payload: withBlank}).correct, true);
  assert.equal(scoreActivityV2('write_short', blankKey, {answers: {f1: 'Rome'}}, {payload: withBlank}).correct, false);
  const choice = {type: 'plan_builder', stem: bi('س', 'q'), fields: [{id: 'f1', label: bi('ع', 'c'), kind: 'choice', options: [{id: 'o1', text: bi('أ', 'a')}, {id: 'o2', text: bi('ب', 'b')}]}]};
  assert.equal(scoreActivityV2('plan_builder', {rubric: ['x', 'y']}, {answers: {f1: 'o2'}}, {payload: choice}).correct, true);
  assert.equal(scoreActivityV2('plan_builder', {rubric: ['x', 'y']}, {answers: {f1: 'zzz'}}, {payload: choice}).correct, false, 'a choice must be one of the options');
});

test('hints cap the evidence weight on batch 2 too', () => {
  assert.equal(scoreActivityV2('odd_one_out', keys.odd_one_out, good.odd_one_out, {hintsUsed: 2}).evidence_weight, 0.5);
  assert.equal(scoreActivityV2('estimate', keys.estimate, good.estimate, {hintsUsed: 1}).evidence_weight, 0.5);
});

test('public views carry no key, and order-like types are shuffled but keep every item', () => {
  for (const id of BATCH_2) {
    const view = publicView(id, payload[id]);
    assert.doesNotThrow(() => JSON.stringify(view));
    assert.doesNotMatch(JSON.stringify(view), /"(correct\w*|solution|rubric|target|tolerance|equivalents|blanks)"\s*:/i, id);
  }
  for (const id of ['timeline', 'rank', 'categorize_table']) {
    const view = publicView(id, payload[id]);
    assert.deepEqual(view.items.map(i => i.id).sort(), ['i1', 'i2', 'i3', 'i4'], id + ' keeps every item');
    assert.deepEqual(publicView(id, payload[id]).items, view.items, id + ' is stable across reloads');
  }
});

function mission(id) {
  const steps = BATCH_2.map((type, i) => ({n: i + 1, step: i < 2 ? 'hook' : 'try', say: bi('خطوة', 'Step'), activity: {type, payload: payload[type], answer_key_ref: 'k' + (i + 1), hints: [bi('فكّر', 'Think')]}}));
  return {id, schema_version: 2, version: 1, domain: 'code', level: 2, band: 'C', kind: 'practice', skill_ids: ['code.L02.s1'], title: bi('اختبار', 'Test'), objective: bi('يتعلم', 'Learn'), companion: 'codey', estimated_minutes: 10, steps, keys: Object.fromEntries(BATCH_2.map((t, i) => ['k' + (i + 1), keys[t]])), provenance: {source: 'authored', license: 'owner'}, review: {status: 'published'}};
}

test('a mission of batch 2 steps is public without keys and is scored step by step; deferred types are refused', () => {
  const m = mission('code.L02.batch2');
  setMissionCatalog([m]);
  try {
    const pub = missionPublic(m);
    assert.equal(pub.steps.length, 8);
    assert.doesNotMatch(JSON.stringify(pub), /answer_key_ref|correct_ids|"solution"|"rubric"|tolerance|equivalents|distractor/);
    BATCH_2.forEach((type, i) => assert.equal(scoreStep(m, i + 1, good[type]).correct, true, type));
    const wrong = {...m, steps: [{...m.steps[0], activity: {...m.steps[0].activity, type: 'debug_fix'}}]};
    assert.throws(() => missionPublic(wrong), /unsupported_activity_type:debug_fix/);
  } finally { setMissionCatalog([]); }
});

async function start(ageYear) {
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, cookie} = {}) => {
    const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
    return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
  };
  const login = async (email, password) => (await call('/api/auth/login', {method: 'POST', body: {email, password}})).cookie;
  const admin = await login('admin@example.test', 'Admin-Password-Long-123');
  await call('/api/auth/register', {method: 'POST', body: {email: 'b2@example.test', password: 'Guardian-Password-123', displayName: 'Parent'}});
  const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === 'b2@example.test').id;
  await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
  const guardian = await login('b2@example.test', 'Guardian-Password-123');
  const learnerId = (await call('/api/guardians/learners', {method: 'POST', cookie: guardian, body: {nickname: 'B2 Kid', ageYear}})).data.id;
  const kid = (await call('/api/guardians/learners/' + learnerId + '/enter', {method: 'POST', cookie: await login('b2@example.test', 'Guardian-Password-123'), body: {}})).cookie;
  return {app, call, kid, stop: () => new Promise(r => app.server.close(() => { app.db.close(); r(); }))};
}

test('network: batch 2 mission over HTTP never sends a key, resumes, scores, and refuses private information in free text', async () => {
  setMissionCatalog([mission('code.L02.batch2-http')]);
  const t = await start(12);
  try {
    const got = await t.call('/api/learner/missions/code.L02.batch2-http', {cookie: t.kid});
    assert.equal(got.status, 200);
    assert.doesNotMatch(JSON.stringify(got.data), /answer_key_ref|correct_ids|"solution"|"rubric"|tolerance|equivalents|distractor|"target"/);
    const answer = (n, response) => t.call('/api/learner/missions/code.L02.batch2-http/steps/' + n + '/answer', {method: 'POST', cookie: t.kid, body: {response}});
    assert.equal((await answer(1, {optionId: 'o1'})).data.correct, false, 'a wrong odd one out');
    assert.equal((await answer(1, good.odd_one_out)).data.resume, 2);
    assert.equal((await answer(2, {value: 80})).data.correct, false);
    assert.equal((await answer(2, good.estimate)).data.resume, 3);
    for (const [n, type] of [[3, 'timeline'], [4, 'categorize_table'], [5, 'rank'], [6, 'listen_choose']]) assert.equal((await answer(n, good[type])).data.correct, true, type);
    const leaked = await answer(7, {answers: {f1: 'mail me a@b.test', f2: '3'}});
    assert.equal(leaked.status, 400, 'an email in free text is refused');
    assert.equal(leaked.data.error, 'private_information');
    const done = await answer(7, good.write_short);
    assert.equal(done.data.correct, true);
    assert.equal(done.data.resume, 8);
    const last = await answer(8, good.plan_builder);
    assert.equal(last.data.resume, null, 'the mission completes');
    const stored = t.app.db.prepare("SELECT response_json FROM mission_step_progress WHERE mission_id='code.L02.batch2-http' AND step=7").get();
    assert.doesNotMatch(stored.response_json, /a@b\.test/, 'refused text is never stored');
  } finally { await t.stop(); setMissionCatalog([]); }
});

test('review fixes: Arabic and comma decimals, strict key types, key names refused in payloads', () => {
  const s = (response, key = keys.estimate) => scoreActivityV2('estimate', key, response);
  assert.equal(s({value: '\u0665\u0662\u066B\u0660'}).correct, true, 'Arabic decimal separator: 52.0');
  assert.equal(s({value: '52,0'}).correct, true, 'comma decimal');
  assert.equal(s({value: '\u0665\u0662\u060C\u0660'}).correct, true, 'Arabic comma');
  assert.equal(s({value: '5\u066C0'}).correct, true, 'thousands mark is dropped');
  for (const bad of ['0x32', '1e3', '0b11', '5 0 x', '--5', '5.', '.5', '1,2,3']) assert.equal(s({value: bad}).correct, false, bad);
  assert.equal(s({value: '0'}, {target: null, tolerance: 5}).correct, false, 'a null target is not zero');
  assert.equal(s({value: '0'}, {target: '', tolerance: 5}).correct, false, 'an empty target is not zero');
  assert.equal(s({value: '50'}, {target: '50', tolerance: 5}).correct, false, 'a text target is a broken key');
  assert.equal(s({value: '58'}, {target: 50, tolerance: '10'}).correct, false, 'a text tolerance counts as zero');
  for (const name of ['target', 'tolerance', 'equivalents', 'numeric_checks']) assert.throws(() => publicView('odd_one_out', {...payload.odd_one_out, [name]: 1}), /key_leak/, name + ' in a payload is refused');
  assert.doesNotThrow(() => publicView('categorize_table', payload.categorize_table), 'targets (columns) is still allowed');
});

test('review fixes: free text needs real words, a limit per field and no copies; incomplete is not wrong', () => {
  const s = answers => scoreActivityV2('write_short', keys.write_short, {answers}, {payload: payload.write_short});
  const base = {f2: '3'};
  assert.equal(s({...base, f1: 'aaa'}).correct, false, 'one repeated character');
  assert.equal(s({...base, f1: '...'}).correct, false, 'only punctuation');
  assert.equal(s({...base, f1: '\u200F \u200F'}).correct, false, 'only invisible marks');
  assert.equal(s({...base, f1: 'x'.repeat(301)}).correct, false, 'over 300 characters');
  assert.equal(s({...base, f1: 'good idea'}).correct, true);
  assert.equal(s({...base, f1: 'fine'}).feedback_state, 'correct');
  assert.equal(s({...base, f1: ''}).feedback_state, 'incomplete', 'an empty field is incomplete, not wrong');
  assert.equal(s({}).feedback_state, 'incomplete');
  assert.equal(s({...base, f1: 'good idea'}).completion_only, true, 'marked completion only');
  const two = {type: 'plan_builder', stem: bi('س', 'q'), fields: [{id: 'a', label: bi('ع', 'c'), kind: 'text'}, {id: 'b', label: bi('ع', 'c'), kind: 'text'}]};
  const copy = answers => scoreActivityV2('plan_builder', {rubric: ['x', 'y']}, {answers}, {payload: two});
  assert.equal(copy({a: 'same words', b: ' Same Words '}).correct, false, 'a field copied into another');
  assert.equal(copy({a: 'first idea', b: 'second idea'}).correct, true);
  assert.equal(copy({a: '\u0641\u0643\u0631\u0629 \u0623\u0648\u0644\u0649', b: '\u0641\u0643\u0631\u0629 \u062B\u0627\u0646\u064A\u0629'}).correct, true, 'Arabic text');
  const limited = {type: 'write_short', stem: bi('س', 'q'), fields: [{id: 'a', label: bi('ع', 'c'), kind: 'text', max_words: 3}]};
  const words = text => scoreActivityV2('write_short', {rubric: ['x', 'y']}, {answers: {a: text}}, {payload: limited}).correct;
  assert.equal(words('one  two   three'), true, 'extra spaces do not add words');
  assert.equal(words('one two three four'), false);
  assert.equal(words('one \u200F two three'), true, 'an invisible mark is not a word');
});

test('review fixes: accessibility paths and prototype-like item ids', () => {
  assert.equal(scoreActivityV2('listen_choose', keys.listen_choose, {optionId: 'o1'}).correct, true, 'a text pick is enough, no audio needed');
  assert.equal(scoreActivityV2('rank', keys.rank, {order: ['i4', 'i3', 'i2', 'i1']}).correct, true, 'buttons produce the same response as dragging would');
  const key = {solution: {bins: {a: ['constructor', 'toString'], b: ['__proto__x']}}};
  assert.equal(scoreActivityV2('categorize_table', key, {bins: {a: ['constructor', 'toString'], b: ['__proto__x']}}).correct, true, 'item ids named like object members');
  assert.equal(scoreActivityV2('categorize_table', key, {bins: {a: ['constructor'], b: ['toString', '__proto__x']}}).correct, false);
});

test('review fixes: free text gives no mastery evidence and refuses links, handles and long digit runs', async () => {
  setMissionCatalog([mission('code.L02.batch2-private')]);
  const t = await start(12);
  try {
    const answer = (n, response) => t.call('/api/learner/missions/code.L02.batch2-private/steps/' + n + '/answer', {method: 'POST', cookie: t.kid, body: {response}});
    for (const n of [1, 2, 3, 4, 5, 6]) await answer(n, good[BATCH_2[n - 1]]);
    const before = t.app.db.prepare("SELECT count(*) AS n FROM learning_events WHERE verb='answered' AND object_id='code.L02.batch2-private'").get().n;
    assert.ok(before >= 6, 'the scored steps give evidence');
    for (const text of ['see https://x.example/me', 'visit www.site.org', 'follow @someone here', 'call 0123 456 7890', 'my id 123456789']) {
      const r = await answer(7, {answers: {f1: text, f2: '3'}});
      assert.equal(r.status, 400, text);
      assert.equal(r.data.error, 'private_information', text);
    }
    const done = await answer(7, good.write_short);
    assert.equal(done.data.correct, true);
    assert.equal(await answer(8, {answers: {f1: '', f2: ''}}).then(r => r.data.feedback_state), 'incomplete');
    assert.equal((await answer(8, {answers: {f1: '', f2: ''}})).data.feedback.en, 'Fill in every field, then press Check.');
    await answer(8, good.plan_builder);
    const after = t.app.db.prepare("SELECT count(*) AS n FROM learning_events WHERE verb='answered' AND object_id='code.L02.batch2-private'").get().n;
    assert.equal(after, before, 'the two free text steps added no mastery evidence');
    const stored = t.app.db.prepare("SELECT response_json FROM mission_step_progress WHERE mission_id='code.L02.batch2-private' AND step=7").get();
    assert.doesNotMatch(stored.response_json, /https|www|@someone|0123/);
  } finally { await t.stop(); setMissionCatalog([]); }
});

test('review fixes: the content loader refuses a mission that uses a type outside its band', async () => {
  const {bandViolation, loadMissionCatalog} = await import('../server/engines/activities/catalog.mjs');
  const {writeFileSync, mkdtempSync} = await import('node:fs');
  const {tmpdir} = await import('node:os');
  const {join} = await import('node:path');
  const ok = mission('code.L02.band-ok');
  const tooYoung = {...mission('code.L02.band-a'), band: 'A'};
  const tooOld = {...mission('code.L02.band-d'), band: 'D', steps: mission('x').steps.filter(s => s.activity.type === 'listen_choose')};
  assert.equal(bandViolation(ok), null);
  assert.equal(bandViolation(tooYoung), 'timeline', 'timeline is for bands B to D');
  assert.equal(bandViolation(tooOld), 'listen_choose', 'listen_choose is for bands A to C');
  const file = join(mkdtempSync(join(tmpdir(), 'usam-band-')), 'missions.json');
  writeFileSync(file, JSON.stringify([ok, tooYoung, tooOld]));
  try { assert.equal(loadMissionCatalog(file), 1, 'only the allowed mission is loaded'); } finally { setMissionCatalog([]); }
});
