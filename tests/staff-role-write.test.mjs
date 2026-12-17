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
 // Granting a top role needs a fresh step-up in the caller's session (T016).
 const stepUp=async(cookie,password)=>{const r=await call('/api/admin/security/step-up',{method:'POST',cookie,body:{password}});assert.equal(r.status,200,JSON.stringify(r.data))};
 return {app,call,login,stepUp};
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
  const pend=await call('/api/auth/register',{method:'POST',body:{email:'pending@x.test',password:'Parent-Password-Long-123',displayName:'Pending parent'}});
  assert.equal(pend.status,201);
  const pendingId=app.db.prepare("SELECT id FROM users WHERE email='pending@x.test' AND guardian_approved_at IS NULL").get().id;
  assert.ok((await call('/api/admin/guardians/pending',{cookie:c})).data.guardians.some(g=>g.id===pendingId),'SUPPORT sees the real pending guardian');
  assert.equal((await call('/api/admin/guardians/'+pendingId+'/approve',{method:'POST',cookie:c,body:{attestation:true}})).status,403,'SUPPORT cannot approve a guardian');
  assert.equal(app.db.prepare('SELECT guardian_approved_at FROM users WHERE id=?').get(pendingId).guardian_approved_at,null,'still pending');
  assert.equal((await call('/api/admin/curriculum/drafts',{method:'POST',cookie:c,body:{}})).status,403,'SUPPORT cannot write drafts');

  await setRole('SAFETY_MODERATOR');c=await as();
  assert.equal((await call('/api/moderation/queue',{cookie:c})).status,200);
  assert.equal((await call('/api/admin/overview',{cookie:c})).status,403);

  assert.equal((await call('/api/admin/audit',{cookie:admin})).status,200,'SUPER_ADMIN keeps every admin route');
  assert.equal((await call('/api/moderation/queue',{cookie:admin})).status,200);
 }finally{app.close()}
});

test('two SUPER_ADMINs demoting each other at the same time: one wins, at least one SUPER_ADMIN stays',async()=>{
 const {app,call,login,stepUp}=await start();
 try{
  let a=await login('admin@x.test',ADMIN_PW);const aId=app.db.prepare("SELECT id FROM users WHERE email='admin@x.test'").get().id;
  const bId=app.db.prepare("SELECT id FROM users WHERE email='mod@x.test'").get().id;
  await stepUp(a,ADMIN_PW);
  assert.equal((await call('/api/admin/staff/'+bId+'/role',{method:'PUT',cookie:a,body:{role:'SUPER_ADMIN'}})).status,200);
  let b=await login('mod@x.test',MOD_PW);
  for(let round=0;round<5;round++){
   await stepUp(a,ADMIN_PW);await stepUp(b,MOD_PW);
   const [x,y]=await Promise.all([
    call('/api/admin/staff/'+bId+'/role',{method:'PUT',cookie:a,body:{role:'SUPPORT'}}),
    call('/api/admin/staff/'+aId+'/role',{method:'PUT',cookie:b,body:{role:'SUPPORT'}})
   ]);
   const supers=app.db.prepare("SELECT count(*) AS n FROM staff_roles r JOIN users u ON u.id=r.user_id WHERE r.role='SUPER_ADMIN' AND u.role='ADMIN'").get().n;
   assert.ok(supers>=1,'round '+round+': '+supers+' SUPER_ADMIN left');
   assert.equal([x.status,y.status].filter(c=>c===200).length,1,'exactly one demotion wins');assert.ok([x.status,y.status].filter(c=>c!==200).every(c=>c===401||c===403),'the other is refused (403, or 401 when its session already ended)');
   // reset: the winner promotes the loser again
   const win=x.status===200?a:b,loserId=x.status===200?bId:aId;
   assert.equal((await call('/api/admin/staff/'+loserId+'/role',{method:'PUT',cookie:win,body:{role:'SUPER_ADMIN'}})).status,200);
   assert.equal(app.db.prepare('SELECT count(*) AS n FROM staff_stepup WHERE user_id=?').get(loserId).n,0,'the demoted person lost any step-up');
   // the demoted person was signed out by the role change: sign in again for the next round
   if(loserId===bId)b=await login('mod@x.test',MOD_PW);else a=await login('admin@x.test',ADMIN_PW);
  }
 }finally{app.close()}
});

test('the in-transaction checks: a caller demoted after the first check is refused; the last SUPER_ADMIN cannot be demoted',async()=>{
 const {app,call,login,stepUp}=await start();
 try{
  let a=await login('admin@x.test',ADMIN_PW);const aId=app.db.prepare("SELECT id FROM users WHERE email='admin@x.test'").get().id;
  const bId=app.db.prepare("SELECT id FROM users WHERE email='mod@x.test'").get().id;
  // Force the second SUPER_ADMIN row onto a user whose users.role is MODERATOR: it does not count.
  app.db.prepare("INSERT INTO staff_roles(user_id,role,granted_by,granted_at) VALUES(?,'SUPER_ADMIN','test','t') ON CONFLICT(user_id) DO UPDATE SET role='SUPER_ADMIN'").run(bId);
  let b=await login('mod@x.test',MOD_PW);
  // b is not a coarse ADMIN, so requireRole refuses it before anything else.
  assert.equal((await call('/api/admin/staff/'+aId+'/role',{method:'PUT',cookie:b,body:{role:'SUPPORT'}})).status,403);
  assert.equal(app.db.prepare('SELECT role FROM staff_roles WHERE user_id=?').get(aId).role,'SUPER_ADMIN');
  // a demoting b (whose SUPER_ADMIN row does not count): a stays the only real SUPER_ADMIN, which is allowed.
  await stepUp(a,ADMIN_PW);
  assert.equal((await call('/api/admin/staff/'+bId+'/role',{method:'PUT',cookie:a,body:{role:'SAFETY_MODERATOR'}})).status,200);
  const src=(await import('node:fs')).readFileSync(new URL('../server/app.mjs',import.meta.url),'utf8');
  const route=src.slice(src.indexOf("if(method==='PUT'&&staffRoleWrite)"),src.indexOf('return json(res,200,{id:target,staffRole:role'));
  const tx=route.slice(route.indexOf("db.exec('BEGIN')"));
  assert.match(tx,/if\(!TOP_ROLES\.includes\(staffRole\(s\)\)\)\{db\.exec\('ROLLBACK'\)/,'caller (a top role) re-checked inside the transaction');
  assert.match(tx,/last_super_admin/,'zero-SUPER_ADMIN guard inside the transaction');
  assert.doesNotMatch(tx,/await /,'no await between the checks and the write');
 }finally{app.close()}
});

test('bootstrap recovery: with no SUPER_ADMIN, the configured admin is raised even over a lower row, and it is audited',async()=>{
 const first=createApp({database:':memory:',secureCookies:false,adminEmail:'admin@x.test',adminPassword:ADMIN_PW});
 const adminId=first.db.prepare("SELECT id FROM users WHERE email='admin@x.test'").get().id;
 assert.equal(first.db.prepare('SELECT role FROM staff_roles WHERE user_id=?').get(adminId).role,'SUPER_ADMIN');
 assert.ok(first.db.prepare("SELECT 1 FROM audit WHERE actor_id='system' AND action='STAFF_ROLE_BOOTSTRAP_SUPER_ADMIN' AND target_id=?").get(adminId));
 first.close();
 // Same rule on a database where the admin row was lowered and no SUPER_ADMIN is left.
 const {openDatabase}=await import('../server/db.mjs');
 const {mkdtempSync,rmSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const dir=mkdtempSync(join(tmpdir(),'usam-boot-')),file=join(dir,'k.db');
 try{
  let app=createApp({database:file,secureCookies:false,adminEmail:'admin@x.test',adminPassword:ADMIN_PW});
  const id=app.db.prepare("SELECT id FROM users WHERE email='admin@x.test'").get().id;
  app.db.prepare("UPDATE staff_roles SET role='SUPPORT' WHERE user_id=?").run(id);app.close();
  app=createApp({database:file,secureCookies:false,adminEmail:'admin@x.test',adminPassword:ADMIN_PW});
  assert.equal(app.db.prepare('SELECT role FROM staff_roles WHERE user_id=?').get(id).role,'SUPER_ADMIN','raised again');
  // With a SUPER_ADMIN present, the bootstrap leaves a chosen role alone.
  const other='u-second';app.db.prepare("INSERT INTO users(id,role,email,password_hash,display_name,created_at) VALUES(?,'ADMIN','b@x.test','h','B','t')").run(other);
  app.db.prepare("INSERT INTO staff_roles(user_id,role,granted_by,granted_at) VALUES(?,'SUPER_ADMIN','t','t')").run(other);
  app.db.prepare("UPDATE staff_roles SET role='ADMIN' WHERE user_id=?").run(id);app.close();
  app=createApp({database:file,secureCookies:false,adminEmail:'admin@x.test',adminPassword:ADMIN_PW});
  assert.equal(app.db.prepare('SELECT role FROM staff_roles WHERE user_id=?').get(id).role,'ADMIN','not overridden while another SUPER_ADMIN exists');
  app.close();
 }finally{rmSync(dir,{recursive:true,force:true})}
});
