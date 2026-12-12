// Release check (T-release): can this version's migrations run on a copy of the live database without losing anything?
//   node server/upgrade-check.mjs /path/to/backup.sqlite
// It never touches the file it is given. It copies it, runs every pending migration on the copy, and then checks that
// every table, every column and every row that was there before is still there, and that the integrity and foreign
// key checks pass. Exit 0 = safe to deploy. Exit 1 = do not deploy. It prints counts only, never row data.
import {copyFileSync, mkdtempSync, rmSync, existsSync, statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';
import {runMigrations, migrations as shipped} from './migrate.mjs';

const q = name => '"' + name.replace(/"/g, '""') + '"';

function snapshot(db) {
  const tables = {};
  for (const {name} of db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all()) {
    tables[name] = {
      columns: db.prepare(`PRAGMA table_info(${q(name)})`).all().map(c => c.name),
      rows: db.prepare(`SELECT count(*) AS n FROM ${q(name)}`).get().n,
    };
  }
  return tables;
}

/** Returns {ok, problems, applied, before, after}. `migrations` can be replaced by a test. */
export function checkUpgrade(file, {migrations = shipped} = {}) {
  if (!existsSync(file) || !statSync(file).isFile()) return {ok: false, problems: ['database file not found: ' + file], applied: [], before: {}, after: {}};
  const dir = mkdtempSync(join(tmpdir(), 'usam-upgrade-'));
  const copy = join(dir, 'copy.sqlite');
  const problems = [];
  let before = {}, after = {}, applied = [];
  try {
    copyFileSync(file, copy);
    let db;
    try { db = new DatabaseSync(copy); db.prepare('SELECT count(*) FROM sqlite_master').get(); } catch (err) {
      return {ok: false, problems: ['the file is not a readable SQLite database: ' + err.message], applied: [], before: {}, after: {}};
    }
    try {
      db.exec('PRAGMA foreign_keys=ON');
      const check = db.prepare('PRAGMA integrity_check').all();
      if (check.length !== 1 || check[0].integrity_check !== 'ok') problems.push('the database copy fails its own integrity check before the upgrade');
      before = snapshot(db);
      try {
        // The shipped list is used by default; a test passes its own list through the same runner.
        applied = migrations === shipped ? runMigrations(db) : runWith(db, migrations);
      } catch (err) {
        problems.push('a migration failed: ' + err.message);
      }
      after = snapshot(db);
      for (const [table, was] of Object.entries(before)) {
        const now = after[table];
        if (!now) { problems.push(`table ${table} is gone after the upgrade`); continue; }
        for (const col of was.columns) if (!now.columns.includes(col)) problems.push(`column ${table}.${col} is gone after the upgrade`);
        if (now.rows < was.rows) problems.push(`table ${table} lost rows: ${was.rows} -> ${now.rows}`);
      }
      const after2 = db.prepare('PRAGMA integrity_check').all();
      if (after2.length !== 1 || after2[0].integrity_check !== 'ok') problems.push('integrity check fails after the upgrade');
      const fk = db.prepare('PRAGMA foreign_key_check').all();
      if (fk.length) problems.push(`${fk.length} foreign key problem(s) after the upgrade`);
    } finally {
      db.close();
    }
  } finally {
    rmSync(dir, {recursive: true, force: true});
  }
  return {ok: problems.length === 0, problems, applied, before, after};
}

// Same loop as runMigrations for a test list (version order, one transaction each, recorded in schema_migrations).
function runWith(db, list) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations(version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)');
  const done = new Set(db.prepare('SELECT version FROM schema_migrations').all().map(r => r.version));
  const applied = [];
  for (const m of [...list].sort((a, b) => a.version - b.version)) {
    if (done.has(m.version)) continue;
    db.exec('BEGIN');
    try {
      m.up(db);
      db.prepare('INSERT INTO schema_migrations(version,name,applied_at) VALUES(?,?,?)').run(m.version, m.name, new Date().toISOString());
      db.exec('COMMIT');
      applied.push(m.version);
    } catch (err) {
      db.exec('ROLLBACK');
      throw new Error(`migration ${m.version} (${m.name}) failed: ${err.message}`);
    }
  }
  return applied;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const file = process.argv[2];
  if (!file) { console.error('usage: node server/upgrade-check.mjs <database file>'); process.exit(2); }
  const r = checkUpgrade(file);
  const tables = Object.keys(r.before).length;
  const rows = Object.values(r.before).reduce((n, t) => n + t.rows, 0);
  console.log(`upgrade-check: ${tables} tables and ${rows} rows before; migrations applied on the copy: ${r.applied.length ? r.applied.join(', ') : 'none'}`);
  if (r.ok) console.log('upgrade-check: OK (nothing lost, integrity and foreign keys pass)');
  else { for (const p of r.problems) console.log('upgrade-check: PROBLEM: ' + p); console.log('upgrade-check: FAILED. Do not deploy.'); }
  process.exit(r.ok ? 0 : 1);
}
