// VP-11 (step 12): the second recipe of the missions. A bank that holds `play` is built with it; the older banks keep the first recipe until they are repaired.
// `play` holds small activities written for one world: 4 for each skill (`s1.1` … `s3.4`), 2 for the project (`project.1`, `project.2`), 1 for each situation
// (`x.1`, `x.2`) and 1 for the simulation (`sim.1`). Every text is used once in a level.
const shuffleKeepOrder = (ids, shuffled, seed) => shuffled(ids, seed, ids.map(i => i.id));
const row = (items, prefix) => items.map((text, i) => ({id: prefix + (i + 1), text}));

/** One `play` item as a step: {type, payload, key, explain, visual?}. */
export function playStep(x, seed, {shuffled, hints}) {
  const out = (payload, key) => ({type: x.type, payload: {type: x.type, stem: x.stem, ...payload}, key, hints: x.hints || hints, explain: x.explain, ...(x.visual ? {visual: x.visual} : {})});
  switch (x.type) {
    case 'match': {
      const items = row(x.pairs.map(p => p[0]), 'a'), targets = row(x.pairs.map(p => p[1]), 'b');
      return out({items, mode: 'match', targets: shuffleKeepOrder(targets, shuffled, seed)}, {solution: {pairs: items.map((it, i) => [it.id, targets[i].id])}});
    }
    case 'sort': case 'categorize_table': {
      const targets = row(x.targets, 't'), items = row(x.items.map(i => i[0]), 'm'), bins = Object.fromEntries(targets.map((t, i) => [t.id, items.filter((_, j) => x.items[j][1] === i).map(m => m.id)]));
      const home = i => x.targets[x.items[i][1]], bare = t => t.replace(/[.؟?!]+$/, '');
      return {...out({items: shuffled(items, seed), mode: 'bins', targets}, {solution: {bins}}), explain_items: Object.fromEntries(items.map((m, i) => [m.id, {ar: `مكانه «${bare(home(i).ar)}».`, en: `It belongs to “${bare(home(i).en)}”.`}]))};
    }
    case 'order': case 'timeline': case 'rank': case 'parsons': {
      const items = row(x.items, 'i');
      return out({items: shuffleKeepOrder(items, shuffled, seed), mode: 'order'}, {solution: {order: items.map(i => i.id)}});
    }
    case 'sentence_puzzle': case 'pattern_build': case 'argument_puzzle': case 'equation_build': {
      const n = x.pieces.length, palette = row([...x.pieces, ...(x.extra || [])], 'i');
      const same = (a, b) => a.en === b.en, solution = palette.slice(0, n).map(p => p.id), alternatives = [];
      // two equal pieces may change places: every such order is right
      const walk = (at, used, got) => { if (at === n) { if (got.join() !== solution.join()) alternatives.push(got); return; } for (const p of palette) if (!used.has(p.id) && same(p.text, x.pieces[at])) walk(at + 1, new Set([...used, p.id]), [...got, p.id]); };
      walk(0, new Set(), []);
      return out({palette: shuffleKeepOrder(palette, shuffled, seed), slots: n}, {solution, ...(alternatives.length ? {accepted_alternatives: alternatives.slice(0, 24)} : {})});
    }
    case 'estimate': return out({tool: {kind: 'number_line', min: x.min, max: x.max, step: x.step || 1}}, {target: x.target, tolerance: x.tolerance || 0});
    case 'cloze': return out({fields: x.fields.map((f, i) => ({id: 'f' + (i + 1), label: f.label, kind: f.kind || 'text'}))}, {blanks: Object.fromEntries(x.fields.map((f, i) => ['f' + (i + 1), f.answer])), normalize: 'lenient'});
    case 'choose_with_reason': return out({options: shuffled(row(x.options, 'o'), seed), reasons: shuffled(row(x.reasons, 'r'), seed + 'r')}, {correct_id: 'o1', reason_quality: Object.fromEntries(x.reasons.map((_, i) => ['r' + (i + 1), i ? 'none' : 'strong']))});
    case 'predict_output': return out({surface: x.surface || 'pseudo', starter: x.code}, {hidden_tests: [{expected: x.output}]});
    default: throw new Error('no builder for the play type ' + x.type);
  }
}

/** What is wrong with the `play` part of a bank. */
export function playProblems(play, {band, activityType}) {
  const bad = [], need = ['s1', 's2', 's3'].flatMap(s => [1, 2, 3, 4].map(n => `${s}.${n}`)).concat('project.1', 'project.2', 'x.1', 'x.2', 'sim.1');
  for (const k of need) if (!play[k]) bad.push(`play ${k} is missing`);
  for (const [k, x] of Object.entries(play)) {
    if (!need.includes(k)) bad.push(`play ${k}: unknown place`);
    let plugin; try { plugin = activityType(x.type); } catch { plugin = null; }
    if (!plugin) { bad.push(`play ${k}: unknown type ${x.type}`); continue; }
    if (plugin.bands && !plugin.bands.includes(band)) bad.push(`play ${k}: ${x.type} is not for band ${band}`);
    if (!x.explain) bad.push(`play ${k}: needs explain`);
    try { const s = playStep(x, k, {shuffled: l => l, hints: []}); if (!plugin.validatePayload(s.payload)) bad.push(`play ${k}: the payload of ${x.type} is refused`); } catch (e) { bad.push(`play ${k}: ${e.message}`); }
  }
  return bad;
}

/** The texts of `play` for the language checks: [path, value, field]. */
export function playTexts(play) {
  const out = [];
  for (const [k, x] of Object.entries(play)) {
    out.push([`play ${k}.stem`, x.stem, 'prompt'], [`play ${k}.explain`, x.explain, 'feedback']);
    const list = [...(x.pairs || []).flat(), ...(x.items || []).map(i => (Array.isArray(i) ? i[0] : i)), ...(x.targets || []), ...(x.pieces || []), ...(x.extra || []), ...(x.options || []), ...(x.reasons || []), ...(x.fields || []).map(f => f.label)];
    list.forEach((t, i) => out.push([`play ${k}[${i}]`, t, 'options']));
    (x.hints || []).forEach((t, i) => out.push([`play ${k}.hints[${i}]`, t, 'hints']));
  }
  return out;
}

/** The graded steps of a core mission: [step name, what]. `what` is read by buildLevel. A = ages 7 and 8 (short); others add a choice with its reason. */
export const CORE = {
  short: {
    learn: [['hook', 'c1'], ['explore', 'play1'], ['try', 'tf:f1']],
    practice: [['try', 'play2'], ['try', 'tf:t4'], ['try', 'order1'], ['try', 'play3']],
    apply: [['apply', 'c2'], ['apply', 'odd'], ['apply', 'play4']],
    challenge: [['try', 'fix'], ['explain_why', 'tf:f5'], ['apply', 'c3']],
  },
  long: {
    learn: [['hook', 'c1'], ['explore', 'play1'], ['try', 'why4'], ['try', 'tf:f1']],
    practice: [['try', 'play2'], ['try', 'tf:t4'], ['try', 'order1'], ['try', 'play3']],
    apply: [['apply', 'c2'], ['apply', 'odd'], ['apply', 'play4'], ['apply', 'order2']],
    challenge: [['try', 'many'], ['explain_why', 'why5'], ['apply', 'c3'], ['explain_why', 'tf:f5']],
  },
};
// the statements of a skill, each used once
export const MANY = {right: ['t1', 't2']}, ODD = {same: ['t3', 't5', 't6']};
// the types that take the place of `order` in a world, where the band allows them
export const ORDER_AS = {code: 'parsons', life: 'timeline', ai: 'timeline', eng: 'order', ent: 'timeline', ct: 'timeline', math: 'order'};
