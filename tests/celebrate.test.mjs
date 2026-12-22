// Matrix FE-06: lesson-complete celebration. Finite, kit tokens, sparkles only for a full score,
// a kind companion line for every result, and nothing moves under reduced motion.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const css=readFileSync(new URL('../src/motion.css',import.meta.url),'utf8');
const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');

test('celebration markup: full/partial flag, sparkles hidden from screen readers, companion line announced',()=>{
 assert.ok(main.includes("data-celebrate={score===m.questions.length?'full':'partial'}"));
 assert.ok(main.includes('<div className="celebrate" aria-hidden="true">'));
 assert.equal(main.split('className="cel-spark c').length-1,4,'four sparkles');
 assert.ok(main.includes('<div className="complete-companion" role="status"><Character person={companions.find(c=>c.id===w.companion)} size="sm" mood={score===m.questions.length?\'happy\':\'encouraging\'}/>'));
 assert.ok(main.includes("tr('رائع! كل الإجابات صحيحة.','Brilliant! Every answer was right.')"));
 assert.ok(main.includes("tr('محاولة جميلة! الأخطاء تساعدنا نتعلّم.','Nice try! Mistakes help us learn.')"));
});

test('celebration CSS: every animation plays once and uses the kit tokens',()=>{
 assert.ok(!/infinite/.test(css),'no infinite animation');
 assert.match(css,/\.complete-card \.celebrate-star\{[^}]*usam-celebrate-pop 600ms var\(--usam-motion-easing-standard\) backwards/);
 assert.match(css,/\.complete-card \.cel-spark\{[^}]*usam-spark 900ms ease-out 300ms 1 backwards/);
 assert.match(css,/\.complete-card \.result-dots span\{[^}]*usam-rise/);
 assert.ok(css.includes('var(--usam-motion-duration-stagger)'));
 assert.match(css,/\.complete-companion\{[^}]*var\(--usam-motion-duration-page-fade\)/);
});

test('no pressure: a partial score gets no sparkles',()=>{
 assert.ok(css.includes('.complete-card[data-celebrate="partial"] .cel-spark{display:none}'));
});

test('reduced motion: celebration and companion stop, sparkles hidden; older rules kept',()=>{
 const block=css.slice(css.indexOf('@media (prefers-reduced-motion:reduce)'));
 assert.ok(block.includes('.complete-card *')&&block.includes('.complete-companion'));
 assert.ok(block.includes('animation:none!important')&&block.includes('transition:none!important'));
 assert.ok(block.includes('.complete-card .cel-spark{display:none!important}'));
 assert.ok(block.includes('.hero-scene *')&&block.includes('.world-grid>*'),'pass 1 selectors still covered');
});
