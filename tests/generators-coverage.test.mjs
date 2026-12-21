// T018 (P-69): the coverage gate. Red for an empty registry, green only when every skill and every mandatory type of the level are covered by
// eligible generators, and a content batch for a red level is refused.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../server/db.mjs';
import {CATALOG_TYPES} from '../server/engines/generators/catalog-types.mjs';
import {mandatoryFor, unsatisfiable, DOMAINS} from '../server/engines/generators/mandatory-types.mjs';
import {validateDefinition, loadDefinitions, createGeneratorRegistry, ALL_SKILLS, REQUIRED_SEEDS} from '../server/engines/generators/generator-registry.mjs';
import {levelGate, coverageMatrix, assertBatchAllowed, LEVELS, BANDS} from '../server/engines/generators/coverage-gate.mjs';

const skillsOf = (domain, level) => ALL_SKILLS.filter(s => s.domain === domain && s.level === level);

/** Valid definitions that satisfy the gate of one level: need-many generators for each mandatory group, the first also naming every skill. */
function covering(domain, level, tag = 'g') {
  const skills = skillsOf(domain, level), band = skills[0].band, out = [];
  let n = 0;
  for (const req of mandatoryFor(domain, band)) {
    const type = req.any.find(t => CATALOG_TYPES.get(t).bands.includes(band));
    assert.ok(type, 'a type of ' + req.any.join('/') + ' is allowed in band ' + band);
    for (let i = 0; i < req.need; i++) out.push(validateDefinition({id: `${tag}.${domain}.${level}.${n++}`, activity_type: type, domains: [domain], bands: [band], skills: out.length ? [skills[0].id] : skills.map(s => s.id), kind: 'CONSTRUCTIVE', version: 1, capacity: 100, constitution_checks: ['U01'], owner: 'P-37'}));
  }
  return out;
}

test('an empty registry: all 168 levels are red and each lists what is missing', () => {
  const m = coverageMatrix([]);
  assert.equal(LEVELS.length, 24); assert.equal(DOMAINS.length, 7);
  assert.equal(m.levels.length, 168); assert.equal(m.totals.green, 0); assert.equal(m.totals.generators, 0);
  assert.equal(m.cells.length, 28); assert.ok(m.cells.every(c => c.levels === 6 && c.greenLevels === 0));
  for (const l of m.levels) {
    assert.equal(l.green, false);
    assert.equal(l.missingSkills.length, 3, l.domain + l.level);
    assert.equal(l.missingTypes.length, mandatoryFor(l.domain, l.band).length);
    assert.ok(l.missingTypes.every(t => t.have === 0 && t.need >= 1));
  }
  assert.equal(m.cells.find(c => c.domain === 'math' && c.band === 'A').skills, 18, '6 levels x 3 skills');
  assert.deepEqual(m.levels.find(l => l.domain === 'life' && l.level === 7).missingTypes.map(t => [t.any.join('|'), t.need]), [['situation', 2], ['choose_with_reason', 1], ['plan_builder', 1]]);
});

test('a level turns green when every skill and every mandatory type is covered, in every domain and band', () => {
  for (const domain of DOMAINS) for (const level of [1, 7, 13, 19]) {
    const gate = levelGate({domain, level, eligible: covering(domain, level)});
    assert.equal(gate.green, true, domain + ' ' + level + ' ' + JSON.stringify(gate.missingTypes) + gate.missingSkills);
    assert.deepEqual([gate.missingSkills, gate.missingTypes], [[], []]);
  }
});

test('take away any one generator and the level is red for exactly what it gave', () => {
  for (const [domain, level] of [['math', 8], ['life', 7], ['code', 14], ['ent', 20]]) {
    const all = covering(domain, level);
    for (let i = 0; i < all.length; i++) {
      const rest = all.filter((_, j) => j !== i);
      const gate = levelGate({domain, level, eligible: rest});
      assert.equal(gate.green, false, domain + level + ' without ' + all[i].activity_type);
      assert.ok(gate.missingTypes.some(t => t.any.includes(all[i].activity_type)) || gate.missingSkills.length > 0, 'the gap is named');
    }
  }
  // the skills: one generator with the right type but only two of the three skills leaves the third named
  const [only] = covering('math', 1);
  const partial = validateDefinition({...only, skills: only.skills.slice(0, 2)});
  assert.deepEqual(levelGate({domain: 'math', level: 1, eligible: [partial]}).missingSkills, ['math.L01.s3']);
});

test('"A or B" groups, and "x2": situation in life needs two different generators', () => {
  // ai needs train_model OR decision_tree_build
  const ai = covering('ai', 7);
  const trainIdx = ai.findIndex(g => g.activity_type === 'train_model' || g.activity_type === 'decision_tree_build');
  const alt = validateDefinition({...ai[trainIdx], id: 'alt.ai.tree', activity_type: ai[trainIdx].activity_type === 'train_model' ? 'decision_tree_build' : 'train_model'});
  const swapped = ai.map((g, i) => (i === trainIdx ? alt : g));
  assert.equal(levelGate({domain: 'ai', level: 7, eligible: swapped}).green, true, 'the other type of the group also satisfies it');
  // life: one situation generator is not enough
  const life = covering('life', 7), situations = life.filter(g => g.activity_type === 'situation');
  assert.equal(situations.length, 2);
  const oneSituation = life.filter(g => g !== situations[1]);
  const gate = levelGate({domain: 'life', level: 7, eligible: oneSituation});
  assert.deepEqual(gate.missingTypes, [{any: ['situation'], need: 2, have: 1}]);
  assert.equal(levelGate({domain: 'life', level: 7, eligible: life}).green, true);
  // the same generator listed twice is still one generator (the registry refuses a repeated id, so this is the only way to count two)
  assert.equal(levelGate({domain: 'life', level: 7, eligible: [...oneSituation, situations[0], situations[0]]}).green, false, 'the same generator listed again still counts once');
  assert.deepEqual(levelGate({domain: 'life', level: 7, eligible: [...oneSituation, situations[0]]}).missingTypes, [{any: ['situation'], need: 2, have: 1}]);
});

test('band and domain rules: a generator for another band, another domain or other levels does not count', () => {
  const [g] = covering('math', 1);
  assert.equal(levelGate({domain: 'math', level: 1, eligible: [g]}).green, true);
  for (const wrong of [{bands: ['B']}, {domains: ['code']}]) {
    const moved = {...g, ...wrong};
    assert.deepEqual(levelGate({domain: 'math', level: 1, eligible: [moved]}).missingTypes.length, 1, JSON.stringify(wrong) + ' does not count');
  }
  // band A math has only the tools group; level 7 (band B) also needs bar_model etc., so level 1's generator does not make level 7 green
  const l7 = levelGate({domain: 'math', level: 7, eligible: [g]});
  assert.equal(l7.green, false); assert.deepEqual(l7.missingSkills, skillsOf('math', 7).map(s => s.id));
  // a generator across two bands covers both levels when it names their skills
  const both = validateDefinition({...g, id: 'math.both', bands: ['A', 'B'], skills: [...skillsOf('math', 1), ...skillsOf('math', 7)].map(s => s.id)});
  assert.equal(levelGate({domain: 'math', level: 1, eligible: [both]}).green, true);
  assert.deepEqual(levelGate({domain: 'math', level: 7, eligible: [both]}).missingSkills, []);
  assert.throws(() => levelGate({domain: 'art', level: 1, eligible: []}), /invalid_level/);
  assert.throws(() => levelGate({domain: 'math', level: 25, eligible: []}), /invalid_level/);
  assert.throws(() => levelGate({domain: 'math', level: 0, eligible: []}), /invalid_level/);
  assert.deepEqual(BANDS, ['A', 'B', 'C', 'D']);
});

test('the matrix counts green levels, skills and missing types per domain and band', () => {
  const eligible = [...covering('math', 1), ...covering('math', 2, 'h')];
  const m = coverageMatrix(eligible);
  const cell = m.cells.find(c => c.domain === 'math' && c.band === 'A');
  assert.equal(cell.greenLevels, 2, 'levels 1 and 2 are covered; levels 3 to 6 name no generator');
  assert.equal(cell.skillsMissing, 12, 'levels 3 to 6, three skills each');
  assert.equal(m.totals.generators, eligible.length);
  assert.ok(m.totals.green >= 2);
  assert.equal(m.cells.filter(c => c.domain === 'code').every(c => c.greenLevels === 0), true);
});

test('assertBatchAllowed: a content batch for a red level is refused with the missing list; a green level is allowed', () => {
  const db = openDatabase(':memory:');
  try {
    const defs = loadDefinitions(covering('math', 1));
    const registry = createGeneratorRegistry({db, definitions: defs, audit: () => {}});
    let err;
    try { assertBatchAllowed(registry, {domain: 'math', level: 1}); } catch (e) { err = e; }
    assert.equal(err?.code, 'coverage_gate_red', 'nothing is enabled yet');
    assert.deepEqual(err.detail.missingSkills, skillsOf('math', 1).map(s => s.id)); assert.equal(err.detail.missingTypes.length, 1);
    // tested but not switched on, and switched on but never tested: still refused
    for (const d of defs) registry.recordPropertyRun(d.id, {version: 1, seeds: REQUIRED_SEEDS, passed: true});
    assert.throws(() => assertBatchAllowed(registry, {domain: 'math', level: 1}), /coverage_gate_red/);
    for (const d of defs) registry.setEnabled(d.id, true, {actor: 'u1', reason: 'tested and ready'});
    assert.equal(assertBatchAllowed(registry, {domain: 'math', level: 1}).green, true);
    // a later failed run or a new version closes the gate again
    registry.recordPropertyRun(defs[0].id, {version: 1, seeds: REQUIRED_SEEDS, passed: false});
    assert.throws(() => assertBatchAllowed(registry, {domain: 'math', level: 1}), /coverage_gate_red/);
    // another level of the same domain is not opened by this one
    assert.throws(() => assertBatchAllowed(registry, {domain: 'math', level: 2}), /coverage_gate_red/);
    for (const bad of [{domain: 'math', level: '1'}, {domain: 'math', level: 1.5}, {domain: 'math'}, {domain: '__proto__', level: 1}]) assert.throws(() => assertBatchAllowed(registry, bad), /invalid_level/, JSON.stringify(bad));
  } finally { db.close(); }
});

test('only enabled, tested generators reach the gate through the registry (disabled, untested, stale: not counted)', () => {
  const db = openDatabase(':memory:');
  try {
    const defs = loadDefinitions([...covering('math', 1), ...covering('math', 2, 'b')]);
    const registry = createGeneratorRegistry({db, definitions: defs, audit: () => {}});
    assert.equal(coverageMatrix(registry.eligible()).totals.green, 0);
    const [first] = defs;
    registry.recordPropertyRun(first.id, {version: 1, seeds: REQUIRED_SEEDS, passed: true});
    assert.equal(registry.eligible().length, 0, 'tested but off');
    registry.setEnabled(first.id, true, {actor: 'u1', reason: 'first one on'});
    assert.deepEqual(registry.eligible().map(d => d.id), [first.id]);
    assert.equal(coverageMatrix(registry.eligible()).totals.generators, 1);
  } finally { db.close(); }
});

test('where the kit asks for a type the catalog does not allow in that band, the gate skips that requirement and the list says where (G31)', () => {
  assert.deepEqual(unsatisfiable(), [{domain: 'eng', band: 'D', any: ['listen_choose']}, {domain: 'ct', band: 'A', any: ['argument_puzzle', 'logic_grid']}]);
  assert.ok(!mandatoryFor('eng', 'D').some(r => r.any.includes('listen_choose')));
  assert.ok(mandatoryFor('eng', 'C').some(r => r.any.includes('listen_choose')));
  assert.ok(!mandatoryFor('ct', 'A').some(r => r.any.includes('logic_grid')));
  // so every one of the 168 levels can turn green
  for (const domain of DOMAINS) for (const level of LEVELS) assert.equal(levelGate({domain, level, eligible: covering(domain, level)}).green, true, domain + level);
});

test('the CI job: exits 0 and writes the matrix; --require-green fails for a level that is not green; verify runs it', async () => {
  const {execFileSync, spawnSync} = await import('node:child_process');
  const {readFileSync} = await import('node:fs');
  const script = new URL('../scripts/verify-coverage.mjs', import.meta.url).pathname;
  const out = execFileSync(process.execPath, [script], {encoding: 'utf8'});
  assert.match(out, /COVERAGE GATE: 11 generators, 0 of 168 levels green by design, 2 requirements/);
  const report = JSON.parse(readFileSync(new URL('../docs/execution/evidence/coverage-gate-latest.json', import.meta.url), 'utf8'));
  assert.equal(report.levels, 168); assert.equal(report.cells.length, 28); assert.equal(report.redLevels.length, 168); assert.equal(report.unsatisfiableRequirements.length, 2);
  const red = spawnSync(process.execPath, [script, '--require-green', 'math:1,code:7'], {encoding: 'utf8'});
  assert.equal(red.status, 1); assert.match(red.stderr, /level math:1 is not green BY DESIGN/); assert.match(red.stderr, /level code:7 is not green/);
  const bad = spawnSync(process.execPath, [script, '--require-green', 'art:1'], {encoding: 'utf8'});
  assert.equal(bad.status, 1); assert.match(bad.stderr, /not a level/);
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.match(pkg.scripts.verify, /verify:coverage:check/, 'the existing CI verify step runs the coverage job in check mode');
  assert.equal(pkg.scripts['verify:coverage:check'], 'node scripts/verify-coverage.mjs --check');
  const check = spawnSync(process.execPath, [script, '--check'], {encoding: 'utf8'});
  assert.equal(check.status, 0, check.stderr + 'the committed matrix equals the generated one');
  assert.match(report.note, /DESIGN coverage/);
  assert.equal(pkg.scripts['verify:coverage'], 'node scripts/verify-coverage.mjs');
});

test('the types of a level are counted only from generators that name a skill of that level (a level 7 generator does not hold up level 8)', () => {
  const seven = covering('math', 7, 'k');
  assert.equal(levelGate({domain: 'math', level: 7, eligible: seven}).green, true);
  // the same generators serve level 8 for the type groups only if they also name a level 8 skill
  const g8 = levelGate({domain: 'math', level: 8, eligible: seven});
  assert.equal(g8.green, false); assert.equal(g8.missingTypes.length, mandatoryFor('math', 'B').length, 'no type counts for level 8');
  assert.deepEqual(g8.generators, []);
  // a generator with the right type that names only ONE skill of level 8 supplies the type, and the other two skills stay missing
  const one = validateDefinition({...seven[0], id: 'k.only.one', skills: [skillsOf('math', 8)[0].id]});
  const partial = levelGate({domain: 'math', level: 8, eligible: [one]});
  assert.deepEqual(partial.missingSkills, skillsOf('math', 8).slice(1).map(s => s.id));
  assert.ok(partial.missingTypes.length < mandatoryFor('math', 'B').length);
});

test('bands at the edges: a band A generator never counts for level 7, a band D one never for level 18, and levels 6, 12, 18, 24 work', () => {
  const a = covering('math', 1)[0];
  assert.equal(levelGate({domain: 'math', level: 7, eligible: [a]}).generators.length, 0, 'a band A generator does not count for level 7');
  assert.equal(levelGate({domain: 'math', level: 6, eligible: [a]}).generators.length, 0, 'it names no skill of level 6 either');
  for (const [domain, level] of [['math', 6], ['math', 12], ['code', 18], ['life', 24], ['ai', 13]]) assert.equal(levelGate({domain, level, eligible: covering(domain, level)}).green, true, domain + level);
  const d = covering('math', 24)[0];
  assert.equal(levelGate({domain: 'math', level: 18, eligible: [d]}).generators.length, 0, 'a band D generator does not count for band C');
});

test('assertBatchAllowed returns the generators it relied on, with their versions, so the batch can pin them', () => {
  const db = openDatabase(':memory:');
  try {
    const defs = loadDefinitions(covering('math', 1));
    const registry = createGeneratorRegistry({db, definitions: defs, audit: () => {}});
    for (const d of defs) { registry.recordPropertyRun(d.id, {version: 1, seeds: REQUIRED_SEEDS, passed: true}); registry.setEnabled(d.id, true, {actor: 'u1', reason: 'tested and ready'}); }
    const gate = assertBatchAllowed(registry, {domain: 'math', level: 1});
    assert.deepEqual(gate.generators, defs.map(d => ({id: d.id, version: 1})));
  } finally { db.close(); }
});
