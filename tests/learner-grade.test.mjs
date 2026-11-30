// Order 019 6.1 (K19-02 part 1): a guardian sets an optional school grade per child.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createApp} from '../server/app.mjs';
import {openDatabase} from '../server/db.mjs';
import {migrations} from '../server/migrate.mjs';
import {GRADES,validGrade,gradeLabel} from '../src/grades.js';

const PASSWORD='Guardian-Password-123';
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
 return {call,guardian,stop:()=>new Promise(r=>app.server.close(()=>{app.db.close();r()}))};
}

test('grade list: 10 grades, valid range, labels in both languages',()=>{
 assert.equal(GRADES.length,10);
 assert.deepEqual(GRADES.map(g=>g[0]),[1,2,3,4,5,6,7,8,9,10]);
 assert.ok(validGrade(1)&&validGrade(10));
 for(const bad of [0,11,2.5,'3',null,undefined])assert.equal(validGrade(bad),false,String(bad));
 const tr=(ar,en)=>en;
 assert.equal(gradeLabel(5,tr),'Primary 5');
 assert.equal(gradeLabel(7,tr),'Preparatory 1');
 assert.equal(gradeLabel(99,tr),'');
});

test('migration 5 adds a nullable grade column with a 1-10 check',()=>{
 assert.ok(migrations.some(m=>m.version===5&&m.name==='learner_grade'));
 const db=openDatabase(':memory:');
 try{
  const col=db.prepare('PRAGMA table_info(learners)').all().find(c=>c.name==='grade');
  assert.ok(col,'grade column exists');
  assert.equal(col.notnull,0,'grade is optional');
  db.prepare('INSERT INTO users(id,role,email,password_hash,display_name,created_at) VALUES(?,?,?,?,?,?)').run('g1','GUARDIAN','g@example.test','h','G','2025-01-01');
  db.prepare("INSERT INTO learners(id,guardian_id,nickname,age_band,created_at) VALUES('k1','g1','Kid','10-12','2025-01-01')").run();
  assert.equal(db.prepare('SELECT grade FROM learners WHERE id=?').get('k1').grade,null,'existing child keeps no grade');
  assert.throws(()=>db.prepare("UPDATE learners SET grade=11 WHERE id='k1'").run(),'grade above 10 is refused by the database');
 }finally{db.close()}
});

test('guardian: create with grade, edit grade, keep grade when omitted, refuse bad grade',async()=>{
 const t=await start();
 try{
  const g=await t.guardian('grade1@example.test');
  const made=await t.call('/api/guardians/learners',{method:'POST',cookie:g,body:{nickname:'Kid One',ageYear:10,grade:5}});
  assert.equal(made.status,201);assert.equal(made.data.grade,5);
  const kid=made.data.id;
  let list=(await t.call('/api/parents/children',{cookie:g})).data.children;
  assert.equal(list.find(c=>c.id===kid).grade,5,'parents list returns grade');
  const edit=await t.call('/api/guardian/children/'+kid,{method:'PATCH',cookie:g,body:{nickname:'Kid One',ageYear:11,grade:6}});
  assert.equal(edit.status,200);assert.equal(edit.data.learner.grade,6);
  const keep=await t.call('/api/guardian/children/'+kid,{method:'PATCH',cookie:g,body:{nickname:'Kid One',ageYear:11}});
  assert.equal(keep.data.learner.grade,6,'grade kept when not sent');
  const clear=await t.call('/api/guardian/children/'+kid,{method:'PATCH',cookie:g,body:{nickname:'Kid One',ageYear:11,grade:null}});
  assert.equal(clear.data.learner.grade,null,'grade can be cleared');
  for(const bad of [0,11,'5',4.5]){
   assert.equal((await t.call('/api/guardians/learners',{method:'POST',cookie:g,body:{nickname:'Kid Bad',ageYear:10,grade:bad}})).status,400,'create refuses '+bad);
   assert.equal((await t.call('/api/guardian/children/'+kid,{method:'PATCH',cookie:g,body:{nickname:'Kid One',ageYear:11,grade:bad}})).status,400,'edit refuses '+bad);
  }
  const noGrade=await t.call('/api/guardians/learners',{method:'POST',cookie:g,body:{nickname:'Kid Two',ageYear:8}});
  assert.equal(noGrade.status,201);assert.equal(noGrade.data.grade,null,'grade stays optional');
 }finally{await t.stop()}
});

test('guardian screen: grade select on add and edit forms, grade on the child card',()=>{
 const ops=readFileSync(new URL('../src/operations.jsx',import.meta.url),'utf8');
 assert.ok(ops.startsWith("import {GRADES,gradeLabel} from './grades.js';"));
 assert.equal(ops.split("tr('الصف الدراسي (اختياري)','School grade (optional)')").length-1,2,'grade select in both forms');
 assert.ok(ops.includes("grade:grade===''?null:Number(grade)"),'grade is sent as a number or null');
 assert.ok(ops.includes("{c.grade?' · '+gradeLabel(c.grade,tr):''}"),'child card shows the grade');
});
