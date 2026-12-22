// VP-4: the copy lint stops an English-only eyebrow and words that only the team should read from reaching a parent or a child.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {lintCopy, lintEyebrow} from '../scripts/ui-gate/copy-lint.mjs';

test('an English-only eyebrow is a hit; a bilingual one is not', () => {
  assert.equal(lintEyebrow('<span className="kicker">WORD HARBOR / LEVEL {x}</span>').length, 1);
  assert.equal(lintEyebrow('<span className="kicker">USAM KIDS</span>').length, 1);
  assert.equal(lintEyebrow("{eyebrow:'FOR FAMILIES',title:['x','y']}").length, 1);
  assert.equal(lintEyebrow("<span className=\"kicker\">{tr('مدينة الكلمات','WORD HARBOR')} / {tr('المستوى','LEVEL')}</span>").length, 0);
  assert.equal(lintEyebrow("{eyebrow:['للعائلات','FOR FAMILIES'],title:['x','y']}").length, 0);
});

test('words that only the team should read are a hit on a public screen and allowed on a staff screen', () => {
  for (const t of ['A guardian creates the profile after operational approval.', 'This demo uses guided replies.', 'Replies are rule-based', 'No project in this release', 'تمت الموافقة التشغيلية', 'هذه النسخة التجريبية'])
    assert.ok(lintCopy(t, {file: 'src/public-info.jsx'}).some(h => h.rule === 'internal-note'), t);
  assert.equal(lintCopy('All worlds are available in this release', {file: 'src/admin-operations.jsx'}).filter(h => h.rule === 'internal-note').length, 0);
  assert.equal(lintCopy('A parent signs up, confirms their email, then adds the child profile.', {file: 'src/public-info.jsx'}).length, 0);
});

test('no public screen of the app has an English-only eyebrow or an internal note (the lint runs over every source file)', () => {
  const walk = (dir, acc = []) => { for (const n of readdirSync(dir)) { const p = join(dir, n); if (statSync(p).isDirectory()) walk(p, acc); else if (/\.(jsx|js)$/.test(n)) acc.push(p); } return acc; };
  const STAFF = /(^|\/)(admin[^/]*|agent-ops|operations|moderation)\.jsx$|(^|\/)admin-control\//;
  const bad = [];
  for (const f of walk('src')) {
    if (STAFF.test(f)) continue;
    readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
      if (lintEyebrow(line).length) bad.push(f + ':' + (i + 1) + ' eyebrow');
      for (const m of line.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)) if (lintCopy(m[1], {file: f}).some(h => h.rule === 'internal-note')) bad.push(f + ':' + (i + 1) + ' ' + m[1].slice(0, 50));
    });
  }
  assert.deepEqual(bad, []);
});
