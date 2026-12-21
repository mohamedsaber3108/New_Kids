// T020 (P-38): the small pseudo-code language of predict_output and debug_fix. A program is a JSON list of statements:
//   {s:'set', v, e} {s:'print', e} {s:'say', text} {s:'repeat', n, body} {s:'for', v, from, to, body} {s:'each', v, list, body}
//   {s:'while', c, body} {s:'if', c, then, else?}
// Expressions are strings in the mathjs syntax subset of whole numbers: + - * % comparisons, `and`, `or`, `not`. Three things come from one program:
//   render(ast)        the text a child reads
//   run(ast)           the output, by our interpreter (mathjs evaluates the expressions; no eval)
//   toJavaScript(ast)  the same program as JavaScript, for the independent check (it is run in a throw-away node:vm context by the tests and `validate`)
import vm from 'node:vm';
import {create, all} from 'mathjs';

const math = create(all, {});
const compiled = new Map();
// A compiled expression and the names it reads. mathjs would read an unknown name like `m` as the unit metre, so a name that was never set is refused here.
const expr = text => {
  let c = compiled.get(text);
  if (!c) { const node = math.parse(text); c = {code: node.compile(), symbols: node.filter(n => n.isSymbolNode).map(n => n.name)}; compiled.set(text, c); }
  return c;
};
export const STEP_CAP = 3000;
/** Names a generator may use for variables: none is a constant or a function of mathjs, none is `i` or `e`. */
export const SAFE_NAMES = Object.freeze(['x', 'y', 'z', 'n', 'm', 'p', 'q', 'total', 'score', 'steps', 'lives', 'points', 'coins', 'apples', 'stars']);

const fail = code => Object.assign(new Error(code), {code});

/** Runs the program. Returns the output lines. Throws `step_cap` for a loop that does not end and `bad_program` for anything the language does not have. */
export function run(ast) {
  const scope = new Map(), out = [];
  let steps = 0;
  const num = v => { if (!Number.isInteger(v)) throw fail('bad_program'); return v; };
  const val = text => {
    if (typeof text === 'number') return text;
    const c = expr(text);
    for (const name of c.symbols) if (!scope.has(name)) throw fail('undefined_variable');
    return c.code.evaluate(scope);
  };
  const exec = list => {
    for (const s of list) {
      if (++steps > STEP_CAP) throw fail('step_cap');
      switch (s.s) {
        case 'set': scope.set(s.v, num(val(s.e))); break;
        case 'print': out.push(String(val(s.e))); break;
        case 'say': out.push(String(s.text)); break;
        case 'repeat': { const n = num(val(s.n)); for (let i = 0; i < n; i++) { if (++steps > STEP_CAP) throw fail('step_cap'); exec(s.body); } break; }
        case 'for': { const a = num(val(s.from)), b = num(val(s.to)); for (let k = a; k <= b; k++) { if (++steps > STEP_CAP) throw fail('step_cap'); scope.set(s.v, k); exec(s.body); } break; }
        case 'each': for (const item of s.list) { if (++steps > STEP_CAP) throw fail('step_cap'); scope.set(s.v, item); exec(s.body); } break;
        case 'while': while (val(s.c) === true) { if (++steps > STEP_CAP) throw fail('step_cap'); exec(s.body); } break;
        case 'if': if (val(s.c) === true) exec(s.then); else exec(s.else || []); break;
        default: throw fail('bad_program');
      }
    }
  };
  exec(ast);
  return out;
}

const header = s => {
  switch (s.s) {
    case 'set': return `${s.v} = ${s.e}`;
    case 'print': return `print ${s.e}`;
    case 'say': return `print "${s.text}"`;
    case 'repeat': return `repeat ${s.n} times:`;
    case 'for': return `for ${s.v} from ${s.from} to ${s.to}:`;
    case 'each': return `for each ${s.v} in [${s.list.join(', ')}]:`;
    case 'while': return `while ${s.c}:`;
    case 'if': return `if ${s.c}:`;
    default: throw fail('bad_program');
  }
};
/** The text of one statement without its body, as it is shown on a line. */
export const headerOf = header;

/** The lines a child reads: {text, stmt, list, index, depth}. `else:` is a line of its own with stmt null. Line numbers are position + 1. */
export function lines(ast) {
  const out = [];
  const walk = (list, depth) => list.forEach((s, index) => {
    const pad = '  '.repeat(depth);
    out.push({text: pad + header(s), stmt: s, list, index, depth});
    if (s.body) walk(s.body, depth + 1);
    if (s.s === 'if') {
      walk(s.then, depth + 1);
      if (s.else && s.else.length) { out.push({text: pad + 'else:', stmt: null, owner: s, depth}); walk(s.else, depth + 1); }
    }
  });
  walk(ast, 0);
  return out;
}

/** The text of the program, two spaces per level. */
export const render = ast => lines(ast).map(l => l.text).join('\n');

const js = text => String(text).replace(/\band\b/g, '&&').replace(/\bor\b/g, '||').replace(/\bnot\b/g, '!');
/** The same program as JavaScript (a function body that pushes to `out`). */
export function toJavaScript(ast) {
  const lines = list => list.map(s => {
    switch (s.s) {
      case 'set': return `${s.v} = ${js(s.e)};`;
      case 'print': return `out.push(String(${js(s.e)}));`;
      case 'say': return `out.push(${JSON.stringify(String(s.text))});`;
      case 'repeat': return `for (let r${s.v ?? ''} = 0, lim = ${js(s.n)}; r${s.v ?? ''} < lim; r${s.v ?? ''}++) { guard(); ${lines(s.body)} }`;
      case 'for': return `for (${s.v} = ${js(s.from)}, lim_${s.v} = ${js(s.to)}; ${s.v} <= lim_${s.v}; ${s.v}++) { guard(); ${lines(s.body)} }`;
      case 'each': return `for (const item_${s.v} of ${JSON.stringify(s.list)}) { ${s.v} = item_${s.v}; guard(); ${lines(s.body)} }`;
      case 'while': return `while (${js(s.c)}) { guard(); ${lines(s.body)} }`;
      case 'if': return `if (${js(s.c)}) { ${lines(s.then)} } else { ${lines(s.else || [])} }`;
      default: throw fail('bad_program');
    }
  }).join('\n');
  return lines(ast);
}

/** Variables the program assigns (for the JavaScript `var` line). */
function assigned(ast, into = new Set()) {
  for (const s of ast) {
    if (s.v) into.add(s.v);
    for (const k of ['body', 'then', 'else']) if (s[k]) assigned(s[k], into);
  }
  return into;
}

// One context for every run: each program is wrapped in a function, so no variable outlives its run; the context has no globals and no way out.
const sandbox = vm.createContext(Object.create(null));
/** Runs the JavaScript form with a time limit. Returns the output lines. The text is made by this file only, never typed by a child. */
export function runAsJavaScript(ast) {
  const vars = [...assigned(ast)];
  const lims = vars.map(v => `lim_${v}`);
  const source = `(function () { 'use strict'; const out = []; let ticks = 0; const guard = () => { if (++ticks > ${STEP_CAP}) throw new Error('step_cap'); };\n` +
    `let ${[...vars, ...lims, 'lim'].join(', ')};\n${toJavaScript(ast)}\nreturn out; })()`;
  const result = vm.runInContext(source, sandbox, {timeout: 200});
  return [...result];
}
