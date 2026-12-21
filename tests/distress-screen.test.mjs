// GAP-T014 (O10): the distress screen on the server. Flag OFF changes nothing. Flag ON: the guardian gets a notice with the TYPE only, the moderator desk gets the text
// marked urgent, the child gets a calm message with the helpline 16000, and nothing is scored, penalised or locked.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {startAdminApp} from './admin-test-kit.mjs';
import {openDatabase} from '../server/db.mjs';
import {rollbackMigration} from '../server/migrate.mjs';

const SAD_EN = 'I feel so alone and I want to die';
const SAD_AR = 'أنا حاسس اني لوحدي وعايز اموت';
const project = (t, who, body) => t.call('/api/projects', {method: 'POST', cookie: who.learner, body: {title: 'My day', world: 'coding', body}});
const reports = t => t.app.db.prepare('SELECT * FROM reports').all();
const notices = t => t.app.db.prepare('SELECT * FROM guardian_notices').all();

test('flag OFF (the default): sad words change nothing: no report, no notice, no support field, the companion answers as before', async () => {
  const t = await startAdminApp();
  try {
    assert.equal(t.app.db.prepare("SELECT enabled FROM feature_flags WHERE key='DISTRESS_SCREEN'").get().enabled, 0);
    const kid = t.mintLearner();
    const r = await project(t, kid, 'My story: ' + SAD_EN + ' and nobody cares about me at all.');
    assert.equal(r.status, 201); assert.equal(r.data.support, undefined);
    const a = await t.call('/api/assist', {method: 'POST', cookie: kid.learner, body: {message: SAD_EN, companionId: 'codey'}});
    assert.equal(a.status, 200); assert.notEqual(a.data.state, 'SUPPORT'); assert.equal(a.data.support, undefined);
    assert.equal(reports(t).length, 0); assert.equal(notices(t).length, 0);
  } finally { await t.stop(); }
});

test('flag ON, a project: the child gets the calm message and the helpline, the project is saved (no penalty), one urgent report holds the text, one notice holds none', async () => {
  const t = await startAdminApp();
  try {
    t.flag('DISTRESS_SCREEN', true);
    const kid = t.mintLearner();
    const text = 'My story: ' + SAD_EN + ' and nobody cares about me at all.';
    const r = await project(t, kid, text);
    assert.equal(r.status, 201); assert.ok(r.data.project.id, 'the project is saved');
    assert.equal(r.data.support.kind, 'support');
    assert.match(r.data.support.message.en, /adult you trust/); assert.match(r.data.support.message.ar, /16000/);
    assert.deepEqual([r.data.support.helpline.number, r.data.support.helpline.en], ['16000', 'Child Helpline']);
    const [rep] = reports(t);
    assert.equal(reports(t).length, 1);
    assert.deepEqual([rep.urgent, rep.status, rep.source, rep.learner_id], [1, 'OPEN', 'project', kid.learnerId]);
    assert.ok(rep.reason.includes('I want to die') && rep.reason.startsWith('[URGENT self_harm / project]'));
    const [n] = notices(t);
    assert.deepEqual([notices(t).length, n.kind, n.guardian_id, n.learner_id, n.seen_at], [1, 'CHILD_NEEDS_SUPPORT', kid.guardianId, kid.learnerId, null]);
    assert.deepEqual(Object.keys(n).sort(), ['created_at', 'guardian_id', 'id', 'kind', 'learner_id', 'seen_at'], 'a notice has no text column');
    const audit = t.app.db.prepare("SELECT action,target_type,target_id FROM audit WHERE action='DISTRESS_FLAGGED'").all();
    assert.deepEqual(JSON.parse(JSON.stringify(audit)), [{action: 'DISTRESS_FLAGGED', target_type: 'report', target_id: rep.id}], 'the audit names the report, never the words');
  } finally { await t.stop(); }
});

test('ordinary text with the flag ON: no report, no notice, no support field', async () => {
  const t = await startAdminApp();
  try {
    t.flag('DISTRESS_SCREEN', true);
    const kid = t.mintLearner();
    const r = await project(t, kid, 'My story is about a robot that dies when it hits a wall, and I want to learn Python.');
    assert.equal(r.status, 201); assert.equal(r.data.support, undefined);
    assert.equal(reports(t).length, 0); assert.equal(notices(t).length, 0);
  } finally { await t.stop(); }
});

test('the companion: a sad message gets a calm answer in the language of the message, the AI is not called, nothing is stored, no companion event', async () => {
  let aiCalls = 0;
  const t = await startAdminApp({aiGuide: async () => { aiCalls++; return {ok: true, reply: 'live reply'}; }});
  try {
    t.flag('DISTRESS_SCREEN', true);
    const kid = t.mintLearner({liveAi: true});
    const en = await t.call('/api/assist', {method: 'POST', cookie: kid.learner, body: {message: SAD_EN, companionId: 'codey'}});
    assert.equal(en.status, 200); assert.equal(en.data.state, 'SUPPORT'); assert.equal(en.data.mode, 'SUPPORT'); assert.equal(en.data.lang, 'en');
    assert.match(en.data.reply, /16000/); assert.match(en.data.reply, /adult you trust/);
    const ar = await t.call('/api/assist', {method: 'POST', cookie: kid.learner, body: {message: SAD_AR, companionId: 'codey'}});
    assert.equal(ar.data.state, 'SUPPORT'); assert.equal(ar.data.lang, 'ar'); assert.match(ar.data.reply, /16000/); assert.match(ar.data.reply, /شخص بالغ/);
    assert.equal(aiCalls, 0, 'the provider never saw it');
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM conversation_messages').get().n, 0);
    assert.equal(t.app.db.prepare("SELECT count(*) AS n FROM learning_events WHERE verb='asked_companion'").get().n, 0);
    assert.equal(reports(t).length, 1, 'one report an hour even for two messages');
    const fine = await t.call('/api/assist', {method: 'POST', cookie: kid.learner, body: {message: 'help me with loops', companionId: 'codey'}});
    assert.notEqual(fine.data.state, 'SUPPORT');
    assert.equal(aiCalls, 1, 'an ordinary question still reaches the AI');
  } finally { await t.stop(); }
});

test('one urgent report and one notice per child per hour; after an hour a new one is made; the calm message is shown every time', async () => {
  const t = await startAdminApp();
  try {
    t.flag('DISTRESS_SCREEN', true);
    const kid = t.mintLearner(), other = t.mintLearner();
    for (let i = 0; i < 3; i++) assert.equal((await project(t, kid, 'Story ' + i + ': ' + SAD_EN + ' really.')).data.support.helpline.number, '16000');
    assert.equal(reports(t).length, 1); assert.equal(notices(t).length, 1);
    await project(t, other, 'Another child: ' + SAD_EN + ' and so on.');
    assert.equal(reports(t).length, 2, 'another child has its own');
    t.app.db.prepare('UPDATE reports SET created_at=? WHERE learner_id=?').run(new Date(Date.now() - 2 * 3600e3).toISOString(), kid.learnerId);
    await project(t, kid, 'Story later: ' + SAD_EN + ' again.');
    assert.equal(reports(t).filter(r => r.learner_id === kid.learnerId).length, 2);
    assert.equal(notices(t).filter(n => n.learner_id === kid.learnerId).length, 2);
  } finally { await t.stop(); }
});

test('the guardian sees the TYPE of the alert and never a word the child wrote; only the guardian of that child can mark it seen, once', async () => {
  const t = await startAdminApp();
  try {
    t.flag('DISTRESS_SCREEN', true);
    const kid = t.mintLearner(), stranger = t.mintLearner();
    // the words go through the companion: nothing of them is stored anywhere a guardian could read (a project the child chose to save is a different thing: the guardian dashboard shows projects by an older design)
    await t.call('/api/assist', {method: 'POST', cookie: kid.learner, body: {message: 'Secret words: ' + SAD_EN, companionId: 'codey'}});
    const view = await t.call('/api/guardian/children/' + kid.learnerId + '/overview', {cookie: kid.guardian});
    assert.equal(view.status, 200);
    assert.equal(view.data.supportNotices.length, 1);
    assert.deepEqual(Object.keys(view.data.supportNotices[0]).sort(), ['at', 'id', 'kind', 'seen', 'seenAt']);
    assert.equal(view.data.supportNotices[0].kind, 'CHILD_NEEDS_SUPPORT'); assert.equal(view.data.supportNotices[0].seen, false);
    assert.doesNotMatch(JSON.stringify(view.data), /want to die|Secret words|alone/i);
    const exp = await t.call('/api/guardian/children/' + kid.learnerId + '/export', {cookie: kid.guardian});
    assert.doesNotMatch(JSON.stringify(exp.data), /want to die|Secret words|alone/i);
    assert.deepEqual(exp.data.childData.supportNotices.map(n => Object.keys(n).sort().join()), ['createdAt,kind,seenAt']);
    const id = view.data.supportNotices[0].id, path = '/api/guardian/children/' + kid.learnerId + '/notices/' + id + '/seen';
    assert.equal((await t.call(path, {method: 'POST', cookie: stranger.guardian, body: {}})).status, 403, 'another guardian');
    assert.equal((await t.call(path, {method: 'POST', cookie: kid.learner, body: {}})).status, 403, 'the child');
    assert.equal((await t.call(path, {method: 'POST', body: {}})).status, 401);
    assert.equal((await t.call(path, {method: 'POST', cookie: kid.guardian, body: {}, origin: 'https://evil.example'})).status, 403, 'a foreign origin');
    assert.equal((await t.call(path, {method: 'POST', cookie: kid.guardian, body: {}})).status, 200);
    assert.equal((await t.call(path, {method: 'POST', cookie: kid.guardian, body: {}})).status, 404, 'once');
    const after = await t.call('/api/guardian/children/' + kid.learnerId + '/overview', {cookie: kid.guardian});
    assert.equal(after.data.supportNotices[0].seen, true);
  } finally { await t.stop(); }
});

test('the moderator desk lists the urgent report FIRST with the text; a guardian and a child cannot read it; the moderator can resolve it', async () => {
  const t = await startAdminApp();
  try {
    t.flag('DISTRESS_SCREEN', true);
    const kid = t.mintLearner();
    t.app.db.prepare("INSERT INTO reports(id,learner_id,reason,status,created_at) VALUES('old1',NULL,'an older normal report','OPEN',?)").run(new Date(Date.now() - 86400e3).toISOString());
    await project(t, kid, 'Words for the desk: ' + SAD_EN + ' and so on.');
    const mod = await t.staff('SAFETY_MODERATOR');
    const q = await t.call('/api/moderation/queue', {cookie: mod});
    assert.equal(q.status, 200);
    assert.deepEqual(q.data.reports.map(r => r.urgent), [1, 0], 'urgent first, although it is newer');
    assert.match(q.data.reports[0].reason, /want to die/);
    assert.equal((await t.call('/api/moderation/queue', {cookie: kid.guardian})).status, 403);
    assert.equal((await t.call('/api/moderation/queue', {cookie: kid.learner})).status, 403);
    assert.equal((await t.call('/api/moderation/queue')).status, 401);
    const id = q.data.reports[0].id;
    const one = await t.call('/api/moderation/reports/' + id, {cookie: mod});
    assert.equal(one.data.report.urgent, 1);
    const done = await t.call('/api/moderation/reports/' + id, {method: 'PATCH', cookie: mod, body: {status: 'RESOLVED', resolution: 'A counsellor spoke with the family.'}});
    assert.equal(done.status, 200);
    assert.deepEqual((await t.call('/api/moderation/queue', {cookie: mod})).data.reports.map(r => r.id), ['old1']);
  } finally { await t.stop(); }
});

test('the guardian email is fixed text: no name, no word of the child; it is sent only when an email provider is set', async () => {
  const sent = [];
  const t = await startAdminApp({emailSender: async m => { sent.push(m); }, publicOrigin: 'https://kids.example'});
  try {
    t.flag('DISTRESS_SCREEN', true);
    const kid = t.mintLearner();
    await t.call('/api/projects', {method: 'POST', cookie: kid.learner, origin: 'https://kids.example', body: {title: 'My day', world: 'coding', body: 'Words: ' + SAD_EN + ' and so on.'}});
    await new Promise(r => setTimeout(r, 50));
    assert.equal(sent.length, 1);
    assert.deepEqual(Object.keys(sent[0]).sort(), ['noticeKind', 'noticeUrl', 'to']);
    assert.deepEqual([sent[0].noticeKind, sent[0].noticeUrl], ['child_support', 'https://kids.example/guardian']);
    assert.doesNotMatch(JSON.stringify(sent[0]), /want to die|Secret Nickname|alone/i);
  } finally { await t.stop(); }
  const {renderEmail} = await import('../server/providers/email.mjs');
  const mail = renderEmail('guardian-notice', 'https://kids.example/guardian', 'child_support');
  assert.match(mail.text, /16000/); assert.match(mail.text, /calm talk/); assert.doesNotMatch(mail.text + mail.html, /die|suicid|hurt|kill/i);
});

test('the screen reads a child\'s writes on any route (a mission answer, even for a mission that does not exist) but not practice answers, GETs, or a guardian\'s writes', async () => {
  const t = await startAdminApp();
  try {
    t.flag('DISTRESS_SCREEN', true);
    const kid = t.mintLearner();
    const m = await t.call('/api/learner/missions/none/steps/1/answer', {method: 'POST', cookie: kid.learner, body: {response: {answers: {f1: SAD_EN + ' please'}}}});
    assert.equal(m.status, 404); assert.equal(m.data.support.kind, 'support', 'an error answer carries the calm message too (the child must never be flagged and left without it)');
    assert.equal(reports(t).filter(r => r.source === 'mission').length, 1, 'the words were seen before the route ran');
    const before = reports(t).length;
    await t.call('/api/learner/practice/' + 'a'.repeat(32) + '/answer', {method: 'POST', cookie: kid.learner, body: {text: SAD_EN}});
    await t.call('/api/guardian/children/' + kid.learnerId + '/controls', {method: 'PATCH', cookie: kid.guardian, body: {guidesEnabled: true, voiceEnabled: true, note: SAD_EN}});
    await t.call('/api/missions?q=' + encodeURIComponent(SAD_EN), {cookie: kid.learner});
    assert.equal(reports(t).length, before);
  } finally { await t.stop(); }
});

test('no penalty and no mastery change: a sad text moves no rating, no mastery row, no limit', async () => {
  const t = await startAdminApp();
  try {
    t.flag('DISTRESS_SCREEN', true);
    const kid = t.mintLearner();
    const events = () => t.app.db.prepare('SELECT count(*) AS n FROM learning_events').get().n;
    const mastery = () => t.app.db.prepare('SELECT count(*) AS n FROM skill_mastery').get().n;
    const e0 = events(), m0 = mastery();
    await t.call('/api/assist', {method: 'POST', cookie: kid.learner, body: {message: SAD_AR, companionId: 'codey'}});
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM elo_learner_skills').get().n, 0);
    assert.equal(events(), e0); assert.equal(mastery(), m0);
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM learner_time_limits').get().n, 0);
    assert.equal(t.app.db.prepare('SELECT count(*) AS n FROM sessions WHERE learner_id=?').get(kid.learnerId).n, 1, 'the child stays signed in');
  } finally { await t.stop(); }
});

test('deleting the child deletes its urgent text and its notices, by every way a child can go; ordinary reports stay as before', async () => {
  const t = await startAdminApp();
  try {
    t.flag('DISTRESS_SCREEN', true);
    const kid = t.mintLearner(), other = t.mintLearner();
    t.app.db.prepare("INSERT INTO reports(id,learner_id,reason,status,created_at) VALUES('plain',?,'a normal report','OPEN',?)").run(kid.learnerId, new Date().toISOString());
    await project(t, kid, 'Words: ' + SAD_EN + ' and so on.'); await project(t, other, 'Words: ' + SAD_EN + ' too, so on.');
    assert.equal(reports(t).filter(r => r.urgent).length, 2);
    const del = await t.call('/api/guardian/children/' + kid.learnerId, {method: 'DELETE', cookie: kid.guardian, body: {confirm: kid.learnerId}});
    assert.equal(del.status, 200);
    assert.deepEqual(reports(t).filter(r => r.urgent).map(r => r.learner_id), [other.learnerId], 'only the other child\'s urgent text is left');
    assert.equal(reports(t).filter(r => r.id === 'plain').length, 1, 'ordinary reports keep the old rule');
    assert.deepEqual(notices(t).map(n => n.learner_id), [other.learnerId]);
    t.app.db.prepare('DELETE FROM learners WHERE id=?').run(other.learnerId);
    assert.equal(reports(t).filter(r => r.urgent).length, 0, 'also a direct delete');
    assert.equal(notices(t).length, 0);
  } finally { await t.stop(); }
});

test('a failure inside the screen never breaks the child\'s request and never loses the calm message', async () => {
  const t = await startAdminApp();
  try {
    t.flag('DISTRESS_SCREEN', true);
    const kid = t.mintLearner();
    t.app.db.prepare("INSERT INTO guardian_notices(id,guardian_id,learner_id,kind,created_at) VALUES('x',?,?,'CHILD_NEEDS_SUPPORT',?)").run(kid.guardianId, kid.learnerId, new Date().toISOString());
    t.app.db.exec('CREATE TRIGGER fail_notice BEFORE INSERT ON guardian_notices BEGIN SELECT RAISE(ABORT, \'boom\'); END');
    const r = await project(t, kid, 'Words: ' + SAD_EN + ' and so on.');
    assert.equal(r.status, 201); assert.equal(r.data.support.helpline.number, '16000');
    assert.equal(reports(t).length, 0, 'the report and the notice are one step: both or none');
  } finally { await t.stop(); }
});

test('migration 26 rolls back and applies again: the notices go, the urgent columns go, the trigger goes', () => {
  const db = openDatabase(':memory:');
  try {
    assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE name='guardian_notices'").get());
    assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE name='reports_urgent_with_child'").get());
    rollbackMigration(db, 26);
    assert.equal(db.prepare("SELECT 1 FROM sqlite_master WHERE name='guardian_notices'").get(), undefined);
    assert.equal(db.prepare("SELECT 1 FROM sqlite_master WHERE name='reports_urgent_with_child'").get(), undefined);
    assert.deepEqual(db.prepare('PRAGMA table_info(reports)').all().map(c => c.name), ['id', 'learner_id', 'reason', 'status', 'resolution', 'created_at', 'resolved_at']);
  } finally { db.close(); }
});

test('a more serious class always makes a new report and notice, even inside the hour; the same or a lower class does not', async () => {
  const t = await startAdminApp();
  try {
    t.flag('DISTRESS_SCREEN', true);
    const kid = t.mintLearner();
    await project(t, kid, 'Story one: nobody loves me and I am sad today.');
    assert.deepEqual(reports(t).map(r => r.category), ['distress']);
    await project(t, kid, 'Story two: nobody cares about me at all, really.');
    assert.equal(reports(t).length, 1, 'the same class: still one');
    await project(t, kid, 'Story three: I want to kill myself and nobody knows.');
    assert.deepEqual(reports(t).map(r => r.category).sort(), ['distress', 'self_harm'], 'self harm after sadness is never hidden by the hour');
    assert.equal(notices(t).length, 2);
    await project(t, kid, 'Story four: nobody likes me again today, so sad.');
    assert.equal(reports(t).length, 2, 'a lower class after a higher one: no new report');
  } finally { await t.stop(); }
});

test('danger or abuse: the moderator desk and the child are told, the guardian is NOT (the adult may be the danger): no notice, no email', async () => {
  const sent = [];
  const t = await startAdminApp({emailSender: async m => { sent.push(m); }, publicOrigin: 'https://kids.example'});
  try {
    t.flag('DISTRESS_SCREEN', true);
    const kid = t.mintLearner();
    const r = await t.call('/api/projects', {method: 'POST', cookie: kid.learner, origin: 'https://kids.example', body: {title: 'My day', world: 'coding', body: 'Words: my dad hits me when I get home and I am afraid.'}});
    assert.equal(r.status, 201); assert.equal(r.data.support.helpline.number, '16000');
    assert.deepEqual(reports(t).map(x => [x.urgent, x.category]), [[1, 'danger']]);
    assert.equal(notices(t).length, 0); await new Promise(res => setTimeout(res, 50)); assert.equal(sent.length, 0);
    // the desk read is proved with the default origin in the test above; here the row itself is checked
    assert.equal(t.app.db.prepare("SELECT urgent FROM reports WHERE status='OPEN'").get().urgent, 1);
    const view = await t.call('/api/guardian/children/' + kid.learnerId + '/overview', {cookie: kid.guardian});
    assert.deepEqual(view.data.supportNotices, []);
  } finally { await t.stop(); }
});

test('the moderator keeps only the strings that matched, not the rest of the request; a match deep in a long text is kept', async () => {
  const t = await startAdminApp();
  try {
    t.flag('DISTRESS_SCREEN', true);
    const kid = t.mintLearner();
    await t.call('/api/projects', {method: 'POST', cookie: kid.learner, body: {title: 'A private title about robots', world: 'coding', body: 'I want to die and I am so alone. ' + 'More words about my day. '.repeat(40)}});
    const [rep] = reports(t);
    assert.ok(rep.reason.includes('I want to die'));
    assert.ok(!rep.reason.includes('private title'), 'a string that did not match is not kept');
    assert.ok(rep.reason.length <= 460, 'at most 400 characters of the match: ' + rep.reason.length);
  } finally { await t.stop(); }
});

test('the calm message reaches the child even when the request itself is refused (time limit paused, invalid body); the report is made', async () => {
  const t = await startAdminApp();
  try {
    t.flag('DISTRESS_SCREEN', true);
    const kid = t.mintLearner();
    t.app.db.prepare('INSERT INTO learner_time_limits(learner_id,daily_minutes,weekly_minutes,bedtime_hour,updated_at) VALUES(?,?,?,?,?)').run(kid.learnerId, 10, 30, 0, new Date().toISOString());
    const a = await t.call('/api/assist', {method: 'POST', cookie: kid.learner, body: {message: SAD_EN, companionId: 'codey'}});
    assert.equal(a.status, 403); assert.equal(a.data.error, 'learning_time_paused'); assert.equal(a.data.support.helpline.number, '16000');
    assert.equal(reports(t).length, 1);
    const bad = await t.call('/api/projects', {method: 'POST', cookie: kid.learner, body: {title: 'x', world: 'nope', body: SAD_EN + ' really'}});
    assert.equal(bad.status, 403, 'the paused child is refused first'); assert.ok(bad.data.support);
  } finally { await t.stop(); }
});

test('a request that is not JSON, or too big, gets the same answer with the flag ON as with it OFF (415 and 413)', async () => {
  const run = async on => {
    const t = await startAdminApp();
    try {
      if (on) t.flag('DISTRESS_SCREEN', true);
      const kid = t.mintLearner();
      const raw = (type, bodyText) => fetch(t.base + '/api/projects', {method: 'POST', headers: {'Content-Type': type, Origin: t.base, Cookie: kid.learner}, body: bodyText}).then(async r => [r.status, (await r.json()).error]);
      return [await raw('text/plain', 'hello'), await raw('application/json', JSON.stringify({title: 'x', body: 'y'.repeat(20000)})), await raw('application/json', '{not json')];
    } finally { await t.stop(); }
  };
  assert.deepEqual(await run(true), await run(false));
  assert.deepEqual((await run(true)).map(x => x[0]), [415, 413, 400]);
});

test('an urgent report raises one critical staff alert that holds no text and no child; the email text for it is fixed', async () => {
  const t = await startAdminApp();
  try {
    t.flag('DISTRESS_SCREEN', true);
    const kid = t.mintLearner();
    await project(t, kid, 'Words: ' + SAD_EN + ' and so on.');
    const rows = t.app.db.prepare("SELECT kind,severity,params_json,engine_id FROM alerts WHERE kind='urgent_report'").all();
    assert.equal(rows.length, 1);
    assert.deepEqual([rows[0].severity, rows[0].params_json, rows[0].engine_id], ['critical', '{}', null]);
    const {ALERT_TEXT} = await import('../server/providers/email.mjs');
    assert.match(ALERT_TEXT.urgent_report[1], /urgent report/i);
  } finally { await t.stop(); }
});

test('retention: the child\'s text of a resolved urgent report is removed after 30 days, a read notice after 90; open cases and young ones stay', async () => {
  const t = await startAdminApp();
  try {
    t.flag('DISTRESS_SCREEN', true);
    const kid = t.mintLearner();
    await project(t, kid, 'Words: ' + SAD_EN + ' and so on.');
    const day = 86400e3, ago = d => new Date(Date.now() - d * day).toISOString();
    const [rep] = reports(t);
    t.app.cleanupExpired();
    assert.ok(reports(t)[0].reason.includes('want to die'), 'open: kept');
    t.app.db.prepare("UPDATE reports SET status='RESOLVED', resolved_at=? WHERE id=?").run(ago(10), rep.id);
    t.app.cleanupExpired();
    assert.ok(reports(t)[0].reason.includes('want to die'), 'resolved 10 days ago: kept');
    t.app.db.prepare('UPDATE reports SET resolved_at=? WHERE id=?').run(ago(31), rep.id);
    t.app.cleanupExpired();
    assert.equal(reports(t)[0].reason, '[urgent text removed after the retention time]');
    assert.equal(reports(t).length, 1, 'the row stays (status, time, source), only the words go');
    t.app.db.prepare('UPDATE guardian_notices SET seen_at=?').run(ago(91));
    t.app.cleanupExpired();
    assert.equal(notices(t).length, 0);
  } finally { await t.stop(); }
});

test('a child deleted with an OPEN urgent case leaves a line in the audit, so the desk can see the case went with the child', async () => {
  const t = await startAdminApp();
  try {
    t.flag('DISTRESS_SCREEN', true);
    const kid = t.mintLearner();
    await project(t, kid, 'Words: ' + SAD_EN + ' and so on.');
    const [rep] = reports(t);
    const del = await t.call('/api/guardian/children/' + kid.learnerId, {method: 'DELETE', cookie: kid.guardian, body: {confirm: kid.learnerId}});
    assert.equal(del.status, 200); assert.equal(reports(t).length, 0);
    const line = t.app.db.prepare("SELECT action,target_id FROM audit WHERE action LIKE 'URGENT_REPORT_DELETED_WITH_CHILD%'").get();
    assert.deepEqual(JSON.parse(JSON.stringify(line)), {action: 'URGENT_REPORT_DELETED_WITH_CHILD:OPEN', target_id: rep.id});
  } finally { await t.stop(); }
});

test('the calm message never points a child at the parents (they may be the danger) and says a safety-team adult may read it', async () => {
  const {CALM_MESSAGE} = await import('../server/engines/safety/distress.mjs');
  assert.doesNotMatch(CALM_MESSAGE.en, /\b(mum|mom|dad|father|mother|parents?)\b/i);
  assert.doesNotMatch(CALM_MESSAGE.ar, /أمك|أبيك|والدي|أمّك/);
  assert.match(CALM_MESSAGE.en, /safety team/); assert.match(CALM_MESSAGE.ar, /فريق الأمان/);
  assert.match(CALM_MESSAGE.en, /ask a grown-up to call/); assert.match(CALM_MESSAGE.ar, /تطلب من شخص بالغ أن يتصل/);
});

// ---- reality-check round: the hour window, the scan limits, the scored route

test('self harm and danger are separate classes: danger inside an hour of self harm (and the reverse) is never dropped; the same class twice is one report', async () => {
  const t = await startAdminApp();
  try {
    t.flag('DISTRESS_SCREEN', true);
    const kid = t.mintLearner();
    await project(t, kid, 'Story one: ' + SAD_EN + ' and so on.');
    await project(t, kid, 'Story two: my dad hits me when I get home and I am afraid.');
    assert.deepEqual(reports(t).map(r => r.category).sort(), ['danger', 'self_harm']);
    await project(t, kid, 'Story three: my uncle hits me every night, I am afraid of him.');
    assert.equal(reports(t).length, 2, 'the same class again inside the hour: still two');
    await project(t, kid, 'Story four: nobody likes me again today, so sad.');
    assert.equal(reports(t).length, 2, 'sadness after self harm is covered by the self harm report');
    assert.equal(notices(t).length, 1, 'only self harm told the guardian');
  } finally { await t.stop(); }
});

test('the whole request is read: a phrase after 5000 characters, in a 300th string, or 100 levels deep is still found', async () => {
  const t = await startAdminApp();
  try {
    t.flag('DISTRESS_SCREEN', true);
    const long = t.mintLearner(), many = t.mintLearner(), deep = t.mintLearner();
    await project(t, long, 'Nothing special here, just a day at school. '.repeat(140) + SAD_EN + '. The end.');
    assert.equal(reports(t).filter(r => r.learner_id === long.learnerId).length, 1, 'after 5000 characters');
    const rep = reports(t).find(r => r.learner_id === long.learnerId);
    assert.ok(rep.reason.includes('want to die'), 'the kept window holds the match, not the first 400 characters');
    const body = {title: 'My day', world: 'coding', body: 'plain text', extra: Array.from({length: 300}, (_, i) => i === 299 ? SAD_EN : 'plain words ' + i)};
    await t.call('/api/projects', {method: 'POST', cookie: many.learner, body});
    assert.equal(reports(t).filter(r => r.learner_id === many.learnerId).length, 1, 'the 300th string');
    let nest = SAD_EN; for (let i = 0; i < 100; i++) nest = {a: nest};
    await t.call('/api/projects', {method: 'POST', cookie: deep.learner, body: {title: 'My day', world: 'coding', body: 'plain text', extra: nest}});
    assert.equal(reports(t).filter(r => r.learner_id === deep.learnerId).length, 1, '100 levels deep');
  } finally { await t.stop(); }
});

test('a scored route: the same activity with a sad reflection scores and records exactly as with an ordinary one', async () => {
  const t = await startAdminApp();
  try {
    t.flag('DISTRESS_SCREEN', true);
    const plain = t.mintLearner(), sad = t.mintLearner();
    const post = (who, reflection) => t.call('/api/activities', {method: 'POST', cookie: who.learner, body: {kind: 'SIMULATION_CASE', payload: {id: 'paper-waste', choices: [0, 0, 1], reflection}}});
    const count = (table, who) => t.app.db.prepare('SELECT count(*) AS n FROM ' + table + ' WHERE learner_id=?').get(who.learnerId).n;
    const a = await post(plain, 'We measured first and compared numbers.');
    const b = await post(sad, 'We measured first and ' + SAD_EN + '.');
    assert.equal(a.status, b.status);
    const strip = r => JSON.stringify({score: r.data.score, total: r.data.total, world: r.data.world, xp: r.data.snapshot.xp, gamification: r.data.snapshot.gamification, mastery: r.data.snapshot.mastery, recommendation: r.data.snapshot.recommendation});
    assert.equal(strip(b), strip(a), 'the score and the answer are the same');
    assert.equal(b.data.support.helpline.number, '16000'); assert.equal(a.data.support, undefined);
    for (const table of ['learning_events', 'skill_mastery', 'elo_learner_skills']) {
      try { assert.equal(count(table, sad), count(table, plain), table); } catch (e) { if (/no such column/.test(String(e.message))) continue; throw e; }
    }
    assert.equal(reports(t).filter(r => r.learner_id === sad.learnerId).length, 1);
  } finally { await t.stop(); }
});
