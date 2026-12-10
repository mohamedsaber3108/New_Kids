// T002 (P-02): the unified learning event store: one event per action, references only, in the export, gone on delete.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {openDatabase} from '../server/db.mjs';
import {migrations,rollbackMigration,runMigrations} from '../server/migrate.mjs';
import {recordEvent,cleanEvent,eventsSummary,exportEvents,VERBS,OBJECT_TYPES,EventError} from '../server/engines/events.mjs';
import {PRIVACY_MIN_COHORT,retentionCohorts} from '../server/analytics.mjs';
import {missions} from '../src/data.js';

const PASSWORD='Guardian-Password-123',MARK='ZEBRA-SECRET-TEXT';

function memoryDb(){
 const db=openDatabase(':memory:');
 db.prepare('INSERT INTO users(id,role,email,password_hash,display_name,created_at) VALUES(?,?,?,?,?,?)').run('g1','GUARDIAN','g@example.test','h','G','2025-01-01');
 db.prepare("INSERT INTO learners(id,guardian_id,nickname,age_band,age_year,created_at) VALUES('k1','g1','Kid','7-9',8,'2025-01-01')").run();
 db.prepare("INSERT INTO learners(id,guardian_id,nickname,age_band,age_year,created_at) VALUES('k2','g1','Kid2','7-9',8,'2025-01-01')").run();
 return db;
}
const base={learnerId:'k1',verb:'completed',objectType:'mission',objectId:'coding-square',dedupeKey:'attempt:a1'};

test('migration 9: table, constraints, cascade, rollback and re-apply',()=>{
 assert.ok(migrations.some(m=>m.version===9&&m.name==='learning_events'&&typeof m.down==='function'));
 const db=memoryDb();
 try{
  const cols=db.prepare('PRAGMA table_info(learning_events)').all().map(c=>c.name);
  for(const c of ['id','learner_id','at','verb','object_type','object_id','skill_ids','score','total','success','hints_used','duration_ms','attempt_no','independent','band','content_version','session_id','source','dedupe_key'])assert.ok(cols.includes(c),c);
  assert.equal(cols.length,19,'no extra column that could hold text');
  recordEvent(db,base);
  assert.throws(()=>db.prepare("INSERT INTO learning_events(id,learner_id,at,verb,object_type,object_id,dedupe_key) VALUES('x','k1','2025','dance','mission','m','d1')").run(),'the database refuses an unknown verb');
  assert.throws(()=>db.prepare("INSERT INTO learning_events(id,learner_id,at,verb,object_type,object_id,dedupe_key) VALUES('x','k1','2025','completed','essay','m','d2')").run(),'and an unknown object type');
  assert.throws(()=>db.prepare("INSERT INTO learning_events(id,learner_id,at,verb,object_type,object_id,dedupe_key) VALUES('x','nobody','2025','completed','mission','m','d3')").run(),'and an unknown learner');
  db.prepare("DELETE FROM learners WHERE id='k1'").run();
  assert.equal(db.prepare('SELECT count(*) n FROM learning_events').get().n,0,'events go with the child');
  assert.equal(rollbackMigration(db,9),true);
  assert.ok(!db.prepare("SELECT name FROM sqlite_master WHERE name='learning_events'").get());
  assert.deepEqual(runMigrations(db),[9]);
 }finally{db.close()}
});

test('recordEvent: only the allowed verbs and object types, only references',()=>{
 const db=memoryDb();
 try{
  for(const verb of VERBS)for(const objectType of OBJECT_TYPES.slice(0,2))assert.ok(recordEvent(db,{...base,verb,objectType,dedupeKey:verb+objectType}).id);
  const bad=(patch,code)=>assert.throws(()=>recordEvent(db,{...base,dedupeKey:'b'+Math.random(),...patch}),e=>e instanceof EventError&&e.code===code,JSON.stringify(patch));
  bad({verb:'danced'},'invalid_verb');bad({objectType:'essay'},'invalid_object_type');
  bad({objectId:'my name is Sara'},'invalid_object_id');bad({objectId:''},'invalid_object_id');bad({objectId:'x'.repeat(200)},'invalid_object_id');
  bad({objectId:'<script>'},'invalid_object_id');bad({sessionId:'has spaces'},'invalid_sessionId');bad({source:'free text here'},'invalid_source');
  bad({skillIds:['Capital Letters']},'invalid_skill_ids');bad({skillIds:'math'},'invalid_skill_ids');bad({skillIds:new Array(9).fill('a')},'invalid_skill_ids');
  bad({band:'adult'},'invalid_band');bad({success:2},'invalid_success');bad({score:1.5},'invalid_score');bad({total:-1},'invalid_total');
  bad({hintsUsed:-1},'invalid_hints_used');bad({attemptNo:0},'invalid_attempt_no');bad({durationMs:'5'},'invalid_duration');
  bad({learnerId:'k1; DROP'},'invalid_learner');bad({dedupeKey:'a b'},'invalid_dedupe_key');bad({dedupeKey:undefined},'invalid_dedupe_key');
  bad({independent:true,hintsUsed:2},'independent_with_hint');
  assert.throws(()=>recordEvent(db,null),EventError);
  // A field that is not part of the contract is ignored, never stored.
  const ok=recordEvent(db,{...base,dedupeKey:'extra1',message:MARK,text:MARK,body:MARK});
  assert.ok(ok.id);
  assert.ok(!JSON.stringify(db.prepare('SELECT * FROM learning_events').all()).includes(MARK),'extra text fields never reach the table');
 }finally{db.close()}
});

test('recordEvent: the same action twice is one row; independent follows the hint count',()=>{
 const db=memoryDb();
 try{
  const a=recordEvent(db,base),b=recordEvent(db,base);
  assert.equal(a.duplicate,false);assert.equal(b.duplicate,true);assert.equal(b.id,a.id);
  assert.equal(db.prepare('SELECT count(*) n FROM learning_events').get().n,1);
  assert.equal(recordEvent(db,{...base,learnerId:'k2'}).duplicate,false,'another child with the same key is its own event');
  assert.equal(cleanEvent(base).independent,1,'no hint: independent');
  assert.equal(cleanEvent({...base,hintsUsed:1}).independent,0,'a hint: not independent');
  assert.equal(cleanEvent({...base,independent:false}).independent,0);
  assert.equal(cleanEvent({...base,independent:true}).independent,1);
 }finally{db.close()}
});

test('events summary: groups under the privacy threshold are hidden and counted as suppressed',()=>{
 assert.equal(PRIVACY_MIN_COHORT,5);
 assert.equal(retentionCohorts([],Date.now()).length,0,'retention still works with the shared threshold');
 const db=openDatabase(':memory:');
 try{
  db.prepare('INSERT INTO users(id,role,email,password_hash,display_name,created_at) VALUES(?,?,?,?,?,?)').run('g1','GUARDIAN','g@example.test','h','G','2025-01-01');
  for(let i=1;i<=6;i++)db.prepare("INSERT INTO learners(id,guardian_id,nickname,age_band,age_year,created_at) VALUES(?,'g1',?,'7-9',8,'2025-01-01')").run('k'+i,'K'+i);
  for(let i=1;i<=2;i++)recordEvent(db,{...base,learnerId:'k'+i,verb:'hinted',objectType:'hint',hintsUsed:1,dedupeKey:'h'+i});
  let sum=eventsSummary(db,PRIVACY_MIN_COHORT);
  assert.equal(sum.totalEvents,null,'2 children: no total');assert.equal(sum.totalLearners,null);
  assert.deepEqual(sum.groups,[]);assert.equal(sum.suppressed.groups,1);
  for(let i=1;i<=6;i++)recordEvent(db,{...base,learnerId:'k'+i,dedupeKey:'c'+i});
  sum=eventsSummary(db,PRIVACY_MIN_COHORT);
  assert.equal(sum.totalLearners,6);assert.equal(sum.totalEvents,8);
  assert.deepEqual(sum.groups.map(g=>[g.verb,g.objectType,g.events,g.learners]),[['completed','mission',6,6]]);
  assert.equal(sum.suppressed.groups,1,'the hint group (2 children) stays hidden');
  const text=JSON.stringify(sum);
  assert.ok(!/k[1-6]\b|coding-square|attempt:/.test(text),'no learner id, object id or dedupe key in the summary');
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
 async function child(email,nickname='Kid One',ageYear=10){
  let g=await guardian(email);
  const id=(await call('/api/guardians/learners',{method:'POST',cookie:g,body:{nickname,ageYear}})).data.id;
  const cookie=(await call('/api/guardians/learners/'+id+'/enter',{method:'POST',cookie:g,body:{}})).cookie;
  g=(await call('/api/auth/login',{method:'POST',body:{email,password:PASSWORD}})).cookie;
  return {id,cookie,guardian:g};
 }
 const events=(learnerId,where='1=1')=>app.db.prepare('SELECT * FROM learning_events WHERE learner_id=? AND '+where+' ORDER BY at,id').all(learnerId);
 return {app,call,admin,guardian,child,events,stop:()=>new Promise(r=>app.server.close(()=>{app.db.close();r()}))};
}

test('http: every evidence path writes exactly one event, with no text',async()=>{
 const t=await start();
 try{
  const k=await t.child('ev1@example.test');
  const q=missions.find(m=>m.id==='coding-square');
  // placement
  assert.equal((await t.call('/api/placement',{method:'POST',cookie:k.cookie,body:{answers:[1,2,0,1,2,0,1,2,0,1]}})).status,201);
  assert.equal(t.events(k.id,"object_type='placement'").length,1);
  // direct attempt, no hint
  const att=await t.call('/api/attempts',{method:'POST',cookie:k.cookie,body:{missionId:'coding-square',answers:q.questions.map(x=>x.answer)}});
  assert.equal(att.status,201);
  let ev=t.events(k.id,"object_type='mission'");
  assert.equal(ev.length,1);assert.equal(ev[0].verb,'completed');assert.equal(ev[0].object_id,'coding-square');assert.equal(ev[0].dedupe_key,'attempt:'+att.data.id);
  assert.equal(ev[0].independent,1,'no hint: independent');assert.equal(ev[0].success,1);assert.equal(ev[0].attempt_no,1);assert.equal(ev[0].band,'maker');assert.equal(ev[0].source,'attempt');
  // learning session: start, two answers, hint, complete
  const created=await t.call('/api/learning-sessions',{method:'POST',cookie:k.cookie,body:{mode:'PRACTICE',missionId:'coding-square'}});
  const sid=created.data.session.id;
  assert.equal((await t.call('/api/learning-sessions',{method:'POST',cookie:k.cookie,body:{mode:'PRACTICE',missionId:'coding-square'}})).data.session.id,sid,'the same open session');
  assert.equal(t.events(k.id,"verb='started'").length,1,'starting twice is one event');
  const hint=await t.call('/api/hints',{method:'POST',cookie:k.cookie,body:{source:'MISSION',sessionId:sid,step:0}});
  assert.equal(hint.status,201);
  assert.equal((await t.call('/api/hints',{method:'POST',cookie:k.cookie,body:{source:'MISSION',sessionId:sid,step:0}})).status,200,'the same hint again');
  assert.equal(t.events(k.id,"verb='hinted'").length,1,'a repeated hint is one event');
  for(const i of q.questions.keys())assert.equal((await t.call('/api/learning-sessions/'+sid,{method:'PATCH',cookie:k.cookie,body:{choice:q.questions[i].answer}})).status,200);
  const answered=t.events(k.id,"verb='answered'");
  assert.equal(answered.length,q.questions.length);
  assert.equal(answered[0].hints_used,1);assert.equal(answered[0].independent,0,'step 0 used a hint');
  assert.equal(answered[1].hints_used,0);assert.equal(answered[1].independent,1,'step 1 did not');
  assert.ok(answered.every(a=>a.success===1&&a.session_id===sid));
  const done=await t.call('/api/learning-sessions/'+sid+'/complete',{method:'POST',cookie:k.cookie,body:{}});
  assert.equal(done.status,201);
  const again=await t.call('/api/learning-sessions/'+sid+'/complete',{method:'POST',cookie:k.cookie,body:{}});
  assert.equal(again.data.alreadyComplete,true);
  const completed=t.events(k.id,"verb='completed' AND session_id IS NOT NULL");
  assert.equal(completed.length,1,'completing twice is one event');
  assert.equal(completed[0].hints_used,1);assert.equal(completed[0].independent,0,'a hint in the session: not independent');assert.equal(completed[0].attempt_no,2);
  // activities of several kinds
  const kinds=[['AI_TRUTH',{choices:[0,1,0]}],['AGE_CHALLENGE',{id:'age-10-english-1',choice:0}],['ENGLISH_SKILL',{track:'dictation',level:1,answers:['sun','star','book']}],['CODE_CHALLENGE',{challengeId:'corner-turn',steps:['move','move','left','move','move']}],['THINKING_CASE',{caseId:'critical-2',choice:0}],['AI_TOPIC',{topic:'privacy-mission',level:1,choice:0}]];
  for(const [kind,payload] of kinds)assert.equal((await t.call('/api/activities',{method:'POST',cookie:k.cookie,body:{kind,payload}})).status,201,kind);
  assert.equal(t.events(k.id,"object_type='activity'").length,kinds.length,'one event per activity');
  assert.deepEqual(t.events(k.id,"object_type='activity'").map(e=>e.source).sort(),kinds.map(([kind])=>'activity_'+kind.toLowerCase()).sort());
  // projects and notes
  const proj=await t.call('/api/projects',{method:'POST',cookie:k.cookie,body:{world:'coding',title:'Robot '+MARK,body:'A robot moves and turns and reaches the star '+MARK+' in a sequence.'}});
  assert.equal(proj.status,201);const pid=proj.data.project.id;
  assert.equal(t.events(k.id,"object_type='project'").length,1);
  assert.equal((await t.call('/api/projects/'+pid,{method:'PATCH',cookie:k.cookie,body:{world:'coding',title:'Robot two '+MARK,body:'A robot moves and turns and reaches the star '+MARK+' again.'}})).status,200);
  assert.equal(t.events(k.id,"object_type='project_update'").length,1);
  assert.equal((await t.call('/api/projects/'+pid+'/reflection',{method:'PATCH',cookie:k.cookie,body:{body:'I learned that a robot needs steps '+MARK}})).status,200);
  const note=t.events(k.id,"object_type='project_note'");
  assert.equal(note.length,1);assert.equal(note[0].verb,'reflected');assert.equal(note[0].source,'note_reflection');
  // companion ask: verb only, no message
  const ask=await t.call('/api/assist',{method:'POST',cookie:k.cookie,body:{companionId:'nova',message:'How can I check this answer? '+MARK}});
  assert.equal(ask.status,200);
  const asked=t.events(k.id,"verb='asked_companion'");
  assert.equal(asked.length,1);assert.equal(asked[0].object_id,'nova');
  // nothing the child wrote is in any event
  const all=JSON.stringify(t.events(k.id));
  assert.ok(!all.includes(MARK),'no child text in the events');
  assert.ok(!/How can I check|Robot|robot|learned/.test(all),'no message, title or note in the events');
 }finally{await t.stop()}
});

test('http: a rejected event never blocks the child action',async()=>{
 const t=await start();
 try{
  const k=await t.child('ev2@example.test');
  t.app.db.exec("CREATE TRIGGER block_events BEFORE INSERT ON learning_events BEGIN SELECT RAISE(ABORT,'blocked'); END");
  const q=missions.find(m=>m.id==='coding-square');
  const att=await t.call('/api/attempts',{method:'POST',cookie:k.cookie,body:{missionId:'coding-square',answers:q.questions.map(x=>x.answer)}});
  assert.equal(att.status,201,'the attempt is still saved');
  assert.equal(t.app.db.prepare('SELECT count(*) n FROM attempts WHERE learner_id=?').get(k.id).n,1);
  assert.equal(t.events(k.id).length,0);
 }finally{await t.stop()}
});

test('http: the guardian export carries the events, and deleting the child removes them',async()=>{
 const t=await start();
 try{
  const k=await t.child('ev3@example.test');
  const q=missions.find(m=>m.id==='coding-square');
  await t.call('/api/attempts',{method:'POST',cookie:k.cookie,body:{missionId:'coding-square',answers:q.questions.map(x=>x.answer)}});
  const exp=await t.call('/api/guardian/children/'+k.id+'/export',{cookie:k.guardian});
  assert.equal(exp.status,200);
  const list=exp.data.childData.learningEvents;
  assert.equal(list.length,1);assert.equal(list[0].verb,'completed');assert.equal(list[0].objectId,'coding-square');assert.equal(list[0].independent,1);
  assert.ok(!('dedupeKey' in list[0])&&!('learnerId' in list[0]),'no internal key or id in the export');
  assert.deepEqual(exportEvents(t.app.db,k.id).map(e=>e.objectId),['coding-square']);
  const other=await t.child('ev3b@example.test','Kid Two',9);
  assert.equal((await t.call('/api/guardian/children/'+k.id+'/export',{cookie:other.guardian})).status,403,'another guardian cannot export');
  assert.equal((await t.call('/api/guardian/children/'+k.id,{method:'DELETE',cookie:k.guardian,body:{confirm:k.id}})).status,200);
  assert.equal(t.events(k.id).length,0,'the events are gone with the child');
 }finally{await t.stop()}
});

test('http: GET /api/admin/analytics/events-summary is admin only and aggregate only',async()=>{
 const t=await start();
 try{
  const k=await t.child('ev4@example.test');
  const q=missions.find(m=>m.id==='coding-square');
  await t.call('/api/attempts',{method:'POST',cookie:k.cookie,body:{missionId:'coding-square',answers:q.questions.map(x=>x.answer)}});
  assert.equal((await t.call('/api/admin/analytics/events-summary')).status,401,'signed out');
  assert.equal((await t.call('/api/admin/analytics/events-summary',{cookie:k.cookie})).status,403,'learner');
  assert.equal((await t.call('/api/admin/analytics/events-summary',{cookie:k.guardian})).status,403,'guardian');
  const r=await t.call('/api/admin/analytics/events-summary',{cookie:t.admin});
  assert.equal(r.status,200);
  assert.equal(r.data.minimumLearners,5);assert.equal(r.data.totalEvents,null,'one child: below the threshold, no total');
  assert.deepEqual(r.data.groups,[]);assert.ok(r.data.suppressed.groups>=1);
  assert.ok(!JSON.stringify(r.data).includes(k.id),'no learner id');
 }finally{await t.stop()}
});
