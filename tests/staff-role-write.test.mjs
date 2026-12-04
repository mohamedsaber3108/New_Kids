// ADM-02 part B: SUPER_ADMIN-only staff role write, audit row, one fixed mapping to users.role,
// deny-by-default route guard for the narrow staff roles.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';

const ADMIN_PW='An-Example-Admin-Password-123',MOD_PW='An-Example-Moderator-Pass-123';
async function start(){
 const app=createApp({database:':memory:',secureCookies:false,adminEmail:'admin@x.test',adminPassword:ADMIN_PW,moderatorEmail:'mod@x.test',moderatorPassword:MOD_PW});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.server.address().port;
 const call=async(path,{method='GET',body,cookie}={})=>{const res=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(method!=='GET'?{Origin:base}:{}),...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});let data=null;try{data=await res.json()}catch{}return {status:res.status,data,cookie:res.headers.get('set-cookie')?.split(';')[0]}};
 const login=async(email,password)=>(await call('/api/auth/login',{method:'POST',body:{email,password}})).cookie;
 return {app,call,login};
}

test('only a SUPER_ADMIN sets a staff role; both tables change together; the change is audited',async()=>{
 const {app,call,login}=await start();
 try{
  const admin=await login('admin@x.test',ADMIN_PW);
  assert.equal((await call('/api/auth/me',{cookie:admin})).data.staffRole,'SUPER_ADMIN');
  const staff=(await call('/api/admin/staff',{cookie:admin})).data.staff;
  assert.deepEqual(staff.map(x=>x.staffRole).sort(),['SAFETY_MODERATOR','SUPER_ADMIN']);
  const modId=staff.find(x=>x.email==='mod@x.test').id;
  const r=await call('/api/admin/staff/'+modId+'/role',{method:'PUT',cookie:admin,body:{role:'CONTENT_EDITOR'}});
  assert.equal(r.status,200);assert.deepEqual(r.data,{id:modId,staffRole:'CONTENT_EDITOR',role:'ADMIN'});
  assert.equal(app.db.prepare('SELECT role FROM users WHERE id=?').get(modId).role,'ADMIN');
  assert.equal(app.db.prepare('SELECT role FROM staff_roles WHERE user_id=?').get(modId).role,'CONTENT_EDITOR');
  const adminId=app.db.prepare("SELECT id FROM users WHERE email='admin@x.test'").get().id;
  assert.ok(app.db.prepare("SELECT 1 FROM audit WHERE actor_id=? AND action='STAFF_ROLE_SET:SAFETY_MODERATOR->CONTENT_EDITOR' AND target_type='user' AND target_id=?").get(adminId,modId));
  // Back to the moderation role: users.role follows the one fixed mapping.
  assert.equal((await call('/api/admin/staff/'+modId+'/role',{method:'PUT',cookie:admin,body:{role:'SAFETY_MODERATOR'}})).data.role,'MODERATOR');
  assert.equal(app.db.prepare('SELECT role FROM users WHERE id=?').get(modId).role,'MODERATOR');
  // Refusals.
  assert.equal((await call('/api/admin/staff/'+adminId+'/role',{method:'PUT',cookie:admin,body:{role:'ADMIN'}})).status,409,'no change to your own role');
  assert.equal((await call('/api/admin/staff/'+modId+'/role',{method:'PUT',cookie:admin,body:{role:'ROOT'}})).status,400);
  for(const role of ['constructor','__proto__','toString','hasOwnProperty'])assert.equal((await call('/api/admin/staff/'+modId+'/role',{method:'PUT',cookie:admin,body:{role}})).status,400,role);
  assert.equal((await call('/api/admin/staff/nobody/role',{method:'PUT',cookie:admin,body:{role:'SUPPORT'}})).status,404);
  const reg=await call('/api/auth/register',{method:'POST',body:{email:'p@x.test',password:'Parent-Password-Long-123',displayName:'Parent'}});
  const gid=app.db.prepare("SELECT id FROM users WHERE email='p@x.test'").get().id;
  assert.equal((await call('/api/admin/staff/'+gid+'/role',{method:'PUT',cookie:admin,body:{role:'SUPPORT'}})).status,404,'a guardian is never made staff');
  assert.equal(app.db.prepare('SELECT role FROM users WHERE id=?').get(gid).role,'GUARDIAN');
  assert.equal((await call('/api/admin/staff/'+modId+'/role',{method:'PUT',cookie:reg.cookie,body:{role:'SUPPORT'}})).status,403);
  assert.equal((await call('/api/admin/staff/'+modId+'/role',{method:'PUT',body:{role:'SUPPORT'}})).status,401);
  // A plain ADMIN cannot set roles.
  app.db.prepare("UPDATE staff_roles SET role='ADMIN' WHERE user_id=?").run(adminId);
  const denied=await call('/api/admin/staff/'+modId+'/role',{method:'PUT',cookie:admin,body:{role:'SUPPORT'}});
  assert.equal(denied.status,403);assert.equal(denied.data.error,'super_admin_required');
  assert.equal(app.db.prepare('SELECT role FROM staff_roles WHERE user_id=?').get(modId).role,'SAFETY_MODERATOR','nothing changed');
 }finally{app.close()}
});

test('deny by default: narrow staff roles reach only their listed routes',async()=>{
 const {app,call,login}=await start();
 try{
  const admin=await login('admin@x.test',ADMIN_PW),modId=app.db.prepare("SELECT id FROM users WHERE email='mod@x.test'").get().id;
  const setRole=async role=>assert.equal((await call('/api/admin/staff/'+modId+'/role',{method:'PUT',cookie:admin,body:{role}})).status,200);
  const as=async()=>login('mod@x.test',MOD_PW);

  await setRole('CONTENT_EDITOR');let c=await as();
  assert.equal((await call('/api/admin/catalog',{cookie:c})).status,200);
  assert.equal((await call('/api/admin/curriculum',{cookie:c})).status,200);
  for(const path of ['/api/admin/audit','/api/admin/overview','/api/admin/insights','/api/admin/guardians/pending','/api/moderation/queue','/api/admin/staff'])assert.equal((await call(path,{cookie:c})).status,403,'CONTENT_EDITOR '+path);
  assert.equal((await call('/api/admin/staff/'+modId+'/role',{method:'PUT',cookie:c,body:{role:'SUPER_ADMIN'}})).status,403,'cannot raise itself');
  assert.equal((await call('/api/admin/experiments',{method:'POST',cookie:c,body:{}})).status,403,'CONTENT_EDITOR cannot write experiments');
  assert.equal((await call('/api/admin/feature-flags/VOICE_PLAYBACK',{method:'PATCH',cookie:c,body:{enabled:false}})).status,403,'CONTENT_EDITOR cannot flip flags');

  await setRole('SUPPORT');c=await as();
  assert.equal((await call('/api/admin/overview',{cookie:c})).status,200);
  assert.equal((await call('/api/admin/guardians/pending',{cookie:c})).status,200);
  for(const path of ['/api/admin/catalog','/api/admin/audit','/api/moderation/reports'])assert.equal((await call(path,{cookie:c})).status,403,'SUPPORT '+path);
  const pendingId=app.db.prepare("SELECT id FROM users WHERE role='GUARDIAN' LIMIT 1").get()?.id||'none';
  assert.equal((await call('/api/admin/guardians/'+pendingId+'/approve',{method:'POST',cookie:c,body:{attestation:true}})).status,403,'SUPPORT cannot approve a guardian');
  assert.equal((await call('/api/admin/curriculum/drafts',{method:'POST',cookie:c,body:{}})).status,403,'SUPPORT cannot write drafts');

  await setRole('SAFETY_MODERATOR');c=await as();
  assert.equal((await call('/api/moderation/queue',{cookie:c})).status,200);
  assert.equal((await call('/api/admin/overview',{cookie:c})).status,403);

  assert.equal((await call('/api/admin/audit',{cookie:admin})).status,200,'SUPER_ADMIN keeps every admin route');
  assert.equal((await call('/api/moderation/queue',{cookie:admin})).status,200);
 }finally{app.close()}
});
