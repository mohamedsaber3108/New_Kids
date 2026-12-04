// ADM-05: admin overview numbers with definition, period and update time; a failure or no data never shows as 0.
import {test,before} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtempSync,mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {overviewKpis} from '../server/analytics.mjs';
import {createApp} from '../server/app.mjs';

const NOW=Date.parse('2026-12-04T12:00:00Z'),day=n=>new Date(NOW-n*86400000).toISOString();
const byId=list=>Object.fromEntries(list.map(k=>[k.id,k]));

test('counts only the period, and open reports and guardians as of now',()=>{
 const k=byId(overviewKpis({
  guardians:[{guardian_approved_at:day(100)},{guardian_approved_at:null},{guardian_approved_at:day(1)}],
  activity:[{learner_id:'a',at:day(1)},{learner_id:'a',at:day(2)},{learner_id:'b',at:day(29)},{learner_id:'c',at:day(31)},{learner_id:'d',at:'not a date'},{learner_id:'e',at:new Date(NOW+3600000).toISOString()}],
  attempts:[{learner_id:'a',mission_id:'m1',created_at:day(1)},{learner_id:'a',mission_id:'m1',created_at:day(2)},{learner_id:'b',mission_id:'m1',created_at:day(10)},{learner_id:'a',mission_id:'m2',created_at:day(40)}],
  reports:[{status:'OPEN',created_at:day(90)},{status:'OPEN',created_at:day(1)},{status:'RESOLVED',created_at:day(3),resolved_at:day(2)}]
 },NOW));
 assert.equal(k.guardians.value,2);assert.equal(k.guardians.scope,'now');assert.equal(k.guardians.period,null);
 assert.equal(k.activeChildren.value,2);
 assert.equal(k.missionsFinished.value,2);
 assert.equal(k.reportsOpen.value,2);
 assert.equal(k.timeToResolve.value,24);assert.equal(k.timeToResolve.unit,'hours');
 assert.deepEqual(k.activeChildren.period,{days:30,from:day(30),to:new Date(NOW).toISOString()});
 for(const x of Object.values(k))assert.equal(x.updatedAt,new Date(NOW).toISOString());
});

test('time to resolve is null with no closed report in the period, and a median otherwise',()=>{
 assert.equal(byId(overviewKpis({reports:[{status:'OPEN',created_at:day(1)},{status:'RESOLVED',created_at:day(50),resolved_at:day(40)}]},NOW)).timeToResolve.value,null);
 const r=(h,closedDaysAgo=1)=>({status:'REJECTED',created_at:new Date(Date.parse(day(closedDaysAgo))-h*3600000).toISOString(),resolved_at:day(closedDaysAgo)});
 assert.equal(byId(overviewKpis({reports:[r(1),r(5),r(30)]},NOW)).timeToResolve.value,5);
 assert.equal(byId(overviewKpis({reports:[r(2),r(4),r(6),r(100)]},NOW)).timeToResolve.value,5);
 assert.equal(byId(overviewKpis({},NOW)).activeChildren.value,0);
});

let ui;
before(async()=>{
 const cache=fileURLToPath(new URL('../node_modules/.cache/',import.meta.url));mkdirSync(cache,{recursive:true});
 const out=await build({entryPoints:[fileURLToPath(new URL('../src/admin-overview.jsx',import.meta.url))],bundle:true,format:'esm',platform:'node',write:false,external:['react','react-dom'],jsx:'transform',logLevel:'silent'});
 const file=join(mkdtempSync(join(cache,'usam-kpis-')),'admin-overview.mjs');writeFileSync(file,out.outputFiles[0].text);
 ui=await import(pathToFileURL(file).href);
});
const en=(a,e)=>e,ar=a=>a;
const view=(props,tr=en)=>renderToStaticMarkup(React.createElement(ui.AdminKpis,{tr,...props}));

test('rendered: loading, error and empty are their own states, never a zero',()=>{
 assert.match(view({overview:null}),/data-testid="kpi-loading"/);
 const err=view({overview:null,error:'api_unavailable'});
 assert.match(err,/Could not load the numbers\. They are not zero\./);assert.doesNotMatch(err,/<strong>0<\/strong>/);
 assert.match(view({overview:{kpis:[]}}),/data-testid="kpi-empty"/);
});

test('rendered: each number shows its label, definition, period and update time; null shows No data',()=>{
 const kpis=overviewKpis({reports:[{status:'OPEN',created_at:day(1)}]},NOW);
 const h=view({overview:{kpis}});
 for(const id of ['guardians','activeChildren','missionsFinished','reportsOpen','timeToResolve'])assert.match(h,new RegExp('data-testid="kpi-'+id+'"'));
 assert.match(h,/Reports open<\/span><small>Reports waiting for a review decision now\.<\/small><small>Right now · Updated <bdi dir="ltr">2026-12-04 14:00<\/bdi> Cairo time/,'shown in Cairo time (UTC+2 in December)');
 assert.equal(ui.cairoStamp('2026-07-01T12:00:00Z'),'2026-07-01 15:00','summer time in Cairo');
 assert.equal(ui.cairoStamp('not a date'),'');
 assert.equal(ui.cairoStamp(null),'');assert.equal(ui.cairoStamp(undefined),'');assert.equal(ui.cairoStamp(''),'');
 assert.match(h,/<strong>No data<\/strong><span>Time to resolve<\/span>/);
 assert.match(h,/Last 30 days/);
 const a=view({overview:{kpis}},ar);
 assert.match(a,/بلاغات مفتوحة/);assert.match(a,/لا توجد بيانات/);assert.match(a,/آخر 30 يومًا/);
});

test('API: /api/admin/overview keeps its counts and adds the five numbers; admin only',async()=>{
 const app=createApp({database:':memory:',adminEmail:'admin@example.test',adminPassword:'An-Example-Admin-Password-123',secureCookies:false});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.server.address().port;
 try{
  const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify({email:'admin@example.test',password:'An-Example-Admin-Password-123'})});
  const cookie=login.headers.get('set-cookie').split(';')[0];
  const res=await fetch(base+'/api/admin/overview',{headers:{Cookie:cookie}});
  assert.equal(res.status,200);
  const data=await res.json();
  assert.equal(typeof data.reportsOpen,'number');assert.equal(typeof data.attempts,'number');
  assert.deepEqual(data.kpis.map(k=>k.id),['guardians','activeChildren','missionsFinished','reportsOpen','timeToResolve']);
  assert.equal(byId(data.kpis).timeToResolve.value,null);
  // Seeded rows: one recent attempt, one old attempt, one open and one recently closed report.
  app.db.prepare("INSERT INTO users(id,role,email,password_hash,display_name,guardian_approved_at,created_at) VALUES('g1','GUARDIAN','g1@example.test','x','G',?,?)").run(new Date().toISOString(),new Date().toISOString());
  app.db.prepare("INSERT INTO learners(id,guardian_id,nickname,age_band,age_year,created_at) VALUES('l1','g1','Kid','10-12',11,?)").run(new Date().toISOString());
  const ins=app.db.prepare("INSERT INTO attempts(id,learner_id,mission_id,score,total,answers_json,created_at,next_review_at) VALUES(?,?,?,?,?,?,?,?)");
  ins.run('a1','l1','coding-square',3,3,'[0,0,0]',new Date(Date.now()-86400000).toISOString(),new Date().toISOString());
  ins.run('a2','l1','coding-square',3,3,'[0,0,0]',new Date(Date.now()-40*86400000).toISOString(),new Date().toISOString());
  const rep=app.db.prepare("INSERT INTO reports(id,learner_id,reason,status,created_at,resolved_at) VALUES(?,?,?,?,?,?)");
  rep.run('r1','l1','x','OPEN',new Date().toISOString(),null);
  rep.run('r2','l1','x','RESOLVED',new Date(Date.now()-5*3600000).toISOString(),new Date(Date.now()-3600000).toISOString());
  const seeded=byId((await (await fetch(base+'/api/admin/overview',{headers:{Cookie:cookie}})).json()).kpis);
  assert.equal(seeded.guardians.value,1);assert.equal(seeded.activeChildren.value,1);assert.equal(seeded.missionsFinished.value,1);
  assert.equal(seeded.reportsOpen.value,1);assert.equal(seeded.timeToResolve.value,4);
  // A guardian is refused.
  const reg=await fetch(base+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify({email:'parent2@example.test',password:'Parent-Password-Long-123',displayName:'Parent Two'})});
  assert.equal((await fetch(base+'/api/admin/overview',{headers:{Cookie:reg.headers.get('set-cookie').split(';')[0]}})).status,403);
  assert.equal((await fetch(base+'/api/admin/overview')).status,401);
 }finally{app.close()}
});

test('the period is set in one place and a retry of the same mission counts once',async()=>{
 const {OVERVIEW_PERIOD_DAYS}=await import('../server/analytics.mjs');
 assert.equal(OVERVIEW_PERIOD_DAYS,30);
 const src=(await import('node:fs')).readFileSync(new URL('../server/app.mjs',import.meta.url),'utf8');
 assert.match(src,/since=new Date\(at-OVERVIEW_PERIOD_DAYS\*86400000\)/);
 assert.doesNotMatch(src,/at-30\*86400000/);
 assert.match(src,/julianday\(created_at\)>=julianday\(\?\)/,'dates compared as dates in SQL');
});

test('API: a child session gets 403 on the admin overview; moderation audit reads are logged',async()=>{
 const app=createApp({database:':memory:',adminEmail:'admin@example.test',adminPassword:'An-Example-Admin-Password-123',secureCookies:false});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.server.address().port;
 const call=async(path,{method='GET',body,cookie}={})=>{const res=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(method!=='GET'?{Origin:base}:{}),...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});let data=null;try{data=await res.json()}catch{}return {status:res.status,data,cookie:res.headers.get('set-cookie')?.split(';')[0]}};
 try{
  const admin=(await call('/api/auth/login',{method:'POST',body:{email:'admin@example.test',password:'An-Example-Admin-Password-123'}})).cookie;
  const guardian=(await call('/api/auth/register',{method:'POST',body:{email:'parent@example.test',password:'Parent-Password-Long-123',displayName:'Parent'}})).cookie;
  const gid=app.db.prepare("SELECT id FROM users WHERE email='parent@example.test'").get().id;
  await call('/api/admin/guardians/'+gid+'/approve',{method:'POST',cookie:admin,body:{attestation:true}});
  app.db.prepare("UPDATE users SET email_verified_at=? WHERE id=?").run(new Date().toISOString(),gid);
  await call('/api/guardian/consent',{method:'POST',cookie:guardian,body:{attest:true}});
  const kid=await call('/api/guardians/learners',{method:'POST',cookie:guardian,body:{nickname:'Explorer',ageYear:10}});
  assert.equal(kid.status,201,JSON.stringify(kid.data));
  const child=(await call('/api/guardians/learners/'+kid.data.id+'/enter',{method:'POST',cookie:guardian,body:{}})).cookie;
  assert.equal((await call('/api/auth/me',{cookie:child})).data.role,'LEARNER');
  assert.equal((await call('/api/admin/overview',{cookie:child})).status,403);
  assert.equal((await call('/api/moderation/audit',{cookie:admin})).status,200);
  assert.ok(app.db.prepare("SELECT 1 FROM audit WHERE action='STAFF_READ_AUDIT' AND target_id='moderation'").get(),'moderation audit read is logged');
 }finally{app.close()}
});
