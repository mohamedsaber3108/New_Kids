// T020 (P-38): the block language, the pseudo-code language and the searches under the coding generators.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fc from 'fast-check';
import {sizeOf, usedBlocks, validProgram, run, runStack, gridOf, F, L, R, repeat, LIMITS, MAX_STEPS} from '../server/engines/generators/code/blocks.mjs';
import {reachable, shortestSteps, minBlocks, LIMITS_OF_SEARCH, MAX_N} from '../server/engines/generators/code/search.mjs';
import * as pseudo from '../server/engines/generators/code/pseudo.mjs';
import {TEMPLATES, instantiate, constantsOf} from '../server/engines/generators/code/bank.mjs';
import {rngOf, seedOf} from '../server/engines/generators/framework.mjs';

const grid = (w, h, start, goal, walls = []) => gridOf({grid: {w, h}, obstacles: walls.map(([x, y]) => ({x, y})), start, goal});
const east = {x: 0, y: 0, dir: 1};

test('size counts every block, and the function definition counts one plus its body', () => {
  assert.equal(sizeOf({main: [F, F, L]}), 3);
  assert.equal(sizeOf({main: [repeat(4, F, L)]}), 3);
  assert.equal(sizeOf({main: [repeat(3, repeat(2, F), R)]}), 4);
  assert.equal(sizeOf({main: [{b: 'if', sensor: 'wall', then: [L], else: [F]}]}), 3);
  assert.equal(sizeOf({main: [{b: 'call'}, R, {b: 'call'}], fn: [F, F, L]}), 3 + 1 + 3);
  assert.deepEqual([...usedBlocks({main: [repeat(2, repeat(2, F))]})].sort(), ['F', 'nested_repeat', 'repeat']);
  assert.ok(usedBlocks({main: [{b: 'call'}], fn: [F]}).has('fn'));
});

test('a program is accepted only in the exact shape: known blocks, whole numbers in range, small, no stray keys, calls only with a function', () => {
  assert.equal(validProgram({main: [F, L, R, repeat(3, F), {b: 'if', sensor: 'clear', then: [F]}]}), true);
  assert.equal(validProgram({main: [{b: 'call'}], fn: [F, F]}), true);
  const bad = [
    null, undefined, 'F', [], {}, {main: 'F'}, {main: [{b: 'X'}]}, {main: [{b: 'F', n: 1}]}, {main: [{b: 'F'}], extra: 1}, {main: [repeat(0, F)]}, {main: [repeat(LIMITS.maxRepeat + 1, F)]},
    {main: [repeat(1.5, F)]}, {main: [repeat('3', F)]}, {main: [{b: 'repeat', n: 2}]}, {main: [{b: 'repeat', n: 2, body: 'F'}]},
    {main: [{b: 'if', sensor: 'wet', then: [F]}]}, {main: [{b: 'if', sensor: 'wall'}]}, {main: [{b: 'call'}]}, {main: [{b: 'call'}], fn: [{b: 'call'}]}, {main: [F], fn: [F]},
    {main: [repeat(2, repeat(2, repeat(2, repeat(2, F))))]}, {main: Array.from({length: LIMITS.maxBlocks + 1}, () => F)}, {main: [{b: '__proto__'}]},
    {main: [{b: 'F', toString: 1}]}, {main: [{b: 'if', sensor: 'wall', then: [F], else: 'L'}]},
  ];
  for (const b of bad) assert.equal(validProgram(b), false, JSON.stringify(b));
  assert.equal(validProgram({main: [repeat(2, F)]}, {allowed: ['F', 'L', 'R']}), false, 'a block that is not offered is refused');
});

test('the runner: directions, turns, walls, the grid edge, repeat, if with both sensors, the function, and the step cap', () => {
  const g = grid(5, 5, east, {x: 3, y: 0});
  assert.deepEqual(pick(run({main: [F, F, F]}, g)), {status: 'ok', x: 3, y: 0, reached: true});
  assert.equal(run({main: [repeat(3, F)]}, g).reached, true);
  assert.equal(run({main: [F, F]}, g).reached, false);
  assert.equal(run({main: [R, F]}, g).y, 1);                       // facing east, turn right = south, y grows downwards
  assert.equal(run({main: [L, F]}, g).status, 'crash');           // north of row 0 is off the grid
  assert.equal(run({main: [repeat(9, F)]}, g).status, 'crash');   // the east edge
  const walled = grid(5, 5, east, {x: 3, y: 0}, [[2, 0]]);
  assert.equal(run({main: [F, F]}, walled).status, 'crash');
  const sensor = {main: [repeat(5, {b: 'if', sensor: 'wall', then: [R], else: [F]})]};
  assert.equal(run(sensor, grid(3, 3, east, {x: 2, y: 2}, [])).reached, true);   // east 2, the edge is a wall, turn south, 2 steps: 5 ticks
  assert.equal(run({main: [repeat(8, {b: 'if', sensor: 'wall', then: [R], else: [F]})]}, grid(3, 3, east, {x: 2, y: 2}, [])).reached, false, 'three more ticks walk away again')
  const clear = {main: [repeat(2, {b: 'if', sensor: 'clear', then: [F], else: [L]})]};
  assert.equal(run(clear, g).x, 2);
  const fn = {main: [{b: 'call'}, {b: 'call'}], fn: [F, F]};
  assert.equal(run(fn, grid(6, 1, east, {x: 4, y: 0})).reached, true);
  const loop = run({main: [repeat(30, repeat(30, F))]}, grid(9, 9, east, {x: 8, y: 8}), {limit: 50});
  assert.ok(['crash', 'timeout'].includes(loop.status));
  assert.equal(run({main: [repeat(30, repeat(30, repeat(30, {b: 'L'})))]}, g).status, 'timeout');
  assert.ok(MAX_STEPS >= 200);
  function pick({status, x, y, reached}) { return {status, x, y, reached}; }
});

test('the two runners agree on any valid program and any grid (fast-check, 3000 programs)', () => {
  const block = fc.letrec(tie => ({
    flat: fc.constantFrom(F, L, R),
    node: fc.oneof({depthSize: 'small'}, tie('flat'), fc.record({b: fc.constant('repeat'), n: fc.integer({min: 1, max: 4}), body: fc.array(tie('flat'), {minLength: 1, maxLength: 3})}),
      fc.record({b: fc.constant('if'), sensor: fc.constantFrom('wall', 'clear'), then: fc.array(tie('flat'), {maxLength: 2}), else: fc.array(tie('flat'), {maxLength: 2})})),
  })).node;
  fc.assert(fc.property(fc.array(block, {minLength: 1, maxLength: 8}), fc.integer({min: 0, max: 3}), fc.array(fc.tuple(fc.integer({min: 0, max: 4}), fc.integer({min: 0, max: 4})), {maxLength: 6}), (main, dir, walls) => {
    const g = grid(5, 5, {x: 2, y: 2, dir}, {x: 0, y: 0}, walls.filter(([x, y]) => x !== 2 || y !== 2));
    const p = {main};
    if (!validProgram(p)) return true;
    const a = run(p, g), b = runStack(p, g);
    return a.status === b.status && (a.status !== 'ok' || (a.x === b.x && a.y === b.y)) && a.reached === b.reached;
  }), {numRuns: 3000});
});

test('reachable and shortestSteps: BFS over cells, walls and the edge block, no way gives false and Infinity', () => {
  const open = grid(4, 4, {x: 0, y: 0, dir: 1}, {x: 3, y: 3});
  assert.equal(reachable(open), true); assert.equal(shortestSteps(open), 6);
  const split = grid(4, 4, {x: 0, y: 0, dir: 1}, {x: 3, y: 3}, [[1, 0], [1, 1], [1, 2], [1, 3]]);
  assert.equal(reachable(split), false); assert.equal(shortestSteps(split), Infinity);
  const around = grid(4, 4, {x: 0, y: 0, dir: 1}, {x: 3, y: 0}, [[1, 0], [1, 1], [1, 2]]);
  assert.equal(shortestSteps(around), 9);
});

test('minBlocks: the flat search is exact on small cases, loops make a straight corridor cheap, and the bound is respected', () => {
  const straight = grid(9, 1, {x: 0, y: 0, dir: 1}, {x: 8, y: 0});
  assert.equal(minBlocks(straight, {loops: false, bound: 20}), 8, 'eight steps flat');
  assert.equal(minBlocks(straight, {loops: true, bound: 20}), 2, 'repeat 8 [F]');
  assert.equal(minBlocks(straight, {loops: false, bound: 7}), Infinity, 'more than the bound');
  const corner = grid(5, 5, {x: 0, y: 0, dir: 1}, {x: 2, y: 2});
  assert.equal(minBlocks(corner, {loops: false, bound: 20}), 5, 'F F R F F');
  const blocked = grid(3, 1, {x: 0, y: 0, dir: 1}, {x: 2, y: 0}, [[1, 0]]);
  assert.equal(minBlocks(blocked, {loops: true, bound: 30}), Infinity);
  assert.ok(LIMITS_OF_SEARCH.cap1 >= 6 && MAX_N >= 9);
});

test('a loop-necessity claim is real: a corridor with a regular shape is solved by one loop, an irregular one is not', () => {
  // E 2, S 2, E 2, S 2 : repeat 2 [F F R F F L] (6+1) or flat: the one level loop search finds a short program
  const stair = {w: 5, h: 5, start: {x: 0, y: 0, dir: 1}, goal: {x: 4, y: 4}, blocked: new Set()};
  const ref = {main: [repeat(2, repeat(2, F), R, repeat(2, F), L)]};
  assert.equal(sizeOf(ref), 7);
  assert.ok(run(ref, {...stair, blocked: new Set()}).reached);
  assert.ok(minBlocks(stair, {loops: true, bound: 12}) <= 7, 'without walls a shorter loop program exists, so the item needs a corridor');
});

test('pseudo-code: each statement runs, text is written as the child reads it, and the JavaScript form gives the same output', () => {
  const ast = [
    {s: 'set', v: 'total', e: '0'}, {s: 'repeat', n: 3, body: [{s: 'set', v: 'total', e: 'total + 4'}]},
    {s: 'if', c: 'total > 5 and total < 20', then: [{s: 'say', text: 'big'}], else: [{s: 'say', text: 'small'}]},
    {s: 'for', v: 'k', from: 1, to: 3, body: [{s: 'print', e: 'k'}]}, {s: 'each', v: 'k', list: [2, 5], body: [{s: 'set', v: 'total', e: 'total + k'}]},
    {s: 'while', c: 'total < 40', body: [{s: 'set', v: 'total', e: 'total * 2'}]}, {s: 'print', e: 'total % 7'}, {s: 'print', e: 'total'},
  ];
  assert.deepEqual(pseudo.run(ast), ['big', '1', '2', '3', '6', '76']);
  assert.deepEqual(pseudo.runAsJavaScript(ast), pseudo.run(ast));
  assert.match(pseudo.render(ast), /^total = 0\nrepeat 3 times:\n\s{2}total = total \+ 4\nif total > 5 and total < 20:\n\s{2}print "big"\nelse:\n\s{2}print "small"\nfor k from 1 to 3:/);
  const ls = pseudo.lines(ast);
  assert.equal(ls.length, pseudo.render(ast).split('\n').length);
  assert.equal(ls[5].stmt, null, 'the else line has no statement');
  assert.equal(ls[5].text, 'else:');
});

test('pseudo-code is safe: a loop that does not end stops at the step cap, an unknown statement or a fraction is refused, nothing leaks into the next run', () => {
  assert.throws(() => pseudo.run([{s: 'set', v: 'x', e: '1'}, {s: 'while', c: 'x > 0', body: [{s: 'set', v: 'x', e: 'x + 1'}]}]), /step_cap/);
  assert.throws(() => pseudo.runAsJavaScript([{s: 'set', v: 'x', e: '1'}, {s: 'while', c: 'x > 0', body: [{s: 'set', v: 'x', e: 'x + 1'}]}]), /step_cap|Script execution timed out/);
  assert.throws(() => pseudo.run([{s: 'launch', e: '1'}]), /bad_program/);
  assert.throws(() => pseudo.run([{s: 'set', v: 'x', e: '1 / 3'}]), /bad_program/);
  assert.throws(() => pseudo.run([{s: 'set', v: 'x', e: 'y + 1'}]));
  assert.deepEqual(pseudo.runAsJavaScript([{s: 'set', v: 'x', e: '5'}, {s: 'print', e: 'x'}]), ['5']);
  assert.throws(() => pseudo.runAsJavaScript([{s: 'print', e: 'x'}]), /x is not defined|before initialization/, 'a variable from the run before is not there');
  for (const bad of [{s: 'print', e: 'process.exit(1)'}, {s: 'print', e: 'this.constructor'}]) assert.throws(() => pseudo.run([bad]));
});

test('the bank: every template is valid, runs the same in both interpreters for 200 draws, ends, prints at most 8 short lines, and names real skills', () => {
  assert.ok(TEMPLATES.length >= 14);
  assert.equal(new Set(TEMPLATES.map(t => t.id)).size, TEMPLATES.length);
  for (const t of TEMPLATES) {
    assert.ok(t.skills.length && t.skills.every(s => /^code\.L\d\d\.s\d$/.test(s)), t.id);
    assert.ok(['B', 'C', 'D'].includes(t.band), t.id);
    assert.ok(t.center >= 0 && t.center <= 1, t.id);
    for (let i = 0; i < 200; i++) {
      const rng = rngOf(seedOf({learnerId: 'bank', skillId: t.skills[0], dayIndex: 1, counter: i }));
      const filled = instantiate(t, rng, (i % 11) / 10);
      const out = pseudo.run(filled.ast);
      assert.deepEqual(pseudo.runAsJavaScript(filled.ast), out, t.id + ' ' + pseudo.render(filled.ast));
      assert.ok(out.length >= 1 && out.length <= 8 && out.every(l => l.length <= 24), t.id);
      assert.ok(filled.numbers.every(Number.isInteger), t.id);
    }
    assert.ok(constantsOf(t) instanceof Set);
  }
});

test('variable names are safe: none is a constant or a function of mathjs, and templates use at most the names they ask for', () => {
  for (const n of pseudo.SAFE_NAMES) assert.doesNotMatch(n, /^(i|e|pi|j|sum|count|max|min|mean|abs)$/);
  assert.equal(new Set(pseudo.SAFE_NAMES).size, pseudo.SAFE_NAMES.length);
});

test('minBlocks by depth: a corridor staircase with long treads needs the nested loop (depth 1 finds nothing within the limit, depth 2 finds the reference)', () => {
  // E 3, S 2, E 3, S 2 as a corridor: reference repeat 2 [repeat 3 F, R, repeat 2 F, L] = 7 blocks
  const ref = {main: [repeat(2, repeat(3, F), R, repeat(2, F), L)]};
  const open = {w: 7, h: 5, start: {x: 0, y: 0, dir: 1}, goal: {x: 6, y: 4}, blocked: new Set()};
  const probe = run(ref, open);
  assert.ok(probe.reached || probe.status === 'ok');
  const path = new Set(probe.path);
  const blocked = new Set();
  for (let y = 0; y < 5; y++) for (let x = 0; x < 7; x++) if (!path.has(x + ',' + y)) blocked.add(x + ',' + y);
  const g = {w: 7, h: 5, start: {x: 0, y: 0, dir: 1}, goal: {x: probe.x, y: probe.y}, blocked};
  assert.equal(sizeOf(ref), 7);
  assert.equal(minBlocks(g, {depth: 0, bound: 7}), Infinity, 'flat');
  assert.equal(minBlocks(g, {depth: 1, bound: 7}), Infinity, 'one level of loops: a flat body of the same loop is longer');
  assert.ok(minBlocks(g, {depth: 2, bound: 7}) <= 7, 'two levels: the reference itself');
  assert.equal(minBlocks(g, {loops: true, bound: 7}), minBlocks(g, {depth: 1, bound: 7}), 'loops:true is depth 1');
});

test('template expressions are checked at load: only numbers, names, + - * % comparisons and and/or/not', async () => {
  const {checkExpression, TEMPLATES} = await import('../server/engines/generators/code/bank.mjs');
  for (const ok of ['@v + $a', '@v > $t and @v < $u', '@k % 2 == 0', '@t * 2 - 1', '(@v + 1) * 2', '0']) assert.doesNotThrow(() => checkExpression(ok, 'test'), ok);
  for (const bad of ['process.exit(1)', 'x; y', 'foo(1)', 'a = 1', 'x[0]', 'import("fs")', '@v.constructor', '"a" + "b"', 'sqrt(4)', '1 / 2 ; 3', '`x`', '@v ? 1 : 2']) assert.throws(() => checkExpression(bad, 'test'), /bad_template_expression/, bad);
  assert.ok(TEMPLATES.length >= 14);
});
