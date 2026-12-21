// T020 (P-38): the searches that make a maze item trustworthy.
//   reachable(g)            BFS on cells: can the goal be reached at all?
//   minBlocks(g, opts)      the fewest blocks of a program WITHOUT the target concept that ends on the goal, up to a bound (Infinity when more than the bound).
// "Without the concept" is a bounded grammar, stated here so a reviewer can see what is searched:
//   flat       forward, turn left, turn right (no repeat, no if, no function)
//   one loop   the flat blocks and one level of `repeat n [flat body]`, n from 2 to MAX_N (no nesting, no if, no function)
//   two loops  the flat blocks and `repeat n [moves and one level of repeat]`
// Loop bodies are limited in size (LIMITS_OF_SEARCH). A solution outside this grammar is not looked for: the claim is "no program of that grammar with at most `limit` blocks reaches the goal".
import {DX, DY} from './blocks.mjs';

export const MAX_N = 20;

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

/** One pass of a flat list of moves (0 forward, 1 left, 2 right) from a state: the next state, or -1 on a crash. */
function pass(g, s, body) {
  let d = s & 3, c = s >> 2, x = c % g.w, y = (c - x) / g.w;
  for (const t of body) {
    if (t === 0) { const nx = x + DX[d], ny = y + DY[d]; if (!free(g, nx, ny)) return -1; x = nx; y = ny; }
    else d = t === 1 ? (d + 3) % 4 : (d + 1) % 4;
  }
  return stateOf(g, x, y, d);
}

// An item is {t: 0|1|2} (a move) or {t: 3, n, body: [item...], cost}. cost counts the repeat block and everything inside it.
const move = [{t: 0, cost: 1}, {t: 1, cost: 1}, {t: 2, cost: 1}];
function applyItem(g, it, s) {
  if (it.t < 3) return pass(g, s, [it.t]);
  for (let i = 0; i < it.n; i++) { for (const b of it.body) { s = applyItem(g, b, s); if (s < 0) return -1; } }
  return s;
}
const applyList = (g, list, s) => { for (const it of list) { s = applyItem(g, it, s); if (s < 0) return -1; } return s; };

/**
 * Every body of at most `cap` blocks that can be walked from state `s` without a crash, made of the given items (moves, or moves and one level of loops).
 * Two turns that cancel (left then right) and three turns in a row are left out: a shorter body does the same.
 */
function bodiesFrom(g, s, pool, cap, cache) {
  const key = s + ':' + cap + ':' + pool.length;
  const hit = cache.get(key);
  if (hit) return hit;
  const out = [];
  const walk = (state, seq, cost) => {
    if (seq.length) out.push({seq, cost});
    for (const it of pool) {
      if (cost + it.cost > cap) continue;
      const last = seq[seq.length - 1];
      if (it.t === 1 && last?.t === 2) continue;
      if (it.t === 2 && last?.t === 1) continue;
      if (it.t > 0 && it.t < 3 && last?.t === it.t && seq[seq.length - 2]?.t === it.t) continue;
      const next = applyItem(g, it, state);
      if (next >= 0) walk(next, [...seq, it], cost + it.cost);
    }
  };
  walk(s, [], 0);
  cache.set(key, out);
  return out;
}

/**
 * The loop items that can start at state s: `repeat n [body]` for each feasible body of the pool and each n from 2 to MAX_N.
 * For the shortest-path search only the cheapest item per end state matters (`all` false); the pool of level two needs every item (`all` true).
 */
function loopEdges(g, s, pool, cap, cache, all = false) {
  const best = new Map(), edges = [];
  for (const {seq, cost} of bodiesFrom(g, s, pool, cap, cache)) {
    let t = s;
    for (let n = 1; n <= MAX_N; n++) {
      t = applyList(g, seq, t);
      if (t < 0) break;
      if (n < 2) continue;
      const e = {to: t, cost: 1 + cost, item: {t: 3, n, body: seq, cost: 1 + cost}};
      if (all) edges.push(e);
      else if (!best.has(t) || best.get(t).cost > e.cost) best.set(t, e);
    }
  }
  return all ? edges : [...best.values()];
}

/**
 * The fewest blocks of a program that ends on the goal, in a grammar WITHOUT the target concept. `depth` says how many levels of repeat blocks it may use:
 *   0  only forward, left and right (the concept "repeat" is missing)
 *   1  and one level of `repeat n [moves]` (the concept "nested repeat" is missing)
 *   2  and `repeat n [moves and one level of repeat]` (the concepts "if" and "function" are missing: a child may still nest loops)
 * A repeat count goes up to MAX_N. The loop bodies are limited to `cap1` blocks (level one) and `cap2` blocks (level two), see `LIMITS_OF_SEARCH`.
 * Returns the number, or Infinity when no program of at most `bound` blocks exists in the grammar. `loops: true` is the old name of depth 1.
 */
export function minBlocks(g, {depth, loops, bound}) {
  const level = depth ?? (loops ? 1 : 0);
  const S = g.w * g.h * 4, cache = new Map();
  const cap1 = Math.min(bound - 1, LIMITS_OF_SEARCH.cap1), cap2 = Math.min(bound - 1, LIMITS_OF_SEARCH.cap2);
  const dist = new Int16Array(S).fill(32767);
  const layers = Array.from({length: bound + 1}, () => []);
  const start = stateOf(g, g.start.x, g.start.y, g.start.dir);
  dist[start] = 0; layers[0].push(start);
  for (let c = 0; c <= bound; c++) {
    for (const s of layers[c]) {
      if (dist[s] !== c) continue;
      const cellIdx = s >> 2, x = cellIdx % g.w, y = (cellIdx - x) / g.w;
      if (x === g.goal.x && y === g.goal.y) return c;
      const edges = move.map(it => ({to: applyItem(g, it, s), cost: 1})).filter(e => e.to >= 0);
      if (level >= 1 && bound - c >= 3) for (const e of loopEdges(g, s, move, cap1, cache)) edges.push(e);
      if (level >= 2 && bound - c >= 4) {
        // level two: the pool is the moves and every level one loop that can be walked somewhere on this grid (worked out once)
        if (!cache.has('pool')) cache.set('pool', [...move, ...allLoopItems(g, start, bound, cache)]);
        for (const e of loopEdges(g, s, cache.get('pool'), cap2, cache)) edges.push(e);
      }
      for (const e of edges) {
        const cost = c + e.cost;
        if (cost <= bound && dist[e.to] > cost) { dist[e.to] = cost; layers[cost].push(e.to); }
      }
    }
  }
  return Infinity;
}

/** What the search covers. A claim "needs the concept" means: no program in the grammar above, with loop bodies within these sizes, fits the block limit. */
export const LIMITS_OF_SEARCH = Object.freeze({cap1: 7, cap2: 7, maxN: MAX_N});

/** Every level one loop (`repeat n [moves]`, at most 4 moves in the body) that can be walked from some state reachable from the start by moves. Each one once, by its text. */
function allLoopItems(g, start, bound, cache) {
  const seenState = new Map([[start, 0]]), queue = [start], items = new Map();
  while (queue.length) {
    const st = queue.shift(), at = seenState.get(st);
    if (at >= bound - 2) continue;      // a loop item needs at least 3 more blocks to be of use: states farther than this cannot start one within the bound
    for (const e of loopEdges(g, st, move, Math.min(4, LIMITS_OF_SEARCH.cap1, bound - 2), cache, true)) items.set(e.item.body.map(b => b.t).join('') + 'x' + e.item.n, e.item);
    for (let t = 0; t < 3; t++) { const n = pass(g, st, [t]); if (n >= 0 && !seenState.has(n)) { seenState.set(n, at + 1); queue.push(n); } }
  }
  return [...items.values()];
}
