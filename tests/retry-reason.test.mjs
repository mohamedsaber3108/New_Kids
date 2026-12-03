// NEW-05: after a wrong answer the child sees what they chose and a clue, can retry with fewer choices (practice only) or show the answer.
import {test,before} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {missions} from '../src/data.js';

let ui;
const src=readFileSync(new URL('../src/session-player.jsx',import.meta.url),'utf8');
before(async()=>{
 const cache=fileURLToPath(new URL('../node_modules/.cache/',import.meta.url));mkdirSync(cache,{recursive:true});
 const out=await build({entryPoints:[fileURLToPath(new URL('../src/session-player.jsx',import.meta.url))],bundle:true,format:'esm',platform:'node',write:false,external:['react','react-dom','lucide-react'],jsx:'transform',logLevel:'silent'});
 const file=join(mkdtempSync(join(cache,'usam-retry-')),'session-player.mjs');writeFileSync(file,out.outputFiles[0].text);
 ui=await import(pathToFileURL(file).href);
});

test('right answer: explanation at once, no retry',()=>{
 const f=ui.answerFeedback({selected:1,answer:1,optionCount:3});
 assert.deepEqual([f.wrong,f.showReason,f.showExplain,f.canRetry,f.canReveal,f.retryOptions.length],[false,false,true,false,false,0]);
});

test('wrong answer: reason and clue first, answer hidden, retry offered',()=>{
 const f=ui.answerFeedback({selected:2,answer:0,optionCount:3});
 assert.equal(f.wrong,true);assert.equal(f.showReason,true);assert.equal(f.showExplain,false);
 assert.equal(f.canRetry,true);assert.equal(f.canReveal,true);
});

test('retry has one fewer choice and never the one already picked',()=>{
 const f=ui.answerFeedback({selected:2,answer:0,optionCount:3,retry:{pick:null}});
 assert.deepEqual(f.retryOptions,[0,1]);assert.equal(f.canRetry,false);assert.equal(f.showExplain,false);
});

test('retry right shows the explanation; show answer shows it too',()=>{
 assert.equal(ui.answerFeedback({selected:2,answer:0,optionCount:3,retry:{pick:0}}).showExplain,true);
 assert.equal(ui.answerFeedback({selected:2,answer:0,optionCount:3,retry:{pick:1},reveal:true}).showExplain,true);
 assert.equal(ui.answerFeedback({selected:2,answer:0,optionCount:3,reveal:true}).showExplain,true);
});

test('two choices: no retry (it would give the answer away), show answer only',()=>{
 const f=ui.answerFeedback({selected:1,answer:0,optionCount:2});
 assert.equal(f.canRetry,false);assert.equal(f.canReveal,true);
});

test('score keeps the first answer: retry never calls setSelected and advance saves selected',()=>{
 assert.match(src,/body:\{choice:selected\}/);
 const panel=src.slice(src.indexOf('data-testid="retry-panel"'),src.indexOf('data-testid="retry-feedback"'));
 assert.ok(panel.length>0);assert.doesNotMatch(panel,/setSelected/);
 assert.match(src,/setRetry\(null\);setReveal\(false\);/);
 assert.match(src,/Practice only: your score does not change\./);
});

test('every mission question has a clue and an explanation in AR and EN',()=>{
 for(const m of missions)for(const q of m.questions){
  for(const k of ['hintAr','hintEn','explainAr','explainEn'])assert.ok(String(q[k]||'').trim(),m.id+' '+k);
  assert.ok(q.optionsAr.length===q.optionsEn.length&&q.answer<q.optionsEn.length,m.id+' options');
 }
});

test('the new labels exist in Arabic and English',()=>{
 for(const pair of [["جرّب مرة أخرى بخيارات أقل","Try again with fewer choices"],["اعرض الإجابة","Show the answer"],["اخترت: ","You chose: "],["الإجابة الصحيحة: ","The right answer: "]])
  assert.ok(src.includes("tr('"+pair[0]+"','"+pair[1]+"')"),pair[1]);
});
