// FE-08: stronger, calm landing first screen. Three plain facts, a skip control for the hero clip,
// reduced motion shows the final frame and no skip control. Nothing repeats forever.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
const motion=readFileSync(new URL('../src/motion.css',import.meta.url),'utf8');
const brand=readFileSync(new URL('../src/brand.css',import.meta.url),'utf8');
const landing=main.slice(main.indexOf(' function landing(){'),main.indexOf(' function PublicPage(){'));

test('first screen: three plain facts under the buttons, in both languages',()=>{
 assert.ok(landing.includes('<ul className="hero-points"'));
 for(const [ar,en] of [['من 7 إلى 15 سنة','Ages 7–15'],['بالعربية والإنجليزية','Arabic and English'],['بلا إعلانات ولا دردشة عامة','No ads, no public chat']])
  assert.ok(landing.includes("tr('"+ar+"','"+en+"')"),en);
 assert.ok(landing.indexOf('hero-points')<landing.indexOf('hero-footnote'),'facts sit above the footnote');
});

test('skip control: a real button with a label in both languages, after the hero scene',()=>{
 assert.ok(landing.includes('<button type="button" className="hero-skip"'));
 assert.ok(landing.includes("tr('تخطَّ الحركة','Skip animation')"));
 assert.ok(landing.indexOf('<HeroScene/>')<landing.indexOf('hero-skip'));
 assert.ok(landing.includes("hero.classList.add('hero-still');hero.querySelector('.hero-buttons button')?.focus()"),'focus moves to the first hero button when the skip button hides');
});

test('skip CSS: stops the clip, hides itself after the clip, nothing infinite',()=>{
 assert.ok(!/infinite/.test(motion));
 assert.ok(motion.includes('.hero.hero-still .hero-scene *{animation:none!important}'));
 assert.match(motion,/\.hero \.hero-skip\{[^}]*usam-skip-hide 200ms linear 3300ms forwards/);
 assert.ok(brand.includes('.hero-skip:focus-visible{outline:3px solid'),'visible keyboard focus');
 assert.ok(!/font:[^;]*inherit/.test(brand),'no invalid font shorthand');
 assert.ok(brand.includes('font-family:inherit;font-weight:700;font-size:13px;line-height:1;'),'R1 font properties');
 assert.ok(brand.includes('@media (max-width:850px){.hero .hero-skip.hero-skip{position:static;display:block;margin:12px auto 0}}'),'R2 skip button in the flow on small screens');
});

test('reduced motion: no skip control, the hero rests on its final frame',()=>{
 const block=motion.slice(motion.indexOf('@media (prefers-reduced-motion:reduce)'));
 assert.ok(block.includes('.hero .hero-skip{display:none!important}'));
 assert.ok(block.includes('.hero-scene *'),'hero animations stay off');
});
