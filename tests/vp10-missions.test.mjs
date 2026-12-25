// VP-10: the missions built from the kit briefs. Generic over every bank and every missions file that exists, so each new batch is checked by the same test:
// the bank passes its text rules, the missions are the bank built again, every payload is valid and carries no answer, every step can be answered right
// (and a wrong answer is not right), and the catalog rows are tied to the missions that load.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync, existsSync} from 'node:fs';
import {bankProblems, loadCards} from '../scripts/vp10/bank.mjs';
import {buildLevel, briefsOf, bankPath} from '../scripts/vp10/build-missions.mjs';
import {loadMissionCatalog, missionProblems} from '../server/engines/activities/catalog.mjs';
import {loadedMissions, scoreStep, getMission, missionPublic} from '../server/engines/activities/runtime.mjs';
import {activityType, assertNoKeys} from '../server/engines/activities/registry.mjs';
import {broken, isException, measure} from '../scripts/vp10/variety.mjs';
import {createApp} from '../server/app.mjs';
import {catalogFile} from '../server/content/curriculum/catalog.mjs';

const dir = new URL('../server/content/missions-v2/', import.meta.url);
const files = existsSync(dir) ? readdirSync(dir).filter(n => /^[a-z]+\.L\d\d\.json$/.test(n)).sort() : [];
const read = n => JSON.parse(readFileSync(new URL(n, dir), 'utf8'));
const specs = new Set(catalogFile().items.map(e => e.id));

const correct = (key, type) => {
  if (type === 'choose_one' || type === 'odd_one_out') return {optionId: key.correct_ids[0]};
  if (type === 'true_false_why') return {value: key.answer, whyId: key.correct_why_id};
  if (type === 'sort' || type === 'categorize_table') return {bins: key.solution.bins};
  if (['order', 'timeline', 'rank', 'parsons'].includes(type)) return {order: key.solution.order};
  if (type === 'choose_many') return {optionIds: key.correct_ids};
  if (type === 'choose_with_reason') return {optionId: key.correct_id, reasonId: 'r1'};
  if (type === 'match') return {pairs: key.solution.pairs};
  if (['sentence_puzzle', 'pattern_build', 'argument_puzzle', 'equation_build'].includes(type)) return {slots: key.solution};
  if (type === 'estimate') return {value: key.target};
  if (type === 'cloze') return {answers: Object.fromEntries(Object.entries(key.blanks).map(([k, v]) => [k, v[0]]))};
  if (type === 'predict_output') return {text: key.hidden_tests[0].expected};
  if (type === 'reflect') return {choice: 'ok'};
  throw new Error('no answer builder for ' + type);
};
const wrong = (key, type, payload) => {
  if (type === 'choose_one' || type === 'odd_one_out') return {optionId: payload.options.find(o => !key.correct_ids.includes(o.id)).id};
  if (type === 'true_false_why') return {value: !key.answer, whyId: key.correct_why_id};
  if (type === 'sort') { const [a, b] = Object.keys(key.solution.bins); return {bins: {[a]: key.solution.bins[b], [b]: key.solution.bins[a]}}; }
  if (['order', 'timeline', 'rank', 'parsons'].includes(type)) return {order: [...key.solution.order].reverse()};
  if (type === 'choose_many') return {optionIds: key.correct_ids.slice(1)};
  if (type === 'match') return {pairs: key.solution.pairs.slice(1)};
  if (type === 'estimate') return {value: key.target + key.tolerance + 1};
  if (type === 'cloze') return {answers: {f1: 'zzz'}};
  if (type === 'choose_with_reason') return {optionId: key.correct_id, reasonId: 'r2'};
  if (['sentence_puzzle', 'argument_puzzle', 'equation_build'].includes(type)) return {slots: key.solution.slice(1)};
  return null;
};

test('there is at least one built level, and every bank file passes the bank rules', () => {
  const banks = readdirSync(new URL('../content-drafts/vp10/', import.meta.url)).filter(n => n.endsWith('.bank.json'));
  assert.ok(banks.length >= 1, 'no bank yet');
  for (const name of banks) {
    const [, domain, level] = /^([a-z]+)\.L(\d\d)\.bank\.json$/.exec(name);
    const bank = JSON.parse(readFileSync(new URL('../content-drafts/vp10/' + name, import.meta.url), 'utf8'));
    assert.deepEqual(bankProblems(bank, {domain, level: Number(level), cards: loadCards(domain)}), [], name);
  }
});

for (const name of files) {
  const [, domain, levelText] = /^([a-z]+)\.L(\d\d)\.json$/.exec(name), level = Number(levelText);
  test(`${name}: 16 missions, the bank built again, all loadable, no answer in a payload, every step answerable`, () => {
    const missions = read(name);
    assert.equal(missions.length, 16);
    assert.equal(new Set(missions.map(m => m.id)).size, 16);
    const bank = JSON.parse(readFileSync(bankPath(domain, level), 'utf8'));
    const again = buildLevel({domain, level, bank, briefs: briefsOf(domain, level)});
    const norm = list => JSON.stringify(list.map(m => ({...m, review: {...m.review, status: 'x'}})));
    assert.equal(norm(missions), norm(again), 'the file is the bank built again: run node scripts/vp10/build-missions.mjs ' + domain + ' ' + level);
    assert.deepEqual(missions.map(m => m.spec_id).sort(), briefsOf(domain, level).map(b => b.spec_id).sort(), 'one mission for each of the 16 briefs');
    loadMissionCatalog();
    for (const m of missions) {
      assert.ok(specs.has(m.spec_id), m.id);
      assert.match(m.id, /^(ai|code|eng|ent|ct|math|life)\.L\d{2}\.[a-z0-9-]+$/);
      assert.deepEqual(missionProblems(m), [], m.id);
      assert.ok(getMission(m.id), m.id + ' is loaded by the runtime');
      assert.ok(m.steps.length >= 3 && m.steps.length <= 8, m.id);
      assert.equal(m.band, 'ABCD'[Math.min(3, Math.floor((level - 1) / 6))]);
      const publicView = JSON.stringify(missionPublic(getMission(m.id)));
      assert.ok(!/correct_ids|correct_why_id|"answer"|solution|"keys"|answer_key_ref/.test(publicView), m.id + ': a key in the public view');
      for (const step of m.steps) {
        const {type, payload, answer_key_ref: ref} = step.activity, key = m.keys[ref];
        assert.ok(key, `${m.id} step ${step.n}: key`);
        assert.equal(activityType(type).validatePayload(payload), true, `${m.id} step ${step.n}: payload of ${type}`);
        assert.doesNotThrow(() => assertNoKeys(payload), `${m.id} step ${step.n}`);
        assert.equal(scoreStep(getMission(m.id), step.n, correct(key, type)).correct, true, `${m.id} step ${step.n}: the right answer scores right`);
        const bad = wrong(key, type, payload);
        if (bad) assert.equal(scoreStep(getMission(m.id), step.n, bad).correct, false, `${m.id} step ${step.n}: a wrong answer is not right`);
        if (['choose_one', 'odd_one_out'].includes(type)) assert.equal(new Set(payload.options.map(o => o.id)).size, payload.options.length);
      }
    }
  });

  test(`${name}: the catalog rows follow the missions (published and reviewed, never ready without a mission)`, async () => {
    const missions = read(name);
    loadMissionCatalog();
    const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: ''});
    try {
      const rows = app.db.prepare('SELECT id,status,content_id FROM catalog_missions WHERE domain=? AND level=?').all(domain, level);
      assert.equal(rows.length, 16);
      for (const m of missions) {
        const row = rows.find(r => r.id === m.spec_id);
        const expected = m.review.status === 'published' ? 'published' : 'reviewed';
        assert.equal(row.status, expected, m.id);
        assert.equal(row.content_id, m.id);
      }
      const total = app.db.prepare("SELECT count(*) AS n FROM catalog_missions WHERE content_id IS NOT NULL").get().n;
      assert.ok(total >= 16);
      assert.equal(app.db.prepare("SELECT count(*) AS n FROM catalog_missions WHERE status='published' AND content_id IS NULL").get().n, 0);
    } finally { app.db.close(); }
  });
}

test('the variety rules: a level with the second recipe keeps them, the first recipe breaks them (step 12)', () => {
  for (const name of files) {
    const r = measure(read(name)), level = Number(name.slice(-7, -5));
    if (!isException(level)) assert.deepEqual(broken(r), [], name);
    else assert.ok(r.types.judgement / r.graded > 0.25 || !broken(r).length, name + ' is repaired: take it off the list of exceptions');
  }
});

test('a catalog row whose mission is not loaded goes back to planned (never "ready" without a mission)', async () => {
  const {setMissionCatalog} = await import('../server/engines/activities/runtime.mjs');
  const {linkCatalog} = await import('../server/content/curriculum/catalog.mjs');
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: ''});
  try {
    app.db.prepare("UPDATE catalog_missions SET status='published', content_id='gone' WHERE id='spec.math.L01.s1.learn.1'").run();
    setMissionCatalog([]);
    assert.ok(linkCatalog(app.db, loadedMissions(), new Date().toISOString()) >= 0);
    assert.deepEqual({...app.db.prepare("SELECT status,content_id FROM catalog_missions WHERE id='spec.math.L01.s1.learn.1'").get()}, {status: 'planned', content_id: null});
  } finally { app.db.close(); loadMissionCatalog(); }
});
