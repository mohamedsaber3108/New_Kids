// SEC-07 follow-up: every child sign-out path goes through the parent gate; Cancel; all devices end.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createApp} from '../server/app.mjs';

const P='Guardian-Password-123';
test('server: a child cannot sign out directly; the gate ends the child on every device',async()=>{
 const app=createApp({database:':memory:',secureCookies:false,publicOrigin:'',adminEmail:'admin@example.test',adminPassword:'Admin-Password-Long-123'});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.server.address().port;
 const call=async(path,{method='GET',body,cookie}={})=>{const res=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(method!=='GET'?{Origin:base}:{}),...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});let data=null;try{data=await res.json()}catch{}return {status:res.status,data,cookie:res.headers.get('set-cookie')?.split(';')[0]}};
 try{
  const admin=(await call('/api/auth/login',{method:'POST',body:{email:'admin@example.test',password:'Admin-Password-Long-123'}})).cookie;
  const reg=await call('/api/auth/register',{method:'POST',body:{email:'paths@example.test',password:P,displayName:'Parent'}});
  const gid=(await call('/api/admin/guardians/pending',{cookie:admin})).data.guardians.find(g=>g.email==='paths@example.test').id;
  await call('/api/admin/guardians/'+gid+'/approve',{method:'POST',cookie:admin,body:{attestation:true}});
  const kid=(await call('/api/guardians/learners',{method:'POST',cookie:reg.cookie,body:{nickname:'Kid',ageYear:9}})).data.id;
  const deviceA=(await call('/api/guardians/learners/'+kid+'/enter',{method:'POST',cookie:reg.cookie,body:{}})).cookie;
  const g2=(await call('/api/auth/login',{method:'POST',body:{email:'paths@example.test',password:P}})).cookie;
  const deviceB=(await call('/api/guardians/learners/'+kid+'/enter',{method:'POST',cookie:g2,body:{}})).cookie;
  const out=await call('/api/auth/logout',{method:'POST',cookie:deviceA});
  assert.equal(out.status,403);assert.equal(out.data.error,'parent_gate_required');
  assert.equal((await call('/api/learners/'+kid+'/snapshot',{cookie:deviceA})).status,200,'child stays signed in');
  const pass=await call('/api/learner/return-to-guardian',{method:'POST',cookie:deviceA,body:{password:P}});
  assert.equal(pass.status,200);
  for(const c of [deviceA,deviceB])assert.equal((await call('/api/learners/'+kid+'/snapshot',{cookie:c})).status,401,'child session ended on every device');
  assert.equal((await call('/api/auth/logout',{method:'POST',cookie:pass.cookie})).status,200,'a guardian can still sign out');
 }finally{await new Promise(r=>app.server.close(()=>{app.db.close();r()}))}
});

test('client: each child sign-out path opens the gate; Cancel, Escape, no autofill',()=>{
 const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 const gate=readFileSync(new URL('../src/parent-gate.jsx',import.meta.url),'utf8');
 assert.ok(main.includes("import {ParentGate} from './parent-gate.jsx';"));
 assert.ok(main.includes("onClick={()=>who==='LEARNER'?setGateOpen(true):signOut(path)}"),'grown-ups-only page');
 assert.ok(main.includes("onClick={()=>who==='LEARNER'?setGateOpen(true):signOut(next||undefined)}"),'signed-in card on /login');
 assert.ok(main.includes('onClick={()=>setGateOpen(true)}'),'child settings');
 assert.ok(main.includes("{gateOpen&&who==='LEARNER'&&<ParentGate tr={tr} onCancel={()=>setGateOpen(false)}/>}"));
 assert.ok(gate.includes('role="dialog" aria-modal="true"'));
 assert.ok(gate.includes("tr('إلغاء','Cancel')")&&gate.includes('onClick={()=>cancelRef.current()}'));
 assert.ok(gate.includes("e.key==='Escape'"));
 assert.ok(gate.includes('autoComplete="new-password"')&&!gate.includes('current-password'));
});
