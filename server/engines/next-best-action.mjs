// T009 (P-06): recommendation v2, "the next best action" (blueprint 10.5). A fixed, explainable order of rules:
//   1. a due review of a skill the child built up (within the daily cap)
//   2. a missing prerequisite of a skill the child tries and fails (remediation)
//   3. the next skill in the current world whose prerequisites are met, at ZPD difficulty (70 to 85 % expected)
//   4. a project when 3 or more skills of a world are MASTERED and the world has no project
//   5. the child's interest, every 3 missions, to break routine
//   6. an optional challenge when the child should level up
// Pure: the caller passes everything in. It offers one action; it never starts anything.
// It never recommends content that is retired or locked (a mission is locked when a skill it teaches has a
// prerequisite the child has not started at all, unless the child already did that mission).

export const REASONS = Object.freeze({
  REVIEW_DUE: {ar: 'حان وقت مراجعة مهارة بنيتها، لتبقى قوية.', en: 'A skill you built is ready for a review, to keep it strong.'},
  REMEDIATE_PREREQUISITE: {ar: 'هذه الخطوة تقوّي فكرة تحتاجها للمهمة التي تحاول فيها.', en: 'This step builds an idea you need for the mission you are working on.'},
  NEXT_SKILL: {ar: 'هذه هي الخطوة التالية في عالمك، بصعوبة مناسبة لك الآن.', en: 'This is the next step in your world, at the right level for you now.'},
  PROJECT: {ar: 'تعلّمت مهارات كثيرة في هذا العالم: اصنع بها مشروعًا.', en: 'You learned many skills in this world: make a project with them.'},
  INTEREST: {ar: 'مهمة من عالم تحبه، للتنويع.', en: 'A mission from a world you like, for a change.'},
  CHALLENGE: {ar: 'تحدٍّ اختياري لأنك تتقدم بثبات.', en: 'An optional challenge, because you are making steady progress.'},
  FALLBACK: {ar: 'خطوة جديدة في رحلتك.', en: 'A new step in your journey.'},
});

/** Shorter words for the younger bands A and B (ages 7 to 10). Bands C and D get REASONS. */
export const REASONS_YOUNG = Object.freeze({
  REVIEW_DUE: {ar: 'هيا نراجع شيئًا تعرفه.', en: 'Let us practise something you know.'},
  REMEDIATE_PREREQUISITE: {ar: 'خطوة صغيرة تساعدك في مهمتك.', en: 'A small step to help with your mission.'},
  NEXT_SKILL: {ar: 'خطوتك التالية جاهزة.', en: 'Your next step is ready.'},
  PROJECT: {ar: 'اصنع شيئًا بما تعلمته!', en: 'Make something with what you learned!'},
  INTEREST: {ar: 'مهمة من عالم تحبه.', en: 'A mission from a world you like.'},
  CHALLENGE: {ar: 'تحدٍّ صغير إن أحببت.', en: 'A small challenge, if you like.'},
  FALLBACK: {ar: 'خطوة جديدة في رحلتك.', en: 'A new step in your journey.'},
});

/** The reason words for a band (A and B get the shorter wording). */
export function reasonFor(code, band = 'D') {
  return (band === 'A' || band === 'B' ? REASONS_YOUNG : REASONS)[code];
}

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
  const {missions, skills, states = {}, accuracy = {}, dueReviews = [], completed = {}, projectWorlds = new Set(), currentWorld = null, interestWorld = null, missionsSinceInterest = 0, shouldLevelUp = false, band = 'D'} = ctx;
  const action = (type, targetId, reasonCode, extra = {}) => ({type, targetId, reasonCode, reasonAr: reasonFor(reasonCode, band).ar, reasonEn: reasonFor(reasonCode, band).en, ...extra});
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

  // 1. a due review (the list is capped by the band's daily limit already)
  for (const r of dueReviews) {
    if (r.type === 'word') return action('REVIEW_WORD', r.id, 'REVIEW_DUE');
    if (!retired(r.id)) { const m = pick(teaching(r.id)); if (m) return action('REVIEW', m.id, 'REVIEW_DUE', {skillId: r.id}); }
  }
  // 2. remediation: a skill the child tries and fails (2 or more independent answers, under half right), with a
  //    prerequisite that is not strong yet
  const failing = Object.keys(accuracy).filter(id => !retired(id) && accuracy[id].total >= 2 && acc(id) < 0.5).sort();
  for (const id of failing) {
    for (const p of skills.get(id).prerequisites || []) {
      if (retired(p) || STRONG.has(stateOf(p))) continue;
      const m = pick(teaching(p));
      if (m) return action('REMEDIATE', m.id, 'REMEDIATE_PREREQUISITE', {skillId: p, forSkillId: id});
    }
  }
  // 3. the next skill in the current world: not mastered, prerequisites strong, lowest level first; a skill whose
  //    recent accuracy is in the ZPD band comes before one that is too easy or untried
  if (currentWorld) {
    const ready = [...skills.entries()]
      .filter(([id, s]) => s.world === currentWorld && !s.retired && !['MASTERED', 'NEARLY_MASTERED'].includes(stateOf(id)))
      .filter(([, s]) => (s.prerequisites || []).every(p => retired(p) || STRONG.has(stateOf(p))))
      .map(([id, s]) => ({id, level: s.level, zpd: acc(id) !== null && acc(id) >= ZPD.low && acc(id) <= ZPD.high}))
      .filter(x => teaching(x.id).length)
      .sort((a, b) => (b.zpd - a.zpd) || (a.level - b.level) || a.id.localeCompare(b.id));
    if (ready.length) { const m = pick(teaching(ready[0].id)); if (m) return action('NEXT_SKILL', m.id, 'NEXT_SKILL', {skillId: ready[0].id}); }
  }
  // 4. a project
  const masteredByWorld = {};
  for (const [id, s] of skills) if (!s.retired && stateOf(id) === 'MASTERED') masteredByWorld[s.world] = (masteredByWorld[s.world] || 0) + 1;
  const projectWorld = Object.keys(masteredByWorld).sort().find(w => masteredByWorld[w] >= 3 && !projectWorlds.has(w));
  if (projectWorld) return action('PROJECT', projectWorld, 'PROJECT');
  // 5. interest, every 3 missions
  if (interestWorld && missionsSinceInterest >= 3) { const m = pick(open.filter(x => x.world === interestWorld)); if (m) return action('INTEREST', m.id, 'INTEREST'); }
  // 6. an optional challenge: the lowest open mission one level above the child's highest completed level
  if (shouldLevelUp) {
    const top = Math.max(0, ...missions.filter(m => completed[m.id]).map(m => m.level));
    const m = open.find(x => x.level === top + 1 && !completed[x.id]);
    if (m) return action('CHALLENGE', m.id, 'CHALLENGE', {optional: true});
  }
  return null;
}
