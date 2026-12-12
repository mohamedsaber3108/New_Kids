// T001 (P-01): four experience bands, the presentation contract, the guardian override.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {openDatabase} from '../server/db.mjs';
import {migrations,rollbackMigration,runMigrations} from '../server/migrate.mjs';
import {missions} from '../src/data.js';
import {PRESENTATION,EXPERIENCE_BANDS,bandFromAge,bandFromLegacy,applyOverride,effectiveBand,presentationFor,toContract,exceedsChoiceLimit,showsDayStreak,validOverride} from '../src/presentation.js';

const PASSWORD='Guardian-Password-123';

test('band derivation for ages 7..15 and the boundaries',()=>{
 const expected={7:'explorer',8:'explorer',9:'maker',10:'maker',11:'inventor',12:'inventor',13:'pioneer',14:'pioneer',15:'pioneer'};
 for(const [age,band] of Object.entries(expected))assert.equal(bandFromAge(Number(age)),band,'age '+age);
 for(const bad of [6,16,0,-1,8.5,'9',null,undefined,NaN])assert.equal(bandFromAge(bad),null,String(bad));
 assert.equal(bandFromLegacy('7-9'),'explorer');
 assert.equal(bandFromLegacy('10-12'),'maker');
 assert.equal(bandFromLegacy('13-15'),'pioneer');
 assert.equal(bandFromLegacy('9-10'),null);
});

test('override moves one band and is clamped to the four valid bands',()=>{
 assert.equal(applyOverride('explorer',-1),'explorer','clamped at the bottom');
 assert.equal(applyOverride('explorer',1),'maker');
 assert.equal(applyOverride('maker',-1),'explorer');
 assert.equal(applyOverride('inventor',0),'inventor');
 assert.equal(applyOverride('pioneer',1),'pioneer','clamped at the top');
 assert.equal(applyOverride('pioneer',-1),'inventor');
 assert.equal(applyOverride('maker',2),'maker','an invalid override is ignored');
 assert.equal(applyOverride('nope',1),null);
 assert.ok(validOverride(-1)&&validOverride(0)&&validOverride(1));
 for(const bad of [2,-2,'1',null,undefined,0.5])assert.equal(validOverride(bad),false,String(bad));
 assert.equal(effectiveBand({ageYear:8,ageBand:'7-9',override:1}),'maker');
 assert.equal(effectiveBand({ageYear:null,ageBand:'10-12',override:0}),'maker','no exact age: legacy range');
 assert.equal(effectiveBand({ageYear:null,ageBand:'zzz'}),null);
});

test('contract: values match blueprint 4.3 with amendment C1 (max choices 3/4/5/6)',()=>{
 assert.deepEqual(EXPERIENCE_BANDS,['explorer','maker','inventor','pioneer']);
 assert.deepEqual(EXPERIENCE_BANDS.map(b=>PRESENTATION[b].band),['A','B','C','D']);
 assert.deepEqual(EXPERIENCE_BANDS.map(b=>PRESENTATION[b].maxChoices),[3,4,5,6]);
 assert.deepEqual(EXPERIENCE_BANDS.map(b=>PRESENTATION[b].minTargetPx),[64,56,48,44]);
 assert.deepEqual(EXPERIENCE_BANDS.map(b=>PRESENTATION[b].copyBudget),[60,140,260,600]);
 assert.deepEqual(EXPERIENCE_BANDS.map(b=>PRESENTATION[b].ages),[[7,8],[9,10],[11,12],[13,15]]);
 assert.equal(PRESENTATION.explorer.voiceFirst,true);
 assert.equal(PRESENTATION.explorer.liveAI,false);
 assert.throws(()=>{PRESENTATION.explorer.maxChoices=9},TypeError,'the contract is frozen');
 assert.equal(presentationFor('nope'),null);
 const c=toContract('maker');
 c.ages.push(1);
 assert.deepEqual(PRESENTATION.maker.ages,[9,10],'toContract returns copies');
 assert.ok(exceedsChoiceLimit(4,PRESENTATION.explorer));
 assert.ok(!exceedsChoiceLimit(3,PRESENTATION.explorer));
});

test('streak: only the daily-optional band shows a day streak',()=>{
 assert.deepEqual(EXPERIENCE_BANDS.filter(b=>showsDayStreak(PRESENTATION[b])),['inventor']);
 assert.equal(showsDayStreak(null),false);
});

test('existing content never shows more choices than the smallest band allows',()=>{
 const smallest=Math.min(...EXPERIENCE_BANDS.map(b=>PRESENTATION[b].maxChoices));
 for(const m of missions)for(const q of m.questions)assert.ok(q.optionsAr.length<=smallest&&q.optionsEn.length<=smallest,m.id);
});

test('http: override route is rate limited, and denied calls leave no audit row',async()=>{
 const t=await start();
 try{
  const owner=await t.guardian('rl@example.test');
  const other=await t.guardian('rl2@example.test');
  const kid=(await t.call('/api/guardians/learners',{method:'POST',cookie:owner,body:{nickname:'Kid One',ageYear:9}})).data.id;
  const n=()=>t.app.db.prepare("SELECT COUNT(*) n FROM audit WHERE action='LEARNER_BAND_OVERRIDE'").get().n;
  await t.call('/api/guardians/learners/'+kid+'/band-override',{method:'PUT',cookie:other,body:{override:1}});
  await t.call('/api/guardians/learners/'+kid+'/band-override',{method:'PUT',cookie:owner,body:{override:2}});
  assert.equal(n(),0,'denied and invalid calls are not audited');
  let last;for(let i=0;i<21;i++)last=await t.call('/api/guardians/learners/'+kid+'/band-override',{method:'PUT',cookie:owner,body:{override:i%2?1:0}});
  assert.equal(last.status,429,'the 21st call in a minute is refused');
 }finally{await t.stop()}
});

test('http: the learner presentation follows the guardian override, and getPresentation agrees',async()=>{
 const t=await start();
 try{
  let owner=await t.guardian('follow@example.test');
  const kid=(await t.call('/api/guardians/learners',{method:'POST',cookie:owner,body:{nickname:'Kid One',ageYear:8}})).data.id;
  await t.call('/api/guardians/learners/'+kid+'/band-override',{method:'PUT',cookie:owner,body:{override:1}});
  await t.call('/api/admin/feature-flags/EXPERIENCE_BANDS',{method:'PATCH',cookie:t.admin,body:{enabled:true}});
  const learner=(await t.call('/api/guardians/learners/'+kid+'/enter',{method:'POST',cookie:owner,body:{}})).cookie;
  const r=await t.call('/api/learner/presentation',{cookie:learner});
  assert.equal(r.data.enabled,true);assert.equal(r.data.experienceBand,'maker');assert.equal(r.data.presentation.maxChoices,4);
  assert.ok(!('override' in r.data),'the learner is not told the guardian override');
  const {getPresentation}=await import('../server/routes/band.mjs');
  assert.equal(getPresentation(t.app.db,kid).band,'maker');
  assert.equal(getPresentation(t.app.db,'nope'),null);
  const snap=(await t.call('/api/learners/'+kid+'/snapshot',{cookie:learner})).data;
  assert.equal(snap.learner.experience_band,'maker');assert.ok(!('band_override' in snap.learner),'snapshot does not carry the override');
 }finally{await t.stop()}
});

test('migration 8 adds both columns, backfills old rows, keeps age_band, and rolls back',()=>{
 assert.ok(migrations.some(m=>m.version===8&&m.name==='learner_experience_band'&&typeof m.down==='function'));
 const db=openDatabase(':memory:');
 try{
  const cols=db.prepare('PRAGMA table_info(learners)').all();
  const band=cols.find(c=>c.name==='experience_band'),over=cols.find(c=>c.name==='band_override');
  assert.ok(band&&over);
  assert.equal(over.notnull,1);
  assert.equal(String(over.dflt_value),'0');
  assert.ok(cols.find(c=>c.name==='age_band'),'age_band stays');
  db.prepare('INSERT INTO users(id,role,email,password_hash,display_name,created_at) VALUES(?,?,?,?,?,?)').run('g1','GUARDIAN','g@example.test','h','G','2025-01-01');
  // An old row (inserted by the old code, with no new columns) is backfilled when the migration runs again.
  db.prepare("INSERT INTO learners(id,guardian_id,nickname,age_band,age_year,created_at) VALUES('a','g1','A','7-9',9,'2025-01-01')").run();
  db.prepare("INSERT INTO learners(id,guardian_id,nickname,age_band,created_at) VALUES('b','g1','B','13-15','2025-01-01')").run();
  assert.equal(db.prepare("SELECT experience_band FROM learners WHERE id='a'").get().experience_band,null,'new rows start empty until the app sets them');
  db.exec('DELETE FROM schema_migrations WHERE version=8');
  assert.deepEqual(runMigrations(db),[8]);
  assert.equal(db.prepare("SELECT experience_band FROM learners WHERE id='a'").get().experience_band,'maker');
  assert.equal(db.prepare("SELECT experience_band FROM learners WHERE id='b'").get().experience_band,'pioneer','no exact age: legacy range');
  assert.throws(()=>db.prepare("UPDATE learners SET band_override=2 WHERE id='a'").run(),'database refuses a bad override');
  assert.throws(()=>db.prepare("UPDATE learners SET experience_band='x' WHERE id='a'").run(),'database refuses a bad band');
  assert.equal(rollbackMigration(db,8),true);
  assert.ok(!db.prepare('PRAGMA table_info(learners)').all().some(c=>c.name==='experience_band'||c.name==='band_override'));
  assert.deepEqual(runMigrations(db),[8],'applies again after a rollback');
 }finally{db.close()}
});

async function start(){
 const app=createApp({database:':memory:',secureCookies:false,publicOrigin:'',adminEmail:'admin@example.test',adminPassword:'Admin-Password-Long-123'});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.server.address().port;
 const call=async(path,{method='GET',body,cookie}={})=>{const res=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(method!=='GET'?{Origin:base}:{}),...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});let data=null;try{data=await res.json()}catch{}return {status:res.status,data,cookie:res.headers.get('set-cookie')?.split(';')[0]}};
 const admin=(await call('/api/auth/login',{method:'POST',body:{email:'admin@example.test',password:'Admin-Password-Long-123'}})).cookie;
 async function guardian(email){
  const reg=await call('/api/auth/register',{method:'POST',body:{email,password:PASSWORD,displayName:'Parent'}});
  const gid=(await call('/api/admin/guardians/pending',{cookie:admin})).data.guardians.find(g=>g.email===email).id;
  await call('/api/admin/guardians/'+gid+'/approve',{method:'POST',cookie:admin,body:{attestation:true}});
  return reg.cookie;
 }
 return {app,call,admin,guardian,stop:()=>new Promise(r=>app.server.close(()=>{app.db.close();r()}))};
}

test('http: create sets the band, edit recomputes it, override moves it and is audited',async()=>{
 const t=await start();
 try{
  const g=await t.guardian('band1@example.test');
  const bandOf=id=>t.app.db.prepare('SELECT experience_band b,band_override o FROM learners WHERE id=?').get(id);
  const kid=(await t.call('/api/guardians/learners',{method:'POST',cookie:g,body:{nickname:'Kid One',ageYear:8}})).data.id;
  assert.deepEqual({...bandOf(kid)},{b:'explorer',o:0});
  const up=await t.call('/api/guardians/learners/'+kid+'/band-override',{method:'PUT',cookie:g,body:{override:1}});
  assert.equal(up.status,200);assert.equal(up.data.experienceBand,'maker');assert.equal(up.data.bandOverride,1);
  assert.deepEqual({...bandOf(kid)},{b:'maker',o:1});
  const edit=await t.call('/api/guardian/children/'+kid,{method:'PATCH',cookie:g,body:{nickname:'Kid One',ageYear:13}});
  assert.equal(edit.status,200);
  assert.equal(bandOf(kid).b,'pioneer','age 13 is pioneer; +1 is clamped at the top');
  const down=await t.call('/api/guardians/learners/'+kid+'/band-override',{method:'PUT',cookie:g,body:{override:-1}});
  assert.equal(down.data.experienceBand,'inventor');
  const list=(await t.call('/api/parents/children',{cookie:g})).data.children.find(c=>c.id===kid);
  assert.equal(list.experienceBand,'inventor');assert.equal(list.bandOverride,-1);
  const audits=t.app.db.prepare("SELECT COUNT(*) n FROM audit WHERE action='LEARNER_BAND_OVERRIDE' AND target_id=?").get(kid).n;
  assert.equal(audits,2);
 }finally{await t.stop()}
});

test('http: override authorization (other guardian, learner, admin, signed out) and bad input',async()=>{
 const t=await start();
 try{
  let owner=await t.guardian('own@example.test');
  const other=await t.guardian('oth@example.test');
  const kid=(await t.call('/api/guardians/learners',{method:'POST',cookie:owner,body:{nickname:'Kid One',ageYear:10}})).data.id;
  const learner=(await t.call('/api/guardians/learners/'+kid+'/enter',{method:'POST',cookie:owner,body:{}})).cookie;
  assert.ok(learner);
  owner=(await t.call('/api/auth/login',{method:'POST',body:{email:'own@example.test',password:PASSWORD}})).cookie;
  const row=()=>t.app.db.prepare('SELECT experience_band b,band_override o FROM learners WHERE id=?').get(kid);
  const before={...row()};
  for(const [who,cookie,codes] of [['other guardian',other,[403]],['learner',learner,[403]],['admin',t.admin,[403]],['signed out',undefined,[401]]]){
   const r=await t.call('/api/guardians/learners/'+kid+'/band-override',{method:'PUT',cookie,body:{override:1}});
   assert.ok(codes.includes(r.status),who+' got '+r.status);
   assert.deepEqual({...row()},before,who+': nothing changed');
  }
  for(const bad of [2,-2,'1',null,0.5,{}]){
   const r=await t.call('/api/guardians/learners/'+kid+'/band-override',{method:'PUT',cookie:owner,body:{override:bad}});
   assert.equal(r.status,400,'override '+JSON.stringify(bad));
  }
  assert.equal((await t.call('/api/guardians/learners/'+kid+'/band-override',{method:'PUT',cookie:owner,body:{}})).status,400);
  assert.equal((await t.call('/api/guardians/learners/nope/band-override',{method:'PUT',cookie:owner,body:{override:1}})).status,403,'unknown child behaves like an unlinked child');
  assert.deepEqual({...row()},before);
  // A write without a matching Origin is refused like every other write.
  const bare=await fetch('http://127.0.0.1:'+t.app.server.address().port+'/api/guardians/learners/'+kid+'/band-override',{method:'PUT',headers:{'Content-Type':'application/json',Cookie:owner,Origin:'http://evil.example'},body:JSON.stringify({override:1})});
  assert.equal(bare.status,403);
  assert.deepEqual({...row()},before);
 }finally{await t.stop()}
});

test('http: GET /api/learner/presentation is learner-only and the flag is off by default',async()=>{
 const t=await start();
 try{
  let owner=await t.guardian('pres@example.test');
  const kid=(await t.call('/api/guardians/learners',{method:'POST',cookie:owner,body:{nickname:'Kid One',ageYear:11}})).data.id;
  const learner=(await t.call('/api/guardians/learners/'+kid+'/enter',{method:'POST',cookie:owner,body:{}})).cookie;
  owner=(await t.call('/api/auth/login',{method:'POST',body:{email:'pres@example.test',password:PASSWORD}})).cookie;
  const ok=await t.call('/api/learner/presentation',{cookie:learner});
  assert.equal(ok.status,200);
  assert.equal(ok.data.enabled,false,'EXPERIENCE_BANDS is off by default');
  assert.equal(ok.data.experienceBand,'inventor');
  assert.equal(ok.data.presentation.band,'C');assert.equal(ok.data.presentation.maxChoices,5);assert.equal(ok.data.presentation.minTargetPx,48);
  assert.equal((await t.call('/api/learner/presentation',{cookie:owner})).status,403,'guardian');
  assert.equal((await t.call('/api/learner/presentation',{cookie:t.admin})).status,403,'admin');
  assert.equal((await t.call('/api/learner/presentation')).status,401,'signed out');
  assert.equal((await t.call('/api/config')).data.experienceBands,false);
  // Only an admin flips the flag.
  assert.equal((await t.call('/api/admin/feature-flags/EXPERIENCE_BANDS',{method:'PATCH',cookie:owner,body:{enabled:true}})).status,403);
  assert.equal((await t.call('/api/admin/feature-flags/EXPERIENCE_BANDS',{method:'PATCH',cookie:t.admin,body:{enabled:'yes'}})).status,400);
  assert.equal((await t.call('/api/admin/feature-flags/EXPERIENCE_BANDS',{method:'PATCH',cookie:t.admin,body:{enabled:true}})).status,200);
  assert.equal((await t.call('/api/config')).data.experienceBands,true);
  const snap=(await t.call('/api/learners/'+kid+'/snapshot',{cookie:learner})).data;
  assert.equal(snap.learner.experience_band,'inventor');
 }finally{await t.stop()}
});

test('http: narrow staff roles cannot flip the EXPERIENCE_BANDS flag (found in T004: the route sat before the staff gate)',async()=>{
 const t=await start();
 try{
  const adminId=t.app.db.prepare("SELECT id FROM users WHERE role='ADMIN' LIMIT 1").get().id;
  for(const role of ['SUPPORT','CONTENT_EDITOR']){
   t.app.db.prepare('INSERT OR REPLACE INTO staff_roles(user_id,role,granted_by,granted_at) VALUES(?,?,?,?)').run(adminId,role,adminId,'t');
   assert.equal((await t.call('/api/admin/feature-flags/EXPERIENCE_BANDS',{method:'PATCH',cookie:t.admin,body:{enabled:true}})).status,403,role+' is refused');
  }
  assert.equal(t.app.db.prepare("SELECT enabled FROM feature_flags WHERE key='EXPERIENCE_BANDS'").get().enabled,0,'the flag did not change');
  t.app.db.prepare('INSERT OR REPLACE INTO staff_roles(user_id,role,granted_by,granted_at) VALUES(?,?,?,?)').run(adminId,'SUPER_ADMIN',adminId,'t');
  assert.equal((await t.call('/api/admin/feature-flags/EXPERIENCE_BANDS',{method:'PATCH',cookie:t.admin,body:{enabled:true}})).status,200,'a super admin can');
 }finally{await t.stop()}
});
