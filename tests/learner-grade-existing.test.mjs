// PR 17: a child created before migration 5 (no grade column) still works, and the down step is safe.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDatabase} from '../server/db.mjs';
import {rollbackMigration,runMigrations,migrationStatus} from '../server/migrate.mjs';
import {createApp} from '../server/app.mjs';

const PASSWORD='Guardian-Password-123';

test('existing child with no grade: migrates to grade null and keeps its data',()=>{
 const dir=mkdtempSync(join(tmpdir(),'usam-grade-existing-'));
 const file=join(dir,'kids.sqlite');
 try{
  const old=new DatabaseSync(file);
  old.exec("CREATE TABLE learners(id TEXT PRIMARY KEY,guardian_id TEXT NOT NULL,nickname TEXT NOT NULL,age_band TEXT NOT NULL,created_at TEXT NOT NULL); INSERT INTO learners VALUES('child','guardian','Explorer','10-12','2025-01-01')");
  old.close();
  const db=openDatabase(file);
  try{
   assert.deepEqual({...db.prepare('SELECT nickname,age_band,grade FROM learners WHERE id=?').get('child')},{nickname:'Explorer',age_band:'10-12',grade:null});
   assert.ok(migrationStatus(db).find(m=>m.version===5).applied);
  }finally{db.close()}
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test('existing child with no grade: guardian list and edit still work, grade can be set later',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'usam-grade-api-'));
 const file=join(dir,'kids.sqlite');
 const app=createApp({database:file,secureCookies:false,publicOrigin:'',adminEmail:'admin@example.test',adminPassword:'Admin-Password-Long-123'});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.server.address().port;
 const call=async(path,{method='GET',body,cookie}={})=>{const res=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(method!=='GET'?{Origin:base}:{}),...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});let data=null;try{data=await res.json()}catch{}return {status:res.status,data,cookie:res.headers.get('set-cookie')?.split(';')[0]}};
 try{
  const admin=(await call('/api/auth/login',{method:'POST',body:{email:'admin@example.test',password:'Admin-Password-Long-123'}})).cookie;
  const reg=await call('/api/auth/register',{method:'POST',body:{email:'old@example.test',password:PASSWORD,displayName:'Parent'}});
  const gid=(await call('/api/admin/guardians/pending',{cookie:admin})).data.guardians.find(g=>g.email==='old@example.test').id;
  await call('/api/admin/guardians/'+gid+'/approve',{method:'POST',cookie:admin,body:{attestation:true}});
  // A child row as it looked before migration 5: no grade written.
  app.db.prepare("INSERT INTO learners(id,guardian_id,nickname,age_band,age_year,created_at) VALUES('oldkid',?,'Old Kid','10-12',11,'2025-01-01')").run(gid);
  const list=await call('/api/parents/children',{cookie:reg.cookie});
  assert.equal(list.status,200);
  assert.equal(list.data.children.find(c=>c.id==='oldkid').grade,null);
  const edit=await call('/api/guardian/children/oldkid',{method:'PATCH',cookie:reg.cookie,body:{nickname:'Old Kid',ageYear:11}});
  assert.equal(edit.status,200,'edit without grade works');
  assert.equal(edit.data.learner.grade,null);
  assert.equal(edit.data.learner.age_year,11);
  const set=await call('/api/guardian/children/oldkid',{method:'PATCH',cookie:reg.cookie,body:{nickname:'Old Kid',ageYear:11,grade:6}});
  assert.equal(set.data.learner.grade,6,'grade can be set later');
 }finally{await new Promise(r=>app.server.close(()=>{app.db.close();r()}));rmSync(dir,{recursive:true,force:true})}
});

test('migration 5 down step: removes only grade, keeps children, and can be applied again',()=>{
 const dir=mkdtempSync(join(tmpdir(),'usam-grade-down-'));
 const file=join(dir,'kids.sqlite');
 try{
  const db=openDatabase(file);
  try{
   db.prepare('INSERT INTO users(id,role,email,password_hash,display_name,created_at) VALUES(?,?,?,?,?,?)').run('g1','GUARDIAN','g@example.test','h','G','2025-01-01');
   db.prepare("INSERT INTO learners(id,guardian_id,nickname,age_band,age_year,grade,created_at) VALUES('k1','g1','Kid','10-12',11,6,'2025-01-01')").run();
   assert.equal(rollbackMigration(db,5),true);
   const cols=db.prepare('PRAGMA table_info(learners)').all().map(c=>c.name);
   assert.ok(!cols.includes('grade'),'grade column removed');
   assert.deepEqual({...db.prepare('SELECT nickname,age_band,age_year FROM learners WHERE id=?').get('k1')},{nickname:'Kid',age_band:'10-12',age_year:11},'child kept');
   assert.equal(migrationStatus(db).find(m=>m.version===5).applied,false);
   assert.equal(rollbackMigration(db,5),false,'second rollback is a no-op');
   assert.deepEqual(runMigrations(db),[5],'migration 5 applies again');
   assert.equal(db.prepare('SELECT grade FROM learners WHERE id=?').get('k1').grade,null);
   assert.throws(()=>rollbackMigration(db,1),/no down step/);
  }finally{db.close()}
 }finally{rmSync(dir,{recursive:true,force:true})}
});
