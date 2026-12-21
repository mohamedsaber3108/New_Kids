// T020 (P-38): the authored bank of small programs (server/content/code_programs.json) and how a seed fills it.
import {readFileSync} from 'node:fs';
import {parse} from 'mathjs';
import {SAFE_NAMES} from './pseudo.mjs';

export const TEMPLATES = Object.freeze(JSON.parse(readFileSync(new URL('../../../content/code_programs.json', import.meta.url), 'utf8')).templates);
/**
 * Template expressions are text that mathjs reads and that is also pasted into JavaScript for the independent check. Only our own file is ever read, but the file is
 * checked at load all the same: only numbers, names, + - * % comparisons and and/or/not. A function call, an assignment or an index would stop the server at start.
 * (node:vm is not a security boundary; the protection is that no child text ever reaches it.)
 */
const OK_NODES = new Set(['OperatorNode', 'ConstantNode', 'SymbolNode', 'ParenthesisNode']);
export function checkExpression(text, where) {
  const plain = String(text).replace(/[@$][a-z]+/g, 'v');
  if (!/^[\w\s+\-*%<>=!()]+$/.test(plain)) throw new Error('bad_template_expression: ' + where + ': ' + text);
  parse(plain).traverse(node => { if (!OK_NODES.has(node.type)) throw new Error('bad_template_expression: ' + where + ': ' + text + ' (' + node.type + ')'); });
}
function checkProgram(list, where) {
  for (const s of list) {
    for (const k of ['e', 'c', 'n', 'from', 'to']) if (typeof s[k] === 'string') checkExpression(s[k], where + '.' + s.s + '.' + k);
    for (const k of ['body', 'then', 'else']) if (s[k]) checkProgram(s[k], where);
  }
}
for (const t of TEMPLATES) checkProgram(t.program, t.id);
export const TEMPLATE_BY_ID = new Map(TEMPLATES.map(t => [t.id, t]));

/** A whole number in [min, max] where the top of the range grows with the level (0 to 1): the easiest setting uses the lower 40%, the hardest all of it. */
const drawIn = (rng, [min, max], level) => rng.int(min, Math.max(min + 1, min + Math.round((max - min) * (0.4 + 0.6 * level))));

/** All the whole numbers written in the template itself (the constants like 0 and 1 and 2). */
export function constantsOf(template) {
  const out = new Set();
  const walk = v => {
    if (typeof v === 'number') out.add(v);
    else if (typeof v === 'string') for (const m of v.replace(/[@$][a-zA-Z_]+/g, ' ').matchAll(/\d+/g)) out.add(Number(m[0]));
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  walk(template.program);
  return out;
}

/**
 * Fills a template from a seeded random source. Returns {ast, names, params, lists, numbers}: `numbers` holds every number the draw produced,
 * so a test can check that every number a child reads is one the item was built from (plus the constants of the template).
 */
export function instantiate(template, rng, level) {
  const pool = rng.shuffle([...SAFE_NAMES]);
  const names = {};
  template.vars.forEach((v, i) => { names[v] = pool[i]; });
  const params = {};
  for (const [k, range] of Object.entries(template.params || {})) params[k] = drawIn(rng, range, level);
  const lists = {};
  for (const [k, spec] of Object.entries(template.lists || {})) {
    const len = drawIn(rng, spec.len, level);
    lists[k] = Array.from({length: len}, () => drawIn(rng, spec.range, level));
  }
  const fill = v => {
    if (typeof v === 'string') {
      if (v.startsWith('$') && lists[v.slice(1)]) return [...lists[v.slice(1)]];
      const text = v.replace(/@([a-z]+)/g, (_, k) => names[k]).replace(/\$([a-z]+)/g, (_, k) => String(params[k]));
      return /^-?\d+$/.test(text) && (v.startsWith('$') && !v.includes(' ')) ? Number(text) : text;
    }
    if (Array.isArray(v)) return v.map(fill);
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fill(x)]));
    return v;
  };
  const ast = fill(template.program);
  return {ast, names, params, lists, numbers: [...Object.values(params), ...Object.values(lists).flat()]};
}
