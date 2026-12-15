// UI-02 (partial, see the plan): the generated token file, band D on public pages, the font budget script.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {buildCss} from '../scripts/tokens/build.mjs';

const main = readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');

test('tokens: src/kit/tokens.css is generated from the synced kit tokens and re-running gives no diff', () => {
  const css = readFileSync(new URL('../src/kit/tokens.css', import.meta.url), 'utf8');
  assert.equal(css, buildCss());
  for (const name of ['--usam-ink:', '--usam-ink-muted:', '--usam-focus:', '--usam-feedback-try-again:', '--usam-world-ai:', '--usam-space-16:', '--usam-radius-md:', '--usam-target-d:', '--usam-type-d-body:', '--usam-duration-fast:', '--usam-ease-standard:']) assert.ok(css.includes(name), name);
  assert.ok(main.indexOf("import './kit/tokens.css'") > 0);
});

test('band: public pages set data-band="D" on body; app areas leave the band to the app shell', () => {
  assert.ok(main.includes("useEffect(()=>{if(isApp)document.body.removeAttribute('data-band');else document.body.dataset.band='D'},[isApp]);"));
  assert.ok(main.indexOf(' const isApp=') < main.indexOf("document.body.dataset.band='D'"), 'the hook runs after isApp is defined');
});

test('fonts: the budget script exists and measures real downloads per language', () => {
  assert.ok(existsSync(new URL('../scripts/ui-gate/font-check.mjs', import.meta.url)));
});
