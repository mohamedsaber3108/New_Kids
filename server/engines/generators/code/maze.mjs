// gen.code.maze: a robot must reach the star with a program of at most `blockLimit` blocks. CONSTRUCTIVE: the intended solution is built FIRST from a concept
// template (sequence, repeat, nested repeat, if-sensor, function), its path is walked on the grid, obstacles that do not touch the path are added, and then
//   - the goal is reachable (BFS), the reference program reaches it (two different runners agree),
//   - a bounded search finds no program WITHOUT the target concept of at most `blockLimit` blocks (so the concept is necessary).
// The child's program is scored by running it (no answer key to leak: the answer is a program). Difficulty = grid size, path length, obstacles.
// The runtime has no player for this type yet (Blockly, T045), so the generator is `playable: false` and the practice route never serves it.
import {rngOf, levelOf, difficultyAt, numbersIn} from '../framework.mjs';
import {run, runStack, sizeOf, usedBlocks, validProgram, gridOf, DIR_LETTER, F, L, R, repeat} from './blocks.mjs';
import {reachable, minBlocks, shortestSteps} from './search.mjs';

export const meta = {id: 'gen.code.maze', version: 1, skills: ['code.L01.s3', 'code.L02.s2', 'code.L04.s2', 'code.L07.s1', 'code.L10.s3'], difficulty: {min: 400, max: 1500}, activity: 'maze_program', playable: false};
const CONCEPT = {'code.L01.s3': 'sequence', 'code.L02.s2': 'repeat', 'code.L04.s2': 'if_sensor', 'code.L07.s1': 'nested_repeat', 'code.L10.s3': 'function'};
const FLAT = ['F', 'L', 'R'];
export const ALLOWED = Object.freeze({sequence: FLAT, repeat: [...FLAT, 'repeat'], nested_repeat: [...FLAT, 'repeat'], if_sensor: [...FLAT, 'repeat', 'if'], function: [...FLAT, 'call']});     // the palette of the "reuse code" lesson has no repeat block: the child must define and call a function
export const CAPS = Object.freeze({A: {w: 6, h: 6}, B: {w: 8, h: 8}, C: {w: 8, h: 8}});
/** How many levels of repeat a program WITHOUT the concept may still use (see search.mjs): without `repeat` none; without nested repeat one; without if two; for the function lesson the palette has no repeat, so flat. */
const DEPTH = {repeat: 0, nested_repeat: 1, if_sensor: 2, function: 0};
const USED = {repeat: 'repeat', nested_repeat: 'nested_repeat', if_sensor: 'if', function: 'fn'};
const HINT = {
  sequence: {ar: '', en: ''},
  repeat: {ar: ' استخدم قطعة التكرار.', en: ' Use a repeat block.'},
  nested_repeat: {ar: ' استخدم تكرارًا داخل تكرار.', en: ' Use a loop inside a loop.'},
  if_sensor: {ar: ' استخدم قطعة «إذا» مع مستشعر الحائط.', en: ' Use an if block with the wall sensor.'},
  function: {ar: ' عرّف دالة واستدعها.', en: ' Define a function and call it.'},
};
const VIRTUAL = 41;
/** Concepts whose item is a corridor: the path is the only way, so a shortcut cannot hide a program without the concept. */
const CORRIDOR = new Set(['nested_repeat', 'if_sensor', 'function']);
/** Why a draw gave nothing (counts, for the property run to print; a null draw is drawn again from another seed). */
export const REJECTED = {};
const no = why => { REJECTED[why] = (REJECTED[why] || 0) + 1; return null; };
const opposite = t => (t === L ? R : L);

// ---------------------------------------------------------------- the reference builders (each returns {program, obstacles}) on a virtual grid

function sequence(rng, level) {
  const segments = 3 + Math.floor(level * 2.99), maxLen = 2 + Math.floor(level);
  const main = [];
  for (let i = 0; i < segments; i++) {
    for (let k = rng.int(1, maxLen); k > 0; k--) main.push(F);
    if (i < segments - 1) main.push(rng.chance(0.5) ? L : R);
  }
  return {program: {main}, obstacles: []};
}

function repeatConcept(rng, level) {
  const turn = rng.chance(0.5) ? L : R;
  if (rng.chance(0.55)) {
    const k = rng.int(4, 5 + Math.floor(level * 3)), m = rng.int(3, 4 + Math.floor(level * 2));
    return {program: {main: [repeat(k, F), turn, repeat(m, F)]}, obstacles: []};
  }
  const t = rng.int(3, 4 + Math.floor(level * 2));
  return {program: {main: [repeat(t, F, turn, F, opposite(turn))]}, obstacles: []};
}

function nestedConcept(rng, level) {
  // repeat 2 [ repeat k F, turn, repeat m F, other turn ]: a staircase with long treads. With k + m of 5 or more a flat body of the same loop is longer than the nested one.
  const turn = rng.chance(0.5) ? L : R;
  const k = rng.int(3, 3 + (level > 0.5 ? 1 : 0)), m = rng.int(2, 3);
  return {program: {main: [repeat(2, repeat(k, F), turn, repeat(m, F), opposite(turn))]}, obstacles: []};
}

/**
 * Motifs of 4 to 6 blocks. The program calls one motif three times with a turn between the calls. A combination is kept only when its path does not cross
 * itself AND the palette of the lesson (moves and call, no repeat) has no flat program of at most the reference size on the corridor of that path. Worked out once, when the module loads.
 */
const MOTIFS = [[F, F, L, F, R], [F, R, F, F, L], [F, L, F, R, F], [F, F, R, F, L, F], [F, L, F, F, R], [F, R, F, L, F], [F, F, F, L, F], [F, F, R, F, F], [F, F, L, F, F], [F, L, F, F, F, R]];
const FUNCTION_COMBOS = (() => {
  const good = [];
  for (const motif of MOTIFS) for (const a of [L, R]) for (const b of [L, R]) {
    const program = {main: [{b: 'call'}, a, {b: 'call'}, b, {b: 'call'}], fn: motif};
    const walked = run(program, {w: VIRTUAL, h: VIRTUAL, start: {x: 20, y: 20, dir: 0}, goal: {x: -1, y: -1}, blocked: new Set()}, {limit: 100});
    if (walked.status !== 'ok' || new Set(walked.path).size !== walked.path.length) continue;
    const cells = walked.path.map(p => p.split(',').map(Number));
    const minX = Math.min(...cells.map(c => c[0])), minY = Math.min(...cells.map(c => c[1]));
    const path = cells.map(([x, y]) => ({x: x - minX, y: y - minY}));
    const w = Math.max(...path.map(c => c.x)) + 1, h = Math.max(...path.map(c => c.y)) + 1;
    const onPath = new Set(path.map(c => c.x + ',' + c.y)), blocked = new Set();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!onPath.has(x + ',' + y)) blocked.add(x + ',' + y);
    const g = {w, h, start: {...path[0], dir: 0}, goal: path[path.length - 1], blocked};
    if (minBlocks(g, {depth: 0, bound: sizeOf(program)}) === Infinity) good.push({motif, turns: [a, b]});
  }
  return good;
})();
function functionConcept(rng) {
  if (!FUNCTION_COMBOS.length) return null;
  const {motif, turns} = rng.pick(FUNCTION_COMBOS);
  return {program: {main: [{b: 'call'}, turns[0], {b: 'call'}, turns[1], {b: 'call'}], fn: motif}, obstacles: []};
}

/** A path made of straight pieces that all turn the same way. A wall is placed in the cell ahead of every corner; the program turns when it sees it. */
function sensorConcept(rng, level, dir) {
  const right = rng.chance(0.5);
  let x = 20, y = 20, d = dir, ticks = 0;
  const obstacles = [];
  const DXY = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  // An outward spiral: every piece is longer than the one before. The start is inside, so no shortcut exists, and the shape is not regular (a repeat block cannot make it).
  let len = rng.int(1, 2);
  const pieces = level > 0.55 && len === 1 ? 4 : 3;      // 1,2,3,4 still fits the small grid of band A
  for (let i = 0; i < pieces; i++) {
    if (i > 0) len += 1;
    for (let k = 0; k < len; k++) { x += DXY[d][0]; y += DXY[d][1]; ticks++; }
    if (i < pieces - 1) {
      obstacles.push({x: x + DXY[d][0], y: y + DXY[d][1]});
      d = (d + (right ? 1 : 3)) % 4; ticks++;
    }
  }
  const turn = right ? R : L;
  return {program: {main: [repeat(ticks, {b: 'if', sensor: 'wall', then: [turn], else: [F]})]}, obstacles};
}

const BUILD = {sequence, repeat: repeatConcept, nested_repeat: nestedConcept, function: functionConcept, if_sensor: sensorConcept};

/**
 * Walks a reference program on a big empty grid to get its path, then fits path and walls into a small grid (the box of the path plus room by difficulty).
 * Returns {w, h, path, start, goal, wallKeys} or null (with the reason counted). Used by the maze and by the grid family of debug_fix.
 */
export function layOut({rng, level, band, program, walls = [], dir}) {
  const caps = CAPS[band];
  if (!caps) return no('band');
  const big = {w: VIRTUAL, h: VIRTUAL, start: {x: 20, y: 20, dir}, goal: {x: -1, y: -1}, blocked: new Set(walls.map(o => o.x + ',' + o.y))};
  const walked = run(program, big, {limit: 300});
  if (walked.status !== 'ok') return no('walk_' + walked.status);
  if (new Set(walked.path).size !== walked.path.length) return no('path_revisits');
  if (walked.path.length < 4) return no('path_short');
  const cells = [...walked.path.map(p => p.split(',').map(Number)), ...walls.map(o => [o.x, o.y])];
  const minX = Math.min(...cells.map(c => c[0])), maxX = Math.max(...cells.map(c => c[0]));
  const minY = Math.min(...cells.map(c => c[1])), maxY = Math.max(...cells.map(c => c[1]));
  const bw = maxX - minX + 1, bh = maxY - minY + 1;
  if (bw > caps.w || bh > caps.h) return no('too_big_for_band');
  const w = Math.min(caps.w, Math.max(4, bw + rng.int(0, 1 + Math.floor(level * 2)))), h = Math.min(caps.h, Math.max(4, bh + rng.int(0, 1 + Math.floor(level * 2))));
  const ox = rng.int(0, w - bw), oy = rng.int(0, h - bh);
  const shift = ([x, y]) => ({x: x - minX + ox, y: y - minY + oy});
  const path = walked.path.map(p => shift(p.split(',').map(Number)));
  const wallKeys = new Set(walls.map(o => shift([o.x, o.y])).map(o => o.x + ',' + o.y));
  return {w, h, path, start: {...path[0], dir}, goal: path[path.length - 1], wallKeys};
}

// ---------------------------------------------------------------- the item

export function generate({seed, targetDifficulty, band, skillId}) {
  const rng = rngOf(seed), level = levelOf(meta, targetDifficulty, rng);
  const concept = CONCEPT[skillId], caps = CAPS[band];
  if (!concept || !caps) return null;
  const dir = rng.int(0, 3);
  const built = BUILD[concept](rng, level, dir);
  if (!built) return no('builder');
  const {program} = built;
  const laid = layOut({rng, level, band, program, walls: built.obstacles, dir});
  if (!laid) return null;
  const {w, h, path, start, goal, wallKeys} = laid;
  // 3. obstacles that do not touch the path
  const onPath = new Set(path.map(p => p.x + ',' + p.y));
  const free = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!onPath.has(x + ',' + y) && !wallKeys.has(x + ',' + y)) free.push({x, y});
  if (CORRIDOR.has(concept)) {
    // The path is the only way: every other cell is a wall, except a few dead ends (a free cell that touches the path in exactly one place), so no shortcut exists.
    const required = new Set(wallKeys);
    for (const c of free) wallKeys.add(c.x + ',' + c.y);
    const open = [];
    for (const c of rng.shuffle(free)) {
      const around = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => (c.x + dx) + ',' + (c.y + dy));
      const pathTouch = around.filter(k => onPath.has(k)).length, openTouch = around.filter(k => open.includes(k)).length;
      if (open.length < 1 + Math.floor(level * 3) && pathTouch === 1 && openTouch === 0 && !required.has(c.x + ',' + c.y)) { open.push(c.x + ',' + c.y); wallKeys.delete(c.x + ',' + c.y); }
    }
  } else {
    const extra = Math.min(free.length, Math.floor(level * 3.99) + (band === 'A' ? 0 : 1));
    for (const c of rng.shuffle(free).slice(0, extra)) wallKeys.add(c.x + ',' + c.y);
  }
  const obstacles = [...wallKeys].map(k => { const [x, y] = k.split(',').map(Number); return {x, y}; }).filter(o => o.x < w && o.y < h).sort((a, b) => a.y - b.y || a.x - b.x);
  const g = gridOf({grid: {w, h}, obstacles, start, goal});
  // 4. the proofs
  const limit = sizeOf(program);
  if (!run(program, g).reached || !runStack(program, g).reached || !reachable(g)) return no('reference_fails');
  if (limit > 16) return no('too_many_blocks');
  if (CORRIDOR.has(concept) && shortestSteps(g) !== path.length - 1) return no('shortcut');   // the path must be the only short way, or a program without the concept could cut across
  if (concept !== 'sequence') {
    if (!usedBlocks(program).has(USED[concept])) return no('concept_unused');
    if (minBlocks(g, {depth: DEPTH[concept], bound: limit}) !== Infinity) return no('concept_not_needed');   // a program without the concept fits the limit: the concept is not necessary
  }
  const stem = {
    ar: `برمج الروبوت ليصل إلى النجمة بما لا يزيد عن ${limit} ${limit <= 10 ? 'قطع' : 'قطعة'}.${HINT[concept].ar}`,
    en: `Program the robot to reach the star using at most ${limit} blocks.${HINT[concept].en}`,
  };
  return {
    public: {
      type: 'maze_program', stem, grid: {w, h}, obstacles, start: {x: start.x, y: start.y, dir: DIR_LETTER[dir]}, goal: {x: goal.x, y: goal.y},
      blockLimit: limit, blocks: [...ALLOWED[concept]], concept,
    },
    key: {grid: {w, h}, obstacles, start: {x: start.x, y: start.y, dir}, goal: {x: goal.x, y: goal.y}, limit, allowed: [...ALLOWED[concept]], params: {concept, band, numbers: [limit], ref: program}},
    distractors: [],
    difficulty: difficultyAt(meta, level),
  };
}

// ---------------------------------------------------------------- scoring: the child's program is run

/** Response: {program}. Right when the robot ends on the star without a crash and the program is within the block limit. */
export function check(key, response) {
  const program = response?.program;
  if (!validProgram(program, {allowed: key.allowed})) return {correct: false, misconception_id: 'cm_stopped_short'};
  const g = gridOf({grid: key.grid, obstacles: key.obstacles, start: key.start, goal: key.goal});
  const result = run(program, g);
  if (result.status === 'crash') return {correct: false, misconception_id: 'cm_hit_wall'};
  if (result.reached && sizeOf(program) <= key.limit) return {correct: true};
  if (result.reached) return {correct: false, misconception_id: 'cm_too_many_blocks'};
  return {correct: false, misconception_id: 'cm_stopped_short'};
}
export function parseAnswer(body) {
  return body && typeof body === 'object' && Object.keys(body).length === 1 && body.program && typeof body.program === 'object' ? {program: body.program} : null;
}

/** The checks of the property run, made from what the child sees (the public item) and the reference in the key. */
export function validate(item) {
  const out = {solvable: false, unique_or_all_accepted: false, within_band_limits: false};
  try {
    const {params} = item.key, pub = item.public, ref = params.ref;
    const dir = DIR_LETTER.indexOf(pub.start.dir);
    const g = gridOf({grid: pub.grid, obstacles: pub.obstacles, start: {x: pub.start.x, y: pub.start.y, dir}, goal: pub.goal});
    const refOk = validProgram(ref, {allowed: pub.blocks}) && sizeOf(ref) <= pub.blockLimit;
    out.solvable = refOk && reachable(g) && runStack(ref, g).reached && run(ref, g).reached && check(item.key, {program: ref}).correct === true;
    const concept = params.concept;
    const needed = concept === 'sequence' ? true : usedBlocks(ref).has(USED[concept]) && minBlocks(g, {depth: DEPTH[concept], bound: pub.blockLimit}) === Infinity;
    out.unique_or_all_accepted = needed && sizeOf(ref) === pub.blockLimit;
    const caps = CAPS[params.band];
    const inGrid = c => c.x >= 0 && c.y >= 0 && c.x < pub.grid.w && c.y < pub.grid.h;
    out.within_band_limits = !!caps && pub.grid.w <= caps.w && pub.grid.h <= caps.h && pub.grid.w >= 3 && pub.grid.h >= 3 && pub.blockLimit >= 3 && pub.blockLimit <= 20
      && inGrid(pub.start) && inGrid(pub.goal) && pub.obstacles.every(o => inGrid(o) && !(o.x === pub.goal.x && o.y === pub.goal.y) && !(o.x === pub.start.x && o.y === pub.start.y))
      && (pub.start.x !== pub.goal.x || pub.start.y !== pub.goal.y)
      && pub.blocks.join() === ALLOWED[concept].join() && pub.concept === concept
      && Object.keys(pub).sort().join() === 'blockLimit,blocks,concept,goal,grid,obstacles,start,stem,type'
      && [...numbersIn(pub.stem.en), ...numbersIn(pub.stem.ar)].every(n => params.numbers.includes(n))
      && !/misconception|answer|correct|reference|seed|params/i.test(JSON.stringify(pub));
  } catch { /* any exception means the item is not valid */ }
  return out;
}

/** The property run's extra checks: the reference is accepted, an empty program stops short, a walk into the wall crashes, a padded program is over the limit. */
export function probe(item) {
  const fails = [];
  const key = item.key, ref = key.params.ref;
  if (!check(key, {program: ref}).correct) fails.push('reference_not_accepted');
  if (check(key, {program: {main: []}}).correct) fails.push('empty_program_accepted');
  const wall = check(key, {program: {main: Array.from({length: key.grid.w + key.grid.h + 1}, () => F)}});
  if (wall.correct || wall.misconception_id !== 'cm_hit_wall') fails.push('crash_not_named');
  const padded = {...ref, main: [...ref.main, ...Array.from({length: key.limit + 2}, (_, i) => (i % 2 ? R : L))]};
  if (validProgram(padded, {allowed: key.allowed})) {
    const c = check(key, {program: padded});
    if (c.correct || c.misconception_id !== 'cm_too_many_blocks') fails.push('over_limit_not_named');
  }
  if (check(key, {program: 'F'}).correct || check(key, {}).correct) fails.push('bad_shape_accepted');
  return fails;
}
