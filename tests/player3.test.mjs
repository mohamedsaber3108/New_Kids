// VP-22 (steps 09 to 11): reasons and pictures. The public mission holds no answer and no reason; the answer route gives the reason at the right time.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {createApp} from '../server/app.mjs';
import {missionPublic, setMissionCatalog} from '../server/engines/activities/runtime.mjs';
import {reasonFor, similarPublic, similarTo} from '../server/engines/activities/reason.mjs';
import {visualProblem, VISUAL_TYPES, OBJECTS} from '../server/engines/activities/visual.mjs';
import {readVisual} from '../scripts/vp10/visuals.mjs';
import {deviceVoice} from '../src/read-aloud.js';

const dir = new URL('../server/content/missions-v2/', import.meta.url);
const all = readdirSync(dir).filter(n => /^[a-z]+\.L\d\d\.json$/.test(n)).flatMap(n => JSON.parse(readFileSync(new URL(n, dir), 'utf8')));

test('every graded step of every built level has a reason in both languages, and no public mission holds one', () => {
  const missing = [], leaked = [];
  for (const m of all) {
    for (const s of m.steps) if (s.activity.type !== 'reflect' && !(s.explain?.ar && s.explain?.en)) missing.push(m.id + '#' + s.n);
    if (/"explain":|explain_items|answer_key_ref|"keys"/.test(JSON.stringify(missionPublic(m)))) leaked.push(m.id);
  }
  assert.deepEqual(missing, []);
  assert.deepEqual(leaked, []);
});

test('a reason is short after a right answer, silent after the first miss and whole after the second', () => {
  const m = all.find(x => x.id === 'math.L05.s1-apply-1'), n = m.steps.find(s => s.activity.type === 'sort').n, step = m.steps.find(s => s.n === n);
  assert.equal(reasonFor(m, n, {correct: false, attempts: 1, response: {}}), null);
  assert.ok(step.explain.ar.startsWith(reasonFor(m, n, {correct: true}).ar));
  const {bins} = m.keys[step.activity.answer_key_ref].solution, moved = bins.true[0];
  const reason = reasonFor(m, n, {correct: false, attempts: 2, response: {bins: {true: bins.true.slice(1), false: [...bins.false, moved]}}});
  assert.ok(reason.ar.includes(step.explain_items[moved].ar) && reason.en.includes(step.explain_items[moved].en), 'the reason is about the card in the wrong box');
  assert.equal(reason.ar.split('\n').length, 1);
});

test('one like it: same skill, same kind, another question, and nothing private', () => {
  setMissionCatalog(all);
  const m = all.find(x => x.id === 'math.L05.s1-learn-1'), other = similarTo(m, 1);
  assert.ok(other && other.mission.id !== m.id && other.mission.skill_ids[0] === m.skill_ids[0]);
  assert.notEqual(other.mission.steps.find(s => s.n === other.n).activity.payload.stem.en, m.steps[0].activity.payload.stem.en);
  assert.doesNotMatch(JSON.stringify(similarPublic(m, 1)), /explain|correct|key/);
  assert.equal(similarTo(m, m.steps.find(s => s.activity.type === 'reflect').n), null);
});

test('pictures: eight types, wrong data is refused, half of the steps of level 1 have one', () => {
  for (const code of ['line:0-10/1@3', 'bars:4/3', 'bars:28,31', 'groups:5,5', 'shape:circle,square', 'flow:4@2', 'balance:5,3', 'table:yn/yy', 'scene:child,robot']) assert.equal(visualProblem(readVisual(code)), null, code);
  assert.equal(VISUAL_TYPES.length, 8); assert.equal(OBJECTS.length, 10);
  for (const code of ['bars:4/5', 'flow:9', 'scene:dragon', 'groups:40', 'video:x', 'line:0-100/1@3', 'balance:5,99']) assert.ok((() => { try { return visualProblem(readVisual(code)); } catch { return 'unreadable'; } })(), code);
  const steps = all.filter(m => m.level === 1).flatMap(m => m.steps), drawn = steps.filter(s => s.visual);
  assert.ok(drawn.length >= steps.length / 2, `${drawn.length} of ${steps.length}`);
  for (const s of drawn) assert.equal(visualProblem(s.visual), null);
  const built = readFileSync(new URL('../src/visuals/index.jsx', import.meta.url), 'utf8');
  for (const o of OBJECTS) assert.match(built, new RegExp(`\\n  ${o}: `));
});

test('only a voice that lives on the device is used', () => {
  const far = {lang: 'ar-EG', localService: false}, near = {lang: 'ar-SA', localService: true};
  assert.equal(deviceVoice([far], 'ar'), null);
  assert.equal(deviceVoice([far, near], 'ar'), near);
  assert.equal(deviceVoice([near], 'en'), null);
});

test('the trial answers carry a reason only with the flag on', async () => {
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: '', adminEmail: 'a@example.test', adminPassword: 'Admin-Password-Long-123'});
  await new Promise(r => app.server.listen(0, '127.0.0.1', r));
  try {
    const base = 'http://127.0.0.1:' + app.server.address().port, m = all.find(x => x.id === 'math.L01.s1-learn-1');
    const answer = async () => (await fetch(`${base}/api/trial/missions/${m.id}/steps/1/answer`, {method: 'POST', headers: {'Content-Type': 'application/json', Origin: base}, body: JSON.stringify({response: {optionId: m.keys.k1.correct_ids[0]}})})).json();
    const off = await answer();
    assert.equal(off.correct, true); assert.equal('reason' in off, false);
    app.db.prepare("UPDATE feature_flags SET enabled=1 WHERE key='PLAYER_V3'").run();
    assert.ok((await answer()).reason.ar);
  } finally { app.server.close(); }
});
