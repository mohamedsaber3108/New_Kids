// Stops a step that grows. Run from the root of the repository before opening a pull request:
//   node docs/execution/v6/tools/scope-check.mjs --step 08 [--base origin/main]
// It fails when the branch touches a file outside the list of the step in data/steps.json, removes or skips a test, or edits the kit itself.
import {execFileSync} from 'node:child_process';
import {existsSync, readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

export const KIT = 'docs/execution/v6/';
const ALWAYS = ['tests/**', 'docs/execution/**'];
const NEVER = ['.github/**', 'deploy/**', 'Dockerfile', 'docker-compose.yml', 'shared/data/constitution.json'];
const MAX_EXCEPTIONS = 3, BIG = 1200;

const toRegex = glob => new RegExp('^' + glob.replace(/^\+/, '').split('**').map(part => part.split('*').map(s => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')).join('.*') + '$');
const hit = (globs, path) => globs.some(g => toRegex(g).test(path));

/** changes: [{status: 'A'|'M'|'D', path, added, patch}]. exceptions: [{step, path, reason}]. Returns {problems, notes}. */
export function checkScope(step, changes, exceptions = []) {
  const problems = [], notes = [];
  const mine = exceptions.filter(e => step.step.split(',').includes(e.step));
  if (mine.length > MAX_EXCEPTIONS * step.step.split(',').length) problems.push(`${mine.length} exceptions: at most ${MAX_EXCEPTIONS}. Split the work or ask.`);
  for (const {status, path, patch = ''} of changes) {
    if (path.startsWith(KIT) && !step.step.split(',').includes('01')) {
      if (path !== KIT + 'scope-exceptions.json') problems.push(`${path}: the kit is changed only in step 01`);
      continue;
    }
    if (hit(NEVER, path)) { problems.push(`${path}: no step of this kit changes this file`); continue; }
    if (path.startsWith('tests/')) {
      if (status === 'D') problems.push(`${path}: a test was removed`);
      if (/^\+.*\b(?:test|it|describe)\.(?:skip|only|todo)\(|^\+.*\bskip: ?true/m.test(patch)) problems.push(`${path}: a test is skipped or isolated`);
    }
    if (hit(ALWAYS, path) || hit(step.allow, path)) continue;
    const why = mine.find(e => e.path === path)?.reason;
    if (why && why.trim().length >= 20) notes.push(`exception: ${path}: ${why}`);
    else problems.push(`${path}: outside step ${step.step}`);
  }
  const code = changes.filter(c => /^(?:src|server|scripts)\//.test(c.path) && !c.path.startsWith('server/content/'));
  const size = code.reduce((n, c) => n + (c.added || 0), 0);
  if (size > BIG) notes.push(`large: ${size} new lines of code. Say in the PR why it could not be two.`);
  return {problems, notes};
}

function main() {
  const arg = name => { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : undefined; };
  const base = arg('base') || 'origin/main', ids = String(arg('step') || '').split(',').map(s => s.trim().padStart(2, '0')), id = ids.join(',');
  const all = JSON.parse(readFileSync(new URL('../data/steps.json', import.meta.url), 'utf8')), found = ids.map(i => all.find(s => s.step === i));
  // consecutive steps in one pull request are checked together: their file lists are joined
  const step = found.every(Boolean) && {step: id, allow: found.flatMap(s => s.allow)};
  if (!step) { console.error('Unknown step. Example: --step 08, or --step 02,03'); process.exit(2); }
  const git = (...args) => execFileSync('git', args, {encoding: 'utf8', maxBuffer: 1 << 28});
  const range = `${base}...HEAD`;
  const added = new Map(git('diff', '--no-renames', '--numstat', '-z', range).split('\0').filter(Boolean).map(l => { const [a, , p] = l.split('\t'); return [p, Number(a) || 0]; }));
  const raw = git('diff', '--no-renames', '--name-status', '-z', range).split('\0').filter(Boolean);
  const changes = [];
  for (let i = 0; i < raw.length; i += 2) changes.push({status: raw[i], path: raw[i + 1], added: added.get(raw[i + 1]), patch: raw[i + 1].startsWith('tests/') ? git('diff', '--no-renames', range, '--', raw[i + 1]) : ''});
  if (!changes.length) { console.error('No committed change was found against ' + base); process.exit(2); }
  const file = KIT + 'scope-exceptions.json';
  const {problems, notes} = checkScope(step, changes, existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : []);
  for (const n of notes) console.log('NOTE ' + n);
  if (problems.length) { console.error(`STEP ${id} GREW:\n` + problems.map(p => '- ' + p).join('\n')); process.exit(1); }
  console.log(`OK: step ${id}, ${changes.length} files, all inside the step`);
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
