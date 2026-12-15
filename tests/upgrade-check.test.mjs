// Release check: migrations run on a copy of a live-like database and nothing is lost.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,readFileSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {openDatabase} from '../server/db.mjs';
import {migrations,rollbackMigration} from '../server/migrate.mjs';
import {checkUpgrade} from '../server/upgrade-check.mjs';

const sha=file=>createHash('sha256').update(readFileSync(file)).digest('hex');

// A database as it was at migration 7 (before T001 to T004), with some rows in it.
function oldDatabase(dir){
 const file=join(dir,'old.sqlite');
 const db=openDatabase(file);
 try{
  for(const v of [11,10,9,8])assert.equal(rollbackMigration(db,v),true);
  db.prepare('INSERT INTO users(id,role,email,password_hash,display_name,created_at) VALUES(?,?,?,?,?,?)').run('g1','GUARDIAN','g@example.test','h','G','2026-01-01');
  db.prepare("INSERT INTO learners(id,guardian_id,nickname,age_band,age_year,created_at) VALUES('k1','g1','Kid','7-9',8,'2026-01-01')").run();
  db.prepare("INSERT INTO learners(id,guardian_id,nickname,age_band,created_at) VALUES('k2','g1','Kid2','13-15','2026-01-01')").run();
  db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
 }finally{db.close()}
 return file;
}

test('upgrade check: this version migrates an old database, loses nothing, and leaves the file alone',()=>{
 const dir=mkdtempSync(join(tmpdir(),'usam-upg-test-'));
 try{
  const file=oldDatabase(dir);
  const before=sha(file);
  const r=checkUpgrade(file);
  assert.deepEqual(r.problems,[]);assert.equal(r.ok,true);
  // the copy is rolled back to 7 by undoing 11 to 8; undoing 9 also forgets 15 (it changes 9's table, T010), so 15 runs again
  assert.deepEqual(r.applied,[8,9,10,11,15],'the rolled back migrations ran on the copy');
  assert.equal(r.before.learners.rows,2);assert.equal(r.after.learners.rows,2);
  assert.ok(!('learning_events' in r.before)&&'learning_events' in r.after&&'levels' in r.after&&'skills' in r.after);
  assert.ok(r.after.learners.columns.includes('experience_band')&&r.after.learners.columns.includes('band_override'));
  for(const t of Object.keys(r.before))assert.ok(r.after[t].rows>=r.before[t].rows,t+' kept its rows');
  assert.equal(sha(file),before,'the original file is byte for byte unchanged');
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test('upgrade check: a database that is already current has nothing to apply',()=>{
 const dir=mkdtempSync(join(tmpdir(),'usam-upg-test-'));
 try{
  const file=join(dir,'now.sqlite');
  openDatabase(file).close();
  const r=checkUpgrade(file);
  assert.equal(r.ok,true);assert.deepEqual(r.applied,[]);
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test('upgrade check: refuses a migration that drops a column, a table, or rows, or fails',()=>{
 const dir=mkdtempSync(join(tmpdir(),'usam-upg-test-'));
 try{
  const file=oldDatabase(dir);
  const base=[...migrations];
  const run=extra=>checkUpgrade(file,{migrations:[...base,extra]});
  let r=run({version:99,name:'drop_column',up(db){db.exec('ALTER TABLE learners DROP COLUMN nickname')}});
  assert.equal(r.ok,false);assert.ok(r.problems.some(p=>/column learners\.nickname is gone/.test(p)),r.problems.join('|'));
  r=run({version:99,name:'drop_table',up(db){db.exec('DROP TABLE audit')}});
  assert.equal(r.ok,false);assert.ok(r.problems.some(p=>/table audit is gone/.test(p)));
  r=run({version:99,name:'delete_rows',up(db){db.exec('DELETE FROM learners')}});
  assert.equal(r.ok,false);assert.ok(r.problems.some(p=>/learners lost rows: 2 -> 0/.test(p)));
  r=run({version:99,name:'breaks',up(){throw new Error('boom')}});
  assert.equal(r.ok,false);assert.ok(r.problems.some(p=>/migration 99 \(breaks\) failed: boom/.test(p)));
  r=run({version:99,name:'fk',up(db){db.exec('PRAGMA foreign_keys=OFF');db.prepare("INSERT INTO learners(id,guardian_id,nickname,age_band,created_at) VALUES('x','nobody','Bad','7-9','t')").run()}});
  assert.equal(r.ok,false);assert.ok(r.problems.some(p=>/foreign key/i.test(p)));
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test('upgrade check: a missing file and a file that is not a database are refused',()=>{
 const dir=mkdtempSync(join(tmpdir(),'usam-upg-test-'));
 try{
  assert.equal(checkUpgrade(join(dir,'none.sqlite')).ok,false);
  const junk=join(dir,'junk.sqlite');writeFileSync(junk,'this is not a database '.repeat(50));
  const r=checkUpgrade(junk);
  assert.equal(r.ok,false);assert.ok(r.problems[0].includes('not a readable SQLite database'),r.problems.join('|'));
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test('upgrade check: the command line exits 0 for a good file, 1 for a bad one, 2 without an argument',()=>{
 const dir=mkdtempSync(join(tmpdir(),'usam-upg-test-'));
 try{
  const file=oldDatabase(dir);
  const run=(...args)=>{try{return {code:0,out:execFileSync(process.execPath,['server/upgrade-check.mjs',...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']})}}catch(e){return {code:e.status,out:String(e.stdout)+String(e.stderr)}}};
  const good=run(file);
  assert.equal(good.code,0);assert.match(good.out,/migrations applied on the copy: 8, 9, 10, 11/);assert.match(good.out,/upgrade-check: OK/);
  assert.ok(!/@example\.test|Kid/.test(good.out),'counts only, never row data');
  assert.equal(run(join(dir,'none.sqlite')).code,1);
  assert.equal(run().code,2);
 }finally{rmSync(dir,{recursive:true,force:true})}
});
