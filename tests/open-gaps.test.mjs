// The owner's rule of 2026-12-21: no gap without a closing task. Every row of OPEN_GAPS.md that is not closed names a task (T001 to T076) in the column "Closed by",
// and every partial task of the tracker is listed with what is missing and what closes it.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const gaps = read('docs/execution/OPEN_GAPS.md');
const trackerFull = read('docs/execution/KIT_TRACKER.md').split('## Merged index')[0];
const tracker = trackerFull.split('## Gap PRs')[0];
const gapPrs = Object.fromEntries((trackerFull.split('## Gap PRs')[1] || '').split('\n').filter(l => /^- \[(x| )\] GAP-T\d{3}/.test(l)).map(l => [l.match(/GAP-T\d{3}/)[0], l.match(/\[(.)\]/)[1]]));
const taskIds = text => text.match(/(?<!GAP-)\bT\d{3}\b/g) || [];
const gapIds = text => text.match(/GAP-T\d{3}/g) || [];
const tasks = new Set(JSON.parse(read('kit/12_EXECUTION/task_index.json')).tasks.map(t => t.id));
const cells = line => line.split('|').slice(1, -1).map(c => c.trim());

const gapRows = gaps.split('\n').filter(l => /^\| G\d+ \|/.test(l)).map(cells);
const partialSection = gaps.split('## Partial tasks')[1].split('## All gaps')[0];
const partialRows = partialSection.split('\n').filter(l => /^\| T\d{3} \|/.test(l)).map(cells);

test('every gap row has five columns, a unique id, and the table lists no gap twice', () => {
  assert.ok(gapRows.length >= 1);
  for (const r of gapRows) assert.equal(r.length, 5, r[0]);
  assert.equal(new Set(gapRows.map(r => r[0])).size, gapRows.length);
});

test('every gap that is not closed names a closing task that exists (T001 to T076)', () => {
  let open = 0;
  for (const [id, , task, closer, status] of gapRows) {
    if (/^closed/i.test(status)) continue;
    open++;
    const named = taskIds(closer), prs = gapIds(closer);
    assert.ok(named.length + prs.length >= 1, id + ' has no closing task: ' + closer);
    for (const t of named) assert.ok(tasks.has(t), id + ' names ' + t + ' which is not a task');
    for (const g of prs) assert.ok(g in gapPrs, id + ' names ' + g + ' which is not listed in the tracker section "Gap PRs of phase 4"');
    assert.match(task, /^T\d{3}$|^CI$/, id);
    assert.match(status, /^(open|in progress|blocked)/i, id + ' status: ' + status);
  }
  assert.equal(open, gapRows.filter(r => !/^closed/i.test(r[4])).length);
});

test('every partial task of the tracker is listed with what is missing and what closes it, and every gap it names exists', () => {
  const partial = tracker.split('\n').filter(l => /^- \[~\] T\d{3}/.test(l)).map(l => l.match(/T\d{3}/)[0]);
  assert.equal(partial.length, partialRows.length, 'the partial list and the tracker have the same tasks: ' + partial.join());
  const listed = new Map(partialRows.map(r => [r[0], r]));
  for (const t of partial) {
    const row = listed.get(t);
    assert.ok(row, t + ' is partial but is not in the partial list');
    assert.ok(row[1].length > 20, t + ' says nothing about what is missing');
    assert.ok(taskIds(row[2]).length + gapIds(row[2]).length >= 1, t + ' has no closing task');
    for (const t2 of taskIds(row[2])) assert.ok(tasks.has(t2), t + ' names ' + t2);
    for (const g of gapIds(row[2])) assert.ok(g in gapPrs, t + ' names ' + g);
    for (const g of row[1].match(/\bG\d+\b/g) || []) assert.ok(gapRows.some(r => r[0] === g), t + ' names ' + g);
  }
  for (const t of listed.keys()) assert.ok(partial.includes(t), t + ' is listed as partial but the tracker does not say so');
});

test('the child practice screen of the generated practice has a named task', () => {
  const row = gapRows.find(r => r[0] === 'G32');
  assert.match(row[3], /T048/);
  assert.match(row[1], /practice screen/i);
  const t020 = gapRows.find(r => r[0] === 'G34');
  assert.match(t020[3], /T045/);
});

test('a closing task is still to be done or still partial in the tracker (a task marked done cannot close a gap), and a gap row appears in the partial list of its own task', () => {
  const mark = Object.fromEntries(tracker.split('\n').filter(l => /^- \[(x|~| )\] T\d{3}/.test(l)).map(l => [l.match(/T\d{3}/)[0], l.match(/\[(.)\]/)[1]]));
  const listed = new Map(partialRows.map(r => [r[0], r]));
  for (const [id, , task, closer, status] of gapRows) {
    if (/^closed/i.test(status)) continue;
    for (const t of taskIds(closer)) assert.ok(mark[t] === ' ' || mark[t] === '~', id + ' is closed by ' + t + ' which the tracker marks [' + mark[t] + ']');
    for (const g of gapIds(closer)) assert.equal(gapPrs[g], ' ', id + ' is closed by ' + g + ' which is already done');
    if (task !== 'CI') {
      const row = listed.get(task);
      assert.ok(row, id + ' belongs to ' + task + ' which has no row in the partial list');
      assert.ok(row[1].includes(id), task + ' does not name its open gap ' + id);
    }
  }
});
