// UI-05: band D type and targets. The browser proof is the gate on every public route
// (`node scripts/ui-gate/run.mjs --all`: UQ-24 text >= 14 px and UQ-13 targets >= 44 px, 0 failures).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {lintText} from '../scripts/ui-gate/token-lint.mjs';

const css = readFileSync(new URL('../src/type-targets.css', import.meta.url), 'utf8');
const main = readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');

test('type: kickers, small text, labels and messages are at least 14 px; fine print is 12 px and marked', () => {
  assert.ok(css.includes('.kicker{font-size:.875rem'));
  assert.ok(css.includes('small,.auth-hint,.form-message,label,.back-link{font-size:max(.875rem,1em)}'));
  assert.ok(css.includes('.auth-card label,.child-create label,.editor-panel label'));
  assert.ok(css.includes('[data-uq="fineprint"]{font-size:.75rem}'));
});

test('targets: text links, back links and buttons are at least 44 px high; inline links in prose are exempt', () => {
  assert.ok(css.includes('.text-link,.back-link{display:inline-flex;align-items:center;gap:var(--usam-space-8);min-block-size:var(--usam-target-d)}'));
  assert.ok(css.includes('p .text-link,li .text-link{display:inline;min-block-size:0}'));
});

test('the type sheet loads after styles.css and uses tokens only', () => {
  assert.ok(main.indexOf("import './type-targets.css'") > main.indexOf("import './styles.css'"));
  assert.deepEqual(lintText(css, 'type-targets.css'), []);
});

test('public and child content strings use Western digits (UQ-21)', () => {
  for (const f of ['data.js', 'curriculum.js', 'placement.js', 'public-journey.jsx', 'public-info.jsx', 'world-links.jsx', 'recovery.jsx']) {
    assert.doesNotMatch(readFileSync(new URL('../src/' + f, import.meta.url), 'utf8'), /[\u0660-\u0669]/, f);
  }
});
