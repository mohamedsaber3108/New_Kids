// VP-23 (step 14): new questions in a mission keep what a child finished and start a half-finished one again, once.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from '../server/app.mjs';
import {getMission} from '../server/engines/activities/runtime.mjs';
import {RESTARTED, finishedMissions, settleNewVersions} from '../server/engines/finished-missions.mjs';

test('a new version of a mission: finished stays finished, half-finished starts again, and it runs once', () => {
  const app = createApp({database: ':memory:', secureCookies: false, publicOrigin: ''}), {db} = app, at = '2026-12-25T08:00:00.000Z';
  try {
    const mission = getMission('math.L01.s1-learn-1');
    assert.equal(mission.version, 2);
    db.prepare("INSERT INTO users(id,email,password_hash,display_name,role,created_at) VALUES('g','g@example.test','x','G','GUARDIAN',?)").run(at);
    for (const id of ['done', 'half']) db.prepare('INSERT INTO learners(id,guardian_id,nickname,age_band,created_at) VALUES(?,?,?,?,?)').run(id, 'g', id, '7-9', at);
    const row = db.prepare("INSERT INTO mission_step_progress VALUES(?,?,?,'{}',?,0,1,?)");
    for (const n of [1, 2]) { row.run('done', mission.id, n, 1, at); row.run('half', mission.id, n, 1, at); } // the old version was shorter than the new one
    db.prepare("INSERT INTO learning_events(id,learner_id,at,verb,object_type,object_id,skill_ids,source,dedupe_key) VALUES('e','done',?,'completed','mission',?,'[]','mission_v2','k')").run(at, mission.id);
    db.prepare('DELETE FROM mission_content_versions').run();
    assert.ok(settleNewVersions(db, [mission], at) === 1);
    assert.deepEqual(finishedMissions(db, 'done').map(m => m.missionId), [mission.id]);
    assert.equal(finishedMissions(db, 'half').length, 0);
    assert.deepEqual(db.prepare("SELECT step FROM mission_step_progress WHERE learner_id='half'").all().map(r => r.step), [RESTARTED]);
    row.run('half', mission.id, 1, 1, at);
    assert.equal(settleNewVersions(db, [mission], at), 0, 'the same version is settled once');
    assert.equal(db.prepare("SELECT count(*) AS n FROM mission_step_progress WHERE learner_id='half'").get().n, 2);
  } finally { app.db.close(); }
});
