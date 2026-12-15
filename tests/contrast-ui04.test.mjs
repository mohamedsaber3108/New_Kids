// UI-04: muted text, kickers and the focus ring use kit tokens that reach the WCAG ratios.
// The browser proof is the gate (`node scripts/ui-gate/run.mjs --all`: color-contrast 0 on every public route).
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {lintText} from '../scripts/ui-gate/token-lint.mjs';

const tokens = JSON.parse(readFileSync(new URL('../shared/data/design_tokens.json', import.meta.url), 'utf8')).color;
const css = readFileSync(new URL('../src/contrast.css', import.meta.url), 'utf8');
const main = readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');

const lum = hex => {
  const [r, g, b] = hex.replace('#', '').match(/../g).map(h => parseInt(h, 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
// the real backgrounds the gate found under muted text and kickers
const SURFACES = ['#ffffff', '#f7f6ef', '#f4f8f1', '#f5f8f1', '#eef3e8', tokens.bg, tokens.surface];

test('muted text and kickers: the token reaches 4.5:1 on every measured background; the old colours did not', () => {
  for (const bg of SURFACES) assert.ok(ratio(tokens.ink_muted, bg) >= 4.5, `${tokens.ink_muted} on ${bg}: ${ratio(tokens.ink_muted, bg).toFixed(2)}`);
  assert.ok(ratio('#65776e', '#f7f6ef') < 4.5 && ratio('#63846e', '#f4f8f1') < 4.5, 'the gate failures were real');
  assert.ok(css.includes('html:not([data-theme=dark]){--muted:var(--usam-ink-muted)}'));
  assert.ok(css.includes('.kicker:not(.light){color:var(--usam-ink-muted)}'));
});

test('focus ring: the focus token is at least 3:1 against the page and the surfaces, 3 px wide', () => {
  for (const bg of SURFACES) assert.ok(ratio(tokens.focus, bg) >= 3, `${tokens.focus} on ${bg}: ${ratio(tokens.focus, bg).toFixed(2)}`);
  assert.ok(css.includes(':focus-visible{outline:3px solid var(--usam-focus)'));
});

test('the contrast sheet loads after styles.css and uses tokens only', () => {
  assert.ok(main.indexOf("import './contrast.css'") > main.indexOf("import './styles.css'"));
  assert.deepEqual(lintText(css, 'contrast.css'), []);
});

test('dark bands: light kickers keep their light colour, and the focus ring switches to white there', () => {
  assert.ok(css.includes('.kicker:not(.light)'), 'a light kicker on a dark band is not forced to the dark muted token');
  assert.ok(css.includes('.feature-band :focus-visible') && css.includes('outline-color:var(--usam-surface)'));
  // the darkest bands of the live site and the dark theme page
  for (const bg of ['#093e30', '#072f27', '#10241e', '#193a2f', '#105e43']) assert.ok(ratio(tokens.surface, bg) >= 3, bg);
});
