// T001: the mission player's choice list and retry panel are capped at the band limit (rendered for real).
import {test,before} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtempSync,mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {PRESENTATION,choiceView} from '../src/presentation.js';

let player;
before(async()=>{
 const cache=fileURLToPath(new URL('../node_modules/.cache/',import.meta.url));mkdirSync(cache,{recursive:true});
 const dir=mkdtempSync(join(cache,'usam-choices-'));
 const out=await build({entryPoints:[fileURLToPath(new URL('../src/session-player.jsx',import.meta.url))],bundle:true,format:'esm',platform:'node',write:false,packages:'external',jsx:'transform',logLevel:'silent'});
 const file=join(dir,'session-player.mjs');writeFileSync(file,out.outputFiles[0].text);
 player=await import(pathToFileURL(file).href);
});
const opts=['one','two','three','four','five','six'];
const buttons=html=>[...html.matchAll(/<button[^>]*>([^<]*)<\/button>/g)].map(m=>m[1]);
const en=(ar,e)=>e;

test('choice list: 6 options show 3, 4, 5, 6 for bands A to D, and the answer is always there',()=>{
 for(const [band,max] of [['explorer',3],['maker',4],['inventor',5],['pioneer',6]]){
  for(const answer of [0,3,5]){
   const html=renderToStaticMarkup(React.createElement(player.NarrativeChoices,{opts,presentation:PRESENTATION[band],answer,checked:false,selected:null,onPick(){}}));
   const shown=buttons(html);
   assert.equal(shown.length,max,band+' answer '+answer);
   assert.ok(shown.includes(opts[answer]),band+': the answer is shown');
  }
 }
});

test('choice list: flag off shows every option; a selected option keeps its original index',()=>{
 assert.equal(buttons(renderToStaticMarkup(React.createElement(player.NarrativeChoices,{opts,presentation:null,answer:2,checked:false,selected:null,onPick(){}}))).length,6);
 const html=renderToStaticMarkup(React.createElement(player.NarrativeChoices,{opts,presentation:PRESENTATION.explorer,answer:5,checked:false,selected:5,onPick(){}}));
 assert.match(html,/<button class="selected"[^>]*>six<\/button>/);
});

test('retry panel: shows only the capped options, never the hidden ones',()=>{
 const q={answer:5,hintAr:'h',hintEn:'hint',explainAr:'e',explainEn:'explain'};
 const visible=choiceView(opts,PRESENTATION.explorer,5).map(o=>o.index);
 const html=renderToStaticMarkup(React.createElement(player.AnswerFeedback,{q,opts,visible,selected:0,retry:{pick:null},reveal:false,tr:en,setRetry(){},setReveal(){}}));
 const panel=html.slice(html.indexOf('narrative-retry'));
 const shown=buttons(panel.replace(/<bdi>|<\/bdi>/g,'')).filter(t=>opts.includes(t));
 assert.deepEqual(shown.sort(),visible.filter(i=>i!==0).map(i=>opts[i]).sort(),'retry options are the visible ones minus the wrong pick');
 assert.ok(shown.length<opts.length-1);
 const all=renderToStaticMarkup(React.createElement(player.AnswerFeedback,{q,opts,selected:0,retry:{pick:null},reveal:false,tr:en,setRetry(){},setReveal(){}}));
 const allShown=buttons(all.slice(all.indexOf('narrative-retry')).replace(/<bdi>|<\/bdi>/g,'')).filter(t=>opts.includes(t));
 assert.equal(allShown.length,5,'flag off: all other options');
});

test('choice view guards: an answer index outside the list does not drop a choice',()=>{
 assert.equal(choiceView(opts,PRESENTATION.explorer,99).length,3);
 assert.equal(choiceView(opts,PRESENTATION.explorer,-1).length,3);
 assert.equal(choiceView(opts,PRESENTATION.explorer).length,3);
});
