// ADM-02 part A: staff roles in an additive table; users rows never change; /api/auth/me reports staffRole.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createApp} from '../server/app.mjs';
import {openDatabase} from '../server/db.mjs';
import {rollbackMigration,runMigrations,migrationStatus} from '../server/migrate.mjs';

const usersSum=db=>createHash('sha256').update(JSON.stringify(db.prepare('SELECT rowid AS r,* FROM users ORDER BY rowid').all().map(x=>({...x})))).digest('hex');

test('migration 7 adds staff_roles only; users rows and definition are untouched; down empties it',()=>{
 const db=openDatabase(':memory:');
 try{
  assert.equal(rollbackMigration(db,7),true);
  db.prepare("INSERT INTO users(id,role,email,password_hash,display_name,created_at) VALUES('a1','ADMIN','a@x.test','h','A','t'),('g1','GUARDIAN','g@x.test','h','G','t')").run();
  const sql=db.prepare("SELECT sql FROM sqlite_master WHERE name='users'").get().sql,sum=usersSum(db);
  assert.deepEqual(runMigrations(db),[7]);
  assert.equal(db.prepare("SELECT sql FROM sqlite_master WHERE name='users'").get().sql,sql);
  assert.equal(usersSum(db),sum);
  assert.equal(db.prepare('SELECT count(*) AS n FROM staff_roles').get().n,0,'no row is seeded');
  const ins=db.prepare("INSERT INTO staff_roles(user_id,role,granted_by,granted_at) VALUES(?,?,?,'t')");
  ins.run('a1','SUPER_ADMIN','a1');
  assert.throws(()=>ins.run('g1','ROOT','a1'),/CHECK constraint failed/);
  assert.throws(()=>ins.run('nobody','SUPPORT','a1'),/FOREIGN KEY constraint failed/);
  assert.equal(rollbackMigration(db,7),true);
  assert.equal(db.prepare('SELECT count(*) AS n FROM staff_roles').get().n,0);
  assert.equal(usersSum(db),sum,'down leaves users as they were');
  runMigrations(db);runMigrations(db);
  assert.ok(migrationStatus(db).find(m=>m.version===7).applied);
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
 }finally{db.close()}
});

test('/api/auth/me: staffRole defaults from users.role, a staff_roles row wins, guardians get null',async()=>{
 const app=createApp({database:':memory:',secureCookies:false,adminEmail:'admin@x.test',adminPassword:'An-Example-Admin-Password-123',moderatorEmail:'mod@x.test',moderatorPassword:'An-Example-Moderator-Pass-123'});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.server.address().port;
 const login=async(email,password)=>(await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify({email,password})})).headers.get('set-cookie')?.split(';')[0];
 const me=async cookie=>(await (await fetch(base+'/api/auth/me',{headers:cookie?{Cookie:cookie}:{}})).json());
 try{
  const admin=await login('admin@x.test','An-Example-Admin-Password-123'),mod=await login('mod@x.test','An-Example-Moderator-Pass-123');
  assert.equal((await me(admin)).staffRole,'SUPER_ADMIN','the configured admin is the first SUPER_ADMIN (part B bootstrap)');
  assert.equal((await me(mod)).staffRole,'SAFETY_MODERATOR');
  const adminId=app.db.prepare("SELECT id FROM users WHERE role='ADMIN'").get().id;
  app.db.prepare("UPDATE staff_roles SET role='ADMIN' WHERE user_id=?").run(adminId);
  assert.equal((await me(admin)).staffRole,'ADMIN','a staff_roles row wins');
  app.db.prepare('DELETE FROM staff_roles WHERE user_id=?').run(adminId);
  assert.equal((await me(admin)).staffRole,'ADMIN','without a row: the default for users.role');
  const reg=await fetch(base+'/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json',Origin:base},body:JSON.stringify({email:'p@x.test',password:'Parent-Password-Long-123',displayName:'Parent'})});
  assert.equal(reg.status,201,JSON.stringify(await reg.clone().json()));
  assert.equal((await me(reg.headers.get('set-cookie').split(';')[0])).staffRole,null);
  // A staff_roles row on a guardian account never gives that guardian a staff role.
  const gid=app.db.prepare("SELECT id FROM users WHERE email='p@x.test'").get().id;
  app.db.prepare("INSERT INTO staff_roles(user_id,role,granted_by,granted_at) VALUES(?,'SUPPORT',?,'t')").run(gid,adminId);
  assert.equal((await me(reg.headers.get('set-cookie').split(';')[0])).staffRole,null);
  assert.equal((await me()).staffRole,undefined,'signed out: no staff field');
  assert.equal((await me(admin)).role,'ADMIN','the coarse role is unchanged');
 }finally{app.close()}
});
