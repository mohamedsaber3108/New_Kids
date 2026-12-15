// T002 (P-02): the unified learning event store: one event per action, references only, in the export, gone on delete.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {openDatabase} from '../server/db.mjs';
import {migrations,rollbackMigration,runMigrations} from '../server/migrate.mjs';
import {recordEvent,cleanEvent,eventsSummary,exportEvents,toContractEvent,fullScore,VERBS,OBJECT_TYPES,EventError} from '../server/engines/events.mjs';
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
  for(const c of ['id','learner_id','at','verb','object_type','object_id','skill_ids','score','total','success','hints_used','duration_ms','attempt_no','step','independent','band','content_version','session_id','source','dedupe_key'])assert.ok(cols.includes(c),c);
  // T010 adds one column, flags: a JSON list of codes that recordEvent checks against EVENT_FLAGS (no text)
  assert.equal(cols.length,21,'no extra column that could hold text');
  assert.ok(cols.includes('flags'));
  recordEvent(db,base);
  assert.throws(()=>db.prepare("INSERT INTO learning_events(id,learner_id,at,verb,object_type,object_id,dedupe_key) VALUES('x','k1','2025','dance','mission','m','d1')").run(),'the database refuses an unknown verb');
  assert.throws(()=>recordEvent(db,{...base,objectType:'essay',dedupeKey:'d2'}),EventError,'the engine refuses an unknown object type (the list is not in the table)');
  db.prepare("INSERT INTO learning_events(id,learner_id,at,verb,object_type,object_id,dedupe_key) VALUES('y','k1','2025','completed','future_type','m','d9')").run();
  assert.throws(()=>db.prepare("INSERT INTO learning_events(id,learner_id,at,verb,object_type,object_id,dedupe_key) VALUES('x','nobody','2025','completed','mission','m','d3')").run(),'and an unknown learner');
  db.prepare("DELETE FROM learners WHERE id='k1'").run();
  assert.equal(db.prepare('SELECT count(*) n FROM learning_events').get().n,0,'events go with the child');
  assert.equal(rollbackMigration(db,9),true);
  assert.ok(!db.prepare("SELECT name FROM sqlite_master WHERE name='learning_events'").get());
  // T010: migration 15 adds a column to this table, so it is forgotten with it and runs again
  assert.deepEqual(runMigrations(db),[9,15]);
  assert.ok(db.prepare('PRAGMA table_info(learning_events)').all().some(c=>c.name==='flags'),'the column is back');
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
  bad({band:'adult'},'invalid_band');bad({success:2},'invalid_success');bad({score:-1},'invalid_score');bad({score:Infinity},'invalid_score');bad({total:-1},'invalid_total');
  bad({hintsUsed:-1},'invalid_hints_used');bad({attemptNo:0},'invalid_attempt_no');bad({durationMs:'5'},'invalid_duration');
  bad({learnerId:'k1; DROP'},'invalid_learner');bad({dedupeKey:'a b'},'invalid_dedupe_key');bad({dedupeKey:undefined},'invalid_dedupe_key');
  bad({independent:true,hintsUsed:2},'independent_with_hint');bad({independent:'false'},'invalid_independent');bad({score:'3'},'invalid_score');bad({step:-1},'invalid_step');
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
  for(const verb of ['started','hinted','created','reflected','asked_companion'])assert.equal(cleanEvent({...base,verb}).independent,0,verb+' is not an item the child worked on');
  assert.equal(cleanEvent({...base,verb:'answered'}).independent,1);
  assert.equal(fullScore(3,3),1);assert.equal(fullScore(2,3),0);assert.equal(fullScore(0,0),0,'a total of zero is never a success');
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
  assert.deepEqual(sum.groups,[]);assert.equal(sum.suppressed,true);assert.ok(!('totalEvents' in sum)&&!('totalLearners' in sum),'no totals: a total minus the shown groups would reveal a hidden group');
  for(let i=1;i<=6;i++)recordEvent(db,{...base,learnerId:'k'+i,dedupeKey:'c'+i});
  sum=eventsSummary(db,PRIVACY_MIN_COHORT);
  assert.deepEqual(sum.groups.map(g=>[g.verb,g.objectType,g.events,g.learners]),[['completed','mission',6,6]]);
  assert.equal(sum.suppressed,true,'the hint group (2 children) stays hidden');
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
 const events=(learnerId,where='1=1')=>app.db.prepare('SELECT * FROM learning_events WHERE learner_id=? AND '+where+' ORDER BY rowid').all(learnerId);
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
  let ev=t.events(k.id,"object_type='mission' AND verb='completed'");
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
  assert.equal(r.data.minimumLearners,5);assert.ok(!('totalEvents' in r.data),'no totals');
  assert.deepEqual(r.data.groups,[]);assert.equal(r.data.suppressed,true);
  assert.ok(!JSON.stringify(r.data).includes(k.id),'no learner id');
 }finally{await t.stop()}
});

test('http: a rejected event never blocks completing a session, and the attempt is kept',async()=>{
 const t=await start();
 try{
  const k=await t.child('ev5@example.test');
  const q=missions.find(m=>m.id==='coding-square');
  const sid=(await t.call('/api/learning-sessions',{method:'POST',cookie:k.cookie,body:{mode:'PRACTICE',missionId:'coding-square'}})).data.session.id;
  for(const x of q.questions)await t.call('/api/learning-sessions/'+sid,{method:'PATCH',cookie:k.cookie,body:{choice:x.answer}});
  t.app.db.exec("DROP TRIGGER IF EXISTS block_events");
  t.app.db.exec("CREATE TRIGGER block_events BEFORE INSERT ON learning_events BEGIN SELECT RAISE(ABORT,'blocked'); END");
  const done=await t.call('/api/learning-sessions/'+sid+'/complete',{method:'POST',cookie:k.cookie,body:{}});
  assert.equal(done.status,201,'the completion still works');
  assert.equal(t.app.db.prepare('SELECT count(*) n FROM attempts WHERE learner_id=?').get(k.id).n,1,'the attempt is saved');
  assert.equal(t.app.db.prepare('SELECT status FROM learning_sessions WHERE id=?').get(sid).status,'COMPLETE');
  assert.equal(t.events(k.id,"verb='completed'").length,0,'the blocked event was not written');
 }finally{await t.stop()}
});

test('http: answered events point at the mission with the step; hints of a session do not taint a later direct attempt',async()=>{
 const t=await start();
 try{
  const k=await t.child('ev6@example.test');
  const q=missions.find(m=>m.id==='coding-square');
  const sid=(await t.call('/api/learning-sessions',{method:'POST',cookie:k.cookie,body:{mode:'PRACTICE',missionId:'coding-square'}})).data.session.id;
  await t.call('/api/hints',{method:'POST',cookie:k.cookie,body:{source:'MISSION',sessionId:sid,step:0}});
  await t.call('/api/learning-sessions/'+sid,{method:'PATCH',cookie:k.cookie,body:{choice:q.questions[0].answer}});
  const a=t.events(k.id,"verb='answered'")[0];
  assert.equal(a.object_type,'mission');assert.equal(a.object_id,'coding-square');assert.equal(a.step,0);assert.equal(a.attempt_no,null);assert.equal(a.session_id,sid);
  const h=t.events(k.id,"verb='hinted'")[0];
  assert.equal(h.step,0);assert.equal(h.attempt_no,null);
  await t.call('/api/attempts',{method:'POST',cookie:k.cookie,body:{missionId:'coding-square',answers:q.questions.map(x=>x.answer)}});
  const direct=t.events(k.id,"verb='completed' AND session_id IS NULL")[0];
  assert.equal(direct.hints_used,0,'the session hint does not count against a direct attempt');assert.equal(direct.independent,1);
 }finally{await t.stop()}
});

test('http: an activity solved after a hint is not independent; notes and edits are idempotent on retry',async()=>{
 const t=await start();
 try{
  const k=await t.child('ev7@example.test');
  const hint=await t.call('/api/hints',{method:'POST',cookie:k.cookie,body:{source:'CODE_CHALLENGE',itemId:'corner-turn'}});
  assert.equal(hint.status,201);
  const steps={kind:'CODE_CHALLENGE',payload:{challengeId:'corner-turn',steps:['move','move','left','move','move']}};
  assert.equal((await t.call('/api/activities',{method:'POST',cookie:k.cookie,body:steps})).status,201);
  assert.equal((await t.call('/api/activities',{method:'POST',cookie:k.cookie,body:{kind:'THINKING_CASE',payload:{caseId:'critical-2',choice:0}}})).status,201);
  const act=t.events(k.id,"object_type='activity'");
  const code=act.find(e=>e.source==='activity_code_challenge'),think=act.find(e=>e.source==='activity_thinking_case');
  assert.equal(code.hints_used,1);assert.equal(code.independent,0,'a hint was used on this challenge');
  assert.equal(think.hints_used,0);assert.equal(think.independent,1,'no hint on this one');
  const proj=await t.call('/api/projects',{method:'POST',cookie:k.cookie,body:{world:'coding',title:'Robot path',body:'A robot moves, turns, and reaches the star using a sequence.'}});
  const pid=proj.data.project.id;
  const edit={world:'coding',title:'Robot path two',body:'A robot moves, turns, and reaches the star using a longer sequence.'};
  for(let i=0;i<2;i++)assert.equal((await t.call('/api/projects/'+pid,{method:'PATCH',cookie:k.cookie,body:edit})).status,200);
  assert.equal(t.events(k.id,"object_type='project_update'").length,1,'the same edit sent twice is one event');
  edit.body='A robot moves, turns, and reaches the star using a much longer sequence.';
  await t.call('/api/projects/'+pid,{method:'PATCH',cookie:k.cookie,body:edit});
  assert.equal(t.events(k.id,"object_type='project_update'").length,2,'a different edit is a new event');
  const note={body:'I learned a robot needs steps in the right order.'};
  for(let i=0;i<2;i++)assert.equal((await t.call('/api/projects/'+pid+'/reflection',{method:'PATCH',cookie:k.cookie,body:note})).status,200);
  for(let i=0;i<2;i++)assert.equal((await t.call('/api/projects/'+pid+'/research-notes',{method:'POST',cookie:k.cookie,body:{body:'Robots follow a list of steps one by one.'}})).status,201);
  const notes=t.events(k.id,"object_type='project_note'");
  assert.deepEqual(notes.map(n=>n.source).sort(),['note_reflection','note_research'],'one event per distinct note, none for a repeat');
  assert.ok(notes.every(n=>new RegExp('^note:'+pid+':(RESEARCH|REFLECTION):[0-9a-f]{24}$').test(n.dedupe_key)),'the key holds a hash, not the text');
 }finally{await t.stop()}
});

test('toContractEvent: a stored row reads as the binding LearningEvent shape',()=>{
 const row={id:'e1',learner_id:'k1',at:'2026-01-01T00:00:00.000Z',verb:'completed',object_type:'mission',object_id:'coding-square',skill_ids:'["math.add"]',success:1,independent:1,hints_used:0,step:null,source:'attempt',duration_ms:null};
 assert.deepEqual(toContractEvent(row),{id:'e1',child_id:'k1',ts:'2026-01-01T00:00:00.000Z',type:'complete',mission_id:'coding-square',step:undefined,activity_type:undefined,skill_ids:['math.add'],correct:true,independent:true,hints_used:0,duration_ms:undefined,payload_hash:undefined});
 assert.equal(toContractEvent({...row,verb:'hinted',object_type:'hint',step:2}).type,'hint');
 assert.equal(toContractEvent({...row,verb:'hinted',object_type:'hint',step:2}).step,2);
 assert.equal(toContractEvent({...row,verb:'reflected',object_type:'project_note'}).type,'reflect');
 assert.equal(toContractEvent({...row,verb:'answered'}).type,'attempt');
 assert.equal(toContractEvent({...row,verb:'completed',object_type:'activity',source:'activity_ai_truth'}).activity_type,'activity_ai_truth');
 assert.equal(toContractEvent({...row,success:null}).correct,undefined);
 for(const [verb,object_type] of [['started','session'],['asked_companion','companion'],['completed','placement'],['unlocked','mission']])assert.equal(toContractEvent({...row,verb,object_type}),null,verb+' has no contract type');
});

test('http: narrow staff roles are refused by the events summary',async()=>{
 const t=await start();
 try{
  const adminId=t.app.db.prepare("SELECT id FROM users WHERE role='ADMIN' LIMIT 1").get().id;
  assert.equal((await t.call('/api/admin/analytics/events-summary',{cookie:t.admin})).status,200,'the admin sees it');
  for(const role of ['SUPPORT','CONTENT_EDITOR']){
   t.app.db.prepare('INSERT OR REPLACE INTO staff_roles(user_id,role,granted_by,granted_at) VALUES(?,?,?,?)').run(adminId,role,adminId,'t');
   assert.equal((await t.call('/api/admin/analytics/events-summary',{cookie:t.admin})).status,403,role+' is refused');
  }
  t.app.db.prepare('INSERT OR REPLACE INTO staff_roles(user_id,role,granted_by,granted_at) VALUES(?,?,?,?)').run(adminId,'SUPER_ADMIN',adminId,'t');
  assert.equal((await t.call('/api/admin/analytics/events-summary',{cookie:t.admin})).status,200,'a super admin sees it');
 }finally{await t.stop()}
});

test('http: events stay one to one with evidence rows, even when a client posts the same activity twice',async()=>{
 const t=await start();
 try{
  const k=await t.child('ev8@example.test');
  const body={kind:'THINKING_CASE',payload:{caseId:'critical-2',choice:0}};
  for(let i=0;i<2;i++)assert.equal((await t.call('/api/activities',{method:'POST',cookie:k.cookie,body})).status,201);
  assert.equal(t.app.db.prepare('SELECT count(*) n FROM activities WHERE learner_id=?').get(k.id).n,2);
  assert.equal(t.events(k.id,"object_type='activity'").length,2,'two evidence rows, two events');
  assert.equal((await t.call('/api/placement',{method:'POST',cookie:k.cookie,body:{answers:[1,2,0,1,2,0,1,2,0,1]}})).status,201);
  await t.call('/api/placement',{method:'POST',cookie:k.cookie,body:{answers:[1,2,0,1,2,0,1,2,0,1]}});
  assert.equal(t.events(k.id,"object_type='placement'").length,1,'a placement repeated is still one event');
  // an age challenge solved after its hint is not independent
  const hint=await t.call('/api/hints',{method:'POST',cookie:k.cookie,body:{source:'AGE_CHALLENGE',itemId:'age-10-english-1'}});
  assert.equal(hint.status,201);
  assert.equal((await t.call('/api/activities',{method:'POST',cookie:k.cookie,body:{kind:'AGE_CHALLENGE',payload:{id:'age-10-english-1',choice:0}}})).status,201);
  const age=t.events(k.id,"source='activity_age_challenge'")[0];
  assert.equal(age.hints_used,1);assert.equal(age.independent,0);
  assert.equal(t.events(k.id,"verb='asked_companion'").length,0);
 }finally{await t.stop()}
});
