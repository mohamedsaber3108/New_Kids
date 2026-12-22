// T014 (P-34): activity type registry, batch 1. The only place a key is read.
// Each type: {id, archetype, bands, validatePayload, publicView, score(key, response), a11y}.
// Responses use ids; text answers are compared trimmed and case-insensitively. No randomness, no clock.

const ok = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const bi = value => ok(value) && typeof value.ar === 'string' && value.ar.length > 0 && typeof value.en === 'string' && value.en.length > 0;
const ids = value => Array.isArray(value) && value.every(x => typeof x === 'string');
const choices = value => Array.isArray(value) && value.length >= 2 && value.length <= 6 && value.every(o => ok(o) && typeof o.id === 'string' && bi(o.text));
const sameSet = (a, b) => a.length === b.length && [...a].sort().join('|') === [...b].sort().join('|');
const norm = value => String(value ?? '').normalize('NFKC')
  .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
  .replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660))
  .replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 0x06F0))
  .trim().toLowerCase();
const normLenient = value => norm(value)
  .replace(/[إأآا]/g, 'ا')
  .replace(/ى/g, 'ي')
  .replace(/ة/g, 'ه');

// A number typed by a child: Arabic-Indic digits, Arabic or Latin decimal separator, thousands marks and spaces. Nothing else (no 1e3, 0x10).
function parseNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (typeof value !== 'string') return NaN;
  const text = norm(value).replace(/[\u066C\s]/g, '').replace(/[\u066B\u060C,]/g, '.');
  return /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : NaN;
}

function shuffle(items, seedText) {
  const out = [...items];
  let seed = 0;
  for (const ch of seedText) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const next = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

const FORBIDDEN_KEY_NAMES = new Set(['answer', 'answer_key_ref', 'answers', 'blanks', 'correct', 'correct_id', 'correct_ids', 'correct_why_id', 'distractor_misconceptions', 'hints_used', 'key', 'keys', 'misconception', 'misconception_id', 'misconceptions', 'reason_quality', 'rubric', 'solution', 'target', 'tolerance', 'equivalents', 'numeric_checks', 'hidden_tests', 'reference_solution', 'required_concepts', 'accepted_alternatives', 'distractor_ids']);
export function assertNoKeys(value, path = 'payload') {  if (Array.isArray(value)) { value.forEach((v, i) => assertNoKeys(v, path + '[' + i + ']')); return; }
  if (!value || typeof value !== 'object') return;
  for (const [k, v] of Object.entries(value)) {
    if (FORBIDDEN_KEY_NAMES.has(k.toLowerCase())) throw new Error('key_leak:' + path + '.' + k);
    assertNoKeys(v, path + '.' + k);
  }
}

function pick(key) {
  if (ids(key?.correct_ids)) return key.correct_ids;
  if (typeof key?.answer === 'string') return [key.answer];
  return [];
}

// A value looked up by an id that came from a request: only the key's own entries count (an id like "constructor" or "__proto__" finds nothing).
const own = (obj, id) => (obj && typeof obj === 'object' && typeof id === 'string' && Object.hasOwn(obj, id) ? obj[id] : undefined);
function scorePick(key, response) {
  const correctIds = pick(key);
  const chosen = typeof response?.optionId === 'string' ? [response.optionId] : Array.isArray(response?.optionIds) ? response.optionIds : [];
  const correct = chosen.length === 1 && correctIds.includes(chosen[0]);
  const wrong = chosen.find(id => !correctIds.includes(id));
  return {
    correct,
    partial: correct ? 1 : 0,
    evidence_weight: correct ? 1 : 0,
    ...(wrong && own(key?.distractor_misconceptions, wrong) ? {misconception_id: own(key.distractor_misconceptions, wrong)} : {}),
  };
}

function scoreMany(key, response) {
  const correctIds = pick(key);
  const raw = Array.isArray(response?.optionIds) ? response.optionIds.filter(x => typeof x === 'string') : [];
  const chosen = [...new Set(raw)];
  const hits = chosen.filter(id => correctIds.includes(id)).length;
  const wrong = chosen.filter(id => !correctIds.includes(id)).length;
  const correct = correctIds.length > 0 && chosen.length > 0 && sameSet(chosen, correctIds);
  const firstWrong = chosen.find(id => !correctIds.includes(id));
  const partial = correctIds.length ? Math.max(0, hits - wrong) / correctIds.length : 0;
  return {
    correct,
    partial,
    evidence_weight: correct ? 1 : partial * 0.5,
    ...(firstWrong && own(key?.distractor_misconceptions, firstWrong) ? {misconception_id: own(key.distractor_misconceptions, firstWrong)} : {}),
  };
}

function scoreTrueWhy(key, response) {
  if (typeof key?.answer !== 'boolean' && typeof key?.correct !== 'boolean') throw new Error('missing_key');
  const expected = typeof key.answer === 'boolean' ? key.answer : key.correct;
  const value = response?.value;
  const valueRight = typeof value === 'boolean' && value === expected;
  const whyRight = key?.correct_why_id ? response?.whyId === key.correct_why_id : true;
  const correct = valueRight && whyRight;
  return {
    correct,
    partial: valueRight ? (whyRight ? 1 : 0.5) : 0,
    evidence_weight: correct ? 1 : valueRight ? 0.5 : 0,
    ...(key?.misconception_id && !correct ? {misconception_id: key.misconception_id} : {}),
  };
}

function scoreReason(key, response) {
  const correctId = key?.correct_id ?? key?.answer;
  if (!correctId || !response?.reasonId) return {correct: false, partial: 0, evidence_weight: 0};
  const quality = own(key?.reason_quality, response.reasonId);
  const optionRight = response?.optionId === correctId;
  const correct = optionRight && quality === 'strong';
  return {
    correct,
    partial: optionRight ? (quality === 'weak' ? 0.5 : quality === 'strong' ? 1 : 0) : 0,
    evidence_weight: correct ? 1 : optionRight && quality ? 0.5 : 0,
    ...(key?.misconception_id && !correct ? {misconception_id: key.misconception_id} : {}),
  };
}

function solutionOrder(key) {
  const s = key?.solution ?? key;
  if (Array.isArray(s)) return s;
  if (Array.isArray(s?.order)) return s.order;
  return [];
}

function scoreArrange(key, response) {
  const expected = solutionOrder(key);
  const got = ids(response?.order) ? response.order : [];
  const correct = expected.length > 0 && sameSet(got, expected) && got.every((id, i) => id === expected[i]);
  const positions = expected.filter((id, i) => got[i] === id).length;
  return {correct, partial: expected.length ? positions / expected.length : 0, evidence_weight: correct ? 1 : positions / Math.max(1, expected.length) * 0.5};
}

function scoreBins(key, response) {
  const solution = key?.solution?.bins || key?.solution?.groups || key?.bins || key?.groups || {};
  const got = ok(response?.bins) ? response.bins : {};
  const expected = Object.create(null);
  for (const [bin, items] of Object.entries(solution)) for (const id of items || []) {
    if (expected[id]) return {correct: false, partial: 0, evidence_weight: 0};
    expected[id] = bin;
  }
  const actual = Object.create(null);
  let duplicates = false;
  for (const [bin, items] of Object.entries(got)) {
    if (!Array.isArray(items)) { duplicates = true; continue; }
    for (const id of items) { if (actual[id]) duplicates = true; actual[id] = bin; }
  }
  const ids = Object.keys(expected);
  let right = 0;
  for (const id of ids) if (actual[id] === expected[id]) right++;
  const correct = ids.length > 0 && !duplicates && Object.keys(actual).length === ids.length && right === ids.length;
  const partial = ids.length ? Math.max(0, right - (duplicates ? 1 : 0)) / ids.length : 0;
  return {correct, partial, evidence_weight: correct ? 1 : partial * 0.5};
}

function scorePairs(key, response) {
  const solution = key?.solution?.pairs ?? key?.pairs ?? {};
  const expected = Array.isArray(solution) ? solution.map(p => p.join('>')) : Object.entries(solution).map(([a, b]) => a + '>' + b);
  const raw = Array.isArray(response?.pairs) ? response.pairs : [];
  const got = [...new Set(raw.map(p => Array.isArray(p) ? p.join('>') : String(p)))];
  const hits = got.filter(p => expected.includes(p)).length;
  const wrong = got.filter(p => !expected.includes(p)).length;
  const correct = expected.length > 0 && wrong === 0 && hits === expected.length;
  const partial = expected.length ? Math.max(0, hits - wrong) / expected.length : 0;
  return {correct, partial, evidence_weight: correct ? 1 : partial * 0.5};
}

function scoreCloze(key, response) {
  const blanks = ok(key?.blanks) ? key.blanks : {};
  const answers = ok(response?.answers) ? response.answers : {};
  const compare = key?.normalize === 'lenient' ? normLenient : norm;
  const fields = Object.keys(blanks);
  let right = 0;
  for (const id of fields) {
    const expected = blanks[id];
    if (Array.isArray(expected) ? expected.some(x => compare(x) === compare(answers[id])) : compare(expected) === compare(answers[id])) right++;
  }
  const correct = fields.length > 0 && right === fields.length;
  const partial = fields.length ? right / fields.length : 0;
  return {correct, partial, evidence_weight: correct ? 1 : partial * 0.5};
}

function scoreReflect(_key, response) {
  const text = typeof response?.text === 'string' ? response.text.trim() : '';
  const choice = typeof response?.choice === 'string' ? response.choice : null;
  const done = text.length > 0 || !!choice;
  return {correct: true, skipped: !done, partial: done ? 1 : 0, evidence_weight: done ? 0.25 : 0};
}

// Batch 2 (T014): estimate, and the two free-text "make" types.
function scoreEstimate(key, response) {
  // A key must carry a real number target; a missing or non-number target never marks anything right.
  const target = typeof key?.target === 'number' && Number.isFinite(key.target) ? key.target : NaN;
  const tolerance = typeof key?.tolerance === 'number' && Number.isFinite(key.tolerance) ? Math.max(0, key.tolerance) : 0;
  const text = typeof response?.text === 'string' ? response.text : null;
  if (text !== null && Array.isArray(key?.equivalents) && key.equivalents.some(x => norm(x) === norm(text))) return {correct: true, partial: 1, evidence_weight: 1};
  const value = parseNumber(response?.value);
  if (!Number.isFinite(target) || !Number.isFinite(value)) return {correct: false, partial: 0, evidence_weight: 0};
  const distance = Math.abs(value - target);
  const correct = distance <= tolerance;
  const near = !correct && tolerance > 0 && distance <= tolerance * 2;
  return {correct, partial: correct ? 1 : near ? 0.5 : 0, evidence_weight: correct ? 1 : near ? 0.25 : 0};
}

// Free text is never marked right or wrong by the server (the rubric is for the human or council review, and an AI never decides mastery).
// The step is complete when every field has an answer within its word limit; blanks, when the key has them, must match like cloze.
// Completion carries the small evidence weight of a reflection (0.25). numeric_checks are not supported yet and are ignored.
const FIELD_MAX_CHARS = 300;
const realText = value => /[\p{L}\p{N}]/u.test(value) && !(value.length >= 3 && /^(.)\1*$/u.test(value));
function scoreMake(key, response, payload) {
  const fields = Array.isArray(payload?.fields) ? payload.fields : [];
  const answers = ok(response?.answers) ? response.answers : {};
  const text = id => (typeof answers[id] === 'string' || typeof answers[id] === 'number') ? String(answers[id]).trim() : '';
  const seen = new Set();
  const complete = fields.length > 0 && fields.every(f => {
    const value = text(f.id);
    if (!value || value.length > FIELD_MAX_CHARS) return false;
    if (f.kind === 'choice') return (f.options || []).some(o => o.id === value);
    if (f.kind === 'number') return Number.isFinite(parseNumber(value));
    // Free text: a real word is needed, not one repeated character or a copy of another field.
    if (!realText(value)) return false;
    const words = value.split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w));
    if (Number.isInteger(f.max_words) && f.max_words > 0 && words.length > f.max_words) return false;
    const copy = norm(value);
    if (seen.has(copy)) return false;
    seen.add(copy);
    return true;
  });
  // Completion only: this never reaches mastery (the route skips mastery events for these types) and never judges the content.
  const base = {completion_only: true};
  if (!complete) return {...base, correct: false, partial: 0, evidence_weight: 0, incomplete: true};
  const blanks = ok(key?.blanks) ? key.blanks : {};
  const checked = Object.keys(blanks);
  const right = checked.filter(id => (Array.isArray(blanks[id]) ? blanks[id] : [blanks[id]]).some(x => norm(x) === norm(answers[id]))).length;
  if (checked.length && right < checked.length) return {...base, correct: false, partial: right / checked.length, evidence_weight: right / checked.length * 0.25};
  return {...base, correct: true, partial: 1, evidence_weight: 0.25};
}

// Batch 3 (T014): pieces put into numbered slots (sentence, argument, equation, pattern), and a typed program output.
function scoreAssemble(key, response) {
  const solution = ids(key?.solution) ? key.solution : [];
  const alternatives = Array.isArray(key?.accepted_alternatives) ? key.accepted_alternatives.filter(ids) : [];
  const got = ids(response?.slots) && response.slots.length <= 16 && response.slots.every(x => x.length <= 8) ? response.slots : [];
  const all = [solution, ...alternatives].filter(a => a.length > 0);
  // All or nothing: no per-slot score, so a child cannot find the answer slot by slot, and a wrong try gives no mastery evidence.
  const correct = got.length > 0 && new Set(got).size === got.length && all.some(a => a.length === got.length && a.every((id, i) => id === got[i]));
  return {correct, partial: correct ? 1 : 0, evidence_weight: correct ? 1 : 0};
}

// equation_build: a true equation made of exactly the pieces of the key solution counts, in any order the child found.
// Pieces are read from their English text (digits, + - * / x, brackets, =). A small parser, no eval, no library.
function evaluateSide(tokens) {
  let pos = 0;
  const peek = () => tokens[pos];
  function number() {
    if (peek() === '(') { pos++; const v = expr(); if (peek() !== ')') return NaN; pos++; return v; }
    if (peek() === '-') { pos++; return -number(); }
    const t = peek(); pos++;
    return typeof t === 'string' && /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
  }
  function term() { let v = number(); while (peek() === '*' || peek() === '/') { const op = tokens[pos++]; const r = number(); v = op === '*' ? v * r : (r === 0 ? NaN : v / r); } return v; }
  function expr() { let v = term(); while (peek() === '+' || peek() === '-') { const op = tokens[pos++]; const r = term(); v = op === '+' ? v + r : v - r; } return v; }
  const value = expr();
  return pos === tokens.length ? value : NaN;
}
function pieceTokens(text) {
  const t = norm(text).replace(/[\u00D7x]/g, '*').replace(/[\u00F7]/g, '/').replace(/[\u2212\u2013]/g, '-').replace(/\s+/g, '');
  return t.match(/\d+(\.\d+)?|[-+*/()=]/g) && t.replace(/\d+(\.\d+)?|[-+*/()=]/g, '') === '' ? t.match(/\d+(\.\d+)?|[-+*/()=]/g) : null;
}
function scoreEquation(key, response, payload) {
  const exact = scoreAssemble(key, response);
  if (exact.correct) return exact;
  const solution = ids(key?.solution) ? key.solution : [];
  const got = ids(response?.slots) && response.slots.length <= 16 && response.slots.every(x => x.length <= 8) ? response.slots : [];
  const palette = Array.isArray(payload?.palette) ? payload.palette : [];
  if (!solution.length || got.length !== solution.length || new Set(got).size !== got.length || !sameSet(got, solution)) return exact;
  const tokens = [];
  for (const id of got) {
    const piece = palette.find(x => x.id === id);
    const parts = piece ? pieceTokens(piece.text?.en) : null;
    if (!parts) return exact;
    tokens.push(...parts);
  }
  if (tokens.filter(t => t === '=').length !== 1) return exact;
  const at = tokens.indexOf('=');
  const left = evaluateSide(tokens.slice(0, at)), right = evaluateSide(tokens.slice(at + 1));
  const correct = Number.isFinite(left) && Number.isFinite(right) && Math.abs(left - right) < 1e-9;
  return {correct, partial: correct ? 1 : 0, evidence_weight: correct ? 1 : 0};
}

const outputText = value => String(value ?? '').normalize('NFKC').replace(/[\u0660-\u0669]/g, d => String(d.charCodeAt(0) - 0x0660)).replace(/[\u06F0-\u06F9]/g, d => String(d.charCodeAt(0) - 0x06F0)).replace(/\r\n?/g, '\n').split('\n').map(l => l.trim().replace(/\s+/g, ' ')).join('\n').trim();
function scorePredict(key, response) {
  const accepted = (Array.isArray(key?.hidden_tests) ? key.hidden_tests : []).map(t => t?.expected).filter(x => typeof x === 'string' && x.trim() !== '');
  const text = typeof response?.text === 'string' && response.text.length <= 2000 ? outputText(response.text) : '';
  if (!accepted.length || !text) return {correct: false, partial: 0, evidence_weight: 0};
  // A child who types the quotes of print("hi") is not wrong: one pair of matching outer quotes is ignored.
  const unquoted = /^(['"]).*\1$/s.test(text) && text.length >= 2 ? text.slice(1, -1) : text;
  const correct = accepted.some(x => outputText(x) === text || outputText(x) === unquoted);
  return {correct, partial: correct ? 1 : 0, evidence_weight: correct ? 1 : 0};
}

const assemblePalette = p => Array.isArray(p.palette) && p.palette.length >= 2 && p.palette.length <= 16 && p.palette.every(i => ok(i) && typeof i.id === 'string' && /^i[0-9]{1,2}$/.test(i.id) && bi(i.text)) && new Set(p.palette.map(i => i.id)).size === p.palette.length;
const assembleOk = p => assemblePalette(p) && Number.isInteger(p.slots) && p.slots >= 1 && p.slots <= p.palette.length && p.grid === undefined;
const arrangeItems = p => Array.isArray(p.items) && p.items.length >= 3 && p.items.length <= 10 && p.items.every(i => ok(i) && typeof i.id === 'string' && bi(i.text));
const makeFields = p => Array.isArray(p.fields) && p.fields.length >= 1 && p.fields.length <= 8 && p.fields.every(f => ok(f) && typeof f.id === 'string' && bi(f.label) && ['text', 'number', 'choice', 'blank'].includes(f.kind) && (f.kind !== 'choice' || choices(f.options)));

function validateCommon(payload, type, required) {
  if (!ok(payload) || payload.type !== type) return false;
  for (const field of required) if (!(field in payload)) return false;
  if (!bi(payload.stem)) return false;
  return true;
}

const TYPES = {
  choose_one: {
    archetype: 'A1_pick', bands: 'ABCD',
    validatePayload: p => validateCommon(p, 'choose_one', ['options', 'multi']) && choices(p.options),
    score: (key, response) => scorePick(key, response),
    a11y: ['keyboard radio group', 'visible focus', 'text alternative for media'],
  },
  choose_many: {
    archetype: 'A1_pick', bands: 'BCD',
    validatePayload: p => validateCommon(p, 'choose_many', ['options', 'multi']) && choices(p.options),
    score: (key, response) => scoreMany(key, response),
    a11y: ['keyboard checkbox group', 'selection announced', 'text alternative for media'],
  },
  true_false_why: {
    archetype: 'A1_pick', bands: 'ABCD',
    validatePayload: p => validateCommon(p, 'true_false_why', ['options', 'multi']) && choices(p.options) && choices(p.why_options),
    score: (key, response) => scoreTrueWhy(key, response),
    a11y: ['keyboard choice', 'reason choices reachable', 'no colour-only feedback'],
  },
  choose_with_reason: {
    archetype: 'A2_pick_reason', bands: 'BCD',
    validatePayload: p => validateCommon(p, 'choose_with_reason', ['options', 'reasons']) && choices(p.options) && choices(p.reasons),
    score: (key, response) => scoreReason(key, response),
    a11y: ['keyboard choice and reason', 'group labels', 'no colour-only feedback'],
  },
  order: {
    archetype: 'A3_arrange', bands: 'ABCD',
    validatePayload: p => validateCommon(p, 'order', ['items', 'mode']) && Array.isArray(p.items) && p.items.length >= 3 && p.items.length <= 10 && p.items.every(i => ok(i) && typeof i.id === 'string' && bi(i.text)),
    score: (key, response) => scoreArrange(key, response),
    a11y: ['up/down buttons', 'position announced', 'no drag required'],
  },
  sort: {
    archetype: 'A3_arrange', bands: 'ABCD',
    validatePayload: p => validateCommon(p, 'sort', ['items', 'mode']) && Array.isArray(p.items) && p.items.length >= 3 && Array.isArray(p.targets) && p.targets.length >= 1,
    score: (key, response) => scoreBins(key, response),
    a11y: ['keyboard bin selection', 'group labels', 'no drag required'],
  },
  match: {
    archetype: 'A3_arrange', bands: 'ABCD',
    validatePayload: p => validateCommon(p, 'match', ['items', 'mode']) && Array.isArray(p.items) && p.items.length >= 2 && Array.isArray(p.targets) && p.targets.length >= 1,
    score: (key, response) => scorePairs(key, response),
    a11y: ['keyboard pair selection', 'relationship announced', 'no drag required'],
  },
  cloze: {
    archetype: 'A9_make', bands: 'ABCD',
    validatePayload: p => validateCommon(p, 'cloze', ['fields']) && Array.isArray(p.fields) && p.fields.length >= 1 && p.fields.length <= 8 && p.fields.every(f => ok(f) && typeof f.id === 'string' && bi(f.label) && ['text', 'number', 'choice', 'blank', 'canvas', 'table'].includes(f.kind)),
    score: (key, response) => scoreCloze(key, response),
    a11y: ['labelled inputs', 'keyboard complete', 'error text not colour only'],
  },
  odd_one_out: {
    archetype: 'A1_pick', bands: 'ABCD',
    validatePayload: p => validateCommon(p, 'odd_one_out', ['options', 'multi']) && choices(p.options),
    score: (key, response) => scorePick(key, response),
    a11y: ['keyboard radio group', 'visible focus', 'text alternative for media'],
  },
  listen_choose: {
    archetype: 'A1_pick', bands: 'ABC',
    validatePayload: p => validateCommon(p, 'listen_choose', ['options', 'multi']) && choices(p.options),
    score: (key, response) => scorePick(key, response),
    a11y: ['text transcript for every sound', 'no autoplay', 'keyboard radio group', 'visible focus'],
  },
  timeline: {
    archetype: 'A3_arrange', bands: 'BCD',
    validatePayload: p => validateCommon(p, 'timeline', ['items', 'mode']) && arrangeItems(p) && p.mode === 'order',
    score: (key, response) => scoreArrange(key, response),
    a11y: ['up/down buttons', 'position announced', 'no drag required'],
  },
  rank: {
    archetype: 'A3_arrange', bands: 'BCD',
    validatePayload: p => validateCommon(p, 'rank', ['items', 'mode']) && arrangeItems(p) && ['rank', 'order'].includes(p.mode),
    score: (key, response) => scoreArrange(key, response),
    a11y: ['up/down buttons', 'position announced', 'no drag required'],
  },
  categorize_table: {
    archetype: 'A3_arrange', bands: 'BCD',
    validatePayload: p => validateCommon(p, 'categorize_table', ['items', 'mode']) && arrangeItems(p) && ['bins', 'table'].includes(p.mode) && Array.isArray(p.targets) && p.targets.length >= 2 && p.targets.every(t => ok(t) && typeof t.id === 'string' && bi(t.text)),
    score: (key, response) => scoreBins(key, response),
    a11y: ['keyboard bin selection', 'group labels', 'no drag required'],
  },
  estimate: {
    archetype: 'A5_manipulate', bands: 'ABCD',
    validatePayload: p => validateCommon(p, 'estimate', ['tool']) && ok(p.tool) && ['estimate_slider', 'number_line'].includes(p.tool.kind) && Number.isFinite(p.tool.min) && Number.isFinite(p.tool.max) && p.tool.min < p.tool.max && (p.tool.step === undefined || p.tool.step > 0),
    score: (key, response) => scoreEstimate(key, response),
    a11y: ['number input beside the slider', 'keyboard arrows', 'value announced'],
  },
  write_short: {
    archetype: 'A9_make', bands: 'BCD',
    validatePayload: p => validateCommon(p, 'write_short', ['fields']) && makeFields(p),
    score: (key, response, payload) => scoreMake(key, response, payload),
    a11y: ['labelled inputs', 'word limit stated', 'private by default', 'no voice or drawing required'],
  },
  plan_builder: {
    archetype: 'A9_make', bands: 'BCD',
    validatePayload: p => validateCommon(p, 'plan_builder', ['fields']) && makeFields(p),
    score: (key, response, payload) => scoreMake(key, response, payload),
    a11y: ['labelled inputs', 'step by step fields', 'private by default', 'no voice or drawing required'],
  },
  sentence_puzzle: {
    archetype: 'A4_assemble', bands: 'ABC',
    validatePayload: p => validateCommon(p, 'sentence_puzzle', ['palette', 'slots']) && assembleOk(p),
    score: (key, response) => scoreAssemble(key, response),
    a11y: ['a select for every slot', 'keyboard complete', 'no drag required', 'slot position announced'],
  },
  argument_puzzle: {
    archetype: 'A4_assemble', bands: 'BCD',
    validatePayload: p => validateCommon(p, 'argument_puzzle', ['palette', 'slots']) && assembleOk(p),
    score: (key, response) => scoreAssemble(key, response),
    a11y: ['a select for every slot', 'keyboard complete', 'no drag required', 'slot position announced'],
  },
  equation_build: {
    archetype: 'A4_assemble', bands: 'BCD',
    validatePayload: p => validateCommon(p, 'equation_build', ['palette', 'slots']) && assembleOk(p),
    score: (key, response, payload) => scoreEquation(key, response, payload),
    a11y: ['a select for every slot', 'keyboard complete', 'no drag required', 'pieces read as numbers and signs'],
  },
  pattern_build: {
    archetype: 'A4_assemble', bands: 'ABC',
    validatePayload: p => validateCommon(p, 'pattern_build', ['palette', 'slots']) && assembleOk(p),
    score: (key, response) => scoreAssemble(key, response),
    a11y: ['a select for every slot', 'keyboard complete', 'pieces have text names, not only colours', 'no drag required'],
  },
  parsons: {
    archetype: 'A3_arrange', bands: 'BCD',
    validatePayload: p => validateCommon(p, 'parsons', ['items', 'mode']) && arrangeItems(p) && p.mode === 'order',
    score: (key, response) => scoreArrange(key, response),
    a11y: ['up/down buttons', 'position announced', 'code lines read in order', 'no drag required'],
  },
  predict_output: {
    archetype: 'A6_code_run', bands: 'BCD',
    validatePayload: p => validateCommon(p, 'predict_output', ['surface', 'starter']) && ['pseudo', 'python', 'math_expr'].includes(p.surface) && typeof p.starter === 'string' && p.starter.length > 0 && p.starter.length <= 2000 && (p.visible_tests === undefined || (Array.isArray(p.visible_tests) && p.visible_tests.length <= 5 && p.visible_tests.every(t => ok(t) && typeof t.input === 'string' && typeof t.expected === 'string'))),
    score: (key, response) => scorePredict(key, response),
    a11y: ['code is text, readable by a screen reader', 'labelled answer box', 'nothing is run', 'no timer'],
  },
  reflect: {
    archetype: 'A10_submit_reflect', bands: 'ABCD',
    validatePayload: p => validateCommon(p, 'reflect', ['mode']) && ['upload', 'project', 'record', 'read_aloud', 'reflect_faces', 'reflect_text', 'routine', 'family'].includes(p.mode),
    score: (key, response) => scoreReflect(key, response),
    a11y: ['text or choice path', 'no recording required', 'private by default'],
  },
};

export const BATCH_1 = Object.freeze(['choose_one', 'choose_many', 'true_false_why', 'choose_with_reason', 'order', 'sort', 'match', 'cloze', 'reflect']);
export const BATCH_2 = Object.freeze(['odd_one_out', 'estimate', 'timeline', 'categorize_table', 'rank', 'listen_choose', 'write_short', 'plan_builder']);
/** Every type the runtime can play. A type of a later batch is refused until it is added here. */
export const BATCH_3 = Object.freeze(['sentence_puzzle', 'argument_puzzle', 'equation_build', 'pattern_build', 'parsons', 'predict_output']);
/** Batch 3 types the runtime cannot play yet: block_puzzle needs Blockly (P-08), debug_fix needs a code sandbox. They stay refused. */
export const BATCH_3_DEFERRED = Object.freeze(['block_puzzle', 'debug_fix']);
export const SUPPORTED_TYPES = Object.freeze([...BATCH_1, ...BATCH_2, ...BATCH_3]);

export function activityType(type) {
  const found = TYPES[type];
  if (!found) return null;
  return {id: type, ...found};
}

export function publicView(type, payload) {
  const plugin = activityType(type);
  if (!plugin) throw new Error('unknown_activity_type');
  if (!plugin.validatePayload(payload)) throw new Error('invalid_payload');
  assertNoKeys(payload);
  const copy = JSON.parse(JSON.stringify(payload));
  // A deterministic shuffle per payload, stable across reloads and never the authored order.
  if (['sentence_puzzle', 'argument_puzzle', 'equation_build', 'pattern_build'].includes(type) && Array.isArray(copy.palette) && copy.palette.length > 1) {
    copy.palette = shuffle(copy.palette, type + ':' + copy.palette.map(i => i.id).join(','));
  }
  if (['order', 'sort', 'timeline', 'rank', 'categorize_table', 'parsons'].includes(type) && Array.isArray(copy.items) && copy.items.length > 1) {
    copy.items = shuffle(copy.items, type + ':' + copy.items.map(i => i.id).join(','));
  }
  return copy;
}

export function scoreActivityV2(type, key, response, options = {}) {
  const plugin = activityType(type);
  if (!plugin) throw new Error('unknown_activity_type');
  if (!ok(response)) throw new Error('invalid_response');
  const result = plugin.score(key || {}, response, options.payload);
  const hintsUsed = Number.isInteger(options.hintsUsed) && options.hintsUsed > 0 ? options.hintsUsed : 0;
  const weight = Math.max(0, Math.min(1, Number(result.evidence_weight) || 0));
  return {
    correct: result.correct === true,
    partial: Math.max(0, Math.min(1, Number(result.partial) || 0)),
    evidence_weight: hintsUsed > 0 ? Math.min(weight, 0.5) : weight,
    ...(result.skipped ? {skipped: true} : {}),
    ...(result.completion_only ? {completion_only: true} : {}),
    ...(result.misconception_id ? {misconception_id: result.misconception_id} : {}),
    feedback_state: result.correct ? 'correct' : result.incomplete ? 'incomplete' : result.partial > 0 ? 'near_miss' : 'incorrect',
  };
}
