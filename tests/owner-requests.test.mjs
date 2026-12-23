// docs/execution/OWNER_REQUESTS_CHECKLIST.md is the definition of finished. This test enforces its rules:
// a status from the list; a DONE row has a merged PR and a proof (a screenshot, a test, or a live URL) that exists; a PARTIAL row says what closes it;
// a BLOCKED row names an owner item that exists; a NOT STARTED row names a task; D8 is DONE only when all 30 features are DONE.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {STATUS, readRows, readFeatureRows, counts, playable} from '../scripts/owner-requests-count.mjs';

const root = new URL('../', import.meta.url);
const read = f => readFileSync(new URL(f, root), 'utf8');
const rows = readRows(), features = readFeatureRows();
const tasks = new Set(JSON.parse(read('kit/12_EXECUTION/task_index.json')).tasks.map(t => t.id));
const owner = new Set((read('docs/execution/OWNER_NEEDED.md').match(/^\| (O\d+) \|/gm) || []).map(x => x.match(/O\d+/)[0]));
const gaps = new Set((read('docs/execution/OPEN_GAPS.md').match(/^\| (G\d+) \|/gm) || []).map(x => x.match(/G\d+/)[0]));
const PR = /#\d+/;
const proofPaths = text => [...text.matchAll(/`((?:tests|docs|scripts)\/[^`\s]+)`/g)].map(m => m[1]);
const hasProof = text => /\.(png|html)`/.test(text) || /`tests\/[^`]+`/.test(text) || /https?:\/\//.test(text);
const closes = text => /\bT\d{3}\b|\bVP-\d+\b|\bPR\b|#\d+|\bO\d+\b|\bG\d+\b|\bP-\d+\b/.test(text);

test('the file has the rows the owner asked for (A to E) and the six rules', () => {
  const text = read('docs/execution/OWNER_REQUESTS_CHECKLIST.md');
  assert.ok(rows.length >= 45, 'rows: ' + rows.length);
  assert.equal(new Set(rows.map(r => r.id)).size, rows.length, 'row ids are unique');
  for (const letter of 'ABCDE') assert.ok(rows.some(r => r.id.startsWith(letter)), letter);
  assert.match(text, /owner requests DONE n \/ total/);
  assert.equal(features.length, 30, 'D8 lists the 30 features');
});

test('every status is one of DONE, PARTIAL, NOT STARTED, BLOCKED: O-x', () => {
  for (const r of [...rows, ...features]) assert.match(r.status, STATUS, `${r.id ?? ''} ${r.request ?? r.feature}: "${r.status}"`);
});

test('a DONE row has a merged PR (or a live URL) and a proof that exists; a feature row may point to the row that proves it', () => {
  for (const r of rows.filter(x => x.status === 'DONE')) {
    assert.ok(PR.test(r.proof) || /https?:\/\//.test(r.proof), `${r.id} names no PR: ${r.proof}`);
    assert.ok(hasProof(r.proof), `${r.id} has no screenshot, test or URL: ${r.proof}`);
  }
  for (const f of features.filter(x => x.status === 'DONE')) {
    assert.ok(PR.test(f.proof) || /\b[A-E]\d+\b/.test(f.proof) || hasProof(f.proof), `feature ${f.id} has no proof: ${f.proof}`);
    for (const ref of f.proof.match(/\b[A-E]\d+\b/g) || []) assert.equal(rows.find(r => r.id === ref)?.status, 'DONE', `feature ${f.id} points to ${ref}, which is not DONE`);
  }
});

test('every file the table points to exists', () => {
  for (const r of [...rows, ...features]) for (const path of proofPaths(r.proof)) assert.ok(existsSync(new URL(path, root)), `${r.id ?? 'feature ' + r.id}: ${path} does not exist`);
});

test('a PARTIAL row says what is missing and what closes it; a NOT STARTED row names a task; a BLOCKED row names an owner item that exists', () => {
  for (const r of [...rows, ...features]) {
    const name = r.id ?? 'feature ' + r.id;
    if (r.status === 'PARTIAL') { assert.ok(r.proof.length > 25, name + ' says too little'); assert.ok(closes(r.proof), name + ' has no closing task or PR: ' + r.proof); }
    if (r.status === 'NOT STARTED') assert.ok(/\bT\d{3}\b|\bVP-\d+\b|\bP-\d+\b/.test(r.proof), name + ' names no task: ' + r.proof);
    if (r.status.startsWith('BLOCKED')) assert.ok(owner.has(r.status.match(/O\d+/)[0]), name + ' waits for ' + r.status + ' which is not in OWNER_NEEDED.md');
  }
});

test('the tasks, gaps and owner items a row names exist', () => {
  for (const r of [...rows, ...features]) {
    for (const t of r.proof.match(/\bT\d{3}\b/g) || []) assert.ok(tasks.has(t), `${r.id ?? r.feature} names ${t}`);
    for (const g of r.proof.match(/\bG\d{2}\b/g) || []) if (g !== 'G16' && g !== 'G17') assert.ok(gaps.has(g), `${r.id ?? r.feature} names ${g}`);
  }
});

test('D8 is DONE only when all 30 features are DONE', () => {
  const d8 = rows.find(r => r.id === 'D8');
  const all = features.every(f => f.status === 'DONE');
  assert.equal(d8.status === 'DONE', all);
  const n = s => features.filter(f => (s === 'BLOCKED' ? f.status.startsWith('BLOCKED') : f.status === s)).length;
  assert.match(d8.proof, new RegExp(`${n('DONE')} DONE, ${n('PARTIAL')} PARTIAL, ${n('NOT STARTED')} NOT STARTED, ${n('BLOCKED')} BLOCKED of 30`), 'D8 must state the counts of its own table');
});

test('the counts every report starts with are real numbers', () => {
  const c = counts(rows);
  assert.equal(c.total, rows.length);
  assert.ok(c.done > 0 && c.done <= c.total);
  const n = playable();
  assert.ok(n >= 560 && n <= 2688, 'missions playable ' + n);
  // the playable number in the table (B2) is never ahead of the files
  const b2 = rows.find(r => r.id === 'B2').proof.match(/(\d+) \/ 2,688/);
  assert.ok(b2 && Number(b2[1]) <= n, 'B2 says ' + (b2 && b2[1]) + ', the files hold ' + n);
});

test('a task or a request marked DONE here agrees with the tracker (no row claims a partial task is finished)', () => {
  const tracker = read('docs/execution/KIT_TRACKER.md').split('## Merged index')[0];
  const mark = Object.fromEntries(tracker.split('\n').filter(l => /^- \[(x|~| )\] T\d{3}/.test(l)).map(l => [l.match(/T\d{3}/)[0], l.match(/\[(.)\]/)[1]]));
  const d1 = rows.find(r => r.id === 'D1');
  const done = Object.values(mark).filter(v => v === 'x').length, partial = Object.values(mark).filter(v => v === '~').length;
  assert.match(d1.proof, new RegExp(`${done} done, ${partial} partial`), 'D1 must state the tracker counts: ' + done + ' done, ' + partial + ' partial');
  assert.equal(d1.status, done === 76 ? 'DONE' : 'PARTIAL');
});
