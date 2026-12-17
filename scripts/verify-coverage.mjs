// T018 (P-69): the coverage gate CI job. Part of `npm run verify`, so the existing CI verify job runs it (no workflow file is touched).
//  1. Loads every generator definition (a bad row stops the boot, so it stops here too).
//  2. Checks the catalog and section J agree (every type named exists; where the kit asks for a type the catalog does not allow, it is listed).
//  3. Computes the design coverage: what the registered definitions would cover if every one were enabled and tested. The real gate adds the
//     database state (enabled and a passing run); an admin sees it in the control center.
//  4. Writes docs/execution/evidence/coverage-gate-latest.json (no time in it, so a rerun changes nothing when nothing changed).
//     With `--check` (what `npm run verify` uses) it writes nothing and fails when the committed file differs: run `npm run verify:coverage` and commit it.
//  5. `--require-green math:1,code:7` exits 1 if any named level is not green by design. A content batch job uses it before it starts.
import {writeFileSync, readFileSync, existsSync} from 'node:fs';
import {GENERATOR_DEFINITIONS} from '../server/engines/generators/definitions.mjs';
import {CATALOG_TYPES} from '../server/engines/generators/catalog-types.mjs';
import {MANDATORY, unsatisfiable} from '../server/engines/generators/mandatory-types.mjs';
import {coverageMatrix, levelGate} from '../server/engines/generators/coverage-gate.mjs';

const problems = [];
if (CATALOG_TYPES.size !== 66) problems.push('the catalog has ' + CATALOG_TYPES.size + ' types, the kit says 66');
for (const [domain, reqs] of Object.entries(MANDATORY)) for (const r of reqs) for (const type of r.any) if (!CATALOG_TYPES.has(type)) problems.push(domain + ': section J names ' + type + ' which is not in the catalog');

const matrix = coverageMatrix([...GENERATOR_DEFINITIONS]);
const report = {
  note: 'DESIGN coverage: what the registered definitions would cover if every one were enabled and tested. The live gate also needs the database state (an admin switch and a passing 10,000 seed run); see the control center.',
  generators: GENERATOR_DEFINITIONS.length,
  levels: matrix.totals.levels,
  greenByDesign: matrix.totals.green,
  unsatisfiableRequirements: unsatisfiable(),
  cells: matrix.cells,
  redLevels: matrix.levels.filter(l => !l.green).map(l => ({domain: l.domain, level: l.level, band: l.band, missingSkills: l.missingSkills.length, missingTypes: l.missingTypes.map(t => t.any.join('|') + (t.need > 1 ? ' x' + t.need : ''))})),
};
const reportFile = new URL('../docs/execution/evidence/coverage-gate-latest.json', import.meta.url), reportText = JSON.stringify(report, null, 1) + '\n';
if (process.argv.includes('--check')) { if (!existsSync(reportFile) || readFileSync(reportFile, 'utf8') !== reportText) problems.push('docs/execution/evidence/coverage-gate-latest.json is out of date: run npm run verify:coverage and commit it'); }
else writeFileSync(reportFile, reportText);

const flag = process.argv.indexOf('--require-green');
if (flag > -1) {
  for (const item of String(process.argv[flag + 1] || '').split(',').filter(Boolean)) {
    const [domain, level] = item.split(':');
    try { if (!levelGate({domain, level: Number(level), eligible: [...GENERATOR_DEFINITIONS]}).green) problems.push('level ' + item + ' is not green BY DESIGN (the registered definitions do not cover it)'); } catch { problems.push('level ' + item + ' is not a level'); }
  }
}

console.log('COVERAGE GATE: ' + report.generators + ' generators, ' + report.greenByDesign + ' of ' + report.levels + ' levels green by design, ' + report.unsatisfiableRequirements.length + ' requirements the catalog cannot satisfy (OPEN_GAPS G31)');
if (problems.length) { for (const p of problems) console.error('  FAIL ' + p); process.exit(1); }
