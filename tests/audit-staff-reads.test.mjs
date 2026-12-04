// ADM-03 (first part): staff reads of child data are logged, once per person, read and target per 10 minutes.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';

test('staff reads of reports and learner insights are audited without flooding',async()=>{
 const app=createApp({database:':memory:',adminEmail:'admin@example.test',adminPassword:'An-Example-Admin-Password-123',secureCookies:false});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.server.address().port;
 const get=(path,cookie)=>fetch(base+path,{headers:cookie?{Cookie:cookie}:{}});
 const reads=()=>app.db.prepare("SELECT action,target_type,target_id FROM audit WHERE target_type IN ('report_read','insights_read') ORDER BY created_at").all().map(r=>({...r}));
 try{
  const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify({email:'admin@example.test',password:'An-Example-Admin-Password-123'})});
  const admin=login.headers.get('set-cookie').split(';')[0];
  const adminId=app.db.prepare("SELECT id FROM users WHERE role='ADMIN'").get().id;

  assert.equal((await get('/api/moderation/queue',admin)).status,200);
  assert.equal((await get('/api/moderation/queue',admin)).status,200);
  assert.deepEqual(reads(),[{action:'STAFF_READ_REPORTS',target_type:'report_read',target_id:'queue'}],'a repeat within 10 minutes is not logged again');

  await get('/api/moderation/reports',admin);
  await get('/api/admin/insights',admin);
  app.db.prepare("INSERT INTO reports(id,learner_id,reason,status,created_at) VALUES('rep1',NULL,'child text','OPEN',?)").run(new Date().toISOString());
  const one=await (await get('/api/moderation/reports/rep1',admin)).json();
  assert.deepEqual(reads().map(r=>r.action+':'+r.target_id),['STAFF_READ_REPORTS:queue','STAFF_READ_REPORTS:all','STAFF_READ_LEARNER_INSIGHTS:learners','STAFF_READ_REPORT:rep1']);
  assert.equal(one.history.length,0,'a read is not a decision: report history stays decisions only');
  assert.equal((await (await get('/api/moderation/audit',admin)).json()).audit.length,0,'moderation audit stays decisions only');
  assert.ok(app.db.prepare("SELECT 1 FROM audit WHERE actor_id=? AND action='STAFF_READ_REPORT'").get(adminId),'the actor is recorded');

  app.db.prepare("UPDATE audit SET created_at=? WHERE target_id='queue'").run(new Date(Date.now()-11*60000).toISOString());
  await get('/api/moderation/queue',admin);
  assert.equal(reads().filter(r=>r.target_id==='queue').length,2,'after 10 minutes the read is logged again');

  const before=reads().length;
  const reg=await fetch(base+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify({email:'parent@example.test',password:'Parent-Password-Long-123',displayName:'Parent'})});
  const guardian=reg.headers.get('set-cookie').split(';')[0];
  assert.equal((await get('/api/moderation/queue',guardian)).status,403);
  assert.equal((await get('/api/admin/insights',guardian)).status,403);
  assert.equal((await get('/api/moderation/queue')).status,401);
  assert.equal(reads().length,before,'refused requests log nothing');
 }finally{app.close()}
});

async function adminApp(){
 const app=createApp({database:':memory:',adminEmail:'admin@example.test',adminPassword:'An-Example-Admin-Password-123',secureCookies:false});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.server.address().port;
 const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify({email:'admin@example.test',password:'An-Example-Admin-Password-123'})});
 const cookie=login.headers.get('set-cookie').split(';')[0];
 return {app,cookie,get:path=>fetch(base+path,{headers:{Cookie:cookie}})};
}

test('fail closed: if the audit write fails, the API answers 500 and sends no child data',async()=>{
 const {app,get}=await adminApp();
 try{
  app.db.prepare("INSERT INTO reports(id,learner_id,reason,status,created_at) VALUES('rep9',NULL,'SECRET child words','OPEN',?)").run(new Date().toISOString());
  app.db.exec("CREATE TRIGGER audit_write_fails BEFORE INSERT ON audit BEGIN SELECT RAISE(ABORT,'disk full'); END");
  for(const path of ['/api/moderation/reports/rep9','/api/moderation/queue','/api/moderation/reports','/api/admin/insights','/api/admin/audit']){
   const res=await get(path),text=await res.text();
   assert.equal(res.status,500,path);
   assert.doesNotMatch(text,/SECRET child words/,path);
   assert.match(text,/server_error/,path);
  }
 }finally{app.close()}
});

test('a 404 report read logs nothing; the admin audit view read is logged and filterable',async()=>{
 const {app,get}=await adminApp();
 try{
  assert.equal((await get('/api/moderation/reports/no-such-report')).status,404);
  assert.equal(app.db.prepare("SELECT count(*) AS n FROM audit WHERE action='STAFF_READ_REPORT'").get().n,0);
  app.db.prepare("INSERT INTO audit VALUES('d1',?,'GUARDIAN_APPROVED','user','u1',?)").run('someone',new Date().toISOString());
  const all=await (await get('/api/admin/audit')).json();
  assert.equal(all.kind,'all');
  assert.ok(app.db.prepare("SELECT 1 FROM audit WHERE action='STAFF_READ_AUDIT' AND target_type='audit_read'").get(),'the audit view read is logged');
  await get('/api/moderation/queue');
  const reads=await (await get('/api/admin/audit?kind=reads')).json(),decisions=await (await get('/api/admin/audit?kind=decisions')).json();
  assert.ok(reads.audit.length>=2&&reads.audit.every(a=>/_read$/.test(a.target_type)));
  assert.deepEqual(decisions.audit.map(a=>a.action).sort(),['GUARDIAN_APPROVED','STAFF_ROLE_BOOTSTRAP_SUPER_ADMIN'],'decisions only (the boot SUPER_ADMIN grant is a decision)');
  assert.ok(decisions.audit.every(a=>!/_read$/.test(a.target_type)));
  assert.equal((await (await get('/api/admin/audit?kind=bogus')).json()).kind,'all');
 }finally{app.close()}
});

test('retention: read rows older than 365 days are removed by cleanupExpired; decisions stay',async()=>{
 const {app}=await adminApp();
 try{
  const old=new Date(Date.now()-366*86400000).toISOString(),fresh=new Date(Date.now()-364*86400000).toISOString();
  const ins=app.db.prepare('INSERT INTO audit VALUES(?,?,?,?,?,?)');
  ins.run('r-old','a','STAFF_READ_REPORT','report_read','x',old);
  ins.run('r-new','a','STAFF_READ_REPORT','report_read','y',fresh);
  ins.run('i-old','a','STAFF_READ_LEARNER_INSIGHTS','insights_read','learners',old);
  ins.run('d-old','a','REPORT_RESOLVED','report','z',old);
  assert.equal(app.cleanupExpired().auditReads,2);
  assert.deepEqual(app.db.prepare("SELECT id FROM audit WHERE id IN ('r-old','r-new','i-old','d-old') ORDER BY id").all().map(r=>r.id),['d-old','r-new']);
 }finally{app.close()}
});

test('the repeat check has an index (migration 6)',async()=>{
 const {app}=await adminApp();
 try{
  const idx=app.db.prepare("SELECT sql FROM sqlite_master WHERE type='index' AND name='audit_read_dedupe'").get();
  assert.ok(idx,'index exists');assert.match(idx.sql,/actor_id,action,target_type,target_id,created_at/);
  const plan=app.db.prepare("EXPLAIN QUERY PLAN SELECT 1 FROM audit WHERE actor_id=? AND action=? AND target_type=? AND target_id=? AND created_at>=? LIMIT 1").all('a','b','c','d','e').map(r=>r.detail).join(' ');
  assert.match(plan,/audit_read_dedupe/);
 }finally{app.close()}
});
