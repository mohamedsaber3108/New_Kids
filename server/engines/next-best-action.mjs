// T009 (P-06): recommendation v2, "the next best action" (blueprint 10.5). A fixed, explainable order of rules:
//   1. a due review of a skill the child built up (within the daily cap)
//   2. a missing prerequisite of a skill the child tries and fails (remediation)
//   3. the next skill in the current world whose prerequisites are met, at ZPD difficulty (70 to 85 % expected)
//   4. a project when 3 or more skills of a world are MASTERED and the world has no project
//   5. the child's interest, every 3 missions, to break routine (it then comes before rule 3, because breaking a
//      routine means interrupting it; it is only offered for a world other than the current one)
//   6. an optional challenge when the child should level up
// Pure: the caller passes everything in. It offers one main action and up to two other choices; it never starts
// anything.
// It never recommends content that is retired or locked (a mission is locked when a skill it teaches has a
// prerequisite the child has not started at all, unless the child already did that mission).

export const REASONS = Object.freeze({
  REVIEW_DUE: {ar: 'حان وقت مراجعة مهارة بنيتها، حتى تبقى قوية.', en: 'A skill you built is ready for a review, so it stays strong.'},
  REMEDIATE_PREREQUISITE: {ar: 'هذه الخطوة تقوّي فكرة تحتاجها في المهمة التي تحاول فيها الآن.', en: 'This step builds an idea that the mission you are trying needs first.'},
  NEXT_SKILL: {ar: 'هذه هي الخطوة التالية في عالمك، بصعوبة تناسبك الآن.', en: 'This is the next step in your world, at a level that suits you now.'},
  PROJECT: {ar: 'أتقنت عدة مهارات في هذا العالم، ويمكنك أن تصنع بها مشروعًا.', en: 'You mastered several skills in this world, and you can make a project with them.'},
  INTEREST: {ar: 'مهمة من عالم اخترته في البداية، للتنويع.', en: 'A mission from a world you chose at the start, for a change.'},
  CHALLENGE: {ar: 'تحدٍّ اختياري، لأن إجاباتك الأخيرة كانت قوية.', en: 'An optional challenge, because your recent answers were strong.'},
  FALLBACK: {ar: 'خطوة جديدة في رحلتك.', en: 'A new step in your journey.'},
});

/** Shorter, inviting words for the younger bands A and B (ages 7 to 10). Bands C and D get REASONS. */
export const REASONS_YOUNG = Object.freeze({
  REVIEW_DUE: {ar: 'تحب نراجع شيئًا تعرفه؟', en: 'Want to practise something you know?'},
  REMEDIATE_PREREQUISITE: {ar: 'خطوة صغيرة تساعدك في مهمتك.', en: 'A small step to help with your mission.'},
  NEXT_SKILL: {ar: 'خطوتك التالية جاهزة إن أحببت.', en: 'Your next step is ready, if you like.'},
  PROJECT: {ar: 'تحب تصنع شيئًا بما تعلمته؟', en: 'Want to make something with what you learned?'},
  INTEREST: {ar: 'مهمة من عالم تحبه.', en: 'A mission from a world you like.'},
  CHALLENGE: {ar: 'تحدٍّ صغير إن أحببت.', en: 'A small challenge, if you like.'},
  FALLBACK: {ar: 'خطوة جديدة في رحلتك.', en: 'A new step in your journey.'},
});

/** The reason words for a band (A and B get the shorter wording). */
export function reasonFor(code, band = 'D') {
  return (band === 'A' || band === 'B' ? REASONS_YOUNG : REASONS)[code];
}

/** "Failing" a skill: at least this many recent independent answers, and fewer right than this share. */
export const FAILING = Object.freeze({minAnswers: 4, belowAccuracy: 0.6});

const STRONG = new Set(['STRENGTHENING', 'NEARLY_MASTERED', 'MASTERED', 'NEEDS_REVIEW']);
export const ZPD = Object.freeze({low: 0.7, high: 0.85});



/**
 * ctx = {
 *   missions: [{id, world, level, skills: [skillId]}],        content in order, with the T003 skills of each mission
 *   skills: Map(skillId -> {world, level, retired, prerequisites: [skillId]}),
 *   states: {skillId: state word},                             T006 mastery words (no numbers)
 *   accuracy: {skillId: {right, total}},                       recent independent answers per skill
 *   dueReviews: [{type: 'skill'|'word', id}],                  T008 due list, already capped
 *   completed: {missionId: count}, projectWorlds: Set(worldId), currentWorld, interestWorld,
 *   missionsSinceInterest: number, shouldLevelUp: boolean
 * }
 * Returns an action, or null when no rule applies (the caller then uses the old recommendNext()).
 */
export function nextBestAction(ctx) {
  const all = candidates(ctx);
  if (!all.length) return null;
  // the first is the one dominant action; up to two others are offered as choices (contract Recommender: k = 2 or 3)
  const seen = new Set([all[0].targetId]);
  const alternatives = [];
  for (const c of all.slice(1)) { if (alternatives.length === 2) break; if (!seen.has(c.targetId)) { seen.add(c.targetId); alternatives.push(c); } }
  return {...all[0], alternatives};
}

/** Every action the rules can offer, in rule order (the first one wins). */
export function candidates(ctx) {
  const {startLevels = {}, missions, skills, states = {}, accuracy = {}, dueReviews = [], completed = {}, projectWorlds = new Set(), currentWorld = null, interestWorld = null, missionsSinceInterest = 0, shouldLevelUp = false, band = 'D'} = ctx;
  const action = (type, targetId, reasonCode, extra = {}) => ({type, targetId, reasonCode, reasonAr: reasonFor(reasonCode, band).ar, reasonEn: reasonFor(reasonCode, band).en, ...extra});
  const out = [];
  const stateOf = id => states[id] || 'NOT_STARTED';
  const started = id => stateOf(id) !== 'NOT_STARTED';
  const retired = id => !skills.get(id) || skills.get(id).retired;
  // a mission the child already did is never locked; otherwise it is locked while a skill it teaches has a
  // prerequisite the child has not started at all
  const locked = m => !completed[m.id] && m.skills.some(id => (skills.get(id)?.prerequisites || []).some(p => !retired(p) && !started(p) && !m.skills.includes(p)));
  const open = missions.filter(m => m.skills.length && !m.skills.some(retired) && !locked(m));
  const teaching = id => open.filter(m => m.skills.includes(id));
  const pick = list => list.find(m => !completed[m.id]) || list[0] || null;
  const acc = id => (accuracy[id] && accuracy[id].total ? accuracy[id].right / accuracy[id].total : null);
  const failing = id => accuracy[id] && accuracy[id].total >= FAILING.minAnswers && acc(id) < FAILING.belowAccuracy;

  // 1. a due review (the caller passes the list already capped by the band's daily limit)
  for (const r of dueReviews) {
    if (r.type === 'word') out.push(action('REVIEW_WORD', r.id, 'REVIEW_DUE'));
    else if (!retired(r.id)) { const m = pick(teaching(r.id)); if (m) out.push(action('REVIEW', m.id, 'REVIEW_DUE', {skillId: r.id})); }
  }
  // 2. remediation: for the skill failed worst, the deepest prerequisite that is not strong yet (its own
  //    prerequisites are strong or it has none), so the child starts where the gap begins
  const deepestGap = (id, depth = 0) => {
    for (const p of [...(skills.get(id)?.prerequisites || [])].sort()) {
      if (retired(p) || STRONG.has(stateOf(p))) continue;
      return (depth < 8 && deepestGap(p, depth + 1)) || p;
    }
    return null;
  };
  for (const id of Object.keys(accuracy).filter(x => !retired(x) && failing(x)).sort((a, b) => acc(a) - acc(b) || a.localeCompare(b))) {
    const gap = deepestGap(id);
    const m = gap && pick(teaching(gap));
    if (m) out.push(action('REMEDIATE', m.id, 'REMEDIATE_PREREQUISITE', {skillId: gap, forSkillId: id}));
  }
  // 5 (early). Breaking routine: every 3 missions the interest comes before the next skill, when it is another world
  const interestMission = interestWorld && interestWorld !== currentWorld && missionsSinceInterest >= 3 ? pick(open.filter(x => x.world === interestWorld)) : null;
  if (interestMission) out.push(action('INTEREST', interestMission.id, 'INTEREST'));
  // 3. the next skill in the current world: not nearly mastered or mastered, prerequisites strong; a skill in the
  //    ZPD band (70 to 85 % recent accuracy) first, then untried skills by level; a skill above 85 % is too easy and
  //    a failing one belongs to remediation, so both are left out
  if (currentWorld) {
    const ready = [...skills.entries()]
      .filter(([id, s]) => s.world === currentWorld && !s.retired && !['MASTERED', 'NEARLY_MASTERED'].includes(stateOf(id)))
      // skills below the child's start level are not offered, and they count as known when a higher skill needs them
      .filter(([, s]) => (s.level || 1) >= (startLevels[s.world] || 1))
      .filter(([, s]) => (s.prerequisites || []).every(p => retired(p) || STRONG.has(stateOf(p)) || (skills.get(p)?.level || 1) < (startLevels[s.world] || 1)))
      .filter(([id]) => !(acc(id) !== null && accuracy[id].total >= FAILING.minAnswers && (acc(id) > ZPD.high || failing(id))))
      .map(([id, s]) => ({id, level: s.level, zpd: acc(id) !== null && acc(id) >= ZPD.low && acc(id) <= ZPD.high}))
      .filter(x => teaching(x.id).length)
      .sort((a, b) => (b.zpd - a.zpd) || (a.level - b.level) || a.id.localeCompare(b.id));
    for (const r of ready.slice(0, 2)) { const m = pick(teaching(r.id)); if (m) out.push(action('NEXT_SKILL', m.id, 'NEXT_SKILL', {skillId: r.id})); }
  }
  // 4. a project: 3 or more skills mastered (a due review keeps them counted) in a world with no project
  const masteredByWorld = {};
  for (const [id, s] of skills) if (!s.retired && ['MASTERED', 'NEEDS_REVIEW'].includes(stateOf(id))) masteredByWorld[s.world] = (masteredByWorld[s.world] || 0) + 1;
  for (const w of Object.keys(masteredByWorld).sort()) if (masteredByWorld[w] >= 3 && !projectWorlds.has(w)) out.push(action('PROJECT', w, 'PROJECT'));
  // 5. interest (when it was not already offered above)
  if (!interestMission && interestWorld && missionsSinceInterest >= 3) { const m = pick(open.filter(x => x.world === interestWorld)); if (m) out.push(action('INTEREST', m.id, 'INTEREST')); }
  // 6. an optional challenge: the lowest open mission one level above the child's highest completed level
  if (shouldLevelUp) {
    const top = Math.max(0, ...missions.filter(m => completed[m.id]).map(m => m.level));
    const m = open.find(x => x.level === top + 1 && !completed[x.id]);
    if (m) out.push(action('CHALLENGE', m.id, 'CHALLENGE', {optional: true}));
  }
  return out;
}
