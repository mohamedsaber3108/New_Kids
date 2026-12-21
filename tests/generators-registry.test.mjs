// T018 (P-69): the generator registry. The catalog reader, section J as data, the row schema, and the state rules (OFF until tested and switched on).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {openDatabase} from '../server/db.mjs';
import {CATALOG_TYPES, MANIPULATIVES, expandBands, readCatalogTypes} from '../server/engines/generators/catalog-types.mjs';
import {MANDATORY, DOMAINS, mandatoryFor} from '../server/engines/generators/mandatory-types.mjs';
import {validateDefinition, loadDefinitions, createGeneratorRegistry, testsPassing, isEligible, REQUIRED_SEEDS, GENERATOR_KINDS, ALL_SKILLS} from '../server/engines/generators/generator-registry.mjs';
import {GENERATOR_DEFINITIONS} from '../server/engines/generators/definitions.mjs';
import {migrations, rollbackMigration} from '../server/migrate.mjs';

const good = (extra = {}) => ({id: 'math.base_ten.a', activity_type: 'base_ten_blocks', domains: ['math'], bands: ['A'], skills: ['math.L01.s1', 'math.L01.s2'], kind: 'CONSTRUCTIVE', version: 1, capacity: 5000, constitution_checks: ['U01', 'U02'], owner: 'P-37', ...extra});

test('the catalog reader finds the 66 types and their bands from the synced catalog', () => {
  assert.equal(CATALOG_TYPES.size, 66);
  assert.deepEqual(CATALOG_TYPES.get('base_ten_blocks').bands, ['A', 'B']);
  assert.deepEqual(CATALOG_TYPES.get('choose_many').bands, ['B', 'C', 'D']);
  assert.deepEqual(CATALOG_TYPES.get('choose_one').bands, ['A', 'B', 'C', 'D']);
  assert.ok(MANIPULATIVES.includes('bar_model') && MANIPULATIVES.includes('number_line') && !MANIPULATIVES.includes('choose_one'));
  assert.deepEqual([expandBands('A–C'), expandBands('B'), expandBands('D–A'), expandBands('x')], [['A', 'B', 'C'], ['B'], null, null]);
  assert.throws(() => readCatalogTypes('## A. x\n| `bad_type` | no bands here |\n'), /without bands/);
  assert.throws(() => readCatalogTypes('## A. x\n| `t_one` | A–B |\n| `t_one` | A–B |\n'), /twice/);
});

test('section J as data: every type exists in the catalog, every row of section J is covered, and the band rules match the text', () => {
  for (const [domain, reqs] of Object.entries(MANDATORY)) for (const r of reqs) for (const type of r.any) assert.ok(CATALOG_TYPES.has(type), domain + ' ' + type);
  assert.deepEqual(DOMAINS, ['ai', 'code', 'eng', 'ent', 'ct', 'math', 'life']);
  // Every backticked type written in a row of section J appears in that domain's requirements.
  const text = readFileSync(new URL('../shared/data/activity_catalog.md', import.meta.url), 'utf8');
  const section = text.slice(text.indexOf('## J.'), text.indexOf('**قاعدة التنوع'));
  let seen = 0;
  for (const line of section.split('\n')) {
    const row = /^\| (ai|code|eng|ent|ct|math|life) \|(.*)\|$/.exec(line);
    if (!row) continue;
    const ids = [...row[2].matchAll(/`([a-z_]+)`/g)].map(m => m[1]);
    const required = new Set(MANDATORY[row[1]].flatMap(r => r.any));
    for (const id of ids) assert.ok(required.has(id), row[1] + ' needs ' + id);
    seen++;
  }
  assert.equal(seen, 7, 'all seven rows of section J');
  const bandsOf = (domain, type) => (MANDATORY[domain].find(r => r.any.length === 1 && r.any[0] === type) || MANDATORY[domain].find(r => r.any.includes(type))).bands.join('');
  assert.equal(bandsOf('code', 'predict_output'), 'BCD'); assert.equal(bandsOf('ct', 'claim_check'), 'BCD'); assert.equal(bandsOf('math', 'math_input'), 'CD');
  assert.equal(bandsOf('math', 'bar_model'), 'BC'); assert.equal(bandsOf('life', 'plan_builder'), 'BCD'); assert.equal(bandsOf('eng', 'cloze'), 'ABCD');
  assert.equal(MANDATORY.life.find(r => r.any.includes('situation')).need, 2, 'situation x2');
  assert.deepEqual(mandatoryFor('math', 'A').map(r => r.any[0] === MANIPULATIVES[0] ? 'tools' : r.any[0]), ['tools'], 'band A math: only the concrete tool');
  assert.equal(mandatoryFor('nope', 'A').length, 0);
});

test('a good definition is accepted and returned frozen; each bad field is refused with the field named', () => {
  const d = validateDefinition(good());
  assert.ok(Object.isFrozen(d)); assert.equal(d.id, 'math.base_ten.a');
  assert.deepEqual(GENERATOR_KINDS, ['CONSTRUCTIVE', 'TEMPLATE_FAMILY']);
  const cases = [
    [{id: 'X'}, /id/], [{id: 12}, /id/], [{activity_type: 'made_up'}, /activity_type/], [{domains: []}, /domains/], [{domains: ['math', 'math']}, /domains/], [{domains: ['art']}, /domains/],
    [{bands: ['B', 'C']}, /bands/], [{bands: ['E']}, /bands/], [{bands: []}, /bands/], [{skills: []}, /skills/], [{skills: ['nope.L01.s1']}, /unknown skill/], [{skills: ['code.L01.s1']}, /outside the listed domains/],
    [{skills: ['math.L07.s1']}, /outside the listed bands/], [{kind: 'LLM'}, /kind/], [{version: 0}, /version/], [{version: 1.5}, /version/], [{capacity: 0}, /capacity/],
    [{kind: 'TEMPLATE_FAMILY', capacity: 2}, /template family/], [{constitution_checks: []}, /constitution_checks/], [{constitution_checks: ['ZZ99']}, /constitution_checks/],
    [{owner: 'someone'}, /owner/], [{skills: ['math.L01.s1', 'math.L01.s1']}, /skills/], [{constitution_checks: ['U01', 'claude-check']}, /constitution_checks|model name/], [{owner: 'P-7'}, /owner/], [{id: 'gpt-math-gen'}, /model name/], [{owner: 'P-37', id: 'claude.math.a'}, /model name/],
  ];
  for (const [extra, pattern] of cases) assert.throws(() => validateDefinition(good(extra)), pattern, JSON.stringify(extra));
  for (const notRow of [null, undefined, 'x', 5, []]) assert.throws(() => validateDefinition(notRow), /invalid_generator/);
  assert.ok(validateDefinition(good({kind: 'TEMPLATE_FAMILY', capacity: 3, activity_type: 'choose_one', bands: ['A', 'B'], skills: ['math.L01.s1', 'math.L07.s1']})).capacity === 3);
});

test('a list is checked row by row, a repeated id is refused, and the shipped list is the 11 valid P-37 and P-38 rows', () => {
  assert.equal(loadDefinitions([good(), good({id: 'math.base_ten.b', bands: ['A', 'B'], skills: ['math.L07.s1']})]).length, 2);
  assert.throws(() => loadDefinitions([good(), good()]), /twice/);
  assert.throws(() => loadDefinitions([good(), good({id: 'ok.one', capacity: 0})]), /capacity/);
  assert.equal(GENERATOR_DEFINITIONS.length, 11, 'P-37 ships 8 math generators and P-38 3 code generators; every level gate stays red until the packs are complete');
  assert.equal(loadDefinitions([...GENERATOR_DEFINITIONS]).length, 11);
  assert.equal(ALL_SKILLS.length, 504);
});

function setup(defs = [good()]) {
  const db = openDatabase(':memory:');
  const log = [];
  let clock = Date.parse('2026-12-17T10:00:00.000Z');
  const registry = createGeneratorRegistry({db, definitions: loadDefinitions(defs), audit: (actor, action, type, id) => log.push([actor, action, type, id]), now: () => new Date(clock).toISOString()});
  return {db, registry, log, advance: ms => { clock += ms; }};
}

test('state: a generator starts OFF and untested, counts only after a passing run for its version with 10,000 seeds AND an admin switch', () => {
  const {db, registry, log} = setup();
  try {
    const first = registry.get('math.base_ten.a');
    assert.deepEqual([first.enabled, first.tests.status, first.eligible], [false, 'not_run', false]);
    assert.deepEqual(registry.eligible(), []);
    assert.throws(() => registry.setEnabled('math.base_ten.a', true, {actor: 'u1', reason: 'ready to go live'}), /tests_required/, 'cannot switch on without a passing run');
    registry.recordPropertyRun('math.base_ten.a', {version: 1, seeds: 9999, passed: true}, 'runner');
    assert.equal(registry.get('math.base_ten.a').tests.status, 'too_few_seeds');
    assert.throws(() => registry.setEnabled('math.base_ten.a', true, {actor: 'u1', reason: 'ready to go live'}), /tests_required/);
    registry.recordPropertyRun('math.base_ten.a', {version: 1, seeds: REQUIRED_SEEDS, passed: false}, 'runner');
    assert.equal(registry.get('math.base_ten.a').tests.status, 'failing');
    registry.recordPropertyRun('math.base_ten.a', {version: 1, seeds: REQUIRED_SEEDS, passed: true}, 'runner');
    assert.equal(registry.get('math.base_ten.a').tests.status, 'passing');
    assert.deepEqual(registry.eligible(), [], 'passing but still OFF');
    for (const reason of [undefined, '', 'no', 'x'.repeat(301), 5]) assert.throws(() => registry.setEnabled('math.base_ten.a', true, {actor: 'u1', reason}), /reason_required/);
    assert.equal(registry.setEnabled('math.base_ten.a', true, {actor: 'u1', reason: 'ready to go live'}).enabled, true);
    assert.equal(registry.eligible().length, 1);
    assert.deepEqual(log.map(x => x[1]), ['GENERATOR_TESTED:pass:v1', 'GENERATOR_TESTED:fail:v1', 'GENERATOR_TESTED:pass:v1', 'GENERATOR_ENABLED:v1'], 'every run and every switch is audited');
    assert.ok(log.some(x => x[1] === 'GENERATOR_ENABLED:v1' && x[0] === 'u1' && x[3] === 'math.base_ten.a'));
    assert.equal(registry.setEnabled('math.base_ten.a', true, {actor: 'u1', reason: 'the same switch again'}).changed, false, 'repeating a switch changes nothing');
    assert.equal(log.filter(x => x[1].startsWith('GENERATOR_ENABLED')).length, 1, 'and writes no second audit row');
    assert.equal(registry.setEnabled('math.base_ten.a', false, {actor: 'u1', reason: 'taking it off for a fix'}).enabled, false);
    assert.deepEqual(registry.eligible(), []);
  } finally { db.close(); }
});

test('state: a failed or short or old run switches the generator off at once, and a new version needs a new run', () => {
  const {db, registry, log} = setup();
  try {
    registry.recordPropertyRun('math.base_ten.a', {version: 1, seeds: REQUIRED_SEEDS, passed: true});
    registry.setEnabled('math.base_ten.a', true, {actor: 'u1', reason: 'ready to go live'});
    assert.equal(registry.eligible().length, 1);
    registry.recordPropertyRun('math.base_ten.a', {version: 1, seeds: REQUIRED_SEEDS, passed: false});
    assert.equal(registry.get('math.base_ten.a').enabled, false, 'a failed run switches it off');
    assert.deepEqual(log.slice(-2).map(x => x[1]), ['GENERATOR_TESTED:fail:v1', 'GENERATOR_DISABLED'], 'and the audit says it was switched off');
    assert.deepEqual(registry.eligible(), []);
    registry.recordPropertyRun('math.base_ten.a', {version: 1, seeds: REQUIRED_SEEDS, passed: true});
    assert.equal(registry.get('math.base_ten.a').enabled, false, 'passing again does not switch it back on by itself');
    // a run made for an older version never counts for the current one
    const next = setup([good({version: 2})]);
    next.registry.recordPropertyRun('math.base_ten.a', {version: 1, seeds: REQUIRED_SEEDS, passed: true});
    assert.equal(next.registry.get('math.base_ten.a').tests.status, 'stale');
    assert.throws(() => next.registry.setEnabled('math.base_ten.a', true, {actor: 'u1', reason: 'ready to go live'}), /tests_required/);
    assert.equal(next.registry.get('math.base_ten.a').enabled, false, 'a stale run also switched it off');
    next.db.close();
    for (const bad of [{version: 0, seeds: 1, passed: true}, {version: 1, seeds: -1, passed: true}, {version: 1, seeds: 1.5, passed: true}, {version: 1, seeds: 1, passed: 'yes'}]) assert.throws(() => registry.recordPropertyRun('math.base_ten.a', bad), /invalid_run/);
    assert.throws(() => registry.recordPropertyRun('nope', {version: 1, seeds: 1, passed: true}), /not_found/);
    assert.throws(() => registry.get('__proto__'), /not_found/);
  } finally { db.close(); }
});

test('testsPassing and isEligible are exact: enabled, passed, current version, enough seeds', () => {
  const def = validateDefinition(good({version: 3}));
  const state = (over = {}) => ({enabled: 1, enabled_version: 3, tests_passed: 1, tested_version: 3, tested_seeds: REQUIRED_SEEDS, ...over});
  assert.equal(isEligible(def, state()), true);
  for (const over of [{enabled: 0}, {enabled_version: 2}, {enabled_version: null}, {tests_passed: 0}, {tested_version: 2}, {tested_version: 4}, {tested_seeds: REQUIRED_SEEDS - 1}]) assert.equal(isEligible(def, state(over)), false, JSON.stringify(over));
  assert.equal(isEligible(def, null), false); assert.equal(testsPassing(def, undefined), false);
});

test('migration 24 adds generator_state and its down step removes it', () => {
  const db = openDatabase(':memory:');
  try {
    assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE name='generator_state'").get());
    assert.throws(() => db.prepare("INSERT INTO generator_state(generator_id,enabled,updated_at) VALUES('a',2,'t')").run(), /CHECK/);
    assert.equal(migrations.at(-1).version >= 24, true);
    rollbackMigration(db, 24);
    assert.equal(db.prepare("SELECT 1 FROM sqlite_master WHERE name='generator_state'").get(), undefined);
  } finally { db.close(); }
});

test('the registry checks any list it is given, not only the shipped one', () => {
  const db = openDatabase(':memory:');
  try {
    for (const rows of [[good({kind: 'LLM'})], [good(), good()], [good({id: 'gpt.math.a'})], [{id: 'math.base_ten.a'}]]) assert.throws(() => createGeneratorRegistry({db, definitions: rows, audit: () => {}}), /invalid_generator/);
    assert.equal(createGeneratorRegistry({db, definitions: [good()], audit: () => {}}).list().length, 1);
  } finally { db.close(); }
});

test('no model name in the generator code, definitions or scripts', () => {
  const files = ['catalog-types.mjs', 'mandatory-types.mjs', 'generator-registry.mjs', 'definitions.mjs', 'coverage-gate.mjs'].map(f => '../server/engines/generators/' + f).concat(['../server/routes/admin-generators.mjs', '../scripts/verify-coverage.mjs']);
  for (const f of files) {
    const text = readFileSync(new URL(f, import.meta.url), 'utf8').split('\n').filter(line => !/MODEL_NAME|the code never names a model|model name/i.test(line)).join('\n');
    assert.doesNotMatch(text, /\b(gpt-?\d|claude|llama|gemini|qwen|mistral|deepseek|sonnet|haiku|anthropic|openai)\b/i, f);
    assert.doesNotMatch(text, /Math\.random/, f + ' uses the seeded generator, never Math.random');
  }
});

test('a new version needs a new switch: an old switch does not carry over, even after a passing run of the new version', () => {
  const {db, registry} = setup([good({version: 1})]);
  try {
    registry.recordPropertyRun('math.base_ten.a', {version: 1, seeds: REQUIRED_SEEDS, passed: true});
    registry.setEnabled('math.base_ten.a', true, {actor: 'u1', reason: 'version 1 goes live'});
    assert.equal(registry.eligible().length, 1);
    // the definition moves to version 2 (a new registry over the same database, as after a deploy)
    const v2 = createGeneratorRegistry({db, definitions: loadDefinitions([good({version: 2})]), audit: () => {}});
    assert.equal(v2.eligible().length, 0, 'the old pass and the old switch are for version 1');
    v2.recordPropertyRun('math.base_ten.a', {version: 2, seeds: REQUIRED_SEEDS, passed: true});
    assert.equal(v2.get('math.base_ten.a').tests.status, 'passing');
    assert.equal(v2.eligible().length, 0, 'a passing run alone does not switch version 2 on: a person must');
    v2.setEnabled('math.base_ten.a', true, {actor: 'u1', reason: 'version 2 goes live'});
    assert.equal(v2.eligible().length, 1);
  } finally { db.close(); }
});

test('the test status words follow one order: failing beats stale beats too few seeds', () => {
  const {db, registry} = setup([good({version: 2})]);
  try {
    registry.recordPropertyRun('math.base_ten.a', {version: 1, seeds: REQUIRED_SEEDS, passed: false});
    assert.equal(registry.get('math.base_ten.a').tests.status, 'failing', 'a failed run is failing even for an old version');
    registry.recordPropertyRun('math.base_ten.a', {version: 1, seeds: 50, passed: true});
    assert.equal(registry.get('math.base_ten.a').tests.status, 'stale');
    registry.recordPropertyRun('math.base_ten.a', {version: 2, seeds: 50, passed: true});
    assert.equal(registry.get('math.base_ten.a').tests.status, 'too_few_seeds');
  } finally { db.close(); }
});
