// ADM-02 step 1: migration 7 widens the users.role CHECK in place. Up, down, up on a copy of a
// seeded database must keep every row of every table identical (counts and checksums).
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync,copyFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {openDatabase} from '../server/db.mjs';
import {runMigrations,rollbackMigration,migrations,migrationStatus,USERS_ROLE_CHECK_OLD,USERS_ROLE_CHECK_NEW} from '../server/migrate.mjs';

const usersSql=db=>db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='users'").get().sql;
function snapshot(db){
 const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name<>'schema_migrations' ORDER BY name").all().map(r=>r.name);
 const out={};
 for(const name of tables){
  const rows=db.prepare(`SELECT rowid AS _rowid,* FROM "${name}" ORDER BY rowid`).all().map(r=>({...r}));
  out[name]={count:rows.length,sum:createHash('sha256').update(JSON.stringify(rows)).digest('hex')};
 }
 return out;
}
function seed(db){
 const at='2026-12-04T10:00:00.000Z';
 const u=db.prepare('INSERT INTO users(id,role,email,password_hash,display_name,guardian_approved_at,created_at,email_verified_at) VALUES(?,?,?,?,?,?,?,?)');
 u.run('g1','GUARDIAN','g1@example.test','hash-1','Parent One',at,at,at);
 u.run('g2','GUARDIAN','g2@example.test','hash-2','Parent Two',null,at,null);
 u.run('m1','MODERATOR','m1@example.test','hash-3','Mod',null,at,at);
 u.run('a1','ADMIN','a1@example.test','hash-4','Admin',null,at,at);
 const l=db.prepare('INSERT INTO learners(id,guardian_id,nickname,age_band,age_year,created_at) VALUES(?,?,?,?,?,?)');
 l.run('l1','g1','Star','10-12',11,at);l.run('l2','g1','Moon','7-9',8,at);l.run('l3','g2','Sun','13-15',14,at);
 db.prepare('INSERT INTO sessions VALUES(?,?,?,?,?)').run('tok-1','g1',null,Date.now()+3600000,at);
 db.prepare("INSERT INTO audit VALUES('au1','a1','GUARDIAN_APPROVED','user','g1',?)").run(at);
}
function seededCopy(){
 const dir=mkdtempSync(join(tmpdir(),'usam-m7-')),file=join(dir,'seed.db');
 const db=openDatabase(file);
 assert.equal(rollbackMigration(db,7),true,'start the seed at version 6');
 seed(db);
 db.exec('PRAGMA wal_checkpoint(TRUNCATE)');db.close();
 const copy=join(dir,'copy.db');copyFileSync(file,copy);
 return {dir,copy};
}

test('up, down, up on a copy of a seeded database keeps every row identical',()=>{
 const {dir,copy}=seededCopy();
 try{
  const db=openDatabase(copy);// openDatabase runs pending migrations: this is the up step
  try{
   assert.ok(migrationStatus(db).find(m=>m.version===7).applied);
   const afterUp=snapshot(db);
   assert.ok(usersSql(db).includes(USERS_ROLE_CHECK_NEW));
   assert.equal(afterUp.users.count,4);assert.equal(afterUp.learners.count,3);
   assert.equal(rollbackMigration(db,7),true);
   assert.ok(usersSql(db).includes(USERS_ROLE_CHECK_OLD)&&!usersSql(db).includes('SUPPORT'));
   assert.deepEqual(snapshot(db),afterUp,'down keeps every row');
   assert.deepEqual(runMigrations(db),[7]);
   assert.deepEqual(snapshot(db),afterUp,'up again keeps every row');
   assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check,'ok');
   assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
   assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys,1,'foreign keys stay on');
  }finally{db.close()}
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test('the rows before the migration equal the rows after it (seed vs migrated copy)',()=>{
 const {dir,copy}=seededCopy();
 try{
  // Read the copy at version 6 without running migrations, then migrate it.
  const db=openDatabase(copy);
  try{
   assert.equal(rollbackMigration(db,7),true);
   const v6=snapshot(db);
   runMigrations(db);
   assert.deepEqual(snapshot(db),v6);
  }finally{db.close()}
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test('the wide CHECK accepts the staff roles and still refuses anything else',()=>{
 const db=openDatabase(':memory:');
 try{
  const u=db.prepare("INSERT INTO users(id,role,email,password_hash,display_name,created_at) VALUES(?,?,?,?,?,'2026-12-04')");
  for(const role of ['SUPER_ADMIN','CONTENT_EDITOR','SAFETY_MODERATOR','SUPPORT'])u.run('x-'+role,role,role+'@example.test','h','X');
  assert.throws(()=>u.run('bad','ROOT','root@example.test','h','X'),/CHECK constraint failed/);
 }finally{db.close()}
});

test('down refuses and changes nothing while a user holds a new role',()=>{
 const db=openDatabase(':memory:');
 try{
  db.prepare("INSERT INTO users(id,role,email,password_hash,display_name,created_at) VALUES('s1','SUPPORT','s@example.test','h','S','2026-12-04')").run();
  const before=snapshot(db),sql=usersSql(db);
  assert.throws(()=>rollbackMigration(db,7),/hold a role the old CHECK does not allow/);
  assert.deepEqual(snapshot(db),before);assert.equal(usersSql(db),sql);
  assert.ok(migrationStatus(db).find(m=>m.version===7).applied,'still applied');
 }finally{db.close()}
});

test('idempotent: running the up step again changes nothing',()=>{
 const db=openDatabase(':memory:');
 try{
  const sql=usersSql(db),m7=migrations.find(m=>m.version===7);
  db.exec('BEGIN');m7.up(db);db.exec('COMMIT');
  assert.equal(usersSql(db),sql);
  assert.equal(sql.split(USERS_ROLE_CHECK_NEW).length,2,'exactly one role CHECK');
 }finally{db.close()}
});

test('a failure inside the migration transaction leaves the schema exactly as it was',()=>{
 const db=openDatabase(':memory:');
 try{
  assert.equal(rollbackMigration(db,7),true);
  const before=usersSql(db),m7=migrations.find(m=>m.version===7);
  db.exec('BEGIN');m7.up(db);
  assert.ok(usersSql(db).includes(USERS_ROLE_CHECK_NEW),'edited inside the transaction');
  db.exec('ROLLBACK');// what the runner does when a later step throws
  assert.equal(usersSql(db),before,'rollback restores the old definition');
  assert.throws(()=>db.prepare("INSERT INTO users(id,role,email,password_hash,display_name,created_at) VALUES('s','SUPPORT','s@x.test','h','S','t')").run(),/CHECK constraint failed/);
 }finally{db.close()}
});

test('only the users definition changes; every other schema object is untouched',()=>{
 const db=openDatabase(':memory:');
 try{
  assert.equal(rollbackMigration(db,7),true);
  const others=()=>db.prepare("SELECT type,name,tbl_name,sql FROM sqlite_master WHERE NOT (type='table' AND name='users') ORDER BY type,name").all().map(r=>({...r}));
  const before=others();
  runMigrations(db);
  assert.deepEqual(others(),before);
 }finally{db.close()}
});
