// UI-01: the landing hero. Renders the real component (src/landing-hero.jsx, compiled with the project's esbuild).
// Browser-only checks (keyboard, colours, LCP, no pill) are in scripts/ui-gate/landing-check.mjs and the evidence file.
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL, fileURLToPath} from 'node:url';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {lintText} from '../scripts/ui-gate/token-lint.mjs';
import {lintCopy} from '../scripts/ui-gate/copy-lint.mjs';
import {buildCss} from '../scripts/tokens/build.mjs';

let ui, dir;
before(async () => {
  const cache = fileURLToPath(new URL('../node_modules/.cache/', import.meta.url));
  mkdirSync(cache, {recursive: true});
  dir = mkdtempSync(join(cache, 'usam-landing-'));
  const out = await build({entryPoints: [fileURLToPath(new URL('../src/landing-hero.jsx', import.meta.url))], bundle: true, format: 'esm', platform: 'node', write: false, external: ['react', 'react-dom'], loader: {'.jsx': 'jsx'}, jsx: 'automatic'});
  const file = join(dir, 'landing-hero.mjs');
  writeFileSync(file, out.outputFiles[0].text);
  ui = await import(pathToFileURL(file).href);
});
after(() => { try { rmSync(dir, {recursive: true, force: true}); } catch { /* ignore */ } });

const trFor = lang => (ar, en) => (lang === 'ar' ? ar : en);
const html = lang => renderToStaticMarkup(React.createElement(ui.LandingHero, {tr: trFor(lang), nav: () => {}, mascot: React.createElement('span', {className: 'character'})}));

test('hero: one H1, exactly one primary action which is a real link to /signup, one secondary action', () => {
  for (const lang of ['ar', 'en']) {
    const markup = html(lang);
    assert.equal((markup.match(/<h1[ >]/g) || []).length, 1, lang);
    assert.equal((markup.match(/data-variant="primary"/g) || []).length, 1, lang);
    assert.match(markup, /<a href="\/signup"[^>]*data-uq="primary-action"[^>]*data-variant="primary"|<a href="\/signup"[^>]*data-variant="primary"[^>]*data-uq="primary-action"/);
    assert.equal((markup.match(/data-variant="secondary"/g) || []).length, 1);
    assert.match(markup, /href="#mini-mission"/);
    assert.ok(markup.includes(lang === 'ar' ? 'ابدأ كولي أمر' : 'Start as a parent'));
  }
});

test('hero: three facts as plain text, no Arabic-Indic digits, no banned copy, in both languages', () => {
  for (const lang of ['ar', 'en']) {
    const markup = html(lang);
    assert.equal((markup.match(/<li>/g) || []).length, 3, lang);
    assert.deepEqual(lintCopy(markup.replace(/<[^>]+>/g, ' ')), [], lang);
    assert.doesNotMatch(markup, /[\u0660-\u0669]/);
  }
});

test('mini-mission: three real buttons with a live status region, empty until an answer is picked; band B', () => {
  const markup = html('en');
  assert.equal((markup.match(/<button type="button"/g) || []).length, 3);
  for (const n of [3, 4, 5]) assert.ok(markup.includes(`data-choice="${n}"`));
  assert.match(markup, /role="status" aria-live="polite"/);
  assert.match(markup, /data-band="B"/);
  assert.doesNotMatch(markup, /data-feedback=/, 'nothing is judged before the child answers');
});

test('SpaLink: a plain click navigates inside the app, modifier keys and other buttons fall through to the browser', () => {
  const calls = [];
  const link = ui.SpaLink({href: '/signup', nav: p => calls.push(p), children: 'x'});
  const click = (extra = {}) => { let prevented = false; link.props.onClick({button: 0, defaultPrevented: false, preventDefault: () => { prevented = true; }, ...extra}); return prevented; };
  assert.equal(click(), true);
  assert.deepEqual(calls, ['/signup']);
  for (const extra of [{ctrlKey: true}, {metaKey: true}, {shiftKey: true}, {button: 1}]) assert.equal(click(extra), false);
  assert.deepEqual(calls, ['/signup'], 'no navigation for a new-tab click');
  assert.equal(link.props.href, '/signup');
});

test('landing page: no floating guide on public pages, no numbered kickers, no ticker', () => {
  const main = readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');
  const page = main.slice(main.indexOf(' function landing(){'), main.indexOf(' function PublicPage(){'));
  assert.ok(main.includes("{isApp&&!(auth?.role==='LEARNER'&&state.controls?.guidesEnabled===false)"), 'the pill needs an app area');
  assert.ok(!/<span className="kicker(?: light)?">0\d \//.test(page), 'no 01 / 02 eyebrows');
  assert.ok(!page.includes('ticker') && !page.includes('mission-preview'));
  assert.ok(page.includes('<LandingHero '));
});

test('tokens: the generated tokens file is current, and the new landing files pass token lint and copy lint', () => {
  assert.equal(readFileSync(new URL('../src/kit/tokens.css', import.meta.url), 'utf8'), buildCss(), 'run node scripts/tokens/build.mjs');
  for (const f of ['src/landing.css', 'src/landing-hero.jsx', 'src/landing-sections.jsx']) {
    const text = readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    assert.deepEqual(lintText(text, f), [], f);
  }
});

test('review fixes: the header call to action is not a second primary on /, world cards are links, safety links exist', () => {
  const main = readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');
  const page = main.slice(main.indexOf(' function landing(){'), main.indexOf(' function PublicPage(){'));
  assert.ok(main.includes("className={'btn '+(path==='/'?'outline':'primary')}"), 'header CTA is outline on the landing page');
  // VP-5: the world cards are the seven curriculum worlds, each a real link that starts the free trial of that world
  const sections = readFileSync(new URL('../src/landing-sections.jsx', import.meta.url), 'utf8');
  assert.ok(page.includes('<LandingWorlds ') && page.includes('<LandingPlans '), 'the landing uses the new sections');
  assert.ok(sections.includes("<SpaLink href={'/try/' + d} nav={nav} className=\"world-card-link\""), 'world cards are real links');
  assert.ok(sections.includes("const WORLD_ORDER = ['ai', 'code', 'eng', 'ent', 'ct', 'math', 'life']"), 'all seven worlds');
  assert.ok(page.includes('href="/safety"') && page.includes('href="/privacy"'));
  assert.ok(!page.includes('family-circles') && !page.includes('<span>✦</span>'));
});

test('mini-mission accessibility: named choices, a described group, a re-announced miss', () => {
  const markup = html('en');
  assert.match(markup, /aria-label="Answer 4"/);
  assert.match(markup, /tabindex="-1"[^>]*aria-labelledby="mini-mission-title" aria-describedby="mini-mission-question"/);
  
  const src = readFileSync(new URL('../src/landing-hero.jsx', import.meta.url), 'utf8');
  assert.ok(src.includes('You tried ${picked}'), 'the message names the pick so a second wrong pick is announced again');
  assert.ok(src.includes('prefers-reduced-motion'), 'the scroll respects reduced motion');
});
