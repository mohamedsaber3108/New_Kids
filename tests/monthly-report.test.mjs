// Order 019 6.7 / matrix NEW-01: monthly guardian report (server side).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {monthlyReport,validReportMonth} from '../server/engines/insights.mjs';

const worlds=[{id:'english'},{id:'coding'},{id:'ai'},{id:'creativity'},{id:'thinking'}];
const worldOfMission=id=>id.split('-')[0];
const NOW=Date.parse('2026-11-30T12:00:00Z');

test('validReportMonth: format, real month, not in the future',()=>{
 assert.equal(validReportMonth('2026-11',NOW),true);
 assert.equal(validReportMonth('2026-10',NOW),true);
 for(const bad of ['2026-12','2026-13','2026-1','26-11','2026/11','',null,undefined,202611,'2019-12'])assert.equal(validReportMonth(bad,NOW),false,String(bad));
});

test('monthlyReport: counts, averages, strengths, improvement areas and not-tried worlds for one month',()=>{
 const ev=[
  {missionId:'english-a',kind:'quiz',score:4,total:4,at:'2026-10-02T10:00:00Z'},
  {missionId:'english-b',kind:'quiz',score:3,total:4,at:'2026-10-05T10:00:00Z'},
  {missionId:'english-a',kind:'quiz',score:4,total:4,at:'2026-10-09T10:00:00Z'},
  {missionId:'coding-a',kind:'quiz',score:1,total:4,at:'2026-10-03T10:00:00Z'},
  {kind:'CODE_CHALLENGE',world:'coding',score:1,total:5,at:'2026-10-04T10:00:00Z'},
  {missionId:'ai-a',kind:'quiz',score:4,total:4,at:'2026-09-29T10:00:00Z'},
  {missionId:'ai-b',kind:'quiz',score:4,total:4,at:'2026-11-01T00:00:00Z'}
 ];
 const r=monthlyReport({evidence:ev,projects:[{world:'creativity',at:'2026-10-10T00:00:00Z',updatedAt:'2026-10-11T00:00:00Z',notes:[]}],usageByDay:[{day:'2026-09-30',minutes:9},{day:'2026-10-02',minutes:12},{day:'2026-10-03',minutes:8},{day:'2026-10-31',minutes:0}],hintEvents:[{at:'2026-10-03T10:00:00Z'},{at:'2026-11-02T10:00:00Z'}],worlds,worldOfMission,month:'2026-10',now:NOW});
 assert.equal(r.month,'2026-10');
 assert.equal(r.period.start,'2026-10-01T00:00:00.000Z');
 assert.equal(r.period.end,'2026-11-01T00:00:00.000Z');
 assert.equal(r.period.current,false);
 assert.equal(r.hasData,true);
 assert.equal(r.activities,5,'only October items');
 assert.equal(r.missionsCompleted,3,'distinct quiz missions: english-a, english-b, coding-a');
 assert.equal(r.projectsTouched,1);
 assert.equal(r.hintsUsed,1);
 assert.deepEqual(r.engagement,{activeDays:2,totalMinutes:20,learningDays:5});
 const english=r.byWorld.find(w=>w.worldId==='english');
 assert.deepEqual(english,{worldId:'english',activities:3,scored:3,averageScore:0.92});
 assert.deepEqual(r.strengths,['english']);
 assert.deepEqual(r.improvementAreas,['coding']);
 assert.deepEqual(r.notTried,['ai','creativity','thinking']);
 assert.equal(r.skills.length,5);
 assert.ok(r.skills.every(s=>typeof s.status==='string'));
 assert.match(r.note,/not an IQ measure/);
});

test('monthlyReport: an empty month gives zeros and hasData false, never a guess',()=>{
 const r=monthlyReport({evidence:[],worlds,worldOfMission,month:'2026-08',now:NOW});
 assert.equal(r.hasData,false);
 assert.equal(r.activities,0);
 assert.equal(r.averageScore,null);
 assert.deepEqual(r.strengths,[]);
 assert.deepEqual(r.improvementAreas,[]);
 assert.equal(r.notTried.length,5);
 assert.ok(r.skills.every(s=>s.status==='NOT_STARTED'));
});

const PASSWORD='Guardian-Password-123';
test('GET /api/parents/children/:id/monthly-report: own child only, month checked, no child text',async()=>{
 const app=createApp({database:':memory:',secureCookies:false,publicOrigin:'',adminEmail:'admin@example.test',adminPassword:'Admin-Password-Long-123'});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.server.address().port;
 const call=async(path,{method='GET',body,cookie}={})=>{const res=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(method!=='GET'?{Origin:base}:{}),...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});let data=null;try{data=await res.json()}catch{}return {status:res.status,data,cookie:res.headers.get('set-cookie')?.split(';')[0]}};
 try{
  const admin=(await call('/api/auth/login',{method:'POST',body:{email:'admin@example.test',password:'Admin-Password-Long-123'}})).cookie;
  async function guardian(email){
   const reg=await call('/api/auth/register',{method:'POST',body:{email,password:PASSWORD,displayName:'Parent'}});
   const gid=(await call('/api/admin/guardians/pending',{cookie:admin})).data.guardians.find(g=>g.email===email).id;
   await call('/api/admin/guardians/'+gid+'/approve',{method:'POST',cookie:admin,body:{attestation:true}});
   return reg.cookie;
  }
  const g=await guardian('report1@example.test'),other=await guardian('report2@example.test');
  const kid=(await call('/api/guardians/learners',{method:'POST',cookie:g,body:{nickname:'Secret Nick',ageYear:10}})).data.id;
  const month=new Date().toISOString().slice(0,7);
  const at=new Date().toISOString();
  app.db.prepare("INSERT INTO attempts(id,learner_id,mission_id,score,total,answers_json,created_at,next_review_at) VALUES('a1',?,'coding-square',3,4,'[]',?,?)").run(kid,at,at);
  app.db.prepare("INSERT INTO projects(id,learner_id,title,body,world,created_at,updated_at) VALUES('p1',?,'Private Title','Private body text','creativity',?,?)").run(kid,at,at);
  const r=await call('/api/parents/children/'+kid+'/monthly-report?month='+month,{cookie:g});
  assert.equal(r.status,200);
  assert.equal(r.data.month,month);
  assert.equal(r.data.activities,1);
  assert.equal(r.data.projectsTouched,1);
  const text=JSON.stringify(r.data);
  for(const secret of ['Secret Nick','Private Title','Private body text'])assert.ok(!text.includes(secret),'no child text: '+secret);
  const dflt=await call('/api/parents/children/'+kid+'/monthly-report',{cookie:g});
  assert.equal(dflt.status,200);assert.equal(dflt.data.month,month,'defaults to the current month');
  for(const bad of ['2099-01','2026-13','abc'])assert.equal((await call('/api/parents/children/'+kid+'/monthly-report?month='+bad,{cookie:g})).status,400,'refuses '+bad);
  assert.notEqual((await call('/api/parents/children/'+kid+'/monthly-report?month='+month,{cookie:other})).status,200,'another guardian is refused');
  assert.equal((await call('/api/parents/children/'+kid+'/monthly-report?month='+month)).status,401,'signed out is refused');
 }finally{await new Promise(r=>app.server.close(()=>{app.db.close();r()}))}
});
