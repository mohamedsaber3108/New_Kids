// FE-08 (updated by UI-01): calm landing first screen. Three plain facts. The hero clip and its skip control were removed
// by UI-01 (the first-read object is now the playable mini-mission), so nothing in the hero moves and nothing repeats.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
const motion=readFileSync(new URL('../src/motion.css',import.meta.url),'utf8');
const brand=readFileSync(new URL('../src/brand.css',import.meta.url),'utf8');
const landing=readFileSync(new URL('../src/landing-hero.jsx',import.meta.url),'utf8');
const landingPage=main.slice(main.indexOf(' function landing(){'),main.indexOf(' function PublicPage(){'));
const landingCss=readFileSync(new URL('../src/landing.css',import.meta.url),'utf8');

test('first screen: three plain facts under the buttons, in both languages',()=>{
 assert.ok(landing.includes('<ul className="landing-hero__facts"'));
 for(const [ar,en] of [['من 7 إلى 15 سنة','Ages 7–15'],['بالعربية والإنجليزية','Arabic and English'],['بلا إعلانات ولا دردشة عامة','No ads, no public chat']])
  assert.ok(landing.includes("tr('"+ar+"', '"+en+"')"),en);
 assert.ok(landing.indexOf('landing-hero__actions')<landing.indexOf('landing-hero__facts'),'facts sit under the buttons');
});

test('no hero motion: no scene, no skip control, no ticker, and nothing in the landing styles repeats',()=>{
 assert.ok(!landingPage.includes('<HeroScene/>')&&!landingPage.includes('hero-skip')&&!landingPage.includes('className="ticker"'));
 assert.ok(!/infinite/.test(landingCss)&&!/@keyframes/.test(landingCss));
 assert.ok(!/infinite/.test(motion));
 assert.ok(brand.includes('.hero-skip:focus-visible{outline:3px solid'),'the old brand rule is untouched');
});

test('reduced motion: the landing buttons and choices stop moving',()=>{
 const block=landingCss.slice(landingCss.indexOf('@media (prefers-reduced-motion:reduce)'));
 assert.ok(block.includes('transition:none')&&block.includes('transform:none'));
});

// VP-5: the landing may move while the child scrolls, but only once and only gently: a transition on opacity and a short move, never a loop, and off for reduced motion.
test('landing sections: reveal is a one-time transition, no loop, no keyframes, and it is off for reduced motion',()=>{
 const sections=readFileSync(new URL('../src/landing-sections.jsx',import.meta.url),'utf8');
 assert.ok(sections.includes('prefers-reduced-motion: reduce')&&sections.includes('seen.disconnect()'),'the observer stops after the first time and respects reduced motion');
 assert.ok(sections.includes("getBoundingClientRect().top < window.innerHeight"),'what is already on screen is never hidden');
 assert.ok(!/infinite|@keyframes/.test(landingCss),'nothing loops');
 const block=landingCss.slice(landingCss.indexOf('.reveal{'));
 assert.ok(/transition:opacity[^}]*transform/.test(block)&&block.includes('.reveal-pending{opacity:0;transform:translateY('),'opacity and a short move only');
 assert.ok(/@media \(prefers-reduced-motion:reduce\)\{\.reveal,\.reveal-pending\{transition:none;transform:none;opacity:1\}\}/.test(block),'reduced motion shows everything at once');
});
