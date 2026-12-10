// Presentation contract (T001, P-01, blueprint 4.3 with amendment C1 and kit/14_CONTRACTS/contracts.d.ts).
// Components never branch on raw age: they read PRESENTATION[band] (or usePresentation()).
// This file is pure (no React) because the API image imports it too. The hook is in use-presentation.js.
export const EXPERIENCE_BANDS = ['explorer', 'maker', 'inventor', 'pioneer'];
export const BAND_LETTER = { explorer: 'A', maker: 'B', inventor: 'C', pioneer: 'D' };

export const PRESENTATION = {
  explorer: { band: 'A', ages: [7, 8], voiceFirst: true, maxChoices: 3, minTargetPx: 64, copyBudget: 60,
    characterMode: 'hero', characterMaxWords: 15, codingSurface: 'icon-puzzle', missionMinutes: [5, 8],
    gamification: 'prominent', streak: 'weekly-garden', liveAI: false, arabicScaffold: 0.7, motion: 1.2 },
  maker: { band: 'B', ages: [9, 10], voiceFirst: false, maxChoices: 4, minTargetPx: 56, copyBudget: 140,
    characterMode: 'sidekick', characterMaxWords: 25, codingSurface: 'word-puzzle', missionMinutes: [8, 12],
    gamification: 'supportive', streak: 'weekly-flex', liveAI: 'guardian-opt-in', arabicScaffold: 0.45, motion: 1 },
  inventor: { band: 'C', ages: [11, 12], voiceFirst: false, maxChoices: 5, minTargetPx: 48, copyBudget: 260,
    characterMode: 'on-call', characterMaxWords: 40, codingSurface: 'puzzle-plus-code', missionMinutes: [12, 18],
    gamification: 'light', streak: 'daily-optional', liveAI: 'guardian-opt-in', arabicScaffold: 0.25, motion: 0.8 },
  pioneer: { band: 'D', ages: [13, 15], voiceFirst: false, maxChoices: 6, minTargetPx: 44, copyBudget: 600,
    characterMode: 'mentor', characterMaxWords: 60, codingSurface: 'text-editor', missionMinutes: [15, 30],
    gamification: 'minimal', streak: 'hidden', liveAI: 'guardian-opt-in', arabicScaffold: 0.1, motion: 0.6 },
};
for (const band of Object.values(PRESENTATION)) { Object.freeze(band.ages); Object.freeze(band.missionMinutes); Object.freeze(band); }
Object.freeze(PRESENTATION);

/** Exact age 7..15 to a band. Returns null for anything else. */
export function bandFromAge(age) {
  if (!Number.isInteger(age) || age < 7 || age > 15) return null;
  return age <= 8 ? 'explorer' : age <= 10 ? 'maker' : age <= 12 ? 'inventor' : 'pioneer';
}

/**
 * Band for a child whose exact age is not stored (only the legacy age_band 7-9 / 10-12 / 13-15).
 * Default taken, owner may change: the younger-leaning band of the legacy range, which gives more support.
 */
export function bandFromLegacy(legacy) {
  return legacy === '7-9' ? 'explorer' : legacy === '10-12' ? 'maker' : legacy === '13-15' ? 'pioneer' : null;
}

export function validOverride(value) { return value === -1 || value === 0 || value === 1; }

/** Move the base band by the guardian override, clamped to the four valid bands. */
export function applyOverride(band, override = 0) {
  const at = EXPERIENCE_BANDS.indexOf(band);
  if (at < 0) return null;
  const step = validOverride(override) ? override : 0;
  return EXPERIENCE_BANDS[Math.min(EXPERIENCE_BANDS.length - 1, Math.max(0, at + step))];
}

/** The band a child sees: exact age first, legacy range second, then the guardian override. */
export function effectiveBand({ ageYear, ageBand, override = 0 } = {}) {
  const base = bandFromAge(ageYear) || bandFromLegacy(ageBand);
  return base ? applyOverride(base, override) : null;
}

/** The contract for a band name. Unknown input gives null, never a guess. */
export function presentationFor(band) {
  return PRESENTATION[band] || null;
}

/** Shape of contracts.d.ts PresentationContract plus the extra knobs. */
export function toContract(band) {
  const p = presentationFor(band);
  return p ? { ...p, ages: [...p.ages], missionMinutes: [...p.missionMinutes], experienceBand: band } : null;
}

/** True when a question shows more choices than the band allows. Content tools must not ship such an item. */
export function exceedsChoiceLimit(count, presentation) {
  return !!presentation && Number.isInteger(count) && count > presentation.maxChoices;
}

/** The shell attributes for a contract (null gives none, so flag OFF changes nothing). */
export function shellAttributes(presentation) {
  if (!presentation) return {};
  return {
    'data-band': presentation.band,
    'data-character-mode': presentation.characterMode,
    'data-copy-budget': presentation.copyBudget,
    style: { '--usam-target': presentation.minTargetPx + 'px' },
  };
}

/**
 * Choices to show: at most `max`, always including the answer, in the original order.
 * Each entry keeps its original index, so answers are still checked against the full list.
 * Without a contract (flag off) every choice is shown.
 */
export function choiceView(options, presentation, answerIndex = -1) {
  const all = (options || []).map((text, index) => ({ text, index }));
  const max = presentation?.maxChoices;
  if (!max || all.length <= max) return all;
  const hasAnswer = Number.isInteger(answerIndex) && answerIndex >= 0 && answerIndex < all.length;
  const others = all.filter((o) => o.index !== answerIndex).slice(0, hasAnswer ? max - 1 : max);
  const keep = hasAnswer ? [...others, all[answerIndex]] : others;
  return keep.sort((a, b) => a.index - b.index);
}

/**
 * Copy for the band: whole sentences up to the budget, never cut mid-sentence, never empty.
 * The first sentence is always kept, even when it is longer than the budget.
 */
export function fitCopy(text, presentation) {
  const budget = presentation?.copyBudget;
  if (!budget || typeof text !== 'string' || text.length <= budget) return text;
  const parts = text.match(/[^.!?\u061F\u06D4]+[.!?\u061F\u06D4]*\s*/g) || [text];
  let out = '';
  for (const part of parts) {
    if (out && (out + part).trim().length > budget) break;
    out += part;
  }
  return out.trim();
}

/** Whether the day streak counter is shown. Only the daily-optional band shows it. */
export function showsDayStreak(presentation) {
  return presentation?.streak === 'daily-optional';
}
