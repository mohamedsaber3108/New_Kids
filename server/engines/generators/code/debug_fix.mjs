// gen.code.debug_fix: a correct program, ONE bug from a typed list, and four candidate fixes. The child picks the change that repairs the program.
// Two families: a robot program on a small grid (band A: "find the wrong step") and a pseudo-code program from the authored bank (bands C and D).
// Typed bugs: wrong turn, missing step, extra step, swapped steps (robot); wrong constant, wrong loop count, inverted condition, missing step, swapped steps (code).
// The tests are the run itself: the goal is reached, or the expected output is printed. They FAIL before the fix, PASS after it, and FAIL for every wrong fix.
// The catalog type `debug_fix` (the child edits the code) needs a code sandbox; here the item is a `choose_one`, so it can be played now.
import {rngOf, levelOf, difficultyAt, pickByLevel, buildItem, scoreChoice, validateItem, numbersIn} from '../framework.mjs';
import {runStack, run, gridOf, DIR_LETTER} from './blocks.mjs';
import {layOut} from './maze.mjs';
import {lines, headerOf, run as runPseudo, render, runAsJavaScript} from './pseudo.mjs';
import {TEMPLATES, instantiate, constantsOf} from './bank.mjs';

export const meta = {id: 'gen.code.debug_fix', version: 1, skills: ['code.L03.s1', 'code.L03.s2', 'code.L16.s2', 'code.L19.s2'], difficulty: {min: 400, max: 1400}, activity: 'choose_one'};
const ID = meta.id;
const GRID_SKILLS = new Set(['code.L03.s1', 'code.L03.s2']);
const TEXT_BANDS = {'code.L16.s2': ['B', 'C'], 'code.L19.s2': ['C', 'D']};
const BLOCK_EN = {F: 'move forward', L: 'turn left', R: 'turn right'};
const BLOCK_AR = {F: 'تقدّم خطوة', L: 'انعطف يسارًا', R: 'انعطف يمينًا'};
const OTHER = {F: ['L', 'R'], L: ['F', 'R'], R: ['F', 'L']};
const same = (a, b) => ({ar: a, en: b});
const clone = x => structuredClone(x);

// ---------------------------------------------------------------- family 1: a robot program

export const applyGrid = (main, e) => {
  const m = main.map(b => ({...b}));
  if (e.op === 'replace') m[e.i] = {b: e.b};
  else if (e.op === 'insert') m.splice(e.i, 0, {b: e.b});
  else if (e.op === 'delete') m.splice(e.i, 1);
  else if (e.op === 'swap') [m[e.i], m[e.i + 1]] = [m[e.i + 1], m[e.i]];
  return m;
};
const describeGrid = e => {
  const k = e.i + 1;
  if (e.op === 'replace') return same(`غيّر القطعة رقم ${k} إلى «${BLOCK_AR[e.b]}»`, `Change block ${k} to "${BLOCK_EN[e.b]}"`);
  if (e.op === 'insert') return e.i === 0 ? same(`أضف في البداية قطعة «${BLOCK_AR[e.b]}»`, `Add a "${BLOCK_EN[e.b]}" block at the start`) : same(`أضف بعد القطعة رقم ${e.i} قطعة «${BLOCK_AR[e.b]}»`, `Add a "${BLOCK_EN[e.b]}" block after block ${e.i}`);
  if (e.op === 'delete') return same(`احذف القطعة رقم ${k}`, `Remove block ${k}`);
  return same(`بدّل القطعتين ${k} و${k + 1}`, `Swap blocks ${k} and ${k + 1}`);
};
const editNumbers = e => (e.op === 'insert' ? [e.i] : e.op === 'swap' ? [e.i + 1, e.i + 2] : [e.i + 1]);

function gridBugs(main, rng) {
  const out = [];
  const turns = main.map((b, i) => (b.b !== 'F' ? i : -1)).filter(i => i >= 0), fwds = main.map((b, i) => (b.b === 'F' ? i : -1)).filter(i => i >= 0);
  if (turns.length) { const i = rng.pick(turns); out.push({kind: 'wrong_turn', bug: {op: 'replace', i, b: main[i].b === 'L' ? 'R' : 'L'}, fix: {op: 'replace', i, b: main[i].b}}); }
  if (fwds.length > 2) { const i = rng.pick(fwds); out.push({kind: 'missing_step', bug: {op: 'delete', i}, fix: {op: 'insert', i, b: 'F'}}); }
  { const i = rng.int(0, main.length); out.push({kind: 'extra_step', bug: {op: 'insert', i, b: 'F'}, fix: {op: 'delete', i}}); }
  const swaps = main.map((b, i) => (i < main.length - 1 && b.b !== main[i + 1].b ? i : -1)).filter(i => i >= 0);
  if (swaps.length) { const i = rng.pick(swaps); out.push({kind: 'swapped', bug: {op: 'swap', i}, fix: {op: 'swap', i}}); }
  return rng.shuffle(out);
}

function gridFamily({rng, level, band}) {
  const segments = 3 + (level > 0.5 ? 1 : 0), main = [];
  for (let i = 0; i < segments; i++) {
    for (let k = rng.int(1, 2); k > 0; k--) main.push({b: 'F'});
    if (i < segments - 1) main.push({b: rng.chance(0.5) ? 'L' : 'R'});
  }
  const program = {main}, dir = rng.int(0, 3);
  const laid = layOut({rng, level, band, program, dir});
  if (!laid) return null;
  const {w, h, path, start, goal} = laid;
  const onPath = new Set(path.map(p => p.x + ',' + p.y));
  const free = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!onPath.has(x + ',' + y)) free.push({x, y});
  const obstacles = rng.shuffle(free).slice(0, Math.min(free.length, Math.floor(level * 2.99))).sort((a, b) => a.y - b.y || a.x - b.x);
  const g = gridOf({grid: {w, h}, obstacles, start, goal});
  if (!run(program, g).reached) return null;
  const reaches = m => runStack({main: m}, g).reached;
  // one bug whose tests fail before the fix
  const chosen = gridBugs(main, rng).find(c => !reaches(applyGrid(main, c.bug)) && applyGrid(applyGrid(main, c.bug), c.fix).map(b => b.b).join('') === main.map(b => b.b).join(''));
  if (!chosen) return null;
  const buggy = applyGrid(main, chosen.bug);
  // every single change of the buggy program; the ones that fail the tests are the wrong fixes
  const edits = [];
  for (let i = 0; i < buggy.length; i++) { for (const b of OTHER[buggy[i].b]) edits.push({op: 'replace', i, b}); edits.push({op: 'delete', i}); if (i < buggy.length - 1 && buggy[i].b !== buggy[i + 1].b) edits.push({op: 'swap', i}); }
  for (let i = 0; i <= buggy.length; i++) for (const b of ['F', 'L', 'R']) edits.push({op: 'insert', i, b});
  const sig = e => JSON.stringify(e);
  const wrong = rng.shuffle(edits.filter(e => sig(e) !== sig(chosen.fix) && !reaches(applyGrid(buggy, e)))).slice(0, 14);
  if (wrong.length < 3) return null;
  const candidates = wrong.map(e => ({canon: sig(e), text: describeGrid(e), misconception: e.op === chosen.fix.op && e.i !== chosen.fix.i ? 'df_wrong_place' : 'df_other_change', numbers: editNumbers(e), edit: e}));
  const correct = {canon: sig(chosen.fix), text: describeGrid(chosen.fix), numbers: editNumbers(chosen.fix)};
  const item = buildItem({
    rng, generatorId: ID, band, difficulty: difficultyAt(meta, level),
    stem: same('يجب أن يصل الروبوت إلى النجمة، لكن هذا البرنامج لا يصل. أي تغيير يصلحه؟', 'The robot should reach the star, but this program does not. Which change fixes it?'),
    visual: {kind: 'robot_program', grid: {w, h}, obstacles, start: {x: start.x, y: start.y, dir: DIR_LETTER[dir]}, goal: {x: goal.x, y: goal.y}, program: buggy.map(b => b.b)},
    correct, candidates,
    params: {family: 'grid', numbers: [buggy.length], bug: chosen.kind, ref: main.map(b => b.b), buggy: buggy.map(b => b.b), grid: {w, h}, obstacles, start: {x: start.x, y: start.y, dir}, goal: {x: goal.x, y: goal.y}},
  });
  if (!item) return null;
  // the edits of the options, by their canon, so `validate` can try each one again
  item.key.params.edits = Object.fromEntries([[correct.canon, chosen.fix], ...candidates.map(c => [c.canon, c.edit])].filter(([k]) => item.public.options.some(o => item.key.params.canon[o.id] === k)));
  return item;
}

// ---------------------------------------------------------------- family 2: a pseudo-code program

const SIMPLE = new Set(['set', 'print', 'say']);
const bump = (text, d) => String(text).replace(/\d+/g, m => String(Math.max(0, Number(m) + d)));
const FLIPS = [[' > ', ' < '], [' < ', ' > '], [' == ', ' != '], [' and ', ' or '], [' or ', ' and ']];

/** Every single change of a program as {kind, n (line), edit, undo}. `undo` turns the changed program back into the original. */
export function mutations(ast) {
  const out = [], ls = lines(ast);
  ls.forEach((l, idx) => {
    const s = l.stmt, n = idx + 1;
    if (!s) return;
    const patch = (kind, key, value) => out.push({kind, n, edit: {op: 'patch', n, patch: {[key]: value}}, undo: {op: 'patch', n, patch: {[key]: s[key]}}});
    if (s.s === 'set' && /\d/.test(s.e)) for (const d of [1, -1]) patch('constant', 'e', bump(s.e, d));
    if (s.s === 'repeat' && Number.isInteger(s.n)) { patch('loop', 'n', s.n + 1); if (s.n > 1) patch('loop', 'n', s.n - 1); }
    if (s.s === 'for' && Number.isInteger(s.to)) { patch('loop', 'to', s.to + 1); if (s.to > s.from) patch('loop', 'to', s.to - 1); }
    if (s.s === 'while' || s.s === 'if') {
      for (const [a, b] of FLIPS) if (s.c.includes(a)) { patch('condition', 'c', s.c.replace(a, b)); break; }
      if (/\d/.test(s.c)) patch('constant', 'c', bump(s.c, 1));
    }
    const next = l.list[l.index + 1];
    if (SIMPLE.has(s.s) && next && SIMPLE.has(next.s) && headerOf(s) !== headerOf(next)) out.push({kind: 'swap', n, edit: {op: 'swap', n}, undo: {op: 'swap', n}});
    const before = l.list[l.index - 1];
    if (s.s === 'set' && (l.index === 0 || SIMPLE.has(before.s))) {
      // where the line goes back: after its simple neighbour, at the top, or first inside the body or the `then` part of the statement that holds it
      let where = null;
      if (l.index > 0) where = {after: n - 1};
      else if (l.depth === 0) where = {top: true};
      else {
        const parentIdx = ls.findIndex(x => x.stmt && (x.stmt.body === l.list || x.stmt.then === l.list));
        if (parentIdx >= 0) where = {inside: parentIdx + 1, key: ls[parentIdx].stmt.body === l.list ? 'body' : 'then'};
      }
      if (where) out.push({kind: 'missing', n, edit: {op: 'delete', n}, undo: {op: 'insert', stmt: clone(s), where}});
    }
  });
  // A change that leaves the line as it is (a constant of 0 made smaller, a repeat of 1 made smaller) is not a change: it is never offered.
  return out.filter(m => m.edit.op !== 'patch' || lineText(applyText(ast, m.edit), m.n) !== lineText(ast, m.n));
}

export function applyText(ast, e) {
  const copy = clone(ast), ls = lines(copy);
  if (e.op === 'patch') Object.assign(ls[e.n - 1].stmt, e.patch);
  else if (e.op === 'delete') ls[e.n - 1].list.splice(ls[e.n - 1].index, 1);
  else if (e.op === 'swap') { const l = ls[e.n - 1]; [l.list[l.index], l.list[l.index + 1]] = [l.list[l.index + 1], l.list[l.index]]; }
  else if (e.op === 'insert') {
    if (e.where.top) copy.splice(0, 0, clone(e.stmt));
    else if (e.where.after !== undefined) { const l = ls[e.where.after - 1]; l.list.splice(l.index + 1, 0, clone(e.stmt)); }
    else ls[e.where.inside - 1].stmt[e.where.key].unshift(clone(e.stmt));
  }
  return copy;
}
const lineText = (ast, n) => lines(ast)[n - 1].text.trim().replace(/:$/, '');
function describeText(ast, e) {
  if (e.op === 'patch') { const t = lineText(applyText(ast, e), e.n); return same(`السطر ${e.n} يصبح: ${t}`, `Line ${e.n} becomes: ${t}`); }
  if (e.op === 'delete') return same(`احذف السطر ${e.n}`, `Delete line ${e.n}`);
  if (e.op === 'swap') return same(`بدّل السطرين ${e.n} و${e.n + 1}`, `Swap lines ${e.n} and ${e.n + 1}`);
  const t = headerOf(e.stmt);
  if (e.where.top) return same(`أضف في أول البرنامج: ${t}`, `Add at the top: ${t}`);
  const at = e.where.after ?? e.where.inside;
  return same(`أضف بعد السطر ${at}: ${t}`, `Add after line ${at}: ${t}`);
}
const editLines = e => [e.n, e.where?.after, e.where?.inside, e.op === 'swap' ? e.n + 1 : undefined].filter(x => Number.isInteger(x));
const safeRun = ast => { try { return runPseudo(ast).join('\n'); } catch { return null; } };
const safeJs = ast => { try { return runAsJavaScript(ast).join('\n'); } catch { return null; } };

function textFamily({rng, level, band, skillId}) {
  const bands = TEXT_BANDS[skillId];
  const options = TEMPLATES.filter(t => bands.includes(t.band));
  const tpl = pickByLevel(rng, level, options.map(t => ({center: t.center, t}))).t;
  const filled = instantiate(tpl, rng, level);
  const expected = safeRun(filled.ast);
  if (!expected || expected.split('\n').length > 6) return null;
  // one bug: a single change of the correct program that changes its output
  const bugs = rng.shuffle(mutations(filled.ast)).filter(m => { const out = safeRun(applyText(filled.ast, m.edit)); return out !== null && out !== '' && out !== expected; });
  const bug = bugs[0];
  if (!bug) return null;
  const buggyAst = applyText(filled.ast, bug.edit), actual = safeRun(buggyAst);
  const fix = bug.undo;
  if (render(applyText(buggyAst, fix)) !== render(filled.ast)) return null;
  const sig = e => JSON.stringify(e);
  const tries = mutations(buggyAst).filter(m => sig(m.edit) !== sig(fix));
  // a wrong option must fail in BOTH runners: the two read a variable before it is set differently (an error in one, nothing in the other)
  const wrong = rng.shuffle(tries).filter(m => { const next = applyText(buggyAst, m.edit); return safeRun(next) !== expected && safeJs(next) !== expected; }).slice(0, 12);
  const sameKind = bug.kind;
  const cand = wrong.map(m => ({
    canon: sig(m.edit), text: describeText(buggyAst, m.edit), edit: m.edit,
    misconception: m.n === bug.n ? 'df_wrong_amount' : m.kind === sameKind ? 'df_wrong_place' : m.kind === 'condition' ? 'df_flipped_instead' : m.kind === 'swap' ? 'df_swapped_instead' : m.kind === 'missing' ? 'df_removed_instead' : 'df_other_change',
    numbers: [...editLines(m.edit), ...numbersIn(describeText(buggyAst, m.edit).en)],
  }));
  const correct = {canon: sig(fix), text: describeText(buggyAst, fix), numbers: [...editLines(fix), ...numbersIn(describeText(buggyAst, fix).en)]};
  const show = out => out.split('\n').join(', ');
  const outNumbers = [...numbersIn(expected), ...numbersIn(actual)];
  const item = buildItem({
    rng, generatorId: ID, band, difficulty: difficultyAt(meta, level),
    stem: same(`يجب أن يطبع هذا البرنامج: ${show(expected)}، لكنه يطبع: ${show(actual)}. أي تغيير يصلحه؟`, `This program should print: ${show(expected)}, but it prints: ${show(actual)}. Which change fixes it?`),
    visual: {kind: 'code', lines: lines(buggyAst).map((l, i) => ({n: i + 1, text: l.text}))},
    correct, candidates: cand,
    params: {family: 'text', numbers: [...outNumbers, ...filled.numbers, ...constantsOf(tpl), ...lines(buggyAst).map((_, i) => i + 1)], tpl: tpl.id, bug: bug.kind, ast: filled.ast, buggy: buggyAst, expected, actual},
  });
  if (!item) return null;
  const all = Object.fromEntries([[correct.canon, fix], ...cand.map(c => [c.canon, c.edit])]);
  item.key.params.edits = Object.fromEntries(item.public.options.map(o => [item.key.params.canon[o.id], all[item.key.params.canon[o.id]]]));
  // the numbers an option shows are numbers of its own text
  item.key.params.numbers.push(...item.public.options.flatMap(o => numbersIn(o.text.en)));
  return item;
}

export function generate({seed, targetDifficulty, band, skillId}) {
  const rng = rngOf(seed), level = levelOf(meta, targetDifficulty, rng);
  if (!meta.skills.includes(skillId)) return null;
  return GRID_SKILLS.has(skillId) ? gridFamily({rng, level, band, skillId}) : textFamily({rng, level, band, skillId});
}

export const check = scoreChoice;

/** The independent check: every option is tried again with the other runner (`runStack`, or the JavaScript form); only the keyed one may pass; the program before the fix must fail. */
export function validate(item) {
  const out = {solvable: false, unique_or_all_accepted: false, within_band_limits: false};
  try {
    const {params} = item.key;
    let passes;
    if (params.family === 'grid') {
      const g = gridOf({grid: params.grid, obstacles: params.obstacles, start: params.start, goal: params.goal});
      const toMain = list => list.map(b => ({b}));
      passes = e => runStack({main: applyGrid(toMain(params.buggy), e)}, g).reached;
      if (runStack({main: toMain(params.buggy)}, g).reached || !runStack({main: toMain(params.ref)}, g).reached) return out;      // tests must fail before and pass for the reference
      if (item.public.visual.program.join('') !== params.buggy.join('')) return out;
    } else {
      const js = ast => { try { return runAsJavaScript(ast).join('\n'); } catch { return null; } };
      if (js(params.buggy) === params.expected || js(params.ast) !== params.expected || js(params.buggy) !== params.actual) return out;
      if (item.public.visual.lines.map(l => l.text).join('\n') !== render(params.buggy)) return out;
      passes = e => js(applyText(params.buggy, e)) === params.expected;
    }
    const result = validateItem(item, {
      generatorId: ID, visualNumbers: () => [],
      solve: p => { const ok = Object.entries(p.edits).filter(([, e]) => passes(e)).map(([canon]) => canon); return ok.length === 1 ? ok[0] : 'none:' + ok.length; },
    });
    Object.assign(out, result);
    const optionNumbers = item.public.options.flatMap(o => numbersIn(o.text.en));
    if (!optionNumbers.every(n => params.numbers.map(Number).includes(n) || (params.family === 'grid' && n <= params.buggy.length + 2))) out.within_band_limits = false;
  } catch { out.solvable = false; }
  return out;
}
