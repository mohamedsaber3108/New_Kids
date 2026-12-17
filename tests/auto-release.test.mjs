// deploy/auto-release.sh, run against stub docker, aws and curl commands in a throwaway git repository.
// It proves which commit is picked, what is skipped, that a failed snapshot or a failed release is never retried,
// and that the off switch and the no-snapshot rule hold. It needs no Docker, no AWS and no network.
import {test as baseTest} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,copyFileSync,chmodSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';

// The web image (node:alpine) has no git, bash, flock or python3, so these script tests are skipped there; CI verify runs them.
const haveTools=['git','bash','flock','python3'].every(c=>spawnSync('sh',['-c','command -v '+c]).status===0);
const test=(name,fn)=>baseTest(name,{skip:!haveTools&&'needs git, bash, flock and python3'},fn);
const root=new URL('../',import.meta.url).pathname;
const sh=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();

const DOCKER=`#!/usr/bin/env bash
echo "docker $*" >> "$STUB_LOG"
if [ "$1" = cp ]; then : > "\${@: -1}"; exit 0; fi
if [ "$1" = compose ]; then
  shift
  case "$1" in
    version) exit 0;;
    ps) case "$*" in *-aq*) echo cid123;; *) echo cid123;; esac; exit 0;;
    build) exit 0;;
    up) exit 0;;
    run) exit 0;;
    exec) case "$*" in *verify-release*) exit "\${STUB_VERIFY:-0}";; esac; exit 0;;
  esac
fi
exit 0
`;
const CURL=`#!/usr/bin/env bash
echo "curl $*" >> "$STUB_LOG"
case "$*" in
  *actions/workflows*) [ -z "$STUB_RUNS_FAIL" ] || exit 22; cat "$STUB_RUNS";;
  *api/health/ready*) exit 0;;
  *api/health*) printf '{"ok":true,"commit":"%s"}' "$STUB_HEALTH_COMMIT";;
esac
exit 0
`;
const AWS=`#!/usr/bin/env bash
echo "aws $*" >> "$STUB_LOG"
[ -z "$STUB_AWS_FAIL" ] || exit 1
echo snap-0123456789
`;

function setup(){
 const dir=mkdtempSync(join(tmpdir(),'usam-auto-'));
 const origin=join(dir,'origin.git'),work=join(dir,'work'),bin=join(dir,'bin');
 mkdirSync(bin);
 sh(dir,'init','--quiet','--bare','-b','main',origin);
 sh(dir,'clone','--quiet',origin,work);
 sh(work,'config','user.email','t@example.test');sh(work,'config','user.name','T');
 mkdirSync(join(work,'deploy'));
 for(const f of ['release.sh','deploy.sh','backup.sh','auto-release.sh']){copyFileSync(join(root,'deploy',f),join(work,'deploy',f));chmodSync(join(work,'deploy',f),0o755)}
 writeFileSync(join(work,'app.txt'),'one\n');writeFileSync(join(work,'.gitignore'),'.env\n.deploy/\nbackups/\n');
 sh(work,'add','-A');sh(work,'commit','--quiet','-m','one');
 const live=sh(work,'rev-parse','HEAD');
 writeFileSync(join(work,'app.txt'),'two\n');sh(work,'commit','--quiet','-am','two');
 const middle=sh(work,'rev-parse','HEAD');
 writeFileSync(join(work,'app.txt'),'three\n');sh(work,'commit','--quiet','-am','three');
 const newest=sh(work,'rev-parse','HEAD');
 sh(work,'push','--quiet','origin','HEAD:refs/heads/main');
 sh(work,'checkout','--quiet','--detach',live);
 writeFileSync(join(work,'.env'),'ADMIN_EMAIL=x\n');chmodSync(join(work,'.env'),0o600);
 mkdirSync(join(work,'.deploy'));writeFileSync(join(work,'.deploy','current'),live+'\n');writeFileSync(join(work,'.deploy','previous'),live+'\n');
 writeFileSync(join(bin,'docker'),DOCKER);writeFileSync(join(bin,'aws'),AWS);writeFileSync(join(bin,'curl'),CURL);
 writeFileSync(join(bin,'sleep'),'#!/usr/bin/env bash\nexit 0\n');
 for(const f of ['docker','aws','curl','sleep'])chmodSync(join(bin,f),0o755);
 return {dir,work,bin,live,middle,newest,log:join(dir,'calls.log'),runsFile:join(dir,'runs.json')};
}
const runsJson=(list)=>JSON.stringify({workflow_runs:list.map(([sha,conclusion='success',name='verify',branch='main'])=>({name,head_branch:branch,conclusion,head_sha:sha}))});
function run(ctx,{runs,env={}}){
 writeFileSync(ctx.runsFile,runs);
 const r=spawnSync('bash',['deploy/auto-release.sh'],{cwd:ctx.work,encoding:'utf8',env:{...process.env,PATH:ctx.bin+':'+process.env.PATH,STUB_LOG:ctx.log,STUB_RUNS:ctx.runsFile,STUB_HEALTH_COMMIT:ctx.newest,SNAPSHOT_VOLUME_ID:'vol-0abc',...env}});
 const calls=existsSync(ctx.log)?readFileSync(ctx.log,'utf8').split('\n').filter(Boolean):[];
 const read=f=>existsSync(join(ctx.work,'.deploy',f))?readFileSync(join(ctx.work,'.deploy',f),'utf8'):'';
 return {status:r.status,out:r.stdout+r.stderr,calls,current:read('current').trim(),failed:read('auto-failed'),deploys:read('auto-deploys.log'),log:read('auto-release.log'),head:sh(ctx.work,'rev-parse','HEAD')};
}
const started=r=>r.calls.some(c=>c.startsWith('docker compose up'));
const snap=r=>r.calls.findIndex(c=>c.startsWith('aws ec2 create-snapshot'));
const up=r=>r.calls.findIndex(c=>c.startsWith('docker compose up'));

test('auto release: deploys the newest commit with a green verify run, snapshot first, and confirms it from /api/health',()=>{
 const ctx=setup();
 const r=run(ctx,{runs:runsJson([[ctx.newest],[ctx.middle]])});
 assert.equal(r.status,0,r.out);
 assert.equal(r.current,ctx.newest);assert.equal(r.head,ctx.newest);
 assert.ok(snap(r)>=0&&up(r)>snap(r),'the snapshot is taken before the new release starts');
 assert.match(r.deploys,new RegExp(ctx.newest+' snap-0123456789 RELEASE OK'));
 assert.equal(r.failed,'');
});

test('auto release: picks the newest VERIFIED commit, not the newest commit on main',()=>{
 const ctx=setup();
 const r=run(ctx,{runs:runsJson([[ctx.middle]]),env:{STUB_HEALTH_COMMIT:ctx.middle}});
 assert.equal(r.status,0,r.out);
 assert.equal(r.current,ctx.middle);
});

test('auto release: ignores runs that are not a green verify run of main',()=>{
 const ctx=setup();
 const r=run(ctx,{runs:runsJson([[ctx.newest,'failure'],[ctx.middle,'success','release'],[ctx.middle,'success','verify','feature']])});
 assert.equal(r.status,0,r.out);
 assert.equal(started(r),false);assert.equal(r.current,ctx.live);
 assert.match(r.log,/no commit on origin\/main has a successful verify run/);
});

test('auto release: skips when the commit is already live or older than the live release',()=>{
 const ctx=setup();
 let r=run(ctx,{runs:runsJson([[ctx.live]])});
 assert.equal(r.status,0,r.out);assert.equal(started(r),false);assert.match(r.log,/already live/);
 writeFileSync(join(ctx.work,'.deploy','current'),ctx.newest+'\n');
 r=run(ctx,{runs:runsJson([[ctx.middle]])});
 assert.equal(r.status,0,r.out);assert.equal(started(r),false);assert.match(r.log,/older than the live release/);
});

test('auto release: a failed snapshot stops the deploy, nothing starts, and the commit is not retried',()=>{
 const ctx=setup();
 let r=run(ctx,{runs:runsJson([[ctx.newest]]),env:{STUB_AWS_FAIL:'1'}});
 assert.notEqual(r.status,0);
 assert.equal(started(r),false,'the new release never started');
 assert.equal(r.current,ctx.live);
 assert.match(r.failed,new RegExp('^'+ctx.newest+' '));
 const before=r.calls.filter(c=>c.startsWith('aws ')).length;
 r=run(ctx,{runs:runsJson([[ctx.newest]])});
 assert.equal(r.status,0,r.out);
 assert.equal(r.calls.filter(c=>c.startsWith('aws ')).length,before,'no second attempt');
 assert.match(r.log,/failed before and is not retried/);
});

test('auto release: a failed release rolls back, is recorded as failed and is not retried',()=>{
 const ctx=setup();
 let r=run(ctx,{runs:runsJson([[ctx.newest]]),env:{STUB_VERIFY:'1'}});
 assert.notEqual(r.status,0);
 assert.equal(r.current,ctx.live,'the live release is back');
 assert.match(r.failed,new RegExp('^'+ctx.newest+' '));
 const ups=r.calls.filter(c=>c.startsWith('docker compose up')).length;
 r=run(ctx,{runs:runsJson([[ctx.newest]])});
 assert.equal(r.status,0,r.out);
 assert.equal(r.calls.filter(c=>c.startsWith('docker compose up')).length,ups,'no second attempt');
});

test('auto release: no snapshot, no deploy (volume id missing, or SKIP_SNAPSHOT set)',()=>{
 const ctx=setup();
 let r=run(ctx,{runs:runsJson([[ctx.newest]]),env:{SNAPSHOT_VOLUME_ID:''}});
 assert.notEqual(r.status,0);assert.match(r.log,/no snapshot, no deploy/);
 assert.equal(r.calls.filter(c=>c.startsWith('docker')).length,0);
 r=run(ctx,{runs:runsJson([[ctx.newest]]),env:{SKIP_SNAPSHOT:'I_ACCEPT_NO_SNAPSHOT'}});
 assert.notEqual(r.status,0);assert.match(r.log,/never skips the snapshot/);
 assert.equal(r.calls.filter(c=>c.startsWith('docker')).length,0);
 assert.equal(r.current,ctx.live);
});

test('auto release: the off switch (environment or file) stops everything before any call',()=>{
 const ctx=setup();
 let r=run(ctx,{runs:runsJson([[ctx.newest]]),env:{AUTO_RELEASE:'off'}});
 assert.equal(r.status,0,r.out);assert.equal(r.calls.length,0);assert.match(r.log,/AUTO_RELEASE=off/);
 writeFileSync(join(ctx.work,'.deploy','auto-release.off'),'');
 r=run(ctx,{runs:runsJson([[ctx.newest]])});
 assert.equal(r.status,0,r.out);assert.equal(r.calls.length,0);assert.match(r.log,/off switch file/);
});

test('auto release: GitHub unreachable or unreadable means no deploy',()=>{
 const ctx=setup();
 let r=run(ctx,{runs:runsJson([[ctx.newest]]),env:{STUB_RUNS_FAIL:'1'}});
 assert.notEqual(r.status,0);assert.equal(started(r),false);assert.match(r.log,/cannot read the CI status/);
 r=run(ctx,{runs:'not json'});
 assert.notEqual(r.status,0);assert.equal(started(r),false);
 assert.equal(r.failed,'','a CI read problem is not a failed commit');
});

test('auto release: DRY_RUN checks the release, starts nothing and does not mark the commit failed',()=>{
 const ctx=setup();
 const r=run(ctx,{runs:runsJson([[ctx.newest]]),env:{DRY_RUN:'1'}});
 assert.equal(r.status,0,r.out);
 assert.equal(started(r),false);assert.equal(r.current,ctx.live);assert.equal(r.head,ctx.live);
 assert.match(r.log,/DRY RUN OK/);
});

test('auto release: a release that is OK but whose health reports another commit is flagged',()=>{
 const ctx=setup();
 const r=run(ctx,{runs:runsJson([[ctx.newest]]),env:{STUB_HEALTH_COMMIT:'unknown'}});
 assert.notEqual(r.status,0);
 assert.match(r.log,/WARNING: release OK but \/api\/health reports/);
 assert.equal(r.deploys,'');
});

test('auto release: the timer is nightly 03:00 Cairo, and nothing in the files skips the snapshot or holds a secret',()=>{
 const timer=readFileSync(join(root,'deploy','usam-auto-release.timer'),'utf8');
 assert.match(timer,/OnCalendar=\*-\*-\* 03:00:00 Africa\/Cairo/);
 const service=readFileSync(join(root,'deploy','usam-auto-release.service'),'utf8');
 const script=readFileSync(join(root,'deploy','auto-release.sh'),'utf8').split('\n').filter(l=>!l.trim().startsWith('#')).join('\n');
 for(const text of [timer,service]){assert.doesNotMatch(text,/SKIP_SNAPSHOT/);assert.doesNotMatch(text,/(AKIA|SECRET|PASSWORD|TOKEN)\s*=/i)}
 assert.doesNotMatch(script,/SKIP_SNAPSHOT\s*=/,'the script never assigns SKIP_SNAPSHOT');
 assert.doesNotMatch(script,/\bssh\b|runner|authorization:|bearer/i,'no SSH, no runner and no token in the script');
});
