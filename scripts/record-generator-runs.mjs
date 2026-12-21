// T019 (P-37): runs the property tests of every generator (10,000 seeds each) and writes the result into the generator registry of a database.
// Run by the owner on the server, after a release that changed a generator:   DB_FILE=/data/kids.db node scripts/record-generator-runs.mjs
// Only a passing run for the current version lets an admin switch the generator on in the control center. A failing run switches it off.
// It never switches a generator on itself. Use `--dry` to run the tests and print the result without touching the database.
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {randomUUID} from 'node:crypto';
import {GENERATORS} from '../server/engines/generators/index.mjs';
import {GENERATOR_DEFINITIONS} from '../server/engines/generators/definitions.mjs';
import {createGeneratorRegistry, REQUIRED_SEEDS} from '../server/engines/generators/generator-registry.mjs';
import {runProperties} from '../server/engines/generators/property-run.mjs';

const dry = process.argv.includes('--dry');
let db = null, registry = null;
if (!dry) {
  const file = resolve(process.env.DB_FILE || '/data/kids.db');
  if (!existsSync(file)) { console.error('The database file must exist (DB_FILE=' + file + '). Use --dry to only run the tests.'); process.exit(1); }
  const {openDatabase} = await import('../server/db.mjs');
  db = openDatabase(file);
  const now = () => new Date().toISOString();
  const audit = (actor, action, type, target) => db.prepare('INSERT INTO audit VALUES(?,?,?,?,?,?)').run(randomUUID(), actor, action, type, target, now());
  registry = createGeneratorRegistry({db, definitions: GENERATOR_DEFINITIONS, audit, now});
}

let failed = 0;
for (const g of GENERATORS) {
  const started = Date.now();
  const r = runProperties(g, {seeds: REQUIRED_SEEDS});
  const line = g.meta.id + ' v' + g.meta.version + ': ' + (r.passed ? 'PASS' : 'FAIL') + ' (' + r.made + ' items of ' + r.seeds + ' seeds, ' + r.nulls + ' empty draws, ' + (Date.now() - started) + ' ms)';
  console.log(line);
  if (!r.passed) { failed++; for (const f of r.failures.slice(0, 3)) console.log('  ' + f.what + ' ' + JSON.stringify(f.detail)); }
  registry?.recordPropertyRun(g.meta.id, {version: g.meta.version, seeds: r.seeds, passed: r.passed}, 'record-generator-runs');
}
db?.close();
console.log(failed ? 'RECORDED WITH ' + failed + ' FAILING GENERATOR(S)' : 'ALL ' + GENERATORS.length + ' GENERATORS PASS' + (dry ? ' (dry run, nothing written)' : ', result written'));
process.exit(failed ? 1 : 0);
