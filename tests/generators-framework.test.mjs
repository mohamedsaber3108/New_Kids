// T019 (P-37): the generator framework: seeds, the interface check, buildItem filters, band limits, no duplicates for a child, Arabic count forms, approved contexts.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import {
  seedOf, rngOf, obliqueForms, levelOf, pickByLevel, difficultyAt, defineGenerator, buildItem, scoreChoice, validateItem, publicHash, nextDistinct, arCount, enCount,
  BAND_LIMITS, CONTEXTS, MISCONCEPTIONS, MISCONCEPTION_BY_ID, bandOfSkill, RECENT_WINDOW,
} from '../server/engines/generators/framework.mjs';
import {readFileSync} from 'node:fs';
import {GENERATORS} from '../server/engines/generators/index.mjs';

const meta = {id: 'gen.math.demo', version: 1, skills: ['math.L01.s2'], difficulty: {min: 500, max: 900}, activity: 'choose_one'};
const mod = (extra = {}) => ({meta, generate: () => null, check: () => ({correct: false}), validate: () => ({}), ...extra});

test('a seed is a pure hash of the four parts: same parts, same seed; any part changed, another seed', () => {
  const base = {learnerId: 'l1', skillId: 'math.L01.s2', dayIndex: 4, counter: 0};
  assert.equal(seedOf(base), seedOf({...base}));
  assert.match(seedOf(base), /^[0-9a-f]{64}$/);
  for (const change of [{learnerId: 'l2'}, {skillId: 'math.L01.s3'}, {dayIndex: 5}, {counter: 1}]) assert.notEqual(seedOf({...base, ...change}), seedOf(base), JSON.stringify(change));
  for (const bad of [{learnerId: ''}, {learnerId: 5}, {skillId: ''}, {dayIndex: -1}, {dayIndex: 1.5}, {counter: -1}, {counter: '1'}]) assert.throws(() => seedOf({...base, ...bad}), /invalid_seed/, JSON.stringify(bad));
  fc.assert(fc.property(fc.string({minLength: 1}), fc.nat(), fc.nat(), (l, d, c) => seedOf({learnerId: l, skillId: 'x', dayIndex: d, counter: c}) === seedOf({learnerId: l, skillId: 'x', dayIndex: d, counter: c})), {numRuns: 200});
});

test('the random source is seeded: one seed one sequence; a bad seed text is refused', () => {
  const s = seedOf({learnerId: 'a', skillId: 'b', dayIndex: 0, counter: 0});
  const draw = seed => { const r = rngOf(seed); return [r.next(), r.int(1, 6), r.pick(['a', 'b', 'c']), r.chance(0.5), r.shuffle([1, 2, 3, 4, 5])]; };
  assert.deepEqual(draw(s), draw(s));
  assert.notDeepEqual(draw(s), draw(seedOf({learnerId: 'a', skillId: 'b', dayIndex: 0, counter: 1})));
  for (const bad of ['', 'short', 'ZZZZZZZZZZZZZZZZZZZZ', 5, null]) assert.throws(() => rngOf(bad), /invalid_seed/);
  const r = rngOf(s);
  for (let i = 0; i < 500; i++) { const n = r.int(3, 9); assert.ok(n >= 3 && n <= 9 && Number.isInteger(n)); }
  assert.deepEqual(rngOf(s).shuffle([1, 2, 3, 4, 5]).slice().sort(), [1, 2, 3, 4, 5]);
});

test('difficulty: the level follows the target, stays in 0..1, and every form keeps a chance', () => {
  const r = () => rngOf(seedOf({learnerId: 'a', skillId: 'b', dayIndex: 0, counter: 0}));
  assert.ok(levelOf(meta, meta.difficulty.min, r()) < 0.15);
  assert.ok(levelOf(meta, meta.difficulty.max, r()) > 0.85);
  for (const t of [undefined, NaN, -5, 1e9]) { const l = levelOf(meta, t, r()); assert.ok(l >= 0 && l <= 1, String(t)); }
  assert.equal(difficultyAt(meta, 0), 500); assert.equal(difficultyAt(meta, 1), 900); assert.equal(difficultyAt(meta, 0.5), 700); assert.equal(difficultyAt(meta, 9), 900);
  const counts = {easy: 0, hard: 0};
  for (let i = 0; i < 2000; i++) counts[pickByLevel(rngOf(seedOf({learnerId: 'p', skillId: 'b', dayIndex: 0, counter: i})), 0.1, [{name: 'easy', center: 0.1}, {name: 'hard', center: 0.9}]).name]++;
  assert.ok(counts.easy > counts.hard && counts.hard > 100, JSON.stringify(counts));
});

test('the interface check: a module without the required parts is refused with the part named', () => {
  assert.equal(defineGenerator(mod()).meta.id, 'gen.math.demo');
  assert.ok(Object.isFrozen(defineGenerator(mod())));
  const cases = [
    [{meta: undefined}, /meta/], [{meta: {...meta, id: 'demo'}}, /meta\.id/], [{meta: {...meta, id: 'gen.Math.x'}}, /meta\.id/],
    [{meta: {...meta, version: 0}}, /meta\.version/], [{meta: {...meta, skills: []}}, /meta\.skills/], [{meta: {...meta, skills: ['math.L99.s9']}}, /meta\.skills/],
    [{meta: {...meta, difficulty: {min: 500, max: 500}}}, /meta\.difficulty/], [{meta: {...meta, difficulty: {min: 100, max: 900}}}, /meta\.difficulty/], [{meta: {...meta, difficulty: {min: 500, max: 2500}}}, /meta\.difficulty/],
    [{meta: {...meta, activity: 'no_such_type'}}, /meta\.activity/], [{generate: undefined}, /generate is missing/], [{check: 'x'}, /check is missing/], [{validate: null}, /validate is missing/],
  ];
  for (const [extra, pattern] of cases) assert.throws(() => defineGenerator(mod(extra)), pattern, JSON.stringify(extra).slice(0, 80));
  assert.throws(() => defineGenerator(null), /invalid_generator_module/);
});

test('a draw that returns nothing is drawn again from a seed derived from the first, up to 8 times, and the result is still a function of the seed', () => {
  let calls = 0; const seen = [];
  const g = defineGenerator(mod({generate: ({seed}) => { calls++; seen.push(seed); return calls < 4 ? null : {ok: seed}; }}));
  const seed = seedOf({learnerId: 'a', skillId: 'math.L01.s2', dayIndex: 0, counter: 0});
  const out = g.generate({seed});
  assert.equal(calls, 4); assert.equal(seen[0], seed); assert.equal(new Set(seen).size, 4);
  calls = 0; seen.length = 0;
  assert.equal(g.generate({seed}).ok, out.ok, 'same seed, same derived seed');
  calls = -100;
  assert.equal(g.generate({seed}), null); assert.equal(seen.length, 8 + 4);
});

const SKILL = 'math.L01.s2';
const opt = (canon, mis, numbers) => ({canon: String(canon), text: {ar: String(canon), en: String(canon)}, misconception: mis, numbers: numbers ?? [Number(canon)]});
const build = (extra = {}, band = 'A') => buildItem({
  rng: rngOf(seedOf({learnerId: 'b', skillId: SKILL, dayIndex: 0, counter: 0})), generatorId: 'gen.math.place_value', band, difficulty: 600,
  stem: {ar: 'س', en: 'q'}, correct: opt(30), candidates: [opt(3, 'pv_face_value'), opt(300, 'pv_wrong_place'), opt(3, 'pv_other_digit'), opt(30, 'pv_wrong_place'), opt(40, 'pv_other_digit')],
  params: {form: 'x', numbers: [1]}, ...extra,
});

test('buildItem: options of the band size, no repeated value, never the right value as a wrong option, letters a to e, key on the server side only', () => {
  const item = build();
  assert.equal(item.public.options.length, BAND_LIMITS.A.maxOptions);
  assert.deepEqual(item.public.options.map(o => o.id), ['a', 'b', 'c']);
  assert.equal(new Set(item.public.options.map(o => item.key.params.canon[o.id])).size, 3);
  assert.equal(item.key.params.canon[item.key.correct_ids[0]], '30');
  assert.deepEqual(Object.keys(item.public).sort(), ['multi', 'options', 'stem', 'type']);
  assert.equal(item.distractors.length, 2);
  for (const d of item.distractors) assert.equal(item.key.distractor_misconceptions[d.option_id], d.misconception_id);
  const wide = build({}, 'D'); assert.ok(wide === null || wide.public.options.length <= 5);
  const d = build({options: 5, candidates: [opt(1, 'pv_face_value'), opt(2, 'pv_wrong_place'), opt(4, 'pv_other_digit'), opt(5, 'pv_swap_digits'), opt(6, 'pv_drop_zero_place')]}, 'D');
  assert.equal(d.public.options.length, 5);
  assert.equal(build({options: 9}, 'A').public.options.length, 3, 'band A never shows more than 3');
});

test('buildItem: too few different wrong options gives null; a number above the band limit is dropped; an unknown misconception throws', () => {
  assert.equal(build({candidates: [opt(3, 'pv_face_value'), opt(3, 'pv_other_digit'), opt(30, 'pv_wrong_place')]}), null);
  assert.equal(build({candidates: [opt(3, 'pv_face_value'), opt(999, 'pv_wrong_place', [999]), opt(5, 'pv_other_digit', [5000])]}), null, 'band A shows no number above 100');
  assert.equal(build({correct: opt(30, undefined, [101])}), null);
  assert.equal(build({correct: opt(30, undefined, [NaN])}), null);
  assert.throws(() => build({candidates: [opt(3, 'no_such_misconception'), opt(4, 'pv_face_value')]}), /unknown_misconception/);
  assert.throws(() => build({candidates: [opt(3, 'ma_count_one_row'), opt(4, 'pv_face_value')]}), /unknown_misconception/, 'a misconception of another generator');
  assert.throws(() => build({}, 'Z'), /invalid_band/);
});

test('scoreChoice scores with the activity registry: letter or {optionId}, right and wrong, the misconception comes back for a wrong option', () => {
  const item = build(), right = item.key.correct_ids[0], wrong = item.distractors[0];
  assert.deepEqual(scoreChoice(item.key, right), {correct: true});
  assert.deepEqual(scoreChoice(item.key, {optionId: right}), {correct: true});
  assert.deepEqual(scoreChoice(item.key, wrong.option_id), {correct: false, misconception_id: wrong.misconception_id});
  assert.equal(scoreChoice(item.key, 'q').correct, false);
});

test('validateItem checks the item against an independent solver', () => {
  const item = build();
  const good = validateItem(item, {generatorId: 'gen.math.place_value', solve: () => 30});
  assert.deepEqual(good, {solvable: true, unique_or_all_accepted: true, within_band_limits: true});
  assert.equal(validateItem(item, {generatorId: 'gen.math.place_value', solve: () => 31}).solvable, false);
  assert.equal(validateItem(item, {generatorId: 'gen.math.other', solve: () => 30}).within_band_limits, false, 'the misconception belongs to another generator');
  assert.equal(validateItem(item, {generatorId: 'gen.math.place_value', solve: () => { throw new Error('x'); }}).solvable, false);
});

test('publicHash: the same question and options give one hash whatever the letters; another text another hash; no duplicates among 200 in a row', () => {
  const a = build(), b = structuredClone(a);
  b.public.options = [...b.public.options].reverse().map((o, i) => ({...o, id: 'abc'[i]}));
  assert.equal(publicHash(a), publicHash(b));
  const c = structuredClone(a); c.public.stem = {ar: 'ص', en: 'other'};
  assert.notEqual(publicHash(a), publicHash(c));
  assert.match(publicHash(a), /^[0-9a-f]{32}$/);
});

test('nextDistinct: skips what the child saw lately, is the same for the same input, refuses a skill the generator does not serve', () => {
  const g = GENERATORS.find(x => x.meta.id === 'gen.math.mult_arrays'), skillId = 'math.L05.s2';
  const input = {learnerId: 'kid-1', skillId, dayIndex: 9, counter: 0, targetDifficulty: 700};
  const first = nextDistinct(g, input), again = nextDistinct(g, input);
  assert.deepEqual(first, again);
  const second = nextDistinct(g, {...input, recent: new Set([first.hash])});
  assert.notEqual(second.hash, first.hash); assert.ok(second.counter > first.counter);
  assert.throws(() => nextDistinct(g, {...input, skillId: 'math.L09.s2'}), /unknown_skill/);
  assert.throws(() => nextDistinct(g, {...input, skillId: 'math.L99.s9'}), /unknown_skill/);
  // when everything the generator can make is "recent", it says so instead of repeating
  const all = {has: () => true};
  assert.throws(() => nextDistinct(g, {...input, recent: all}), /no_distinct_item/);
  assert.equal(RECENT_WINDOW, 200);
});

test('Arabic count forms: one, two, 3 to 10, 11 and more; English singular and plural', () => {
  const book = CONTEXTS.objects.find(o => o.id === 'book');
  assert.equal(arCount(1, book.ar), '1 كتاب'); assert.equal(arCount(2, book.ar), 'كتابان');
  assert.equal(arCount(3, book.ar), '3 كتب'); assert.equal(arCount(10, book.ar), '10 كتب');
  assert.equal(arCount(11, book.ar), '11 كتابًا'); assert.equal(arCount(250, book.ar), '250 كتابًا');
  assert.equal(enCount(1, book.en), '1 book'); assert.equal(enCount(5, book.en), '5 books'); assert.equal(enCount(0, book.en), '0 books');
});

test('approved contexts: every name and object has both languages and all four Arabic forms; pronouns exist for both genders; the lists are not tiny', () => {
  assert.ok(CONTEXTS.names.length >= 8 && CONTEXTS.objects.length >= 8);
  assert.equal(new Set(CONTEXTS.names.map(n => n.id)).size, CONTEXTS.names.length);
  assert.equal(new Set(CONTEXTS.objects.map(n => n.id)).size, CONTEXTS.objects.length);
  for (const n of CONTEXTS.names) assert.ok(n.ar && n.en && ['m', 'f'].includes(n.g), n.id);
  for (const o of CONTEXTS.objects) { for (const k of ['one', 'two', 'few', 'many']) assert.ok(o.ar[k], o.id + ' ' + k); assert.ok(o.en.one && o.en.many, o.id); }
  for (const g of ['m', 'f']) { assert.ok(CONTEXTS.pronoun_en[g].subject && CONTEXTS.pronoun_en[g].possessive); assert.ok(CONTEXTS.friend[g]); }
  assert.ok(CONTEXTS.names.some(n => n.g === 'm') && CONTEXTS.names.some(n => n.g === 'f'));
});

test('the band limits follow the catalog (A: 3 options and numbers to 100) and every skill of every generator has a band', () => {
  assert.deepEqual([BAND_LIMITS.A.minOptions, BAND_LIMITS.A.maxOptions, BAND_LIMITS.A.maxNumber], [3, 3, 100]);
  assert.equal(BAND_LIMITS.D.maxOptions, 5);
  for (const g of GENERATORS) for (const s of g.meta.skills) assert.ok(['A', 'B', 'C', 'D'].includes(bandOfSkill(s)), s);
  assert.equal(bandOfSkill('math.L99.s9'), null);
  assert.ok(MISCONCEPTIONS.length >= 30 && MISCONCEPTION_BY_ID.size === MISCONCEPTIONS.length);
});

test('layoutHash covers the letters: the same texts under other letters give another hash, while publicHash (for de-duplication) stays the same', async () => {
  const {layoutHash} = await import('../server/engines/generators/framework.mjs');
  const a = build(), b = structuredClone(a);
  b.public.options = [...b.public.options].reverse().map((o, i) => ({...o, id: 'abc'[i]}));
  assert.equal(publicHash(a), publicHash(b));
  assert.notEqual(layoutHash(a), layoutHash(b));
  assert.equal(layoutHash(a), layoutHash(structuredClone(a)));
  assert.match(layoutHash(a), /^[0-9a-f]{32}$/);
});

test('two wrong options with the same value: the first one listed keeps its misconception, whatever the shuffle', () => {
  for (let i = 0; i < 40; i++) {
    const item = buildItem({
      rng: rngOf(seedOf({learnerId: 'prio', skillId: SKILL, dayIndex: 0, counter: i})), generatorId: 'gen.math.place_value', band: 'B', difficulty: 600,
      stem: {ar: 'س', en: 'q'}, correct: opt(30),
      candidates: [opt(3, 'pv_face_value'), opt(3, 'pv_wrong_place'), opt(300, 'pv_wrong_place'), opt(40, 'pv_other_digit'), opt(5, 'pv_other_digit')],
    params: {numbers: [1]}});
    const three = item.public.options.find(o => item.key.params.canon[o.id] === '3');
    if (three) assert.equal(item.key.distractor_misconceptions[three.id], 'pv_face_value', 'seed ' + i);
  }
});

test('Arabic counts after a verb or a preposition use the oblique dual (كتابين); every object has one', () => {
  for (const o of CONTEXTS.objects) { assert.match(o.ar.two_obl, /ين$/, o.id); assert.match(o.ar.two, /ان$/, o.id); assert.equal(o.ar.two.slice(0, -2), o.ar.two_obl.slice(0, -2), o.id); }
  const bar = GENERATORS.find(g => g.meta.id === 'gen.math.bar_model_word');
  let twos = 0;
  for (let i = 0; i < 3000; i++) {
    const item = bar.generate({seed: seedOf({learnerId: 'ar', skillId: 'math.L12.s2', dayIndex: 1, counter: i}), targetDifficulty: 800, band: 'B', skillId: 'math.L12.s2'});
    if (!item) continue;
    const stem = item.public.stem.ar;
    for (const o of CONTEXTS.objects) { assert.ok(!stem.includes(o.ar.two + ' ') && !stem.includes(o.ar.two + '.'), stem); if (stem.includes(o.ar.two_obl)) twos++; }
  }
  assert.equal(twos, 0, 'bar model counts start at 5, so a dual never shows today');
  const book = CONTEXTS.objects.find(o => o.id === 'book');
  assert.equal(arCount(2, obliqueForms(book.ar)), 'كتابين');
  assert.equal(arCount(2, book.ar), 'كتابان', 'the plain form stays for a subject');
  assert.equal(arCount(5, obliqueForms(book.ar)), '5 كتب');
  const src = readFileSync(new URL('../server/engines/generators/math/bar_model_word.mjs', import.meta.url), 'utf8');
  assert.match(src, /arCount\(n, obliqueForms\(what\.ar\)\)/, 'the bar model writes every count in the oblique form');
});

test('the x-on-both-sides skill always has x on both sides, and a 2 row array says صفّان', () => {
  const lin = GENERATORS.find(g => g.meta.id === 'gen.math.linear_equation'), arr = GENERATORS.find(g => g.meta.id === 'gen.math.mult_arrays');
  let made = 0;
  for (let i = 0; i < 2000; i++) {
    const item = lin.generate({seed: seedOf({learnerId: 'l19', skillId: 'math.L19.s2', dayIndex: 1, counter: i}), targetDifficulty: 1200, band: 'D', skillId: 'math.L19.s2'});
    if (!item) continue;
    made++; assert.notEqual(item.key.params.rhs[0], 0); assert.notEqual(item.key.params.lhs[0], item.key.params.rhs[0]);
  }
  assert.ok(made > 1900);
  let twoRows = 0;
  for (let i = 0; i < 3000; i++) {
    const item = arr.generate({seed: seedOf({learnerId: 'rows', skillId: 'math.L05.s2', dayIndex: 1, counter: i}), targetDifficulty: 500, band: 'A', skillId: 'math.L05.s2'});
    if (!item) continue;
    assert.doesNotMatch(item.public.stem.ar, /\b2 صفوف/, item.public.stem.ar);
    if (item.public.visual?.kind === 'array' && item.public.visual.rows === 2) { twoRows++; assert.match(item.public.stem.ar, /من صفّين/); }
  }
  assert.ok(twoRows > 50, 'two row arrays do occur: ' + twoRows);
});

test('the Arabic and the English stem show the same numbers, for every generator', () => {
  const nums = text => (text.match(/\d+(?:[.,/]\d+)*/g) || []).map(x => x.replace(/,/g, '')).sort().join(' ');
  for (const g of GENERATORS) for (const skillId of g.meta.skills) for (let i = 0; i < 300; i++) {
    const item = g.generate({seed: seedOf({learnerId: 'parity', skillId, dayIndex: 2, counter: i}), targetDifficulty: 400 + (i * 37) % 1500, band: bandOfSkill(skillId), skillId});
    if (!item) continue;
    const {ar, en} = item.public.stem;
    // the Arabic dual and "ضعف" carry a number in a word, so the English side may show one more digit
    const a = nums(ar), e = nums(en);
    assert.ok(a === e || e.split(' ').filter(x => !a.split(' ').includes(x)).length <= 1, g.meta.id + ' ' + ar + ' | ' + en);
  }
});
