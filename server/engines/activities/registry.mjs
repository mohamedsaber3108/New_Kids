// T014 (P-34): activity type registry, batch 1. The only place a key is read.
// Each type: {id, archetype, bands, validatePayload, publicView, score(key, response), a11y}.
// Responses use ids; text answers are compared trimmed and case-insensitively. No randomness, no clock.

const ok = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const bi = value => ok(value) && typeof value.ar === 'string' && value.ar.length > 0 && typeof value.en === 'string' && value.en.length > 0;
const ids = value => Array.isArray(value) && value.every(x => typeof x === 'string');
const choices = value => Array.isArray(value) && value.length >= 2 && value.length <= 6 && value.every(o => ok(o) && typeof o.id === 'string' && (bi(o.text) || typeof o.label === 'string'));
const idsIn = (list, answer) => ids(list) && typeof answer === 'string' && list.includes(answer);
const sameSet = (a, b) => a.length === b.length && [...a].sort().join('|') === [...b].sort().join('|');
const norm = value => String(value ?? '').trim().toLowerCase();

function pick(key) {
  if (ids(key?.correct_ids)) return key.correct_ids;
  if (typeof key?.answer === 'string') return [key.answer];
  return [];
}

function scorePick(key, response) {
  const correctIds = pick(key);
  const chosen = typeof response?.optionId === 'string' ? [response.optionId] : Array.isArray(response?.optionIds) ? response.optionIds : [];
  const correct = chosen.length === 1 && correctIds.includes(chosen[0]);
  const wrong = chosen.find(id => !correctIds.includes(id));
  return {
    correct,
    partial: correct ? 1 : 0,
    evidence_weight: correct ? 1 : 0,
    ...(wrong && key?.distractor_misconceptions?.[wrong] ? {misconception_id: key.distractor_misconceptions[wrong]} : {}),
  };
}

function scoreMany(key, response) {
  const correctIds = pick(key);
  const chosen = Array.isArray(response?.optionIds) ? response.optionIds.filter(x => typeof x === 'string') : [];
  const hits = chosen.filter(id => correctIds.includes(id)).length;
  const correct = sameSet(chosen, correctIds);
  const wrong = chosen.find(id => !correctIds.includes(id));
  return {
    correct,
    partial: correctIds.length ? hits / correctIds.length : 0,
    evidence_weight: correct ? 1 : hits / Math.max(1, correctIds.length) * 0.5,
    ...(wrong && key?.distractor_misconceptions?.[wrong] ? {misconception_id: key.distractor_misconceptions[wrong]} : {}),
  };
}

function scoreTrueWhy(key, response) {
  const expected = typeof key?.answer === 'boolean' ? key.answer : key?.correct === true;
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
  const quality = key?.reason_quality?.[response?.reasonId];
  const optionRight = response?.optionId === correctId;
  const correct = optionRight && quality === 'strong';
  return {
    correct,
    partial: optionRight ? (quality === 'weak' ? 0.5 : quality === 'strong' ? 1 : 0.25) : 0,
    evidence_weight: correct ? 1 : optionRight ? 0.5 : 0,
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
  const bins = Object.keys(solution);
  let right = 0, total = 0;
  for (const bin of bins) {
    const expected = solution[bin] || [];
    const actual = Array.isArray(got[bin]) ? got[bin] : [];
    for (const id of expected) { total++; if (actual.includes(id)) right++; }
  }
  const correct = total > 0 && right === total && Object.keys(got).every(b => bins.includes(b));
  return {correct, partial: total ? right / total : 0, evidence_weight: correct ? 1 : total ? (right / total) * 0.5 : 0};
}

function scorePairs(key, response) {
  const solution = key?.solution?.pairs ?? key?.pairs ?? {};
  const expected = Array.isArray(solution) ? solution.map(p => p.join('>')) : Object.entries(solution).map(([a, b]) => a + '>' + b);
  const gotPairs = Array.isArray(response?.pairs) ? response.pairs : [];
  const got = gotPairs.map(p => Array.isArray(p) ? p.join('>') : String(p));
  const correct = expected.length > 0 && sameSet(got, expected);
  const hits = got.filter(p => expected.includes(p)).length;
  return {correct, partial: expected.length ? hits / expected.length : 0, evidence_weight: correct ? 1 : expected.length ? (hits / expected.length) * 0.5 : 0};
}

function scoreCloze(key, response) {
  const blanks = ok(key?.blanks) ? key.blanks : {};
  const answers = ok(response?.answers) ? response.answers : {};
  const fields = Object.keys(blanks);
  let right = 0;
  for (const id of fields) {
    const expected = blanks[id];
    if (Array.isArray(expected) ? expected.some(x => norm(x) === norm(answers[id])) : norm(expected) === norm(answers[id])) right++;
  }
  const correct = fields.length > 0 && right === fields.length;
  return {correct, partial: fields.length ? right / fields.length : 0, evidence_weight: correct ? 1 : 0};
}

function scoreReflect(_key, response) {
  const text = typeof response?.text === 'string' ? response.text.trim() : '';
  const choice = typeof response?.choice === 'string' ? response.choice : null;
  const done = text.length > 0 || !!choice;
  return {correct: done, partial: done ? 1 : 0, evidence_weight: done ? 0.25 : 0};
}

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
    validatePayload: p => validateCommon(p, 'true_false_why', ['options', 'multi']) && choices(p.options),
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
    validatePayload: p => validateCommon(p, 'order', ['items', 'mode']) && Array.isArray(p.items) && p.items.length >= 3 && p.items.length <= 10 && p.items.every(i => ok(i) && typeof i.id === 'string' && (bi(i.text) || typeof i.label === 'string')),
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
  reflect: {
    archetype: 'A10_submit_reflect', bands: 'ABCD',
    validatePayload: p => validateCommon(p, 'reflect', ['mode']) && ['upload', 'project', 'record', 'read_aloud', 'reflect_faces', 'reflect_text', 'routine', 'family'].includes(p.mode),
    score: (key, response) => scoreReflect(key, response),
    a11y: ['text or choice path', 'no recording required', 'private by default'],
  },
};

export const BATCH_1 = Object.freeze(Object.keys(TYPES));

export function activityType(type) {
  const found = TYPES[type];
  if (!found) return null;
  return {id: type, ...found};
}

export function publicView(type, payload) {
  const plugin = activityType(type);
  if (!plugin) throw new Error('unknown_activity_type');
  if (!plugin.validatePayload(payload)) throw new Error('invalid_payload');
  return JSON.parse(JSON.stringify(payload));
}

export function scoreActivityV2(type, key, response) {
  const plugin = activityType(type);
  if (!plugin) throw new Error('unknown_activity_type');
  if (!ok(response)) throw new Error('invalid_response');
  const result = plugin.score(key || {}, response);
  return {
    correct: result.correct === true,
    partial: Math.max(0, Math.min(1, Number(result.partial) || 0)),
    evidence_weight: Math.max(0, Math.min(1, Number(result.evidence_weight) || 0)),
    ...(result.misconception_id ? {misconception_id: result.misconception_id} : {}),
    feedback_state: result.correct ? 'correct' : result.partial > 0 ? 'near_miss' : 'incorrect',
  };
}
