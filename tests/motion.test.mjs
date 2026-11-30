// UI pass 1 (order 017): motion rules are finite, use the kit tokens and switch off for reduced motion.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const css=readFileSync(new URL('../src/motion.css',import.meta.url),'utf8');
const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');

test('motion.css is loaded by the app',()=>{
 assert.ok(main.includes("import './motion.css';"));
});

test('no animation repeats forever',()=>{
 assert.ok(!/infinite/.test(css),'no infinite animation');
});

test('motion uses the shared kit tokens',()=>{
 for(const token of ['--usam-motion-duration-page-fade','--usam-motion-easing-standard','--usam-motion-duration-stagger','--usam-motion-duration-hover','--usam-motion-distance-rise'])
  assert.ok(css.includes('var('+token+')'),token);
});

test('reduced motion switches every animation and transition off',()=>{
 const block=css.slice(css.indexOf('@media (prefers-reduced-motion:reduce)'));
 assert.ok(block.includes('animation:none!important')&&block.includes('transition:none!important'));
 assert.ok(block.includes('.hero-scene *')&&block.includes('.world-grid>*'));
});

test('entrances use fill mode backwards so hover still works',()=>{
 assert.ok(/usam-page-in [^;]*backwards/.test(css));
 assert.ok(/usam-rise [^;]*backwards/.test(css));
});

test('delayed stars use fill mode backwards so they do not show early',()=>{
 assert.ok(/usam-twinkle [^;}]*backwards/.test(css));
});

test('world-card hover beats the older styles.css rule that loads later',()=>{
 const motionAt=main.indexOf("import './motion.css';");
 const stylesAt=main.indexOf("import './styles.css';");
 assert.ok(motionAt>-1&&stylesAt>-1);
 if(motionAt<stylesAt){
  assert.ok(css.includes('.world-card.world-card{transition:'),'transition rule outranks .world-card');
  assert.ok(css.includes('.world-card.world-card:hover'),'hover rule outranks .world-card:hover');
 }
});
