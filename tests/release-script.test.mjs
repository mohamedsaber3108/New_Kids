// deploy/release.sh, run against stub docker, aws and curl commands in a throwaway git repository.
// It proves the order of the steps and what happens when a step fails, without needing Docker or AWS.
import {test as baseTest} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync,copyFileSync,chmodSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';

// The web image (node:alpine) has no git or bash, so these script tests are skipped there; CI verify runs them.
const haveTools=['git','bash','flock'].every(c=>spawnSync('sh',['-c','command -v '+c]).status===0);
const test=(name,fn)=>baseTest(name,{skip:!haveTools&&'needs git, bash and flock'},fn);
const root=new URL('../',import.meta.url).pathname;
const sh=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();

const DOCKER=`#!/usr/bin/env bash
echo "docker $*" >> "$STUB_LOG"
if [ "$1" = cp ]; then : > "\${@: -1}"; exit 0; fi
if [ "$1" = compose ]; then
  shift
  case "$1" in
    version) exit 0;;
    ps) case "$*" in *-aq*) echo cid123;; *) [ -n "$STUB_STOPPED" ] || echo cid123;; esac; exit 0;;
    build) exit "\${STUB_BUILD:-0}";;
    up) exit "\${STUB_UP:-0}";;
    run) exit "\${STUB_CHECK:-0}";;
    exec) case "$*" in *verify-release*) exit "\${STUB_VERIFY:-0}";; esac; exit 0;;
  esac
fi
exit 0
`;

function setup(){
 const dir=mkdtempSync(join(tmpdir(),'usam-release-'));
 const origin=join(dir,'origin.git'),work=join(dir,'work'),bin=join(dir,'bin');
 mkdirSync(bin);
 sh(dir,'init','--quiet','--bare','-b','main',origin);
 sh(dir,'clone','--quiet',origin,work);
 sh(work,'config','user.email','t@example.test');sh(work,'config','user.name','T');
 mkdirSync(join(work,'deploy'));
 for(const f of ['release.sh','deploy.sh','backup.sh']){copyFileSync(join(root,'deploy',f),join(work,'deploy',f));chmodSync(join(work,'deploy',f),0o755)}
 writeFileSync(join(work,'app.txt'),'one\n');writeFileSync(join(work,'.gitignore'),'.env\n.deploy/\nbackups/\n');
 sh(work,'add','-A');sh(work,'commit','--quiet','-m','one');
 const current=sh(work,'rev-parse','HEAD');
 writeFileSync(join(work,'app.txt'),'two\n');sh(work,'commit','--quiet','-am','two');
 const target=sh(work,'rev-parse','HEAD');
 sh(work,'push','--quiet','origin','HEAD:refs/heads/main');
 sh(work,'checkout','--quiet','--detach',current);
 writeFileSync(join(work,'.env'),'ADMIN_EMAIL=x\n');chmodSync(join(work,'.env'),0o600);
 mkdirSync(join(work,'.deploy'));writeFileSync(join(work,'.deploy','current'),current+'\n');writeFileSync(join(work,'.deploy','previous'),current+'\n');
 writeFileSync(join(bin,'docker'),DOCKER);
 writeFileSync(join(bin,'aws'),'#!/usr/bin/env bash\necho "aws $*" >> "$STUB_LOG"\necho snap-0123456789\n');
 writeFileSync(join(bin,'curl'),'#!/usr/bin/env bash\nexit 0\n');
 writeFileSync(join(bin,'sleep'),'#!/usr/bin/env bash\nexit 0\n');
 for(const f of ['docker','aws','curl','sleep'])chmodSync(join(bin,f),0o755);
 return {dir,work,bin,current,target,log:join(dir,'calls.log')};
}
function run(ctx,args,env={}){
 const r=spawnSync('bash',['deploy/release.sh',...args],{cwd:ctx.work,encoding:'utf8',env:{...process.env,PATH:ctx.bin+':'+process.env.PATH,STUB_LOG:ctx.log,SNAPSHOT_VOLUME_ID:'vol-0abc',...env}});
 const calls=existsSync(ctx.log)?readFileSync(ctx.log,'utf8').split('\n').filter(Boolean):[];
 return {code:r.status,out:r.stdout+r.stderr,calls,head:sh(ctx.work,'rev-parse','HEAD')};
}
const idx=(calls,needle,from=0)=>calls.findIndex((c,i)=>i>=from&&c.includes(needle));

test('release: all steps in order, ends on the target, records the release, never touches a flag',()=>{
 const ctx=setup();
 try{
  const r=run(ctx,[ctx.target]);
  assert.equal(r.code,0,r.out);
  assert.match(r.out,/RELEASE OK/);
  assert.match(r.out,/snapshot: .*snap-0123456789/);
  const backup=idx(r.calls,'node server/backup.mjs'),build=idx(r.calls,'compose build'),check=idx(r.calls,'server/upgrade-check.mjs'),up=idx(r.calls,'compose up'),verify=idx(r.calls,'verify-release.mjs'),snap=idx(r.calls,'aws ec2 create-snapshot');
  assert.ok(backup>=0&&build>backup&&check>build&&snap>check&&up>snap&&verify>up,'order: backup, build, upgrade check, snapshot, start, verify: '+[backup,build,check,snap,up,verify]);
  assert.match(r.calls[check],/--user root/);assert.match(r.calls[check],/\/backups\/backup-\d{8}T\d{6}Z\.sqlite/);
  assert.match(r.calls[check],/:ro/,'the backup is mounted read only');
  assert.equal(r.head,ctx.target);
  assert.equal(readFileSync(join(ctx.work,'.deploy','current'),'utf8').trim(),ctx.target);
  assert.equal(readFileSync(join(ctx.work,'.deploy','previous'),'utf8').trim(),ctx.current,'the previous release is the one that was live');
  assert.ok(!r.calls.some(c=>/feature-flags|EXPERIENCE_BANDS/.test(c)),'no flag is touched');
 }finally{rmSync(ctx.dir,{recursive:true,force:true})}
});

test('release: a failed upgrade check stops before anything goes live and restores the checkout',()=>{
 const ctx=setup();
 try{
  const r=run(ctx,[ctx.target],{STUB_CHECK:'1'});
  assert.notEqual(r.code,0);
  assert.match(r.out,/upgrade check failed; the live site was not touched/);
  assert.ok(!r.calls.some(c=>c.includes('compose up')),'nothing was started');
  assert.ok(!r.calls.some(c=>c.includes('aws ec2')),'no snapshot is wasted');
  assert.equal(r.head,ctx.current,'the checkout is back on the live release');
 }finally{rmSync(ctx.dir,{recursive:true,force:true})}
});

test('release: a failed build stops before anything goes live and restores the checkout',()=>{
 const ctx=setup();
 try{
  const r=run(ctx,[ctx.target],{STUB_BUILD:'1'});
  assert.notEqual(r.code,0);assert.match(r.out,/the build failed; the live site was not touched/);
  assert.ok(!r.calls.some(c=>c.includes('compose up')||c.includes('upgrade-check')));
  assert.equal(r.head,ctx.current);
 }finally{rmSync(ctx.dir,{recursive:true,force:true})}
});

test('release: a failed verification rolls back to the previous release by itself',()=>{
 const ctx=setup();
 try{
  const r=run(ctx,[ctx.target],{STUB_VERIFY:'1'});
  assert.notEqual(r.code,0);
  assert.match(r.out,/the verification FAILED: rolling back/);assert.match(r.out,/rolled back to the previous release/);
  assert.ok(r.calls.filter(c=>c.includes('compose up')).length>=2,'started the target, then the old release again');
  assert.equal(r.head,ctx.current,'the checkout is the previous release again');
  assert.equal(readFileSync(join(ctx.work,'.deploy','current'),'utf8').trim(),ctx.current);
 }finally{rmSync(ctx.dir,{recursive:true,force:true})}
});

test('release: refuses to start without a snapshot volume, with a loose .env, with local changes, or with a name instead of a sha',()=>{
 const ctx=setup();
 try{
  let r=run(ctx,[ctx.target],{SNAPSHOT_VOLUME_ID:''});
  assert.notEqual(r.code,0);assert.match(r.out,/SNAPSHOT_VOLUME_ID is not set/);assert.ok(!r.calls.some(c=>c.includes('compose build')));
  r=run(ctx,[ctx.target],{SNAPSHOT_VOLUME_ID:'',SKIP_SNAPSHOT:'I_ACCEPT_NO_SNAPSHOT'});
  assert.match(r.out,/step 2: backup/,'the explicit opt out works');
  rmSync(ctx.log,{force:true});sh(ctx.work,'checkout','--quiet','--detach',ctx.current);
  chmodSync(join(ctx.work,'.env'),0o644);
  r=run(ctx,[ctx.target]);assert.notEqual(r.code,0);assert.match(r.out,/\.env must be chmod 600/);
  chmodSync(join(ctx.work,'.env'),0o600);
  writeFileSync(join(ctx.work,'app.txt'),'local edit\n');
  r=run(ctx,[ctx.target]);assert.notEqual(r.code,0);assert.match(r.out,/local changes/);
  sh(ctx.work,'checkout','--quiet','--','app.txt');
  r=run(ctx,['main']);assert.notEqual(r.code,0);assert.match(r.out,/not a name/);
  r=run(ctx,[]);assert.notEqual(r.code,0);assert.match(r.out,/usage/);
  r=run(ctx,['ffffffffffffffffffffffffffffffffffffffff']);assert.notEqual(r.code,0);assert.match(r.out,/unknown commit/);
 }finally{rmSync(ctx.dir,{recursive:true,force:true})}
});

test('release: the first time (checkout already on the new commit, RELEASE_FROM names the live release)',()=>{
 const ctx=setup();
 try{
  sh(ctx.work,'checkout','--quiet','--detach',ctx.target);
  const bad=run(ctx,[ctx.target],{STUB_CHECK:'1',RELEASE_FROM:ctx.current});
  assert.notEqual(bad.code,0);assert.match(bad.out,/upgrade check failed/);
  assert.equal(bad.head,ctx.current,'a failed check puts the checkout back on the live release');
  assert.ok(!bad.calls.some(c=>c.includes('compose up')));
  sh(ctx.work,'checkout','--quiet','--detach',ctx.target);rmSync(ctx.log,{force:true});
  const r=run(ctx,[ctx.target],{RELEASE_FROM:ctx.current});
  assert.equal(r.code,0,r.out);assert.match(r.out,/RELEASE OK/);
  assert.equal(readFileSync(join(ctx.work,'.deploy','previous'),'utf8').trim(),ctx.current,'the previous release is the live one, not the new one');
  assert.equal(readFileSync(join(ctx.work,'.deploy','current'),'utf8').trim(),ctx.target);
  sh(ctx.work,'checkout','--quiet','--detach',ctx.target);rmSync(ctx.log,{force:true});
  const failed=run(ctx,[ctx.target],{RELEASE_FROM:ctx.current,STUB_VERIFY:'1'});
  assert.notEqual(failed.code,0);assert.match(failed.out,/rolled back/);
  assert.equal(failed.head,ctx.current,'rolled back to the live release');
  const wrong=run(ctx,[ctx.target],{RELEASE_FROM:'not-a-commit'});
  assert.notEqual(wrong.code,0);assert.match(wrong.out,/RELEASE_FROM is not a commit/);
 }finally{rmSync(ctx.dir,{recursive:true,force:true})}
});

test('release: DRY_RUN stops after the upgrade check, starts nothing and restores the checkout',()=>{
 const ctx=setup();
 try{
  const r=run(ctx,[ctx.target],{DRY_RUN:'1'});
  assert.equal(r.code,0,r.out);assert.match(r.out,/DRY RUN OK/);
  assert.ok(r.calls.some(c=>c.includes('upgrade-check.mjs')));
  assert.ok(!r.calls.some(c=>c.includes('compose up')||c.includes('aws ec2')),'nothing goes live, no snapshot');
  assert.equal(r.head,ctx.current);
 }finally{rmSync(ctx.dir,{recursive:true,force:true})}
});

test('release: a stopped API container is not treated as a first install',()=>{
 const ctx=setup();
 try{
  const r=run(ctx,[ctx.target],{STUB_STOPPED:'1'});
  assert.notEqual(r.code,0);assert.match(r.out,/exists but is not running/);
  assert.ok(!r.calls.some(c=>c.includes('compose build')||c.includes('compose up')));
 }finally{rmSync(ctx.dir,{recursive:true,force:true})}
});

test('release: refuses when the checkout is not the recorded live release',()=>{
 const ctx=setup();
 try{
  writeFileSync(join(ctx.work,'.deploy','current'),ctx.target+'\n');
  const r=run(ctx,[ctx.target]);
  assert.notEqual(r.code,0);assert.match(r.out,/is not the live release/);
  assert.ok(!r.calls.some(c=>c.includes('compose build')));
 }finally{rmSync(ctx.dir,{recursive:true,force:true})}
});

test('release: a failed snapshot stops the deploy before the new release starts',()=>{
 const ctx=setup();
 try{
  writeFileSync(join(ctx.bin,'aws'),'#!/usr/bin/env bash\necho "aws $*" >> "$STUB_LOG"\nexit 1\n');
  const r=run(ctx,[ctx.target]);
  assert.notEqual(r.code,0);assert.match(r.out,/snapshot failed/);
  assert.ok(!r.calls.some(c=>c.includes('compose up')),'the new release never started');
  assert.equal(r.head,ctx.current);
 }finally{rmSync(ctx.dir,{recursive:true,force:true})}
});
