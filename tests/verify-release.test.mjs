// The post-deploy check (server/verify-release.mjs) against a real server.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {verifyRelease} from '../server/verify-release.mjs';

async function start(){
 const app=createApp({database:':memory:',secureCookies:false,publicOrigin:'',adminEmail:'admin@example.test',adminPassword:'Admin-Password-Long-123'});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.server.address().port;
 return {app,base,stop:()=>new Promise(r=>app.server.close(()=>{app.db.close();r()}))};
}
const creds={email:'admin@example.test',password:'Admin-Password-Long-123'};

test('verify release: a healthy release with every new flag off passes all checks',async()=>{
 const t=await start();
 try{
  const r=await verifyRelease({base:t.base,...creds});
  assert.deepEqual(r.results.filter(x=>!x.ok),[]);
  assert.equal(r.ok,true);
  assert.ok(r.results.length>=14,'it makes many checks: '+r.results.length);
  const names=r.results.map(x=>x.name).join('|');
  for(const word of ['health','database ready','EXPERIENCE_BANDS','504 skills','168 levels','coverage','events summary','sign-out','answer keys','refused'])assert.ok(names.includes(word),word);
 }finally{await t.stop()}
});

test('verify release: it fails when something is wrong',async()=>{
 const t=await start();
 try{
  const bad=await verifyRelease({base:t.base,email:creds.email,password:'wrong-password-123'});
  assert.equal(bad.ok,false);assert.ok(bad.results.some(x=>x.name==='admin sign-in'&&!x.ok));
  const none=await verifyRelease({base:t.base,email:'',password:''});
  assert.equal(none.ok,false);
  // a flag that was switched on without the owner knowing is caught when the release expects it off
  t.app.db.prepare("UPDATE feature_flags SET enabled=1 WHERE key='EXPERIENCE_BANDS'").run();
  const on=await verifyRelease({base:t.base,...creds});
  assert.equal(on.ok,false);assert.ok(on.results.some(x=>/EXPERIENCE_BANDS is OFF/.test(x.name)&&!x.ok));
  const expectOn=await verifyRelease({base:t.base,...creds,expectBands:true});
  assert.equal(expectOn.ok,true,'and passes when the owner expects it on');
  // a server that is down fails loudly instead of passing
  await t.stop();
  await assert.rejects(()=>verifyRelease({base:t.base,...creds}));
  t.stop=async()=>{};
 }finally{await t.stop().catch(()=>{})}
});
