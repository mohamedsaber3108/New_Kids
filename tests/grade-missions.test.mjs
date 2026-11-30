// Order 019 6.1 (K19-02 part 2): mission progression follows the school grade when there is no placement.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gradeLevel} from '../src/grades.js';
import {recommendNext} from '../src/engine.js';
import {missions} from '../src/data.js';
import {fromSnapshot} from '../src/api.js';
import {createApp} from '../server/app.mjs';

const first=level=>missions.find(m=>m.level===level).id;

test('gradeLevel: Primary 1-3 -> 1, Primary 4-6 -> 2, Preparatory 1 to Secondary 1 -> 3, else null',()=>{
 assert.deepEqual([1,2,3,4,5,6,7,8,9,10].map(gradeLevel),[1,1,1,2,2,2,3,3,3,3]);
 for(const bad of [0,11,null,undefined,'5',2.5])assert.equal(gradeLevel(bad),null,String(bad));
});

test('recommendNext: the grade picks the first mission at its level',()=>{
 assert.deepEqual(recommendNext({grade:2}),{type:'GRADE_START',missionId:first(1),reason:'Matches the school grade set by the guardian'});
 assert.equal(recommendNext({grade:5}).missionId,first(2));
 assert.equal(recommendNext({grade:9}).missionId,first(3));
 assert.equal(missions.find(m=>m.id===recommendNext({grade:9}).missionId).level,3);
});

test('recommendNext: when the grade level is done, easier levels come next, then harder',()=>{
 const doneLevel=n=>Object.fromEntries(missions.filter(m=>m.level===n).map(m=>[m.id,1]));
 const r=recommendNext({grade:5,completed:doneLevel(2)});
 assert.equal(missions.find(m=>m.id===r.missionId).level,1,'grade 5 with level 2 done goes to level 1');
 const r2=recommendNext({grade:2,completed:{...doneLevel(1)}});
 assert.equal(missions.find(m=>m.id===r2.missionId).level,2,'grade 2 with level 1 done goes up to level 2');
});

test('recommendNext: a due review and a placement still win over the grade; no grade keeps the old rule',()=>{
 const past=new Date(Date.now()-86400000).toISOString();
 assert.equal(recommendNext({grade:9,attempts:[{missionId:'english-hello',score:4,total:4,at:past,nextReviewAt:past}],completed:{'english-hello':4}}).type,'REVIEW');
 const placement={recommendedWorld:'coding',byWorld:{coding:{level:1}}};
 assert.equal(recommendNext({grade:9,placement}).type,'PLACEMENT_START');
 assert.equal(recommendNext({}).type,'NEW_MISSION');
 assert.equal(recommendNext({grade:null}).type,'NEW_MISSION');
});

test('client state carries the grade, and the learner and library screens pass it on',()=>{
 const snap={learner:{nickname:'K',age_band:'10-12',age_year:11,grade:6},completed:{},evidence:[],projects:[],attempts:[],activities:[],preferences:null};
 assert.equal(fromSnapshot(snap).grade,6);
 assert.equal(fromSnapshot({...snap,learner:{...snap.learner,grade:undefined}}).grade,null);
 for(const f of ['../src/main.jsx','../src/library.jsx'])assert.ok(readFileSync(new URL(f,import.meta.url),'utf8').includes('placement:state.placement,grade:state.grade}'),f);
 const plans=readFileSync(new URL('../src/guardian-plans.jsx',import.meta.url),'utf8');
 assert.ok(plans.includes("GRADE_START:['البداية مبنية على الصف الدراسي الذي حدده ولي الأمر.','Starts from the school grade set by the guardian.']"));
});

const PASSWORD='Guardian-Password-123';
test('server: a child with grade 9 and no placement gets a level 3 mission; changing the grade changes it',async()=>{
 const app=createApp({database:':memory:',secureCookies:false,publicOrigin:'',adminEmail:'admin@example.test',adminPassword:'Admin-Password-Long-123'});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.server.address().port;
 const call=async(path,{method='GET',body,cookie}={})=>{const res=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(method!=='GET'?{Origin:base}:{}),...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});let data=null;try{data=await res.json()}catch{}return {status:res.status,data,cookie:res.headers.get('set-cookie')?.split(';')[0]}};
 try{
  const admin=(await call('/api/auth/login',{method:'POST',body:{email:'admin@example.test',password:'Admin-Password-Long-123'}})).cookie;
  const reg=await call('/api/auth/register',{method:'POST',body:{email:'grade-m@example.test',password:PASSWORD,displayName:'Parent'}});
  const gid=(await call('/api/admin/guardians/pending',{cookie:admin})).data.guardians.find(g=>g.email==='grade-m@example.test').id;
  await call('/api/admin/guardians/'+gid+'/approve',{method:'POST',cookie:admin,body:{attestation:true}});
  const kid=(await call('/api/guardians/learners',{method:'POST',cookie:reg.cookie,body:{nickname:'Kid',ageYear:14,grade:9}})).data.id;
  let dash=await call('/api/parents/children/'+kid+'/dashboard',{cookie:reg.cookie});
  assert.equal(dash.status,200);
  assert.equal(dash.data.recommendation.type,'GRADE_START');
  assert.equal(missions.find(m=>m.id===dash.data.recommendation.missionId).level,3);
  assert.equal(dash.data.learner.grade,9);
  await call('/api/guardian/children/'+kid,{method:'PATCH',cookie:reg.cookie,body:{nickname:'Kid',ageYear:8,grade:2}});
  dash=await call('/api/parents/children/'+kid+'/dashboard',{cookie:reg.cookie});
  assert.equal(missions.find(m=>m.id===dash.data.recommendation.missionId).level,1,'grade 2 gives a level 1 mission');
  await call('/api/guardian/children/'+kid,{method:'PATCH',cookie:reg.cookie,body:{nickname:'Kid',ageYear:8,grade:null}});
  dash=await call('/api/parents/children/'+kid+'/dashboard',{cookie:reg.cookie});
  assert.equal(dash.data.recommendation.type,'NEW_MISSION','no grade keeps the old rule');
 }finally{await new Promise(r=>app.server.close(()=>{app.db.close();r()}))}
});
