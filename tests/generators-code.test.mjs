// T020 (P-38): the three coding generators. Each passes the property run of 10,000 seeds; the maze proves its concept is needed, predict_output is solved by two
// different interpreters, and debug_fix breaks the tests before the fix, repairs them after it, and fails them for every wrong fix.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {createHash} from 'node:crypto';
import fc from 'fast-check';
import {GENERATORS, GENERATOR_BY_ID, generatorsForSkill} from '../server/engines/generators/index.mjs';
import {runProperties} from '../server/engines/generators/property-run.mjs';
import {seedOf, bandOfSkill, publicHash, layoutHash, MISCONCEPTION_BY_ID} from '../server/engines/generators/framework.mjs';
import {REQUIRED_SEEDS} from '../server/engines/generators/generator-registry.mjs';
import {GENERATOR_DEFINITIONS} from '../server/engines/generators/definitions.mjs';
import {activityType, assertNoKeys} from '../server/engines/activities/registry.mjs';
import {run, runStack, sizeOf, gridOf, DIR_LETTER, F, L, R} from '../server/engines/generators/code/blocks.mjs';
import {minBlocks, shortestSteps} from '../server/engines/generators/code/search.mjs';
import {applyGrid, applyText} from '../server/engines/generators/code/debug_fix.mjs';
import {runAsJavaScript, render} from '../server/engines/generators/code/pseudo.mjs';

const CODE = GENERATORS.filter(g => g.meta.id.startsWith('gen.code.'));
const mk = (g, i, skillId = g.meta.skills[0], target) => {
  const seed = seedOf({learnerId: 'l-code', skillId, dayIndex: 5, counter: i});
  return {seed, skillId, item: g.generate({seed, targetDifficulty: target ?? 400 + ((i * 7919) % 1001), band: bandOfSkill(skillId), skillId})};
};
const safeJs = ast => { try { return runAsJavaScript(ast).join('\n'); } catch { return null; } };
const GEN = id => GENERATOR_BY_ID.get(id);
const MAZE = GEN('gen.code.maze'), PREDICT = GEN('gen.code.predict_output'), DEBUG = GEN('gen.code.debug_fix');

test('three coding generators exist, are named like the spec, and their registry rows come from their own meta (owner P-38, domain code)', () => {
  assert.equal(CODE.length, 3);
  assert.deepEqual(CODE.map(g => g.meta.id).sort(), ['gen.code.debug_fix', 'gen.code.maze', 'gen.code.predict_output']);
  for (const g of CODE) {
    const d = GENERATOR_DEFINITIONS.find(x => x.id === g.meta.id);
    assert.deepEqual([d.domains, d.owner, d.kind, d.version, d.skills], [['code'], 'P-38', 'CONSTRUCTIVE', g.meta.version, g.meta.skills], g.meta.id);
    assert.deepEqual(d.bands, [...new Set(g.meta.skills.map(bandOfSkill))].sort());
  }
  assert.deepEqual([MAZE.meta.activity, MAZE.meta.playable, PREDICT.meta.activity, PREDICT.meta.playable, DEBUG.meta.activity, DEBUG.meta.playable], ['maze_program', false, 'predict_output', true, 'choose_one', true]);
  assert.deepEqual(generatorsForSkill('code.L02.s2').map(g => g.meta.id), ['gen.code.maze']);
  assert.deepEqual(generatorsForSkill('code.L19.s2').map(g => g.meta.id).sort(), ['gen.code.debug_fix', 'gen.code.predict_output']);
});

for (const g of CODE) {
  test(g.meta.id + ': the property run of ' + REQUIRED_SEEDS + ' seeds passes (valid, tests, no key, same seed same item, difficulty range, 200 different items in a row)', () => {
    const r = runProperties(g, {seeds: REQUIRED_SEEDS});
    assert.deepEqual(r.failures, [], JSON.stringify(r.failures.slice(0, 2)));
    assert.equal(r.passed, true);
    assert.ok(r.nulls <= REQUIRED_SEEDS * 0.005, 'empty draws ' + r.nulls);
    for (const [k, n] of Object.entries(r.distinct)) assert.equal(n, 200, k);
    assert.equal(Object.keys(r.distinct).length, g.meta.skills.length * 2);
  });

  test(g.meta.id + ': the same seed gives the same item, another seed another item, and the public item holds no key', () => {
    const hashes = new Set();
    for (const skillId of g.meta.skills) for (let i = 0; i < 120; i++) {
      const {item, seed} = mk(g, i, skillId);
      if (!item) continue;
      assert.equal(JSON.stringify(g.generate({seed, targetDifficulty: 400 + ((i * 7919) % 1001), band: bandOfSkill(skillId), skillId})), JSON.stringify(item));
      assertNoKeys(item.public);
      const text = JSON.stringify(item.public);
      assert.doesNotMatch(text, /misconception|"correct|canon|"seed|params|reference|hidden|expected/i, g.meta.id);
      assert.ok(!text.includes(seed));
      assert.ok(item.public.stem.ar && item.public.stem.en);
      hashes.add(publicHash(item));
      assert.match(layoutHash(item), /^[0-9a-f]{32}$/);
    }
    assert.ok(hashes.size > 150, 'different items: ' + hashes.size);
  });

  test(g.meta.id + ': validate refuses a tampered item (stem number, picture or text changed, key moved)', () => {
    let tried = 0;
    for (let i = 0; i < 60; i++) {
      const {item} = mk(g, i, g.meta.skills[i % g.meta.skills.length]);
      if (!item) continue;
      assert.deepEqual(g.validate(item), {solvable: true, unique_or_all_accepted: true, within_band_limits: true});
      const m = structuredClone(item);
      if (g === MAZE) { m.public.blockLimit += 1; assert.equal(g.validate(m).unique_or_all_accepted, false, 'a changed block limit'); const n = structuredClone(item); n.public.goal = {x: n.public.start.x, y: n.public.start.y}; assert.equal(g.validate(n).within_band_limits, false); const o = structuredClone(item); o.public.grid.w += 9; assert.equal(g.validate(o).within_band_limits, false); }
      if (g === PREDICT) { m.public.starter = m.public.starter.replace(/\d+/, d => String(Number(d) + 7777)); assert.equal(g.validate(m).within_band_limits && g.validate(m).solvable, false); const n = structuredClone(item); n.key.hidden_tests[0].expected += '0'; assert.equal(g.validate(n).solvable, false); }
      if (g === DEBUG) { const wrong = item.public.options.find(o => o.id !== item.key.correct_ids[0]).id; m.key.correct_ids = [wrong]; assert.equal(g.validate(m).solvable, false); const n = structuredClone(item); n.public.options[0].text = {ar: 'x', en: 'x'}; n.key.params.canon[n.public.options[0].id] = n.key.params.canon[n.public.options[1].id]; assert.equal(g.validate(n).unique_or_all_accepted, false, 'two options with one value'); }
      tried++;
    }
    assert.ok(tried >= 40, String(tried));
  });

  test(g.meta.id + ': fast-check, any 64 hex digit seed gives a valid item or an empty draw, never an exception', () => {
    fc.assert(fc.property(fc.stringMatching(/^[0-9a-f]{64}$/), fc.integer({min: 400, max: 1500}), (seed, target) => {
      for (const skillId of g.meta.skills) {
        const item = g.generate({seed, targetDifficulty: target, band: bandOfSkill(skillId), skillId});
        if (item === null) continue;
        const v = g.validate(item);
        if (!(v.solvable && v.unique_or_all_accepted && v.within_band_limits)) return false;
        if (item.difficulty < g.meta.difficulty.min || item.difficulty > g.meta.difficulty.max) return false;
      }
      return true;
    }), {numRuns: 120});
  });
}

// ---------------------------------------------------------------- the maze

test('maze: the concept is NECESSARY for every item of the four concept skills (bounded search finds nothing within the block limit), and the reference uses the concept', () => {
  // what a program WITHOUT the concept may still use: nothing for repeat and for the function lesson (its palette has no repeat), one level of loops for nested repeat, two levels for if
  const needs = {'code.L02.s2': {depth: 0}, 'code.L04.s2': {depth: 2}, 'code.L07.s1': {depth: 1}, 'code.L10.s3': {depth: 0}};
  for (const [skillId, {depth}] of Object.entries(needs)) {
    let n = 0;
    for (let i = 0; i < 200; i++) {
      const {item} = mk(MAZE, i, skillId);
      if (!item) continue;
      const pub = item.public, g = gridOf({grid: pub.grid, obstacles: pub.obstacles, start: {...pub.start, dir: DIR_LETTER.indexOf(pub.start.dir)}, goal: pub.goal});
      assert.equal(minBlocks(g, {depth, bound: pub.blockLimit}), Infinity, skillId + ' item ' + i);
      const ref = item.key.params.ref;
      assert.equal(run(ref, g).reached && runStack(ref, g).reached, true);
      assert.equal(sizeOf(ref), pub.blockLimit);
      n++;
    }
    assert.ok(n > 150, skillId + ' items ' + n);
  }
});

test('maze: a child who walks the whole path with flat blocks reaches the star but is over the limit (cm_too_many_blocks); the reference is right; a crash and a short program are named', () => {
  for (const skillId of ['code.L02.s2', 'code.L04.s2', 'code.L07.s1', 'code.L10.s3']) {
    let n = 0;
    for (let i = 0; i < 80 && n < 30; i++) {
      const {item} = mk(MAZE, i, skillId);
      if (!item) continue;
      const pub = item.public, key = item.key;
      // a flat program from the shortest cell path (BFS written here, not taken from the generator)
      const flat = flatProgram(pub);
      const walked = check(key, flat);
      assert.deepEqual(walked, {correct: false, misconception_id: 'cm_too_many_blocks'}, skillId + ' ' + i);
      assert.deepEqual(check(key, key.params.ref), {correct: true});
      assert.deepEqual(check(key, {main: []}), {correct: false, misconception_id: 'cm_stopped_short'});
      assert.deepEqual(check(key, {main: Array.from({length: 15}, () => F)}), {correct: false, misconception_id: 'cm_hit_wall'});
      assert.ok(shortestSteps(gridOf({grid: pub.grid, obstacles: pub.obstacles, start: {...pub.start, dir: DIR_LETTER.indexOf(pub.start.dir)}, goal: pub.goal})) >= 3);
      n++;
    }
    assert.ok(n >= 20, skillId + ' ' + n);
  }
  function check(key, program) { return MAZE.check(key, {program}); }
  function flatProgram(pub) {
    const dirs = [[0, -1], [1, 0], [0, 1], [-1, 0]], blocked = new Set(pub.obstacles.map(o => o.x + ',' + o.y));
    const prev = new Map([[pub.start.x + ',' + pub.start.y, null]]), queue = [[pub.start.x, pub.start.y]];
    while (queue.length) {
      const [x, y] = queue.shift();
      for (const [dx, dy] of dirs) { const k = (x + dx) + ',' + (y + dy); if (x + dx >= 0 && y + dy >= 0 && x + dx < pub.grid.w && y + dy < pub.grid.h && !blocked.has(k) && !prev.has(k)) { prev.set(k, x + ',' + y); queue.push([x + dx, y + dy]); } }
    }
    const cells = []; for (let k = pub.goal.x + ',' + pub.goal.y; k; k = prev.get(k)) cells.unshift(k.split(',').map(Number));
    let d = DIR_LETTER.indexOf(pub.start.dir); const main = [];
    for (let i = 1; i < cells.length; i++) {
      const want = dirs.findIndex(([dx, dy]) => cells[i][0] - cells[i - 1][0] === dx && cells[i][1] - cells[i - 1][1] === dy);
      const turn = (want - d + 4) % 4;
      if (turn === 1) main.push(R); else if (turn === 3) main.push(L); else if (turn === 2) main.push(R, R);
      d = want; main.push(F);
    }
    return {main};
  }
});

test('maze: obstacles never sit on the path, the start or the goal; the grid is small by band; items are all different at the easiest setting', () => {
  for (const skillId of MAZE.meta.skills) {
    const seen = new Set();
    for (let i = 0; i < 250; i++) {
      const {item} = mk(MAZE, i, skillId, 400);
      if (!item) continue;
      const pub = item.public, key = new Set(pub.obstacles.map(o => o.x + ',' + o.y));
      assert.ok(!key.has(pub.start.x + ',' + pub.start.y) && !key.has(pub.goal.x + ',' + pub.goal.y));
      assert.ok(pub.grid.w <= (bandOfSkill(skillId) === 'A' ? 6 : 8) && pub.grid.h <= (bandOfSkill(skillId) === 'A' ? 6 : 8));
      seen.add(JSON.stringify(pub));
    }
    assert.ok(seen.size >= 150, skillId + ' ' + seen.size);
  }
});

test('maze: bad answers are refused by shape (not a program, unknown block, a block that is not offered, too many blocks); the answer parser takes only {program}', () => {
  const {item} = mk(MAZE, 1, 'code.L01.s3');
  for (const bad of [null, 'F', {}, {main: 'F'}, {main: [{b: 'repeat', n: 2, body: [F]}]}, {main: [{b: 'X'}]}, {main: Array.from({length: 50}, () => F)}, {main: [F], fn: [F]}]) {
    const r = MAZE.check(item.key, {program: bad});
    assert.equal(r.correct, false, JSON.stringify(bad));
  }
  assert.deepEqual(MAZE.parseAnswer({program: {main: []}}), {program: {main: []}});
  for (const bad of [null, {}, {program: 5}, {program: null}, {program: {}, extra: 1}, [], 'x']) assert.equal(MAZE.parseAnswer(bad), null, JSON.stringify(bad));
});

// ---------------------------------------------------------------- predict_output

test('predict_output: the public item is a valid predict_output payload; the right text scores right with spaces and a final newline; typical misreadings are named', () => {
  let named = 0, n = 0;
  for (const skillId of PREDICT.meta.skills) for (let i = 0; i < 80; i++) {
    const {item} = mk(PREDICT, i, skillId);
    if (!item) continue;
    n++;
    assert.equal(activityType('predict_output').validatePayload(item.public), true);
    assert.deepEqual(Object.keys(item.public).sort(), ['starter', 'stem', 'surface', 'type']);
    const expected = item.key.hidden_tests[0].expected;
    assert.deepEqual(PREDICT.check(item.key, {text: expected}), {correct: true});
    assert.deepEqual(PREDICT.check(item.key, {text: '  ' + expected.split('\n').join('  \r\n  ') + '\n\n'}), {correct: true});
    assert.equal(PREDICT.check(item.key, {text: ''}).correct, false);
    for (const d of item.distractors) { assert.deepEqual(PREDICT.check(item.key, {text: d.output}), {correct: false, misconception_id: d.misconception_id}); assert.ok(MISCONCEPTION_BY_ID.get(d.misconception_id)?.generator === 'gen.code.predict_output'); named++; }
    // the independent solver: the same program as JavaScript, run in a separate context
    assert.equal(runAsJavaScript(item.key.params.ast).join('\n'), expected);
    assert.equal(render(item.key.params.ast), item.public.starter);
  }
  assert.ok(n > 400 && named > 400, n + ' ' + named);
});

test('predict_output: the answer parser takes only {text} of 1 to 200 characters; band limits on the numbers a child reads', () => {
  assert.deepEqual(PREDICT.parseAnswer({text: '12'}), {text: '12'});
  for (const bad of [null, {}, {text: ''}, {text: 5}, {text: 'x'.repeat(201)}, {text: '1', optionId: 'a'}, {optionId: 'a'}, [], 'x']) assert.equal(PREDICT.parseAnswer(bad), null, JSON.stringify(bad));
  for (let i = 0; i < 300; i++) {
    const {item} = mk(PREDICT, i, 'code.L07.s3');
    if (item) for (const m of item.public.starter.matchAll(/\d+/g)) assert.ok(Number(m[0]) <= 999);
  }
});

// ---------------------------------------------------------------- debug_fix

test('debug_fix: BUG INJECTION. The tests fail before the fix, pass after the right fix, and fail for every wrong fix (checked with the other runner), in both families', () => {
  const kinds = {grid: new Set(), text: new Set()};
  let checkedWrong = 0;
  for (const skillId of DEBUG.meta.skills) for (let i = 0; i < 120; i++) {
    const {item} = mk(DEBUG, i, skillId);
    if (!item) continue;
    const p = item.key.params, right = item.key.correct_ids[0];
    kinds[p.family].add(p.bug);
    assert.equal(item.public.type, 'choose_one');
    if (p.family === 'grid') {
      const g = gridOf({grid: p.grid, obstacles: p.obstacles, start: p.start, goal: p.goal});
      const main = list => list.map(b => ({b}));
      assert.equal(runStack({main: main(p.buggy)}, g).reached, false, 'before the fix the tests fail');
      for (const o of item.public.options) {
        const e = p.edits[p.canon[o.id]];
        const passes = runStack({main: applyGrid(main(p.buggy), e)}, g).reached;
        assert.equal(passes, o.id === right, 'option ' + o.id + ' ' + JSON.stringify(e));
        if (o.id !== right) checkedWrong++;
      }
      assert.equal(run({main: main(p.ref)}, g).reached, true);
    } else {
      assert.notEqual(runAsJavaScript(p.buggy).join('\n'), p.expected, 'before the fix the tests fail');
      for (const o of item.public.options) {
        const e = p.edits[p.canon[o.id]];
        const out = safeJs(applyText(p.buggy, e));
        assert.equal(out === p.expected, o.id === right, 'option ' + o.id + ' ' + JSON.stringify(e));
        if (o.id !== right) checkedWrong++;
      }
      assert.equal(runAsJavaScript(p.ast).join('\n'), p.expected);
      assert.equal(runAsJavaScript(p.buggy).join('\n'), p.actual);
    }
  }
  assert.deepEqual([...kinds.grid].sort(), ['extra_step', 'missing_step', 'swapped', 'wrong_turn'], 'every robot bug type occurs');
  assert.deepEqual([...kinds.text].sort(), ['condition', 'constant', 'loop', 'missing', 'swap'], 'every code bug type occurs');
  assert.ok(checkedWrong > 600, String(checkedWrong));
});

test('debug_fix: a wrong fix names a misconception of this generator, the right one scores right, the typed bug is never named to the child', () => {
  let n = 0;
  for (const skillId of DEBUG.meta.skills) for (let i = 0; i < 60; i++) {
    const {item} = mk(DEBUG, i, skillId);
    if (!item) continue;
    const right = item.key.correct_ids[0];
    assert.deepEqual(DEBUG.check(item.key, right), {correct: true});
    for (const d of item.distractors) {
      const m = MISCONCEPTION_BY_ID.get(d.misconception_id);
      assert.ok(m && m.generator === 'gen.code.debug_fix' && m.ar && m.en, d.misconception_id);
      assert.deepEqual(DEBUG.check(item.key, d.option_id), {correct: false, misconception_id: d.misconception_id});
      n++;
    }
    assert.doesNotMatch(JSON.stringify(item.public), /wrong_turn|missing_step|extra_step|swapped|condition|constant/);
  }
  assert.ok(n > 300);
});

test('debug_fix: stem and options agree with the program shown (the numbers the child reads are numbers of this item)', () => {
  for (let i = 0; i < 100; i++) {
    const {item} = mk(DEBUG, i, 'code.L16.s2');
    if (!item) continue;
    const {expected, actual, buggy} = item.key.params;
    assert.ok(item.public.stem.en.includes(expected.split('\n').join(', ')) && item.public.stem.en.includes(actual.split('\n').join(', ')));
    assert.equal(item.public.visual.lines.map(l => l.text).join('\n'), render(buggy));
    assert.deepEqual(item.public.visual.lines.map(l => l.n), item.public.visual.lines.map((_, k) => k + 1));
  }
});


// ---------------------------------------------------------------- review fixes (round 1)

test('predict_output: a typed word that is also an object property (constructor, toString, __proto__) is just a wrong answer, never a misconception id', () => {
  for (let i = 0; i < 60; i++) {
    const {item} = mk(PREDICT, i, PREDICT.meta.skills[i % 6]);
    if (!item) continue;
    for (const text of ['constructor', 'toString', '__proto__', 'hasOwnProperty', 'valueOf', 'prototype']) {
      const r = PREDICT.check(item.key, {text});
      assert.deepEqual(r, {correct: false}, text);
    }
  }
});

test('predict_output: one answer, many ways to type it: lines, spaces or commas, any case, quotes around words', () => {
  let n = 0;
  for (let i = 0; i < 200 && n < 60; i++) {
    const {item} = mk(PREDICT, i, 'code.L08.s1');
    if (!item) continue;
    const expected = item.key.hidden_tests[0].expected, words = expected.split('\n');
    for (const typed of [words.join(' '), words.join(', '), words.join('\n'), words.map(w => '"' + w + '"').join('\n'), expected.toUpperCase(), ' ' + words.join(' ,  ') + ' ']) assert.deepEqual(PREDICT.check(item.key, {text: typed}), {correct: true}, JSON.stringify(typed));
    assert.equal(PREDICT.check(item.key, {text: words.join(' ') + ' extra'}).correct, false);
    assert.equal(PREDICT.check(item.key, {text: ' , '}).correct, false);
    n++;
  }
  assert.ok(n >= 30);
});

test('debug_fix: no option is a change that leaves its line as it is', () => {
  let n = 0;
  for (let i = 0; i < 200; i++) {
    const {item} = mk(DEBUG, i, 'code.L16.s2');
    if (!item) continue;
    const lines = item.public.visual.lines;
    for (const o of item.public.options) {
      const m = o.text.en.match(/^Line (\d+) becomes: (.*)$/);
      if (!m) continue;
      const before = lines[Number(m[1]) - 1].text.trim().replace(/:$/, '');
      assert.notEqual(m[2], before, o.text.en);
      n++;
    }
  }
  assert.ok(n > 100, String(n));
});

test('maze: nested repeat is truly needed (the same loop with a flat body is over the limit); the function lesson has no repeat block; the Arabic word for blocks follows the number', () => {
  let nested = 0, fn = 0;
  for (let i = 0; i < 150; i++) {
    const a = mk(MAZE, i, 'code.L07.s1').item;
    if (a) {
      const ref = a.key.params.ref.main[0];
      const flatBody = ref.body.flatMap(b => (b.b === 'repeat' ? Array.from({length: b.n}, () => b.body[0]) : [b]));
      const flat = {main: [{b: 'repeat', n: ref.n, body: flatBody}]};
      const c = MAZE.check(a.key, {program: flat});
      assert.deepEqual(c, {correct: false, misconception_id: 'cm_too_many_blocks'}, JSON.stringify(flat));
      nested++;
    }
    const b = mk(MAZE, i, 'code.L10.s3').item;
    if (b) {
      assert.ok(!b.public.blocks.includes('repeat') && b.public.blocks.includes('call'));
      assert.deepEqual(MAZE.check(b.key, {program: {main: [{b: 'repeat', n: 2, body: [F]}]}}), {correct: false, misconception_id: 'cm_stopped_short'});
      fn++;
    }
  }
  assert.ok(nested > 80 && fn > 80, nested + ' ' + fn);
  for (let i = 0; i < 200; i++) {
    const {item} = mk(MAZE, i, 'code.L10.s3');
    if (!item) continue;
    const limit = item.public.blockLimit;
    assert.ok(item.public.stem.ar.includes(limit + (limit <= 10 ? ' قطع.' : ' قطعة.')), item.public.stem.ar);
  }
});

test('a generator whose answer is not a letter must bring parseAnswer and probe (the framework refuses it otherwise)', async () => {
  const {defineGenerator} = await import('../server/engines/generators/framework.mjs');
  const base = {meta: {id: 'gen.code.demo', version: 1, skills: ['code.L07.s3'], difficulty: {min: 500, max: 900}, activity: 'predict_output'}, generate: () => null, check: () => ({correct: false}), validate: () => ({})};
  assert.throws(() => defineGenerator(base), /parseAnswer and probe are needed for predict_output/);
  assert.throws(() => defineGenerator({...base, parseAnswer: () => null}), /parseAnswer and probe/);
  assert.equal(defineGenerator({...base, parseAnswer: () => null, probe: () => []}).meta.playable, true);
  assert.equal(defineGenerator({...base, meta: {...base.meta, activity: 'choose_one'}}).meta.id, 'gen.code.demo');
  assert.throws(() => defineGenerator({...base, meta: {...base.meta, playable: 'no'}, parseAnswer: () => null, probe: () => []}), /meta\.playable/);
});

test('maze: the hint in the stem names the concept the item needs, in both languages', () => {
  const words = {'code.L02.s2': [/repeat block/, /التكرار/], 'code.L04.s2': [/if block with the wall sensor/, /«إذا»/], 'code.L07.s1': [/loop inside a loop/, /تكرارًا داخل تكرار/], 'code.L10.s3': [/function/, /دالة/]};
  for (const [skillId, [en, ar]] of Object.entries(words)) {
    const {item} = mk(MAZE, 3, skillId);
    assert.match(item.public.stem.en, en, skillId); assert.match(item.public.stem.ar, ar, skillId);
    assert.ok(item.public.blocks.includes({'code.L02.s2': 'repeat', 'code.L04.s2': 'if', 'code.L07.s1': 'repeat', 'code.L10.s3': 'call'}[skillId]), skillId);
  }
  const seq = mk(MAZE, 3, 'code.L01.s3').item;
  assert.doesNotMatch(seq.public.stem.en, /Use a|Define a/);
  assert.deepEqual(seq.public.blocks, ['F', 'L', 'R']);
});

// ---------------------------------------------------------------- hygiene

test('the coding generator code uses no Math.random, no eval, no Function constructor, no clock and no model name; only pseudo.mjs imports node:vm', () => {
  const dir = new URL('../server/engines/generators/code/', import.meta.url);
  for (const f of readdirSync(dir)) {
    const src = readFileSync(new URL(f, dir), 'utf8').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
    assert.doesNotMatch(src, /Math\.random|\beval\s*\(|new Function|crypto\.randomInt|randomBytes|Date\.now|child_process|require\(/, f);
    assert.doesNotMatch(src, /gpt-|claude|gemini|llama|mistral|openai\b/i, f);
    if (f !== 'pseudo.mjs') assert.doesNotMatch(src, /node:vm/, f);
  }
  const bank = readFileSync(new URL('../server/content/code_programs.json', import.meta.url), 'utf8');
  assert.doesNotMatch(bank, /gpt-|claude|gemini|llama|mistral|openai/i);
});

test('every misconception of the coding generators exists with both languages, and every id a generator can return is in the file', () => {
  const items = JSON.parse(readFileSync(new URL('../server/content/misconceptions.json', import.meta.url), 'utf8')).items;
  for (const id of ['gen.code.maze', 'gen.code.predict_output', 'gen.code.debug_fix']) {
    const mine = items.filter(m => m.generator === id);
    assert.ok(mine.length >= 3, id);
    for (const m of mine) assert.ok(m.ar.length > 10 && m.en.length > 10, m.id);
  }
  for (const id of ['cm_hit_wall', 'cm_stopped_short', 'cm_too_many_blocks', 'po_loop_count', 'po_loop_once', 'po_skip_update', 'po_range_end', 'po_condition_flipped', 'po_stale_variable', 'df_wrong_place', 'df_wrong_amount', 'df_flipped_instead', 'df_swapped_instead', 'df_removed_instead', 'df_other_change']) assert.ok(MISCONCEPTION_BY_ID.has(id), id);
});

test('golden: the first items of a fixed seed do not change between releases (a changed generator needs a new version)', () => {
  const lines = CODE.map(g => g.meta.id + ' ' + [0, 1, 2].map(i => publicHash(mk(g, i, g.meta.skills[g.meta.skills.length - 1], 800).item)).join(' '));
  const digest = createHash('sha256').update(lines.join('\n')).digest('hex');
  assert.equal(digest, GOLDEN, 'a coding generator changed its output for the same seed; bump meta.version and update the digest on purpose');
});

const GOLDEN = 'fde5151302bdb1772c4aac2808ace4f978b771edef7d8fe0edf5b821ac762bd4';

// Found by fast-check on the full run: a swap of two lines gave the right output in one runner, so an option was also correct. Both runners must reject every wrong option.
test('gen.code.debug_fix: seeds that once offered a second correct option (swap of two assignments) now validate', () => {
  const g = GENERATOR_BY_ID.get('gen.code.debug_fix');
  for (const [seed, target] of [['1c93af96afd054c85813132f149ef07e2cdc7a87893842b79aa5e173ff131d64', 700], ['0d166e53bcbcc1129512bc648e78215424a43d45dda4ec5451604798ee51be21', 653], ['53a0de8ec9a6c28e018ce098899c607a554a6dee8f872c1d726a41b79ac61f0a', 814]]) {
    const item = g.generate({seed, targetDifficulty: target, band: bandOfSkill('code.L16.s2'), skillId: 'code.L16.s2'});
    if (item === null) continue;
    const v = g.validate(item);
    assert.ok(v.solvable && v.unique_or_all_accepted && v.within_band_limits, seed + ' ' + JSON.stringify(v));
  }
});
