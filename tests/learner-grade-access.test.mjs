// PR 17 delta: only the child's own guardian can set the grade; the guardian export carries it.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';

const PASSWORD='Guardian-Password-123';

test('grade: a child, another guardian and a signed-out caller cannot set it; the export carries it',async()=>{
 const app=createApp({database:':memory:',secureCookies:false,publicOrigin:'',adminEmail:'admin@example.test',adminPassword:'Admin-Password-Long-123'});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.server.address().port;
 const call=async(path,{method='GET',body,cookie}={})=>{const res=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(method!=='GET'?{Origin:base}:{}),...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});let data=null;try{data=await res.json()}catch{}return {status:res.status,data,cookie:res.headers.get('set-cookie')?.split(';')[0]}};
 const gradeOf=id=>app.db.prepare('SELECT grade FROM learners WHERE id=?').get(id).grade;
 try{
  const admin=(await call('/api/auth/login',{method:'POST',body:{email:'admin@example.test',password:'Admin-Password-Long-123'}})).cookie;
  async function guardian(email){
   const reg=await call('/api/auth/register',{method:'POST',body:{email,password:PASSWORD,displayName:'Parent'}});
   const gid=(await call('/api/admin/guardians/pending',{cookie:admin})).data.guardians.find(g=>g.email===email).id;
   await call('/api/admin/guardians/'+gid+'/approve',{method:'POST',cookie:admin,body:{attestation:true}});
   return reg.cookie;
  }
  let owner=await guardian('owner@example.test');
  const other=await guardian('other@example.test');
  const kid=(await call('/api/guardians/learners',{method:'POST',cookie:owner,body:{nickname:'Kid One',ageYear:10,grade:5}})).data.id;
  assert.equal(gradeOf(kid),5);

  // The child's own session (entering revokes the guardian session by design, so sign the guardian back in).
  const learner=(await call('/api/guardians/learners/'+kid+'/enter',{method:'POST',cookie:owner,body:{}})).cookie;
  assert.ok(learner,'learner session issued');
  owner=(await call('/api/auth/login',{method:'POST',body:{email:'owner@example.test',password:PASSWORD}})).cookie;

  const attempts=[
   ['child',learner],
   ['another guardian',other],
   ['signed out',undefined]
  ];
  for(const [who,cookie] of attempts){
   const r=await call('/api/guardian/children/'+kid,{method:'PATCH',cookie,body:{nickname:'Kid One',ageYear:10,grade:9}});
   assert.notEqual(r.status,200,who+' cannot set the grade');
   assert.ok(r.status>=400&&r.status<500,who+' gets a 4xx, got '+r.status);
   assert.equal(gradeOf(kid),5,who+': grade unchanged');
  }
  // A child also cannot create a profile with a grade.
  assert.notEqual((await call('/api/guardians/learners',{method:'POST',cookie:learner,body:{nickname:'Kid Two',ageYear:10,grade:3}})).status,201,'child cannot create a profile');

  // The owner still can, and the guardian data export carries the grade.
  assert.equal((await call('/api/guardian/children/'+kid,{method:'PATCH',cookie:owner,body:{nickname:'Kid One',ageYear:10,grade:6}})).status,200);
  const exp=await call('/api/guardian/children/'+kid+'/export',{cookie:owner});
  assert.equal(exp.status,200);
  assert.equal(exp.data.learner.grade,6,'export includes the grade');
  assert.notEqual((await call('/api/guardian/children/'+kid+'/export',{cookie:other})).status,200,'another guardian cannot export');
 }finally{await new Promise(r=>app.server.close(()=>{app.db.close();r()}))}
});
