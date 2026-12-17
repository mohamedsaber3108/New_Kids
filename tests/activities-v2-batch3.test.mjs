// T014 (P-34) batch 3: sentence_puzzle, argument_puzzle, equation_build, pattern_build, parsons, predict_output.
// block_puzzle (needs Blockly) and debug_fix (needs a code sandbox) stay refused.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {BATCH_1, BATCH_2, BATCH_3, BATCH_3_DEFERRED, SUPPORTED_TYPES, activityType, publicView, scoreActivityV2} from '../server/engines/activities/registry.mjs';
import {setMissionCatalog, missionPublic, scoreStep} from '../server/engines/activities/runtime.mjs';
import {bandViolation} from '../server/engines/activities/catalog.mjs';
import {createApp} from '../server/app.mjs';

const bi = (ar, en) => ({ar, en});
const piece = (n, en) => ({id: 'i' + n, text: bi('قطعة ' + n, en || 'Piece ' + n)});
const palette = [piece(1, 'The'), piece(2, 'cat'), piece(3, 'sleeps'), piece(4, 'purple')];
const lines = [piece(1, 'x = 2'), piece(2, 'y = x + 1'), piece(3, 'print(y)')];

const payload = {
  sentence_puzzle: {type: 'sentence_puzzle', stem: bi('ركّب', 'Build'), palette, slots: 3},
  argument_puzzle: {type: 'argument_puzzle', stem: bi('ركّب', 'Build'), palette, slots: 3},
  equation_build: {type: 'equation_build', stem: bi('ركّب', 'Build'), palette: [piece(1, '2'), piece(2, '+'), piece(3, '3'), piece(4, '=')], slots: 3},
  pattern_build: {type: 'pattern_build', stem: bi('أكمل', 'Complete'), palette, slots: 2},
  parsons: {type: 'parsons', stem: bi('رتب', 'Order the code'), items: lines, mode: 'order'},
  predict_output: {type: 'predict_output', stem: bi('توقع', 'Predict'), surface: 'python', starter: 'x = 2\ny = x + 1\nprint(y)', visible_tests: [{input: '', expected: '3'}]},
};
const keys = {
  sentence_puzzle: {solution: ['i1', 'i2', 'i3'], accepted_alternatives: [['i1', 'i3', 'i2']], distractor_ids: ['i4']},
  argument_puzzle: {solution: ['i1', 'i2', 'i3']},
  equation_build: {solution: ['i1', 'i2', 'i3'], accepted_alternatives: [['i3', 'i2', 'i1']]},
  pattern_build: {solution: ['i1', 'i2']},
  parsons: {solution: {order: ['i1', 'i2', 'i3']}},
  predict_output: {hidden_tests: [{expected: '3'}, {expected: 'three'}]},
};
const good = {
  sentence_puzzle: {slots: ['i1', 'i2', 'i3']},
  argument_puzzle: {slots: ['i1', 'i2', 'i3']},
  equation_build: {slots: ['i1', 'i2', 'i3']},
  pattern_build: {slots: ['i1', 'i2']},
  parsons: {order: ['i1', 'i2', 'i3']},
  predict_output: {text: '3'},
};

test('batch 3 lists six types, two stay refused, and every type has an archetype, bands and an accessibility path', () => {
  assert.deepEqual(BATCH_3, ['sentence_puzzle', 'argument_puzzle', 'equation_build', 'pattern_build', 'parsons', 'predict_output']);
  assert.deepEqual(BATCH_3_DEFERRED, ['block_puzzle', 'debug_fix']);
  assert.deepEqual(SUPPORTED_TYPES, [...BATCH_1, ...BATCH_2, ...BATCH_3]);
  for (const id of BATCH_3) {
    const type = activityType(id);
    assert.ok(type.archetype && type.bands.length > 0 && type.a11y.length > 0, id);
    assert.equal(type.validatePayload(payload[id]), true, id);
    assert.equal(publicView(id, payload[id]).type, id);
  }
  for (const id of BATCH_3_DEFERRED) assert.equal(activityType(id), null, id + ' is refused until its dependency exists');
  assert.ok(activityType('predict_output').a11y.includes('nothing is run'), 'no learner code is ever executed');
});

test('batch 3 payload validation', () => {
  const bad = (id, change) => { const p = JSON.parse(JSON.stringify(payload[id])); change(p); return activityType(id).validatePayload(p); };
  for (const id of ['sentence_puzzle', 'argument_puzzle', 'equation_build', 'pattern_build']) {
    assert.equal(bad(id, p => { p.slots = 0; }), false, id + ' needs a slot');
    assert.equal(bad(id, p => { p.slots = 9; }), false, id + ' cannot have more slots than pieces');
    assert.equal(bad(id, p => { p.palette = p.palette.slice(0, 1); }), false, id + ' needs 2 or more pieces');
    assert.equal(bad(id, p => { p.palette[1].id = p.palette[0].id; }), false, id + ' piece ids are unique');
    assert.equal(bad(id, p => { p.palette[0].id = 'piece-x'; }), false, id + ' piece ids follow the kit pattern');
    assert.equal(bad(id, p => { p.grid = {rows: [], cols: []}; }), false, id + ' grid layouts are not supported yet');
  }
  assert.equal(bad('parsons', p => { p.mode = 'bins'; }), false);
  assert.equal(bad('parsons', p => { p.items = p.items.slice(0, 2); }), false);
  assert.equal(bad('predict_output', p => { p.surface = 'blocks'; }), false, 'block surfaces need Blockly');
  assert.equal(bad('predict_output', p => { p.starter = ''; }), false);
  assert.equal(bad('predict_output', p => { p.starter = 'x'.repeat(2001); }), false);
  assert.equal(bad('predict_output', p => { p.visible_tests = Array(6).fill({input: '', expected: '1'}); }), false);
  assert.equal(bad('predict_output', p => { delete p.visible_tests; }), true, 'visible tests are optional');
  for (const name of ['hidden_tests', 'reference_solution', 'required_concepts', 'accepted_alternatives', 'distractor_ids']) assert.throws(() => publicView('predict_output', {...payload.predict_output, [name]: []}), /key_leak/, name);
});

test('assemble scorers: exact, accepted alternatives, partial by position, no repeated piece, wrong length', () => {
  for (const id of ['sentence_puzzle', 'argument_puzzle', 'equation_build', 'pattern_build']) assert.equal(scoreActivityV2(id, keys[id], good[id]).correct, true, id);
  const s = slots => scoreActivityV2('sentence_puzzle', keys.sentence_puzzle, {slots});
  assert.equal(s(['i1', 'i3', 'i2']).correct, true, 'an accepted alternative order');
  assert.equal(s(['i1', 'i2', 'i4']).correct, false, 'a distractor in the last slot');
  assert.equal(s(['i1', 'i2', 'i4']).feedback_state, 'near_miss');
  assert.ok(Math.abs(s(['i1', 'i2', 'i4']).partial - 2 / 3) < 1e-9);
  assert.equal(s(['i4', 'i4', 'i4']).correct, false);
  assert.equal(s(['i1', 'i1', 'i2']).partial, 0, 'a piece used twice scores nothing');
  assert.equal(s(['i1', 'i2']).correct, false, 'too few slots');
  assert.equal(s(['i1', 'i2', 'i3', 'i4']).correct, false, 'too many slots');
  assert.equal(s([]).correct, false);
  assert.equal(scoreActivityV2('sentence_puzzle', {}, {slots: ['i1']}).correct, false, 'a key without a solution never marks right');
  assert.equal(scoreActivityV2('equation_build', keys.equation_build, {slots: ['i3', 'i2', 'i1']}).correct, true, '3+2 = 2+3 by the accepted alternative');
  assert.equal(scoreActivityV2('equation_build', keys.equation_build, {slots: ['i2', 'i1', 'i3']}).correct, false);
  assert.equal(scoreActivityV2('sentence_puzzle', keys.sentence_puzzle, {slots: 'i1'}).correct, false, 'a text instead of a list');
});

test('parsons uses the order scorer; predict_output compares the typed output exactly after clean-up', () => {
  assert.equal(scoreActivityV2('parsons', keys.parsons, {order: ['i1', 'i2', 'i3']}).correct, true);
  assert.equal(scoreActivityV2('parsons', keys.parsons, {order: ['i1', 'i3', 'i2']}).correct, false);
  const p = text => scoreActivityV2('predict_output', keys.predict_output, {text});
  assert.equal(p('3').correct, true);
  assert.equal(p(' 3 \n').correct, true, 'spaces around');
  assert.equal(p('\u0663').correct, true, 'Arabic-Indic digit');
  assert.equal(p('three').correct, true, 'a second accepted output');
  assert.equal(p('Three').correct, false, 'output is case sensitive');
  assert.equal(p('4').correct, false);
  assert.equal(p('').correct, false);
  assert.equal(p('3'.repeat(2001)).correct, false, 'too long');
  const multi = {hidden_tests: [{expected: 'a b\nc'}]};
  assert.equal(scoreActivityV2('predict_output', multi, {text: 'a   b \r\n c'}).correct, true, 'line ends and spaces are cleaned up');
  assert.equal(scoreActivityV2('predict_output', {hidden_tests: []}, {text: '3'}).correct, false, 'no accepted output: never right');
  assert.equal(scoreActivityV2('predict_output', {hidden_tests: [{expected: 5}, null, {}]}, {text: '5'}).correct, false, 'a broken key never marks right');
  assert.equal(scoreActivityV2('predict_output', keys.predict_output, {text: 3}).correct, false, 'a number is not a text answer');
});

test('public views carry no key; pieces are shuffled but keep every piece and are stable', () => {
  for (const id of BATCH_3) assert.doesNotMatch(JSON.stringify(publicView(id, payload[id])), /"(solution|hidden_tests|accepted_alternatives|distractor_ids|reference_solution|required_concepts|correct\w*)"\s*:/, id);
  for (const id of ['sentence_puzzle', 'argument_puzzle', 'equation_build', 'pattern_build']) {
    const view = publicView(id, payload[id]);
    assert.deepEqual(view.palette.map(x => x.id).sort(), ['i1', 'i2', 'i3', 'i4'], id);
    assert.deepEqual(publicView(id, payload[id]).palette, view.palette, id + ' is stable');
  }
  assert.deepEqual(publicView('parsons', payload.parsons).items.map(x => x.id).sort(), ['i1', 'i2', 'i3']);
  assert.equal(publicView('predict_output', payload.predict_output).starter, payload.predict_output.starter, 'the code is shown as it is');
});

test('bands: the loader check refuses a type outside its band', () => {
  const m = type => ({band: 'A', steps: [{activity: {type}}]});
  assert.equal(bandViolation(m('sentence_puzzle')), null);
  assert.equal(bandViolation(m('pattern_build')), null);
  assert.equal(bandViolation(m('parsons')), 'parsons', 'parsons is for bands B to D');
  assert.equal(bandViolation(m('predict_output')), 'predict_output');
  assert.equal(bandViolation({...m('sentence_puzzle'), band: 'D'}), 'sentence_puzzle', 'sentence_puzzle is for bands A to C');
});

function mission(id) {
  const steps = BATCH_3.map((type, i) => ({n: i + 1, step: i < 2 ? 'hook' : 'try', say: bi('خطوة', 'Step'), activity: {type, payload: payload[type], answer_key_ref: 'k' + (i + 1), hints: [bi('فكّر', 'Think')]}}));
  return {id, schema_version: 2, version: 1, domain: 'code', level: 2, band: 'C', kind: 'practice', skill_ids: ['code.L02.s1'], title: bi('اختبار', 'Test'), objective: bi('يتعلم', 'Learn'), companion: 'codey', estimated_minutes: 10, steps, keys: Object.fromEntries(BATCH_3.map((t, i) => ['k' + (i + 1), keys[t]])), provenance: {source: 'authored', license: 'owner'}, review: {status: 'published'}};
}

test('a mission of batch 3 steps is public without keys, scored step by step; the deferred types are refused', () => {
  const m = mission('code.L02.batch3');
  setMissionCatalog([m]);
  try {
    const pub = missionPublic(m);
    assert.equal(pub.steps.length, 6);
    assert.doesNotMatch(JSON.stringify(pub), /answer_key_ref|"solution"|hidden_tests|accepted_alternatives|distractor_ids/);
    BATCH_3.forEach((type, i) => assert.equal(scoreStep(m, i + 1, good[type]).correct, true, type));
    for (const type of BATCH_3_DEFERRED) {
      const wrong = {...m, steps: [{...m.steps[0], activity: {...m.steps[0].activity, type}}]};
      assert.throws(() => missionPublic(wrong), new RegExp('unsupported_activity_type:' + type));
    }
  } finally { setMissionCatalog([]); }
});

test('network: a batch 3 mission over HTTP sends no key, scores each step and resumes', async () => {
  setMissionCatalog([mission('code.L02.batch3-http')]);
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'admin@example.test', adminPassword: 'Admin-Password-Long-123'});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + app.server.address().port;
  const call = async (path, {method = 'GET', body, cookie} = {}) => {
    const res = await fetch(base + path, {method, headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(method !== 'GET' ? {Origin: base} : {}), ...(cookie ? {Cookie: cookie} : {})}, body: body ? JSON.stringify(body) : undefined});
    return {status: res.status, data: await res.json().catch(() => null), cookie: (res.headers.get('set-cookie') || '').split(';')[0]};
  };
  try {
    const login = async (email, password) => (await call('/api/auth/login', {method: 'POST', body: {email, password}})).cookie;
    const admin = await login('admin@example.test', 'Admin-Password-Long-123');
    await call('/api/auth/register', {method: 'POST', body: {email: 'b3@example.test', password: 'Guardian-Password-123', displayName: 'Parent'}});
    const gid = (await call('/api/admin/guardians/pending', {cookie: admin})).data.guardians.find(g => g.email === 'b3@example.test').id;
    await call('/api/admin/guardians/' + gid + '/approve', {method: 'POST', cookie: admin, body: {attestation: true}});
    const guardian = await login('b3@example.test', 'Guardian-Password-123');
    const learnerId = (await call('/api/guardians/learners', {method: 'POST', cookie: guardian, body: {nickname: 'B3 Kid', ageYear: 12}})).data.id;
    const kid = (await call('/api/guardians/learners/' + learnerId + '/enter', {method: 'POST', cookie: await login('b3@example.test', 'Guardian-Password-123'), body: {}})).cookie;
    const got = await call('/api/learner/missions/code.L02.batch3-http', {cookie: kid});
    assert.equal(got.status, 200);
    assert.doesNotMatch(JSON.stringify(got.data), /answer_key_ref|"solution"|hidden_tests|accepted_alternatives|distractor_ids|three/);
    const answer = (n, response) => call('/api/learner/missions/code.L02.batch3-http/steps/' + n + '/answer', {method: 'POST', cookie: kid, body: {response}});
    assert.equal((await answer(1, {slots: ['i4', 'i2', 'i3']})).data.correct, false);
    for (const [n, type] of BATCH_3.entries()) { const r = await answer(n + 1, good[type]); assert.equal(r.data.correct, true, type); }
    const progress = await call('/api/learner/missions/code.L02.batch3-http/progress', {cookie: kid});
    assert.equal(progress.data.resume, null, 'the mission is complete');
  } finally { await new Promise(r => app.server.close(() => { app.db.close(); r(); })); setMissionCatalog([]); }
});
