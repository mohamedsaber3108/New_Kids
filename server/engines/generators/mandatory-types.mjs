// T018 (P-69): catalog section J ("the activity types every level of a domain must have") as data.
// A requirement is {any: [types], need: how many different enabled generators, bands: which bands it applies to}.
// "A or B" is one requirement with two types in `any`. A test checks every id here against the catalog, and that each row of section J is covered.
import {MANIPULATIVES, CATALOG_TYPES} from './catalog-types.mjs';

const ALL = ['A', 'B', 'C', 'D'], B_TO_D = ['B', 'C', 'D'], C_TO_D = ['C', 'D'], B_TO_C = ['B', 'C'];
const need = (any, extra = {}) => ({any, need: 1, bands: ALL, ...extra});

export const DOMAINS = Object.freeze(['ai', 'code', 'eng', 'ent', 'ct', 'math', 'life']);

/** domain -> requirements. Section J of the kit catalog, line by line. */
export const MANDATORY = Object.freeze({
  ai: [need(['train_model', 'decision_tree_build']), need(['spot_ai_error']), need(['situation'])],
  code: [need(['block_puzzle', 'run_code']), need(['debug_fix']), need(['predict_output'], {bands: B_TO_D})],
  eng: [need(['listen_choose']), need(['sentence_puzzle', 'write_short']), need(['cloze'])],
  ent: [need(['venture_sim', 'situation']), need(['budget_build']), need(['upload_artifact', 'pitch_build'])],
  ct: [need(['argument_puzzle', 'logic_grid']), need(['claim_check'], {bands: B_TO_D}), need(['thinking_routine'])],
  math: [need([...MANIPULATIVES]), need(['math_input'], {bands: C_TO_D}), need(['bar_model'], {bands: B_TO_C})],
  life: [need(['situation'], {need: 2}), need(['choose_with_reason']), need(['plan_builder'], {bands: B_TO_D})],
});

const allowedIn = (req, band) => req.any.some(t => CATALOG_TYPES.get(t)?.bands.includes(band));

/**
 * The requirements that apply to one domain and band. A requirement that no type of its group can satisfy in that band is left out,
 * because the catalog does not allow any such type there (see unsatisfiable()); a gate that can never turn green would only block the library.
 */
export const mandatoryFor = (domain, band) => (MANDATORY[domain] || []).filter(r => r.bands.includes(band) && allowedIn(r, band));

/** Where catalog section J asks for a type the catalog does not allow in that band. Reported for the owner (OPEN_GAPS G31); the gate skips these. */
export function unsatisfiable() {
  const out = [];
  for (const [domain, reqs] of Object.entries(MANDATORY)) for (const r of reqs) for (const band of r.bands) if (!allowedIn(r, band)) out.push({domain, band, any: r.any});
  return out;
}
