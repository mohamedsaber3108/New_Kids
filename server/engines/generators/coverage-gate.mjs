// T018 (P-69): the coverage gate (G1 of the build order). A level of a domain is green when
//   1. every skill of that level is named by at least one eligible generator (enabled, tested for its current version), and
//   2. every mandatory activity type of catalog section J, for the level's band, has enough eligible generators.
// Pure: it takes the list of eligible generators, so tests and the CI job can feed any list. A batch for a red level is refused.
import {ALL_SKILLS} from './generator-registry.mjs';
import {DOMAINS, mandatoryFor} from './mandatory-types.mjs';

const problem = (code, detail) => Object.assign(new Error(code), {code, detail});
export const LEVELS = Object.freeze(Array.from({length: 24}, (_, i) => i + 1));
export const BANDS = Object.freeze(['A', 'B', 'C', 'D']);

const skillsOf = (domain, level) => ALL_SKILLS.filter(s => s.domain === domain && s.level === level);

/** The gate of one level. `eligible` is a list of generator definitions that count. */
export function levelGate({domain, level, eligible}) {
  const skills = skillsOf(domain, level);
  if (!DOMAINS.includes(domain) || !skills.length) throw problem('invalid_level');
  const band = skills[0].band;
  // One generator counts once (by id), and only if it works for this domain and band AND names at least one skill of this level:
  // a generator made for level 7 must not hold up the mandatory types of level 8.
  const levelSkills = new Set(skills.map(s => s.id));
  const usable = [...new Map(eligible.map(g => [g.id, g])).values()].filter(g => g.domains.includes(domain) && g.bands.includes(band) && g.skills.some(id => levelSkills.has(id)));
  const covered = new Set(usable.flatMap(g => g.skills));
  const missingSkills = skills.filter(s => !covered.has(s.id)).map(s => s.id);
  const missingTypes = [];
  for (const req of mandatoryFor(domain, band)) {
    const have = usable.filter(g => req.any.includes(g.activity_type)).length;
    if (have < req.need) missingTypes.push({any: req.any, need: req.need, have});
  }
  return {domain, level, band, skills: skills.length, missingSkills, missingTypes, green: !missingSkills.length && !missingTypes.length, generators: usable.map(g => ({id: g.id, version: g.version}))};
}

/** Every level of every domain (168), and the sums per domain and band. */
export function coverageMatrix(eligible) {
  const levels = [];
  for (const domain of DOMAINS) for (const level of LEVELS) levels.push(levelGate({domain, level, eligible}));
  const cells = [];
  for (const domain of DOMAINS) for (const band of BANDS) {
    const rows = levels.filter(l => l.domain === domain && l.band === band);
    cells.push({domain, band, levels: rows.length, greenLevels: rows.filter(l => l.green).length, skills: rows.reduce((a, l) => a + l.skills, 0), skillsMissing: rows.reduce((a, l) => a + l.missingSkills.length, 0), typesMissing: rows.reduce((a, l) => a + l.missingTypes.length, 0)});
  }
  return {levels, cells, totals: {levels: levels.length, green: levels.filter(l => l.green).length, generators: eligible.length}};
}

/** The check a content batch calls before it starts. Throws coverage_gate_red (with the missing list in `detail`) for a level that is not green. */
export function assertBatchAllowed(registry, {domain, level}) {
  if (!Number.isInteger(level)) throw problem('invalid_level');
  const gate = levelGate({domain, level, eligible: registry.eligible()});
  if (!gate.green) throw problem('coverage_gate_red', {domain, level, missingSkills: gate.missingSkills, missingTypes: gate.missingTypes});
  return gate;
}
