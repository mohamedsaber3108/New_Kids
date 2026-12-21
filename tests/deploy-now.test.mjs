// deploy/now.sh, run against stub docker, aws and curl commands in a throw-away git repository (no Docker, no AWS, no network).
// It proves: no snapshot id, no deploy; the id is logged; the newest GREEN commit is picked and shown as live -> target; release.sh runs with all its steps;
// the generator recorder runs only when generator code changed; the full log is saved and only a short ending is printed; failure says what to send back;
// and no feature flag is ever touched.
import {test as baseTest} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, mkdirSync, writeFileSync, readFileSync, copyFileSync, chmodSync, existsSync, readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync, spawnSync} from 'node:child_process';

const haveTools = ['git', 'bash', 'flock', 'python3'].every(c => spawnSync('sh', ['-c', 'command -v ' + c]).status === 0);
const test = (name, fn) => baseTest(name, {skip: !haveTools && 'needs git, bash, flock and python3'}, fn);
const root = new URL('../', import.meta.url).pathname;
const sh = (cwd, ...args) => execFileSync('git', args, {cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']}).trim();

const DOCKER = `#!/usr/bin/env bash
echo "docker $*" >> "$STUB_LOG"
if [ "$1" = cp ]; then : > "\${@: -1}"; exit 0; fi
if [ "$1" = compose ]; then
  shift
  case "$1" in
    version) exit 0;;
    ps) echo cid123; exit 0;;
    build) exit 0;;
    up) exit 0;;
    run) exit 0;;
    exec)
      case "$*" in
        *"test -f scripts/record-generator-runs.mjs"*) [ -z "$STUB_RECORD_MISSING" ]; exit $?;;
        *record-generator-runs*) exit "\${STUB_RECORD:-0}";;
        *verify-release*) exit "\${STUB_VERIFY:-0}";;
      esac
      exit 0;;
  esac
fi
exit 0
`;
const CURL = `#!/usr/bin/env bash
echo "curl $*" >> "$STUB_LOG"
case "$*" in
  *actions/workflows*) [ -z "$STUB_RUNS_FAIL" ] || exit 22; cat "$STUB_RUNS";;
  *api/health/ready*) exit 0;;
  *api/health*) printf '{"ok":true,"commit":"%s"}' "$STUB_HEALTH_COMMIT";;
esac
exit 0
`;
const AWS = `#!/usr/bin/env bash
echo "aws $*" >> "$STUB_LOG"
case "$*" in
  *describe-snapshots*)
    [ -z "$STUB_AWS_NOTFOUND" ] || { echo "An error occurred (InvalidSnapshot.NotFound) when calling the DescribeSnapshots operation" >&2; exit 254; }
    [ -z "$STUB_AWS_FAIL" ] || { echo "An error occurred (UnauthorizedOperation) when calling the DescribeSnapshots operation" >&2; exit 255; }
    when="$(date -u -d "\${STUB_SNAP_AGE_MIN:-5} minutes ago" +%Y-%m-%dT%H:%M:%S.000Z)"
    printf '%s\t%s\t%s\n' "\${STUB_SNAP_STATE:-completed}" "\${STUB_SNAP_VOLUME:-vol-0abc}" "$when"; exit 0;;
esac
exit 0
`;
const DF = `#!/usr/bin/env bash
printf 'Filesystem 1024-blocks Used Available Capacity Mounted on\\n/dev/x 90000000 1000 89000000 2%% /\\n'
`;
const SNAP = 'snap-0123456789abcdef0';

function setup({withAws = true} = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'usam-now-'));
  const origin = join(dir, 'origin.git'), work = join(dir, 'work'), bin = join(dir, 'bin');
  mkdirSync(bin);
  sh(dir, 'init', '--quiet', '--bare', '-b', 'main', origin);
  sh(dir, 'clone', '--quiet', origin, work);
  sh(work, 'config', 'user.email', 't@example.test'); sh(work, 'config', 'user.name', 'T');
  mkdirSync(join(work, 'deploy'));
  for (const f of ['release.sh', 'deploy.sh', 'backup.sh', 'now.sh']) { copyFileSync(join(root, 'deploy', f), join(work, 'deploy', f)); chmodSync(join(work, 'deploy', f), 0o755); }
  writeFileSync(join(work, 'app.txt'), 'one\n'); writeFileSync(join(work, '.gitignore'), '.env\n.deploy/\nbackups/\n');
  sh(work, 'add', '-A'); sh(work, 'commit', '--quiet', '-m', 'one');
  const live = sh(work, 'rev-parse', 'HEAD');
  writeFileSync(join(work, 'app.txt'), 'two\n'); sh(work, 'commit', '--quiet', '-am', 'two (no generator)');
  const middle = sh(work, 'rev-parse', 'HEAD');
  mkdirSync(join(work, 'server/engines/generators'), {recursive: true});
  writeFileSync(join(work, 'server/engines/generators/x.mjs'), 'export const x = 1;\n'); sh(work, 'add', '-A'); sh(work, 'commit', '--quiet', '-m', 'three (generator code)');
  const newest = sh(work, 'rev-parse', 'HEAD');
  sh(work, 'push', '--quiet', 'origin', 'HEAD:refs/heads/main');
  sh(work, 'checkout', '--quiet', '--detach', live);
  writeFileSync(join(work, '.env'), 'ADMIN_EMAIL=x\n'); chmodSync(join(work, '.env'), 0o600);
  mkdirSync(join(work, '.deploy')); writeFileSync(join(work, '.deploy', 'current'), live + '\n'); writeFileSync(join(work, '.deploy', 'previous'), live + '\n');
  writeFileSync(join(bin, 'docker'), DOCKER); writeFileSync(join(bin, 'curl'), CURL); writeFileSync(join(bin, 'sleep'), '#!/usr/bin/env bash\nexit 0\n'); writeFileSync(join(bin, 'df'), DF);
  const tools = ['docker', 'curl', 'sleep', 'df'];
  if (withAws) { writeFileSync(join(bin, 'aws'), AWS); tools.push('aws'); }
  for (const f of tools) chmodSync(join(bin, f), 0o755);
  return {dir, work, bin, live, middle, newest, log: join(dir, 'calls.log'), runsFile: join(dir, 'runs.json')};
}
const runsJson = list => JSON.stringify({workflow_runs: list.map(([sha, conclusion = 'success', name = 'verify', branch = 'main']) => ({name, head_branch: branch, conclusion, head_sha: sha}))});
function now(ctx, {runs, input = SNAP + '\n', args = [], env = {}}) {
  writeFileSync(ctx.runsFile, runs);
  const clean = {...process.env}; delete clean.SKIP_SNAPSHOT; delete clean.DRY_RUN; delete clean.HEALTH_URL; delete clean.SNAPSHOT_VOLUME_ID;
  const r = spawnSync('bash', ['deploy/now.sh', ...args], {cwd: ctx.work, encoding: 'utf8', input, env: {...clean, PATH: ctx.bin + ':' + process.env.PATH, STUB_LOG: ctx.log, STUB_RUNS: ctx.runsFile, STUB_HEALTH_COMMIT: ctx.newest, ...env}});
  const calls = existsSync(ctx.log) ? readFileSync(ctx.log, 'utf8').split('\n').filter(Boolean) : [];
  const read = f => (existsSync(join(ctx.work, '.deploy', f)) ? readFileSync(join(ctx.work, '.deploy', f), 'utf8') : '');
  const logs = existsSync(join(ctx.work, '.deploy')) ? readdirSync(join(ctx.work, '.deploy')).filter(f => /^now-\d{8}T\d{6}Z\.log$/.test(f)) : [];
  return {status: r.status, out: r.stdout + r.stderr, stdout: r.stdout, calls, current: read('current').trim(), snapshots: read('snapshots.log'), ledger: read('now-deploys.log'), logs, logText: logs.length ? read(logs[0]) : ''};
}
const started = r => r.calls.some(c => c.startsWith('docker compose up'));
const recorder = r => r.calls.filter(c => c.includes('record-generator-runs.mjs') && !c.includes('test -f'));

test('now.sh: no snapshot id, no deploy. An empty answer and wrong ids are refused, nothing starts, nothing is logged', () => {
  const ctx = setup();
  for (const input of ['', '\n', 'abc\n', 'vol-0123456789abcdef0\n', 'snap-xyz\n', 'snap-123\n', 'snap-0123456789abcdef0123\n', 'SNAP-0123456789abcdef0\n', 'snap-0123456789abcdeg\n']) {
    const r = now(ctx, {runs: runsJson([[ctx.newest]]), input});
    assert.notEqual(r.status, 0, JSON.stringify(input));
    assert.match(r.out, /DEPLOY NOT STARTED/);
    assert.match(r.out, /snapshot id/);
    assert.equal(started(r), false, JSON.stringify(input));
    assert.equal(r.snapshots, '');
    assert.equal(r.current, ctx.live);
  }
  assert.ok(!ctx.log || !existsSync(ctx.log) || !readFileSync(ctx.log, 'utf8').includes('release.sh'));
});

test('now.sh: a good id is asked after the target is shown, written to snapshots.log with the target sha, and the release then runs with every protection of release.sh', () => {
  const ctx = setup();
  const r = now(ctx, {runs: runsJson([[ctx.newest], [ctx.middle]])});
  assert.equal(r.status, 0, r.out);
  assert.match(r.stdout, new RegExp('live ' + ctx.live + ' -> target ' + ctx.newest));
  assert.ok(r.stdout.indexOf('-> target') < r.stdout.indexOf('AWS snapshot id'), 'the target is shown before the id is asked');
  assert.match(r.snapshots, new RegExp('^\\S+ ' + ctx.newest + ' ' + SNAP + '\\n$'));
  assert.equal(r.current, ctx.newest);
  // release.sh steps: backup, build, migration test on a copy, start, verify. They are all in the log.
  assert.match(r.logText, /step 2: backup/); assert.match(r.logText, /step 3: build/); assert.match(r.logText, /step 4: run the new migrations on a copy/);
  assert.match(r.logText, /step 5: deploy/); assert.match(r.logText, /step 6: verify the release/); assert.match(r.logText, /RELEASE OK/);
  const order = ['docker compose build', 'upgrade-check', 'docker compose up', 'verify-release'].map(k => r.calls.findIndex(c => c.includes(k)));
  assert.ok(order.every(i => i >= 0) && order.every((x, i) => i === 0 || x > order[i - 1]), JSON.stringify(order));
  assert.ok(r.calls.some(c => c.includes('backup')) || r.logText.includes('backup'));
});

test('now.sh: the screen shows only a short ending (DEPLOY OK, live sha, snapshot, what to send); the long output is in .deploy/now-<time>.log', () => {
  const ctx = setup();
  const r = now(ctx, {runs: runsJson([[ctx.newest]])});
  assert.equal(r.status, 0, r.out);
  assert.match(r.stdout, /\nLive sha: [0-9a-f]{40}\nSnapshot: snap-0123456789abcdef0\n/);
  assert.equal(r.stdout.trimEnd().split('\n').at(-1), 'DEPLOY OK', 'the last line is DEPLOY OK');
  assert.match(r.stdout, /Send me: the words DEPLOY OK and the live sha/);
  assert.match(r.stdout, /Feature flags: untouched/);
  assert.doesNotMatch(r.stdout, /release: step|docker compose|deploy: /, 'the release chatter stays in the log');
  assert.ok(r.stdout.split('\n').length <= 14, 'short: ' + r.stdout.split('\n').length + ' lines');
  assert.equal(r.logs.length, 1);
  assert.ok(r.logText.length > 500 && r.logText.includes('release: step 5'));
  assert.match(r.ledger, new RegExp(ctx.newest + ' ' + SNAP + ' OK'));
});

test('now.sh: picks the newest commit with a GREEN verify run of main, not the newest commit; red, other-workflow and other-branch runs are ignored', () => {
  let ctx = setup();
  let r = now(ctx, {runs: runsJson([[ctx.newest, 'failure'], [ctx.middle]]), env: {STUB_HEALTH_COMMIT: ctx.middle}});
  assert.equal(r.status, 0, r.out);
  assert.equal(r.current, ctx.middle);
  assert.match(r.stdout, new RegExp('-> target ' + ctx.middle));
  ctx = setup();
  r = now(ctx, {runs: runsJson([[ctx.newest, 'success', 'release'], [ctx.middle, 'success', 'verify', 'feature']])});
  assert.notEqual(r.status, 0);
  assert.match(r.out, /no commit .* has a green verify run/);
  assert.equal(started(r), false);
  ctx = setup();
  r = now(ctx, {runs: runsJson([[ctx.newest]]), env: {STUB_RUNS_FAIL: '1'}});
  assert.notEqual(r.status, 0); assert.match(r.out, /cannot read the CI status/); assert.equal(started(r), false);
});

test('now.sh: an explicit sha must itself be green; nothing to deploy when it is already live or older than the live release (no id is asked)', () => {
  let ctx = setup();
  let r = now(ctx, {runs: runsJson([[ctx.newest], [ctx.middle]]), args: [ctx.middle.slice(0, 12)], env: {STUB_HEALTH_COMMIT: ctx.middle}});
  assert.equal(r.status, 0, r.out); assert.equal(r.current, ctx.middle);
  ctx = setup();
  r = now(ctx, {runs: runsJson([[ctx.newest]]), args: [ctx.middle]});
  assert.notEqual(r.status, 0); assert.match(r.out, /green verify run/);
  ctx = setup();
  r = now(ctx, {runs: runsJson([[ctx.live]]), input: ''});
  assert.equal(r.status, 0, r.out); assert.match(r.out, /NOTHING TO DEPLOY/); assert.equal(started(r), false);
  writeFileSync(join(ctx.work, '.deploy', 'current'), ctx.newest + '\n');
  r = now(ctx, {runs: runsJson([[ctx.middle]]), input: ''});
  assert.equal(r.status, 0, r.out); assert.match(r.out, /older than the live release/);
  for (const bad of ['main', 'v1.2', 'zz', '--help']) { const q = now(ctx, {runs: runsJson([[ctx.newest]]), args: [bad], input: ''}); assert.notEqual(q.status, 0, bad); }
});

test('now.sh: the generator recorder runs in the API container only when generator code changed since the live release, and only after a good release', () => {
  let ctx = setup();
  let r = now(ctx, {runs: runsJson([[ctx.newest]])});
  assert.equal(r.status, 0, r.out);
  assert.equal(recorder(r).length, 1);
  assert.match(recorder(r)[0], /^docker compose exec -T usam-kids-api timeout 900 node scripts\/record-generator-runs\.mjs$/);
  assert.match(r.stdout, /Recording the generator test results: this takes a few minutes/);
  assert.ok(r.calls.findIndex(c => c.includes('verify-release')) < r.calls.findIndex(c => c.includes('record-generator-runs.mjs') && !c.includes('test -f')), 'after the release');
  assert.match(r.stdout, /Generators: recorded: every generator passed/);
  ctx = setup();
  r = now(ctx, {runs: runsJson([[ctx.middle]]), env: {STUB_HEALTH_COMMIT: ctx.middle}});
  assert.equal(r.status, 0, r.out);
  assert.equal(recorder(r).length, 0);
  assert.match(r.stdout, /Generators: not needed/);
  ctx = setup();
  r = now(ctx, {runs: runsJson([[ctx.newest]]), env: {STUB_VERIFY: '1'}});
  assert.notEqual(r.status, 0);
  assert.equal(recorder(r).length, 0, 'a failed release records nothing');
});

test('now.sh: a failing generator run does not fail the deploy but is said on the screen; a container without the script skips it', () => {
  let ctx = setup();
  let r = now(ctx, {runs: runsJson([[ctx.newest]]), env: {STUB_RECORD: '1'}});
  assert.equal(r.status, 0, r.out);
  assert.equal(r.stdout.trimEnd().split('\n').at(-1), 'DEPLOY OK'); assert.match(r.stdout, /Generators: FAILED: a generator did not pass; it stays OFF/);
  assert.match(r.stdout, /Send me: the live sha above AND the last 60 lines of the log/);
  ctx = setup();
  r = now(ctx, {runs: runsJson([[ctx.newest]]), env: {STUB_RECORD_MISSING: '1'}});
  assert.equal(r.status, 0, r.out);
  assert.match(r.stdout, /Generators: skipped/); assert.equal(recorder(r).length, 0);
});

test('now.sh: a failed release prints DEPLOY FAILED with the live sha (the old one, restored) and exactly what to send; the failure is in the ledger', () => {
  const ctx = setup();
  const r = now(ctx, {runs: runsJson([[ctx.newest]]), env: {STUB_VERIFY: '1'}});
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /\nReason: .+\nLive sha: [0-9a-f]{40}\nSend me: the last 60 lines of the log\. Run:\s{2}tail -60 \.deploy\/now-\d{8}T\d{6}Z\.log\nDEPLOY FAILED\n$/);
  assert.equal(r.stdout.trimEnd().split('\n').at(-1), 'DEPLOY FAILED', 'the last line is DEPLOY FAILED');
  assert.match(r.stdout, new RegExp('Live sha: ' + ctx.live));
  assert.equal(r.current, ctx.live, 'release.sh rolled back');
  assert.match(r.ledger, new RegExp(ctx.newest + ' ' + SNAP + ' FAILED'));
  assert.ok(r.logText.includes('rolling back'));
  assert.doesNotMatch(r.stdout, /DEPLOY OK/);
});

test('now.sh: when /api/health does not report the target after a release, it says DEPLOY FAILED (never a false OK)', () => {
  const ctx = setup();
  const r = now(ctx, {runs: runsJson([[ctx.newest]]), env: {STUB_HEALTH_COMMIT: ctx.live}});
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /DEPLOY FAILED/); assert.match(r.stdout, /reports/);
});

test('now.sh: with the CLI the snapshot is really checked: pending, unknown, of another volume or older than 2 hours is refused; a good one passes', () => {
  const refused = (env, pattern) => {
    const ctx = setup();
    const r = now(ctx, {runs: runsJson([[ctx.newest]]), env});
    assert.notEqual(r.status, 0, JSON.stringify(env)); assert.match(r.out, pattern); assert.equal(started(r), false); assert.equal(r.snapshots, '');
    assert.equal(r.stdout.trimEnd().split('\n').at(-1), 'DEPLOY NOT STARTED');
  };
  refused({STUB_SNAP_STATE: 'pending'}, /pending, not completed/);
  refused({STUB_SNAP_STATE: 'error'}, /error, not completed/);
  refused({STUB_AWS_NOTFOUND: '1'}, /does not exist in this region/);
  refused({SNAPSHOT_VOLUME_ID: 'vol-0abc', STUB_SNAP_VOLUME: 'vol-0other'}, /is of volume vol-0other, not of vol-0abc/);
  refused({STUB_SNAP_AGE_MIN: '181'}, /more than 2 hours ago/);
  refused({STUB_SNAP_AGE_MIN: '121'}, /more than 2 hours ago/);
  const ctx = setup();
  const ok = now(ctx, {runs: runsJson([[ctx.newest]]), env: {SNAPSHOT_VOLUME_ID: 'vol-0abc', STUB_SNAP_AGE_MIN: '110'}});
  assert.equal(ok.status, 0, ok.out); assert.match(ok.logText, /is completed, of volume vol-0abc/);
  assert.doesNotMatch(ok.stdout, /WARNING/);
});

test('now.sh: when the CLI cannot read snapshots (no permission) or there is no CLI, the typed id is trusted but the screen SAYS so', () => {
  let ctx = setup();
  let r = now(ctx, {runs: runsJson([[ctx.newest]]), env: {STUB_AWS_FAIL: '1'}});
  assert.equal(r.status, 0, r.out); assert.match(r.stdout, /WARNING: the snapshot id was NOT checked \(the CLI here cannot read snapshots\)/);
  ctx = setup({withAws: false});
  r = now(ctx, {runs: runsJson([[ctx.newest]]), env: {AWS_BIN: 'aws-is-not-installed-here'}});
  assert.equal(r.status, 0, r.out); assert.match(r.stdout, /WARNING: the snapshot id was NOT checked \(no CLI on this host\)/);
});

test('now.sh: an empty or unreadable .deploy/current stops everything (the live release must be known); a missing file falls back to the checkout', () => {
  let ctx = setup();
  writeFileSync(join(ctx.work, '.deploy', 'current'), '');
  let r = now(ctx, {runs: runsJson([[ctx.newest]])});
  assert.notEqual(r.status, 0); assert.match(r.out, /live release is not known/); assert.equal(started(r), false); assert.equal(r.snapshots, '');
  assert.equal(r.stdout.trimEnd().split('\n').at(-1), 'DEPLOY NOT STARTED');
  ctx = setup();
  writeFileSync(join(ctx.work, '.deploy', 'current'), 'not-a-commit\n');
  r = now(ctx, {runs: runsJson([[ctx.newest]])});
  assert.notEqual(r.status, 0); assert.match(r.out, /live release is not known/);
});

test('now.sh: an HEALTH_URL in the shell (the ready check of deploy.sh) does not break the commit check; its own variable is NOW_HEALTH_URL', () => {
  const ctx = setup();
  const r = now(ctx, {runs: runsJson([[ctx.newest]]), env: {HEALTH_URL: 'http://127.0.0.1:8080/api/health/ready'}});
  assert.equal(r.status, 0, r.out);
  assert.match(readFileSync(join(root, 'deploy/now.sh'), 'utf8'), /NOW_HEALTH_URL/);
});

test('now.sh: it does not delete itself when USAM_NOW_REPO is already set in the environment (the copy trick is skipped), and it ignores a hang-up', () => {
  const ctx = setup();
  writeFileSync(ctx.runsFile, runsJson([[ctx.newest]]));
  const script = join(ctx.work, 'deploy/now.sh');
  const r = spawnSync('bash', [script], {cwd: ctx.work, encoding: 'utf8', input: SNAP + '\n', env: {...process.env, USAM_NOW_REPO: ctx.work, PATH: ctx.bin + ':' + process.env.PATH, STUB_LOG: ctx.log, STUB_RUNS: ctx.runsFile, STUB_HEALTH_COMMIT: ctx.newest}});
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.ok(existsSync(script), 'the checkout script was not deleted');
  assert.match(readFileSync(join(root, 'deploy/now.sh'), 'utf8'), /trap '' HUP/);
});

test('now.sh: an older green sha says how to go back (deploy/deploy.sh rollback), and no variable can skip the question for the snapshot id', () => {
  const ctx = setup();
  writeFileSync(join(ctx.work, '.deploy', 'current'), ctx.newest + '\n');
  const r = now(ctx, {runs: runsJson([[ctx.middle]]), args: [ctx.middle], input: ''});
  assert.equal(r.status, 0, r.out); assert.match(r.out, /deploy\/deploy\.sh rollback/);
  assert.doesNotMatch(readFileSync(join(root, 'deploy/now.sh'), 'utf8'), /DEPLOY_SNAPSHOT_ID/);
});

test('now.sh: DRY_RUN asks for no id, writes no snapshot line, goes through steps 1 to 4 of release.sh only, and prints DRY RUN OK', () => {
  const ctx = setup();
  const r = now(ctx, {runs: runsJson([[ctx.newest]]), input: '', env: {DRY_RUN: '1'}});
  assert.equal(r.status, 0, r.out);
  assert.match(r.stdout, /DRY RUN OK/); assert.doesNotMatch(r.stdout, /AWS snapshot id/);
  assert.equal(r.snapshots, ''); assert.equal(started(r), false); assert.equal(r.current, ctx.live);
  assert.ok(r.calls.some(c => c.includes('upgrade-check')));
});

test('now.sh: an SKIP_SNAPSHOT in the shell is refused (the command asks for a real id instead)', () => {
  const ctx = setup();
  writeFileSync(ctx.runsFile, runsJson([[ctx.newest]]));
  const r = spawnSync('bash', ['deploy/now.sh'], {cwd: ctx.work, encoding: 'utf8', input: SNAP + '\n', env: {...process.env, PATH: ctx.bin + ':' + process.env.PATH, STUB_LOG: ctx.log, STUB_RUNS: ctx.runsFile, STUB_HEALTH_COMMIT: ctx.newest, SKIP_SNAPSHOT: 'I_ACCEPT_NO_SNAPSHOT'}});
  assert.notEqual(r.status, 0); assert.match(r.stdout, /SKIP_SNAPSHOT is set/);
  assert.equal(existsSync(ctx.log) && readFileSync(ctx.log, 'utf8').includes('compose up'), false);
});

test('now.sh never turns on a feature flag: no flag, SQL or database word in the script, and the only docker commands are compose steps of release.sh and the recorder', () => {
  const src = readFileSync(join(root, 'deploy/now.sh'), 'utf8').replace(/^\s*#.*$/gm, '');
  assert.doesNotMatch(src, /feature_flags|control-flags|ADMIN_FLAGS|GENERATED_PRACTICE|sqlite|UPDATE |INSERT |DELETE |DROP |\.db\b/i);
  assert.doesNotMatch(src, /rm -rf|git push|git reset|--force|mkfs|dd if=/);
  const ctx = setup();
  const r = now(ctx, {runs: runsJson([[ctx.newest]])});
  assert.equal(r.status, 0, r.out);
  for (const c of r.calls.filter(x => x.startsWith('docker'))) assert.match(c, /^docker (compose (version|ps|build|up|run|exec|logs)|cp|inspect)/, c);
  assert.ok(r.calls.every(c => !/feature_flags|control-flags|GENERATED_PRACTICE|sqlite3|UPDATE |INSERT /i.test(c)), 'no call names a flag or writes to the database');
});
