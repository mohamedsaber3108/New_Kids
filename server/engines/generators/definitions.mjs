// T018 (P-69) registry, T019 (P-37) first rows: the eight constructive math generators; T020 (P-38) adds the three coding generators. Each row is derived from the generator's own `meta`
// (id, version, skills), so the registry and the code cannot disagree. A generator is OFF and untested until the 10,000 seed run is recorded
// (scripts/record-generator-runs.mjs) and a person switches it on in the control center. Template families (P-71) are added here the same way.
import {loadDefinitions, SKILL_BY_ID} from './generator-registry.mjs';
import {GENERATORS} from './index.mjs';

/** Estimated number of different items each generator can make (an estimate for planning; the property run proves at least 200 at each setting). */
const CAPACITY = {
  'gen.math.place_value': 20000, 'gen.math.add_sub_models': 4000, 'gen.math.mult_arrays': 3000, 'gen.math.fraction_compare': 3000,
  'gen.math.fraction_add_like': 5000, 'gen.math.decimal_place': 4000, 'gen.math.bar_model_word': 100000, 'gen.math.linear_equation': 20000,
  'gen.code.maze': 6000, 'gen.code.predict_output': 30000, 'gen.code.debug_fix': 8000,
};
const OWNER = id => (id.startsWith('gen.code.') ? 'P-38' : 'P-37');
/** Constitution checks bound to a constructive math generator: schema, skills, catalog type, no key, band limits, banned words, the three generator checks, misconceptions, the solver. */
const CHECKS = ['U01', 'U02', 'U03', 'U04', 'U05', 'U10', 'G01', 'G02', 'G03', 'G05', 'D01'];

export const GENERATOR_DEFINITIONS = loadDefinitions(GENERATORS.map(g => ({
  id: g.meta.id,
  activity_type: g.meta.activity,
  domains: [...new Set(g.meta.skills.map(s => s.split('.')[0]))].sort(),
  bands: [...new Set(g.meta.skills.map(s => SKILL_BY_ID.get(s).band))].sort(),
  skills: [...g.meta.skills],
  kind: 'CONSTRUCTIVE',
  version: g.meta.version,
  capacity: CAPACITY[g.meta.id],
  constitution_checks: CHECKS,
  owner: OWNER(g.meta.id),
})));
