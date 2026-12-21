// T019 (P-37): the 8 math generators. Each one passes the property run of 10,000 seeds (valid, solvable, one right option, band limits, reproducible,
// no key in the public item, every wrong option from a named misconception, the whole difficulty range, 200 different items in a row).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import fc from 'fast-check';
import {GENERATORS as ALL_GENERATORS, GENERATOR_BY_ID, generatorsForSkill} from '../server/engines/generators/index.mjs';
import {runProperties, targetFor} from '../server/engines/generators/property-run.mjs';
import {seedOf, bandOfSkill, publicHash, MISCONCEPTION_BY_ID, BAND_LIMITS} from '../server/engines/generators/framework.mjs';
import {GENERATOR_DEFINITIONS} from '../server/engines/generators/definitions.mjs';
import {REQUIRED_SEEDS} from '../server/engines/generators/generator-registry.mjs';
import {activityType} from '../server/engines/activities/registry.mjs';

const GENERATORS = ALL_GENERATORS.filter(g => g.meta.id.startsWith('gen.math.'));
const mk = (g, i, skillId = g.meta.skills[0], target) => {
  const seed = seedOf({learnerId: 'l-test', skillId, dayIndex: 5, counter: i});
  return {seed, skillId, item: g.generate({seed, targetDifficulty: target ?? targetFor(g.meta, i), band: bandOfSkill(skillId), skillId})};
};

test('there are 8 math generators, and their registry rows come from their own meta', () => {
  assert.equal(GENERATORS.length, 8);
  assert.deepEqual(GENERATORS.map(g => g.meta.id).sort(), GENERATOR_DEFINITIONS.filter(d => d.id.startsWith('gen.math.')).map(d => d.id).sort());
  for (const d of GENERATOR_DEFINITIONS.filter(x => x.id.startsWith('gen.math.'))) {
    const g = GENERATOR_BY_ID.get(d.id);
    assert.deepEqual([d.version, d.skills, d.activity_type, d.kind], [g.meta.version, g.meta.skills, 'choose_one', 'CONSTRUCTIVE'], d.id);
  }
  assert.deepEqual(generatorsForSkill('math.L09.s2').map(g => g.meta.id), ['gen.math.fraction_compare']);
  assert.deepEqual(generatorsForSkill('math.L99.s9'), []);
});

for (const g of GENERATORS) {
  test(g.meta.id + ': the property run of ' + REQUIRED_SEEDS + ' seeds passes', () => {
    const r = runProperties(g, {seeds: REQUIRED_SEEDS});
    assert.deepEqual(r.failures, [], JSON.stringify(r.failures.slice(0, 3)));
    assert.equal(r.passed, true);
    assert.equal(r.seeds, REQUIRED_SEEDS);
    assert.ok(r.nulls <= REQUIRED_SEEDS * 0.005, 'empty draws: ' + r.nulls);
    assert.ok(r.made >= REQUIRED_SEEDS * 0.995);
    for (const [k, n] of Object.entries(r.distinct)) assert.equal(n, 200, k);
    assert.equal(Object.keys(r.distinct).length, g.meta.skills.length * 2);
  });

  test(g.meta.id + ': the public item is a valid choose_one with no key, and the same seed gives the same item', () => {
    let empties = 0;
    for (const skillId of g.meta.skills) for (let i = 0; i < 300; i++) {
      const {item, seed} = mk(g, i, skillId);
      if (!item) { empties++; continue; } // a rare empty draw: the server draws again from the next counter
      assert.equal(activityType('choose_one').validatePayload(item.public), true);
      assert.deepEqual(Object.keys(item.public).sort(), ['multi', 'options', 'stem', 'type'].concat(item.public.visual ? ['visual'] : []).sort());
      const text = JSON.stringify(item.public);
      assert.doesNotMatch(text, /misconception|correct|canon|seed|params|distractor/i);
      assert.ok(!text.includes(seed));
      const limits = BAND_LIMITS[bandOfSkill(skillId)];
      assert.ok(item.public.options.length >= limits.minOptions && item.public.options.length <= limits.maxOptions);
      assert.deepEqual(JSON.stringify(g.generate({seed, targetDifficulty: targetFor(g.meta, i), band: bandOfSkill(skillId), skillId})), JSON.stringify(item));
      for (const o of item.public.options) assert.ok(o.text.ar && o.text.en);
      assert.ok(item.public.stem.ar && item.public.stem.en);
    }
    assert.ok(empties <= g.meta.skills.length * 300 * 0.01, 'empty draws ' + empties);
  });

  test(g.meta.id + ': every wrong option names a real misconception of this generator; the right option scores right; any other letter scores wrong with its misconception', () => {
    for (const skillId of g.meta.skills) for (let i = 0; i < 200; i++) {
      const {item} = mk(g, i, skillId);
      if (!item) continue;
      const right = item.key.correct_ids[0];
      assert.deepEqual(g.check(item.key, right), {correct: true});
      assert.equal(item.distractors.length, item.public.options.length - 1);
      for (const d of item.distractors) {
        const m = MISCONCEPTION_BY_ID.get(d.misconception_id);
        assert.ok(m && m.generator === g.meta.id && m.ar && m.en, d.misconception_id);
        assert.deepEqual(g.check(item.key, d.option_id), {correct: false, misconception_id: d.misconception_id});
      }
      assert.equal(g.check(item.key, 'z').correct, false);
    }
  });

  test(g.meta.id + ': validate rejects a tampered item (wrong key, repeated option, leaked word)', () => {
    const item = [3, 4, 5, 6].map(i => mk(g, i).item).find(Boolean);
    assert.deepEqual(g.validate(item), {solvable: true, unique_or_all_accepted: true, within_band_limits: true});
    const wrongId = item.public.options.find(o => o.id !== item.key.correct_ids[0]).id;
    const moved = structuredClone(item); moved.key.correct_ids = [wrongId];
    assert.equal(g.validate(moved).solvable, false);
    const twin = structuredClone(item); const [a, b] = twin.public.options; twin.key.params.canon[b.id] = twin.key.params.canon[a.id];
    assert.equal(g.validate(twin).unique_or_all_accepted, false);
    const leak = structuredClone(item); leak.public.stem = {...leak.public.stem, en: leak.public.stem.en + ' (correct answer)'};
    assert.equal(g.validate(leak).within_band_limits, false);
    assert.equal(g.validate({}).solvable, false);
  });

  test(g.meta.id + ': validate catches a stem or a picture that disagrees with the numbers the item was built from (mutation)', () => {
    let tried = 0;
    for (let i = 0; i < 40; i++) {
      const {item} = mk(g, i);
      if (!item) continue;
      const stemNumber = /\d+/;
      for (const lang of ['en', 'ar']) {
        if (!stemNumber.test(item.public.stem[lang])) continue;
        const m = structuredClone(item); m.public.stem[lang] = m.public.stem[lang].replace(stemNumber, d => String(Number(d) + 7777));
        assert.equal(g.validate(m).within_band_limits, false, lang + ' stem: ' + item.public.stem[lang]); tried++;
      }
      if (item.public.visual) {
        const m = structuredClone(item); let done = false;
        const bump = o => { for (const k of Object.keys(o)) { if (done) return; if (typeof o[k] === 'number') { o[k] += 7777; done = true; } else if (o[k] && typeof o[k] === 'object') bump(o[k]); } };
        bump(m.public.visual);
        if (done) { assert.equal(g.validate(m).within_band_limits, false, 'picture ' + JSON.stringify(item.public.visual)); tried++; }
      }
      assert.deepEqual(g.validate(item), {solvable: true, unique_or_all_accepted: true, within_band_limits: true});
    }
    assert.ok(tried >= 40, 'mutations tried: ' + tried);
  });

  test(g.meta.id + ': the difficulty follows the target and the whole range is reached', () => {
    const lows = [], highs = [];
    for (let i = 0; i < 400; i++) { lows.push(mk(g, i, g.meta.skills[0], g.meta.difficulty.min).item.difficulty); highs.push(mk(g, i, g.meta.skills[0], g.meta.difficulty.max).item.difficulty); }
    const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
    assert.ok(mean(highs) > mean(lows) + (g.meta.difficulty.max - g.meta.difficulty.min) * 0.25, g.meta.id + ' ' + mean(lows) + ' ' + mean(highs));
    for (const d of [...lows, ...highs]) assert.ok(d >= g.meta.difficulty.min && d <= g.meta.difficulty.max);
  });

  test(g.meta.id + ': fast-check, any seed text of 64 hex digits gives a valid item or an empty draw, never an exception', () => {
    fc.assert(fc.property(fc.stringMatching(/^[0-9a-f]{64}$/), fc.integer({min: 400, max: 2000}), (seed, target) => {
      for (const skillId of g.meta.skills) {
        const item = g.generate({seed, targetDifficulty: target, band: bandOfSkill(skillId), skillId});
        if (item === null) continue;
        const v = g.validate(item);
        if (!(v.solvable && v.unique_or_all_accepted && v.within_band_limits)) return false;
        if (item.difficulty < g.meta.difficulty.min || item.difficulty > g.meta.difficulty.max) return false;
      }
      return true;
    }), {numRuns: 400});
  });
}

test('golden: the first items of a fixed seed do not change between releases (a changed generator needs a new version)', () => {
  const lines = GENERATORS.map(g => g.meta.id + ' ' + [0, 1, 2].map(i => publicHash(mk(g, i, g.meta.skills[0], g.meta.difficulty.min + 100).item)).join(' '));
  const digest = createHash('sha256').update(lines.join('\n')).digest('hex');
  assert.equal(digest, GOLDEN, 'the 8 generators changed their output for the same seed; bump meta.version and update the digest on purpose');
});

test('the generator code uses no Math.random, no eval and no model name', () => {
  const dir = new URL('../server/engines/generators/', import.meta.url);
  const files = [...readdirSync(new URL('math/', dir)).map(f => 'math/' + f), 'framework.mjs', 'property-run.mjs', 'index.mjs'];
  for (const f of files) {
    const src = readFileSync(new URL(f, dir), 'utf8').replace(/\/\/.*$/gm, '');
    assert.doesNotMatch(src, /Math\.random|\beval\s*\(|new Function|crypto\.randomInt|randomBytes|Date\.now/, f);
    assert.doesNotMatch(src, /gpt-|claude|gemini|llama|mistral|openai\b/i, f);
  }
});

test('every misconception names an existing generator and has text in both languages; every generator uses at least 3', () => {
  const items = JSON.parse(readFileSync(new URL('../server/content/misconceptions.json', import.meta.url), 'utf8')).items;
  assert.equal(new Set(items.map(m => m.id)).size, items.length);
  for (const m of items) { assert.ok(GENERATOR_BY_ID.has(m.generator), m.id); assert.ok(m.ar.length > 10 && m.en.length > 10, m.id); }
  for (const g of GENERATORS) assert.ok(items.filter(m => m.generator === g.meta.id).length >= 3, g.meta.id);
});

test('scripts/record-generator-runs.mjs --dry runs every generator (8 math and 3 code), prints PASS for all and writes nothing; without a database file it refuses', async () => {
  const {spawnSync} = await import('node:child_process');
  const script = new URL('../scripts/record-generator-runs.mjs', import.meta.url).pathname;
  const dry = spawnSync(process.execPath, [script, '--dry'], {encoding: 'utf8'});
  assert.equal(dry.status, 0, dry.stderr);
  assert.equal((dry.stdout.match(/: PASS \(/g) || []).length, 11);
  assert.match(dry.stdout, /ALL 11 GENERATORS PASS \(dry run, nothing written\)/);
  const none = spawnSync(process.execPath, [script], {encoding: 'utf8', env: {...process.env, DB_FILE: '/nonexistent/dir/none.db'}});
  assert.equal(none.status, 1); assert.match(none.stderr, /database file must exist/);
});

const GOLDEN = '3628afd38432133813b4612d8e26d377750cb6a8560c4956ba986aa79028f48c';
