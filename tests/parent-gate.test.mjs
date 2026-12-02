// SEC-07: a child cannot leave to the guardian account without the guardian password.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createApp} from '../server/app.mjs';

const PASSWORD='Guardian-Password-123';
test('parent gate: wrong password refused and audited; right password swaps the child session for the guardian',async()=>{
 const app=createApp({database:':memory:',secureCookies:false,publicOrigin:'',adminEmail:'admin@example.test',adminPassword:'Admin-Password-Long-123'});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.server.address().port;
 const call=async(path,{method='GET',body,cookie}={})=>{const res=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(method!=='GET'?{Origin:base}:{}),...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});let data=null;try{data=await res.json()}catch{}return {status:res.status,data,cookie:res.headers.get('set-cookie')?.split(';')[0]}};
 const audits=action=>app.db.prepare('SELECT count(*) AS n FROM audit WHERE action=?').get(action).n;
 try{
  const admin=(await call('/api/auth/login',{method:'POST',body:{email:'admin@example.test',password:'Admin-Password-Long-123'}})).cookie;
  const reg=await call('/api/auth/register',{method:'POST',body:{email:'gate@example.test',password:PASSWORD,displayName:'Parent'}});
  const gid=(await call('/api/admin/guardians/pending',{cookie:admin})).data.guardians.find(g=>g.email==='gate@example.test').id;
  await call('/api/admin/guardians/'+gid+'/approve',{method:'POST',cookie:admin,body:{attestation:true}});
  const kid=(await call('/api/guardians/learners',{method:'POST',cookie:reg.cookie,body:{nickname:'Kid',ageYear:9}})).data.id;
  const learner=(await call('/api/guardians/learners/'+kid+'/enter',{method:'POST',cookie:reg.cookie,body:{}})).cookie;
  assert.equal((await call('/api/parents/children',{cookie:learner})).status,403,'the child cannot open guardian routes');

  const wrong=await call('/api/learner/return-to-guardian',{method:'POST',cookie:learner,body:{password:'not-the-password'}});
  assert.equal(wrong.status,403);assert.equal(wrong.data.error,'parent_gate_failed');
  assert.equal(audits('PARENT_GATE_FAILED'),1,'failed try is audited');
  assert.equal((await call('/api/learners/'+kid+'/snapshot',{cookie:learner})).status,200,'the child stays signed in after a wrong try');
  const text=JSON.stringify(app.db.prepare('SELECT * FROM audit').all());
  assert.ok(!text.includes('not-the-password'),'the typed password is never stored');

  const right=await call('/api/learner/return-to-guardian',{method:'POST',cookie:learner,body:{password:PASSWORD}});
  assert.equal(right.status,200);assert.equal(right.data.role,'GUARDIAN');
  assert.ok(right.cookie&&right.cookie!==learner,'a new guardian session cookie is issued');
  assert.equal(audits('PARENT_GATE_PASSED'),1);
  assert.equal((await call('/api/learners/'+kid+'/snapshot',{cookie:learner})).status,401,'the old child session is ended');
  assert.equal((await call('/api/parents/children',{cookie:right.cookie})).status,200,'the guardian is signed in');
  assert.equal((await call('/api/learner/return-to-guardian',{method:'POST',cookie:right.cookie,body:{password:PASSWORD}})).status,403,'a guardian session cannot use the child gate');
  assert.equal((await call('/api/learner/return-to-guardian',{method:'POST',body:{password:PASSWORD}})).status,401,'signed out is refused');
  const again=(await call('/api/guardians/learners/'+kid+'/enter',{method:'POST',cookie:right.cookie,body:{}})).cookie;
  const nullBody=await fetch(base+'/api/learner/return-to-guardian',{method:'POST',headers:{'Content-Type':'application/json',Origin:base,Cookie:again},body:'null'});
  assert.equal(nullBody.status,403,'a null JSON body is a failed gate, not a server error');
 }finally{await new Promise(r=>app.server.close(()=>{app.db.close();r()}))}
});

test('parent gate: guessing is rate limited',async()=>{
 const app=createApp({database:':memory:',secureCookies:false,publicOrigin:'',adminEmail:'admin@example.test',adminPassword:'Admin-Password-Long-123'});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.server.address().port;
 const call=async(path,{method='GET',body,cookie}={})=>{const res=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(method!=='GET'?{Origin:base}:{}),...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});let data=null;try{data=await res.json()}catch{}return {status:res.status,data,cookie:res.headers.get('set-cookie')?.split(';')[0]}};
 try{
  const admin=(await call('/api/auth/login',{method:'POST',body:{email:'admin@example.test',password:'Admin-Password-Long-123'}})).cookie;
  const reg=await call('/api/auth/register',{method:'POST',body:{email:'gate2@example.test',password:PASSWORD,displayName:'Parent'}});
  const gid=(await call('/api/admin/guardians/pending',{cookie:admin})).data.guardians.find(g=>g.email==='gate2@example.test').id;
  await call('/api/admin/guardians/'+gid+'/approve',{method:'POST',cookie:admin,body:{attestation:true}});
  const kid=(await call('/api/guardians/learners',{method:'POST',cookie:reg.cookie,body:{nickname:'Kid',ageYear:9}})).data.id;
  const learner=(await call('/api/guardians/learners/'+kid+'/enter',{method:'POST',cookie:reg.cookie,body:{}})).cookie;
  const codes=[];for(let i=0;i<6;i++)codes.push((await call('/api/learner/return-to-guardian',{method:'POST',cookie:learner,body:{password:'guess-'+i}})).status);
  assert.deepEqual(codes.slice(0,5),[403,403,403,403,403]);
  assert.equal(codes[5],429,'sixth try within a minute is rate limited');
 }finally{await new Promise(r=>app.server.close(()=>{app.db.close();r()}))}
});

test('child settings: free sign-out replaced by the grown-up password gate (AR and EN)',()=>{
 const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 assert.ok(!main.includes("<span>{tr('العودة لحساب ولي الأمر','Return to guardian account')}</span><button onClick={signOut}>"),'no ungated sign-out in child settings');
 assert.ok(main.includes("api('/learner/return-to-guardian',{method:'POST',body:{password:field.value}})"));
 assert.ok(main.includes('name="gatePassword" type="password" dir="ltr" required autoComplete="new-password"'),'no password-manager autofill of the guardian password');
 assert.ok(!main.includes('name="gatePassword" type="password" dir="ltr" required autoComplete="current-password"'));
 assert.ok(main.includes("tr('كلمة مرور ولي الأمر','Grown-up password')"));
 assert.ok(main.includes("tr('هذه ليست كلمة مرور ولي الأمر.','That is not the grown-up password.')"));
});
