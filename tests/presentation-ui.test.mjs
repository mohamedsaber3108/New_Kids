// T001 (P-01) UI: renders the REAL components (compiled with esbuild) for the guardian control and the rewards streak.
import {test,before} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {PRESENTATION,shellAttributes,choiceView,fitCopy} from '../src/presentation.js';
import {demoPresentation} from '../src/use-presentation.js';

let band;
before(async()=>{
 const cache=fileURLToPath(new URL('../node_modules/.cache/',import.meta.url));mkdirSync(cache,{recursive:true});
 const dir=mkdtempSync(join(cache,'usam-band-'));
 const out=await build({entryPoints:[fileURLToPath(new URL('../src/band-control.jsx',import.meta.url))],bundle:true,format:'esm',platform:'node',write:false,external:['react','react-dom'],jsx:'transform',logLevel:'silent'});
 const file=join(dir,'band-control.mjs');writeFileSync(file,out.outputFiles[0].text);
 band=await import(pathToFileURL(file).href);
});
const en=(ar,e)=>e;

test('guardian control: three choices, honest copy, current band and its choice limit (EN)',()=>{
 const html=renderToStaticMarkup(React.createElement(band.BandOverrideControl,{tr:en,child:{id:'k1',experience_band:'maker',band_override:0}}));
 assert.match(html,/Experience level/);
 assert.match(html,/does not change recorded progress/);
 assert.match(html,/Maker/);
 assert.match(html,new RegExp('Up to '+PRESENTATION.maker.maxChoices+' choices'));
 assert.equal((html.match(/type="radio"/g)||[]).length,3);
 assert.match(html,/One step simpler/);assert.match(html,/Match age/);assert.match(html,/One step more advanced/);
 assert.match(html,/checked=""\s+value="0"/,'the current override is selected');
 assert.match(html,/<button class="btn primary" disabled="">/,'save is disabled until the choice changes');
});

test('guardian control (AR): Arabic copy and the same three choices',()=>{
 const html=renderToStaticMarkup(React.createElement(band.BandOverrideControl,{tr:(a)=>a,child:{id:'k1',experience_band:'explorer',band_override:-1}}));
 assert.match(html,/مستوى تجربة الطفل/);
 assert.match(html,/المستكشف/);
 assert.equal((html.match(/type="radio"/g)||[]).length,3);
 assert.match(html,/checked=""\s+value="-1"/);
});

test('guardian control: an unknown band shows no band line and does not crash',()=>{
 const html=renderToStaticMarkup(React.createElement(band.BandOverrideControl,{tr:en,child:{id:'k1',experience_band:null}}));
 assert.ok(!/Up to/.test(html));
});

test('demo presentation is off unless opted in, then follows the stored age',()=>{
 assert.deepEqual(demoPresentation({ageYear:8},false),{enabled:false,band:null,presentation:null});
 const on=demoPresentation({ageYear:8,ageBand:'7-9'},true);
 assert.equal(on.enabled,true);assert.equal(on.band,'explorer');assert.equal(on.presentation.minTargetPx,64);
 assert.equal(demoPresentation({ageBand:'13-15'},true).band,'pioneer');
 assert.equal(demoPresentation({},true).enabled,false,'no age at all: nothing is guessed');
});

test('shell wiring: the shell reads the contract only when enabled; the stylesheet has no raw colours or physical sides',()=>{
 const css=readFileSync(new URL('../src/presentation.css',import.meta.url),'utf8');
 assert.ok(!/#[0-9a-fA-F]{3,8}\b|rgba?\(/.test(css),'no raw colours');
 assert.ok(!/\b(left|right|margin-left|margin-right|padding-left|padding-right)\s*:/.test(css),'logical properties only');
 assert.ok(/prefers-reduced-motion:\s*reduce/.test(css)&&/--usam-motion-scale:\s*0/.test(css),'reduced motion wins');
 for(const [letter,p] of [['A',PRESENTATION.explorer],['B',PRESENTATION.maker],['C',PRESENTATION.inventor],['D',PRESENTATION.pioneer]]){
  assert.ok(new RegExp('\\[data-band="'+letter+'"\\]\\s*\\{\\s*--usam-motion-scale:\\s*'+String(p.motion).replace('.','\\.')).test(css),'motion '+letter);
 }
});

test('shell attributes: none without a contract, and the contract values with one',()=>{
 assert.deepEqual(shellAttributes(null),{});
 const a=shellAttributes(PRESENTATION.explorer);
 assert.equal(a['data-band'],'A');assert.equal(a['data-character-mode'],'hero');assert.equal(a['data-copy-budget'],60);assert.equal(a.style['--usam-target'],'64px');
 assert.equal(shellAttributes(PRESENTATION.pioneer).style['--usam-target'],'44px');
});

test('choice view: caps at the band limit, always keeps the answer, keeps original indexes',()=>{
 const six=['a','b','c','d','e','f'];
 const all=choiceView(six,null,4);
 assert.equal(all.length,6,'flag off: every choice');
 const A=choiceView(six,PRESENTATION.explorer,5);
 assert.equal(A.length,3);assert.ok(A.some(o=>o.index===5&&o.text==='f'),'the answer is kept');
 assert.deepEqual(A.map(o=>o.index),[...A.map(o=>o.index)].sort((x,y)=>x-y),'original order');
 assert.equal(choiceView(six,PRESENTATION.maker,0).length,4);
 assert.equal(choiceView(six,PRESENTATION.pioneer,2).length,6);
 assert.equal(choiceView(['a','b','c'],PRESENTATION.explorer,1).length,3,'3 choices stay 3');
 assert.deepEqual(choiceView(null,PRESENTATION.explorer),[]);
});

test('copy fit: whole sentences only, never empty, first sentence always kept',()=>{
 const text='First idea here. Second idea here. Third idea here that is long enough to pass the budget for sure.';
 assert.equal(fitCopy(text,null),text,'flag off: unchanged');
 assert.equal(fitCopy(text,{copyBudget:600}),text);
 assert.equal(fitCopy(text,{copyBudget:40}),'First idea here. Second idea here.');
 assert.equal(fitCopy(text,{copyBudget:5}),'First idea here.','the first sentence stays even over budget');
 assert.equal(fitCopy('نص عربي قصير. جملة ثانية طويلة جدًا بعض الشيء.',{copyBudget:20}),'نص عربي قصير.');
 assert.equal(fitCopy(undefined,PRESENTATION.explorer),undefined);
});

test('rewards page: the day streak shows only for the daily-optional band',async()=>{
 const cache=fileURLToPath(new URL('../node_modules/.cache/',import.meta.url));
 const dir=mkdtempSync(join(cache,'usam-rewards-'));
 const out=await build({entryPoints:[fileURLToPath(new URL('../src/extra.jsx',import.meta.url))],bundle:true,format:'esm',platform:'node',write:false,packages:'external',jsx:'transform',logLevel:'silent',loader:{'.js':'jsx'}});
 const file=join(dir,'extra.mjs');writeFileSync(file,out.outputFiles[0].text);
 const mod=await import(pathToFileURL(file).href);
 const state={completed:{},projects:[],evidence:[],activities:[],gamification:{}};
 const render=presentation=>renderToStaticMarkup(React.createElement(mod.RewardsPage,{tr:en,state,update(){},nav(){},backend:false,presentation}));
 assert.match(render(null),/day streak/,'flag off: unchanged');
 assert.match(render(PRESENTATION.inventor),/day streak/);
 for(const b of ['explorer','maker','pioneer'])assert.ok(!/day streak/.test(render(PRESENTATION[b])),b+' hides the day streak');
});
