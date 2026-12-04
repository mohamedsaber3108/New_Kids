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
