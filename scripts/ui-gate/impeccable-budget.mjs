// UQ-41: the impeccable detector findings must not grow versus docs/execution/ui-baseline/impeccable.json.
//   npx impeccable detect --json src/ > imp.json || test $? -eq 2
//   node scripts/ui-gate/impeccable-budget.mjs imp.json [--write-baseline]
import {readFileSync, writeFileSync, existsSync, mkdirSync} from 'node:fs';

const baselinePath = 'docs/execution/ui-baseline/impeccable.json';
const file = process.argv[2];
if (!file) { console.error('usage: impeccable-budget.mjs <detect.json> [--write-baseline]'); process.exit(2); }
const current = JSON.parse(readFileSync(file, 'utf8'));
if (!Array.isArray(current)) { console.error('the detector output is not a list'); process.exit(2); }
const count = list => list.length;
if (process.argv.includes('--write-baseline')) {
  mkdirSync('docs/execution/ui-baseline', {recursive: true});
  writeFileSync(baselinePath, JSON.stringify({count: count(current), findings: current}, null, 1));
  console.log(`IMPECCABLE BUDGET: baseline written with ${count(current)} finding(s)`);
  process.exit(0);
}
if (!existsSync(baselinePath)) { console.error('baseline is missing: run with --write-baseline on main first'); process.exit(2); }
const baseline = JSON.parse(readFileSync(baselinePath, 'utf8'));
const delta = count(current) - baseline.count;
console.log(`IMPECCABLE BUDGET: ${count(current)} finding(s), baseline ${baseline.count}, change ${delta >= 0 ? '+' : ''}${delta}`);
process.exit(delta > 0 ? 1 : 0);
