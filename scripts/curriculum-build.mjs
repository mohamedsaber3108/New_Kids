// T004 (P-32): npm run curriculum:build
// Runs server/content/curriculum/curriculum_source.mjs (a byte-for-byte copy of the kit file) and puts the two
// files the app needs, skills.json and curriculum_matrix.csv, into server/content/curriculum/generated/.
// The kit script writes its outputs next to itself and one folder up, so it is run in a scratch folder that
// has the same shape, and only the two files are copied out. Nothing else in the repo is touched.
//   node scripts/curriculum-build.mjs          writes the two files
//   node scripts/curriculum-build.mjs --check  exits 1 when the committed files are out of date
import {cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const dir = join(root, 'server', 'content', 'curriculum');
const FILES = ['skills.json', 'curriculum_matrix.csv'];

export function runKitScript() {
  const work = mkdtempSync(join(tmpdir(), 'usam-curriculum-'));
  try {
    mkdirSync(join(work, '03_CURRICULUM'));
    mkdirSync(join(work, '05_CONTENT_FACTORY'));
    cpSync(join(dir, 'curriculum_source.mjs'), join(work, '03_CURRICULUM', 'curriculum_source.mjs'));
    execFileSync(process.execPath, [join(work, '03_CURRICULUM', 'curriculum_source.mjs')], {env: {...process.env, CURRICULUM_SCALE: '1'}, stdio: ['ignore', 'ignore', 'inherit']});
    return Object.fromEntries(FILES.map(f => [f, readFileSync(join(work, '03_CURRICULUM', f), 'utf8')]));
  } finally {
    rmSync(work, {recursive: true, force: true});
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const made = runKitScript();
  if (process.argv.includes('--check')) {
    const stale = FILES.filter(f => readFileSync(join(dir, 'generated', f), 'utf8') !== made[f]);
    console.log(stale.length ? 'OUT OF DATE: ' + stale.join(', ') + ' (run npm run curriculum:build)' : 'curriculum generated files are up to date');
    process.exit(stale.length ? 1 : 0);
  }
  for (const f of FILES) writeFileSync(join(dir, 'generated', f), made[f]);
  console.log('wrote', FILES.map(f => 'server/content/curriculum/generated/' + f).join(', '));
}
