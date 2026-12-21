// T020 (P-38): the searches that make a maze item trustworthy.
//   reachable(g)            BFS on cells: can the goal be reached at all?
//   minBlocks(g, opts)      the fewest blocks of a program WITHOUT the target concept that ends on the goal, up to a bound (Infinity when more than the bound).
// "Without the concept" is a bounded grammar, stated here so a reviewer can see what is searched:
//   flat       forward, turn left, turn right (no repeat, no if, no function)
//   one loop   the flat blocks and one level of `repeat n [flat body of 1 to MAX_BODY blocks]`, n from 2 to MAX_N (no nesting, no if, no function)
// A solution outside this grammar is not looked for: the claim is "no flat or one level loop program of at most `limit` blocks reaches the goal".
import {DX, DY} from './blocks.mjs';

export const MAX_BODY = 4;
export const MAX_N = 9;

const stateOf = (g, x, y, d) => (y * g.w + x) * 4 + d;
const free = (g, x, y) => x >= 0 && y >= 0 && x < g.w && y < g.h && !g.blocked.has(x + ',' + y);

/** True when the goal can be reached from the start by single steps over free cells. */
export function reachable(g) {
  const seen = new Set([g.start.x + ',' + g.start.y]), queue = [[g.start.x, g.start.y]];
  while (queue.length) {
    const [x, y] = queue.shift();
    if (x === g.goal.x && y === g.goal.y) return true;
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d], ny = y + DY[d], k = nx + ',' + ny;
      if (free(g, nx, ny) && !seen.has(k)) { seen.add(k); queue.push([nx, ny]); }
    }
  }
  return false;
}

/** The fewest single steps from the start to the goal over free cells (Infinity when there is no way). A corridor item needs this to equal the length of its path. */
export function shortestSteps(g) {
  const seen = new Map([[g.start.x + ',' + g.start.y, 0]]), queue = [[g.start.x, g.start.y]];
  while (queue.length) {
    const [x, y] = queue.shift(), here = seen.get(x + ',' + y);
    if (x === g.goal.x && y === g.goal.y) return here;
    for (let d = 0; d < 4; d++) {
      const nx = x + DX[d], ny = y + DY[d], k = nx + ',' + ny;
      if (free(g, nx, ny) && !seen.has(k)) { seen.set(k, here + 1); queue.push([nx, ny]); }
    }
  }
  return Infinity;
}

/** All flat bodies of 1 to `max` blocks as arrays of 0 forward, 1 left, 2 right. */
function bodies(max) {
  const out = [];
  const grow = (cur) => { if (cur.length) out.push(cur); if (cur.length < max) for (let t = 0; t < 3; t++) grow([...cur, t]); };
  grow([]);
  return out;
}
const BODIES = bodies(MAX_BODY);

/** One pass of a flat body from a state: the next state, or -1 on a crash. */
function pass(g, s, body) {
  let d = s & 3, c = s >> 2, x = c % g.w, y = (c - x) / g.w;
  for (const t of body) {
    if (t === 0) { const nx = x + DX[d], ny = y + DY[d]; if (!free(g, nx, ny)) return -1; x = nx; y = ny; }
    else d = t === 1 ? (d + 3) % 4 : (d + 1) % 4;
  }
  return stateOf(g, x, y, d);
}

/**
 * The fewest blocks (a repeat counts 1 plus its body) of a program in the grammar that ends on the goal. `loops:false` is the flat grammar.
 * Returns the number, or Infinity when none exists with `bound` blocks or fewer.
 */
export function minBlocks(g, {loops, bound}) {
  const S = g.w * g.h * 4;
  const items = [[[0], 1], [[1], 1], [[2], 1]].map(([b, c]) => ({body: b, n: 1, cost: c}));
  if (loops) for (const body of BODIES) for (let n = 2; n <= MAX_N; n++) items.push({body, n, cost: 1 + body.length});
  const onePass = new Map();
  const dist = new Int16Array(S).fill(32767);
  const layers = Array.from({length: bound + 1}, () => []);
  const start = stateOf(g, g.start.x, g.start.y, g.start.dir);
  dist[start] = 0; layers[0].push(start);
  for (let c = 0; c <= bound; c++) {
    for (const s of layers[c]) {
      if (dist[s] !== c) continue;
      const cellIdx = s >> 2, x = cellIdx % g.w, y = (cellIdx - x) / g.w;
      if (x === g.goal.x && y === g.goal.y) return c;
      for (const it of items) {
        const cost = c + it.cost;
        if (cost > bound) continue;
        let key = onePass.get(it.body);
        if (!key) { key = new Int16Array(S).fill(-2); onePass.set(it.body, key); }
        let t = s;
        for (let i = 0; i < it.n && t >= 0; i++) {
          if (key[t] === -2) key[t] = pass(g, t, it.body);
          t = key[t];
        }
        if (t >= 0 && dist[t] > cost) { dist[t] = cost; layers[cost].push(t); }
      }
    }
  }
  return Infinity;
}
