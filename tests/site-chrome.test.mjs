// UI-03: header, footer, skip link. Static checks on the source; the browser checks are in scripts/ui-gate/chrome-check.mjs.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {lintText} from '../scripts/ui-gate/token-lint.mjs';
import {lintCopy} from '../scripts/ui-gate/copy-lint.mjs';

const main = readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');
const slice = (from, to) => { const i = main.indexOf(from); return main.slice(i, main.indexOf(to, i)); };
const header = slice(' function header(){', '</header>');
const footer = slice(' function footer(){', '</footer>');

test('header and footer: no button whose click handler only navigates', () => {
  assert.equal((header.match(/onClick=\{\(\)=>nav\(/g) || []).length, 0);
  assert.equal((footer.match(/onClick=\{\(\)=>nav\(/g) || []).length, 0);
  assert.ok(header.includes('<SpaLink href="/" nav={nav} className="logo-link"'));
  assert.ok(header.includes("aria-current={path===p||path.startsWith(p+'/')?'page':undefined}"), 'a sub-route marks its section');
  assert.ok((footer.match(/<SpaLink href="\//g) || []).length >= 6, 'footer links are real links');
});

test('skip link: first in the page, points at main, and main can take focus', () => {
  assert.ok(header.indexOf('className="skip-link"') < header.indexOf('<header'));
  assert.ok(header.includes('href="#main"') && header.includes("document.getElementById('main')?.focus()"));
  assert.equal((main.match(/<main id="main" tabIndex=\{-1\}/g) || []).length, 2, 'public and app areas both have #main');
});

test('mobile menu: a disclosure with aria-expanded, Escape closes and returns focus, Tab is trapped', () => {
  assert.ok(header.includes('expanded={menu} controls="site-nav"'));
  assert.ok(main.includes("document.addEventListener('keydown',onKey)"), 'the keys are handled on the document while the menu is open');
  const keys = slice('function menuKeys(e){', 'function header(){');
  assert.ok(keys.includes("e.key==='Escape'") && keys.includes('toggle?.focus()'));
  assert.ok(keys.includes('e.shiftKey&&document.activeElement===first') && keys.includes('last.focus()'));
  assert.ok(main.includes('aria-expanded={expanded} aria-controls={controls}'));
});

test('language toggle names the language and marks it; the call to action says what it does', () => {
  assert.ok(header.includes("lang={lang==='ar'?'en':'ar'}") && header.includes("'English':'العربية'"));
  assert.ok(!header.includes("'Start exploring'"), 'no generic label');
  assert.ok(header.includes("tr('ابدأ كولي أمر','Start as a parent')"));
});

test('site chrome styles: targets of 44 px, tokens only; header copy passes copy lint', () => {
  const css = readFileSync(new URL('../src/site-chrome.css', import.meta.url), 'utf8');
  assert.deepEqual(lintText(css, 'site-chrome.css'), []);
  assert.ok(css.includes('min-block-size:var(--usam-target-d)'));
  assert.deepEqual(lintCopy(header.replace(/[{}<>]/g, ' ')), []);
});

test('header call to action: /signup with the server on, the demo onboarding without it; signed-in users get their space', () => {
  assert.ok(header.includes("href={backend===true?'/signup':'/app/onboarding'}"));
  assert.ok(header.includes('<SpaLink href={homeFor(who)} nav={nav} className="btn primary">'));
});

test('language marking and the new-tab cue in the footer', () => {
  assert.ok(footer.includes('lang="en">usamif.com <span aria-hidden="true">'));
  assert.ok(footer.includes("tr(' (يفتح في تبويب جديد)',' (opens in a new tab)')"));
  assert.ok(header.includes("tr('تخطَّ إلى المحتوى','Skip to main content')"));
});
