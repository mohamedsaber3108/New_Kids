// T020 (P-38): the block language of the maze generator. Programs are plain JSON, so they can be checked, counted and run without eval.
//   {main: [block...], fn?: [block...]}   fn is the one function a `call` block runs (it may not call itself)
//   block = {b:'F'} | {b:'L'} | {b:'R'} | {b:'repeat', n, body} | {b:'if', sensor:'wall'|'clear', then, else?} | {b:'call'}
// Directions are numbers 0 north, 1 east, 2 south, 3 west. A forward step into a wall, an obstacle or out of the grid is a crash.
// Two runners with different shapes (recursive `run` for the item builder and the child's answer, a stack machine `runStack` for the independent check).
export const DIR_LETTER = Object.freeze(['N', 'E', 'S', 'W']);
export const DX = Object.freeze([0, 1, 0, -1]);
export const DY = Object.freeze([-1, 0, 1, 0]);
export const MAX_STEPS = 600;
export const LIMITS = Object.freeze({maxBlocks: 40, maxDepth: 3, maxRepeat: 30});
export const BLOCK_NAMES = Object.freeze(['F', 'L', 'R', 'repeat', 'if', 'call']);

const isList = x => Array.isArray(x);

/** Number of blocks. The definition of the function counts one block plus its body. */
export function sizeOf(program) {
  const list = l => l.reduce((n, b) => n + 1 + (b.body ? list(b.body) : 0) + (b.then ? list(b.then) : 0) + (b.else ? list(b.else) : 0), 0);
  return list(program.main) + (program.fn ? 1 + list(program.fn) : 0);
}

/** Which kinds of block a program uses (to see that the target concept is really in the reference). */
export function usedBlocks(program) {
  const seen = new Set();
  let nested = false;
  const walk = (l, insideRepeat) => {
    for (const b of l) {
      seen.add(b.b);
      if (b.b === 'repeat' && insideRepeat) nested = true;
      if (b.body) walk(b.body, insideRepeat || b.b === 'repeat');
      if (b.then) walk(b.then, insideRepeat);
      if (b.else) walk(b.else, insideRepeat);
    }
  };
  walk(program.main, false);
  if (program.fn) { seen.add('fn'); walk(program.fn, false); }
  if (nested) seen.add('nested_repeat');
  return seen;
}

/**
 * A program from a child or from a generator is accepted only in this exact shape: known blocks, whole numbers, small sizes, no calls without a function,
 * no call inside the function. Returns true or false, never throws.
 */
export function validProgram(program, {allowed = BLOCK_NAMES} = {}) {
  try {
    if (!program || typeof program !== 'object' || Array.isArray(program) || !isList(program.main)) return false;
    if (program.fn !== undefined && !isList(program.fn)) return false;
    if (Object.keys(program).some(k => k !== 'main' && k !== 'fn')) return false;
    let calls = 0;
    const list = (l, depth, inFn) => {
      if (!isList(l) || depth > LIMITS.maxDepth) return false;
      return l.every(b => {
        if (!b || typeof b !== 'object' || !allowed.includes(b.b)) return false;
        const keys = Object.keys(b).sort().join(',');
        if (b.b === 'F' || b.b === 'L' || b.b === 'R') return keys === 'b';
        if (b.b === 'call') { calls++; return keys === 'b' && !inFn && program.fn !== undefined; }
        if (b.b === 'repeat') return keys === 'b,body,n' && Number.isInteger(b.n) && b.n >= 1 && b.n <= LIMITS.maxRepeat && list(b.body, depth + 1, inFn);
        if (b.b === 'if') return (keys === 'b,sensor,then' || keys === 'b,else,sensor,then') && (b.sensor === 'wall' || b.sensor === 'clear') && list(b.then, depth + 1, inFn) && (b.else === undefined || list(b.else, depth + 1, inFn));
        return false;
      });
    };
    if (!list(program.main, 1, false)) return false;
    if (program.fn !== undefined && !list(program.fn, 1, true)) return false;
    return sizeOf(program) <= LIMITS.maxBlocks && (program.fn === undefined || calls > 0);
  } catch { return false; }
}

const cell = (g, x, y) => x < 0 || y < 0 || x >= g.w || y >= g.h || g.blocked.has(x + ',' + y);
/** A grid object for the runners: {w, h, start:{x,y,dir}, goal:{x,y}, blocked:Set}. */
export const gridOf = ({grid, obstacles, start, goal}) => ({w: grid.w, h: grid.h, start, goal, blocked: new Set(obstacles.map(o => o.x + ',' + o.y))});

/** Recursive runner. Returns {status:'ok'|'crash'|'timeout', x, y, dir, steps, reached, path}. `path` is the list of cells visited. */
export function run(program, g, {limit = MAX_STEPS} = {}) {
  let {x, y, dir} = g.start, steps = 0, status = 'ok';
  const path = [x + ',' + y];
  const exec = list => {
    for (const b of list) {
      if (status !== 'ok') return;
      if (++steps > limit) { status = 'timeout'; return; }
      if (b.b === 'F') {
        const nx = x + DX[dir], ny = y + DY[dir];
        if (cell(g, nx, ny)) { status = 'crash'; return; }
        x = nx; y = ny; path.push(x + ',' + y);
      } else if (b.b === 'L') dir = (dir + 3) % 4;
      else if (b.b === 'R') dir = (dir + 1) % 4;
      else if (b.b === 'repeat') { for (let i = 0; i < b.n && status === 'ok'; i++) exec(b.body); }
      else if (b.b === 'if') {
        const ahead = cell(g, x + DX[dir], y + DY[dir]);
        exec((b.sensor === 'wall') === ahead ? b.then : (b.else || []));
      } else if (b.b === 'call') exec(program.fn || []);
    }
  };
  exec(program.main);
  return {status, x, y, dir, steps, reached: status === 'ok' && x === g.goal.x && y === g.goal.y, path};
}

/** The independent runner: an explicit stack of frames, no recursion, written separately from `run`. */
export function runStack(program, g, {limit = MAX_STEPS} = {}) {
  let x = g.start.x, y = g.start.y, d = g.start.dir, ticks = 0;
  const frames = [{list: program.main, i: 0, left: 1}];
  while (frames.length) {
    const f = frames[frames.length - 1];
    if (f.i >= f.list.length) { if (--f.left > 0) f.i = 0; else frames.pop(); continue; }
    const b = f.list[f.i++];
    if (++ticks > limit) return {status: 'timeout', x, y, reached: false};
    switch (b.b) {
      case 'F': { const nx = x + DX[d], ny = y + DY[d]; if (cell(g, nx, ny)) return {status: 'crash', x, y, reached: false}; x = nx; y = ny; break; }
      case 'L': d = (d + 3) % 4; break;
      case 'R': d = (d + 1) % 4; break;
      case 'repeat': frames.push({list: b.body, i: 0, left: b.n}); break;
      case 'if': { const ahead = cell(g, x + DX[d], y + DY[d]); frames.push({list: (b.sensor === 'wall') === ahead ? b.then : (b.else || []), i: 0, left: 1}); break; }
      case 'call': frames.push({list: program.fn || [], i: 0, left: 1}); break;
      default: return {status: 'crash', x, y, reached: false};
    }
  }
  return {status: 'ok', x, y, reached: x === g.goal.x && y === g.goal.y};
}

export const F = {b: 'F'}, L = {b: 'L'}, R = {b: 'R'};
export const repeat = (n, ...body) => ({b: 'repeat', n, body});
