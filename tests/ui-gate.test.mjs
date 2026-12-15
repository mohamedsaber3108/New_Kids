// UI-00: the lint rules of the gate (pure functions, no files, no git, no browser). The install and baseline checks are
// in scripts/ui-gate/selftest.mjs (`npm run ui:gate:selftest`) so the Docker build does not depend on them.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {lintText, lintLine} from '../scripts/ui-gate/token-lint.mjs';
import {lintCopy} from '../scripts/ui-gate/copy-lint.mjs';

const rules = text => lintText(text).map(v => v.rule);

test('token lint: a raw colour is flagged and a token is not', () => {
  assert.deepEqual(rules('.a{color:#123456}'), ['raw-colour']);
  assert.deepEqual(rules('.a{background:rgba(0,0,0,.2)}'), ['raw-colour']);
  assert.deepEqual(rules('.a{color:var(--usam-ink)}'), []);
  assert.deepEqual(rules('<a href="#main">skip</a>'), [], 'an anchor target is not a colour');
});

test('token lint: spacing, radius, motion, direction and font size follow the tokens', () => {
  assert.deepEqual(rules('.a{padding:13px}'), ['off-scale-spacing']);
  assert.deepEqual(rules('.a{padding:16px 24px;margin:0 auto;gap:8px}'), []);
  assert.deepEqual(rules('.a{border-radius:9px}'), ['raw-radius']);
  assert.deepEqual(rules('.a{border-radius:14px}'), []);
  assert.deepEqual(rules('.a{transition:opacity 300ms}'), ['off-token-motion']);
  assert.deepEqual(rules('.a{transition:opacity 240ms}'), []);
  assert.deepEqual(rules('.a{transition:width 160ms}'), ['animates-layout']);
  assert.deepEqual(rules('.a{margin-left:16px}'), ['physical-direction']);
  assert.deepEqual(rules('.a{margin-inline-start:16px}'), []);
  assert.deepEqual(rules('.a{font-size:13px}'), ['px-font-size']);
  assert.deepEqual(rules('.a{font-size:1rem}'), []);
});

test('token lint: a line marked ui-gate-ignore is skipped, and a file with no violation passes', () => {
  assert.deepEqual(lintLine('.a{color:#fff} /* ui-gate-ignore: brand logo */'), []);
  assert.deepEqual(lintText('.a{color:var(--usam-ink);padding:16px}\n.b{margin-inline:auto}\n'), []);
});

test('copy lint: the banned phrase from the kit lexicon is flagged', () => {
  assert.ok(lintCopy('آخر فرصة').some(h => h.rule === 'banned-phrase'));
  assert.ok(lintCopy("Don't break your streak").some(h => h.rule === 'banned-phrase'));
  assert.ok(lintCopy('only 3 left').some(h => h.rule === 'banned-pattern'));
  assert.deepEqual(lintCopy('أحسنت، جرّب خطوة أخرى'), []);
});

test('copy lint: Arabic-Indic digits are flagged, Western digits are not', () => {
  assert.ok(lintCopy('\u0645\u0646 \u0667 \u0625\u0644\u0649 \u0661\u0665 \u0633\u0646\u0629').some(h => h.rule === 'arabic-indic-digits'));
  assert.deepEqual(lintCopy('من 7 إلى 15 سنة'), []);
});


test('token lint: JSX style objects, several durations, url() ids and radius shorthands', () => {
  assert.deepEqual(rules('<i style={{padding:13}}/>'), ['off-scale-spacing']);
  assert.deepEqual(rules('<i style={{marginLeft:16}}/>'), ['physical-direction']);
  assert.deepEqual(rules('<i style={{fontSize:13}}/>'), ['px-font-size']);
  assert.deepEqual(rules('.a{transition:transform 160ms,opacity 300ms}'), ['off-token-motion']);
  assert.deepEqual(rules('.a{transition:all 160ms}'), ['animates-layout']);
  assert.deepEqual(rules('.a{fill:url(#abc)}'), [], 'an SVG id is not a colour');
  assert.deepEqual(rules('.a{border-radius:14px 9px}'), ['raw-radius']);
  assert.deepEqual(rules('.a{border-radius:50%}'), [], 'a circle is allowed');
});

test('copy lint: curly apostrophes are normalised and English phrases match whole words only', () => {
  assert.ok(lintCopy('Don\u2019t break your streak').some(h => h.rule === 'banned-phrase'));
  assert.deepEqual(lintCopy('churry and furry'), []);
  assert.ok(lintCopy('please hurry').some(h => h.rule === 'banned-phrase'));
});

test('token lint: quoted JSX values are read', () => {
  assert.deepEqual(rules('<i style={{padding:"13px"}}/>'), ['off-scale-spacing']);
  assert.deepEqual(rules('<i style={{color:"#abc"}}/>'), ['raw-colour']);
  assert.deepEqual(rules('<a href="#main">skip</a>'), []);
});
