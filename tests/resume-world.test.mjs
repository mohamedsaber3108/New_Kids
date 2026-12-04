// NEW-06 (free part): the world page continues the child's unfinished session in that world.
import {test,before} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtempSync,mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {missions} from '../src/data.js';

let ui;
before(async()=>{
 const cache=fileURLToPath(new URL('../node_modules/.cache/',import.meta.url));mkdirSync(cache,{recursive:true});
 const out=await build({entryPoints:[fileURLToPath(new URL('../src/world-hubs.jsx',import.meta.url))],bundle:true,format:'esm',platform:'node',write:false,external:['react','react-dom','lucide-react'],jsx:'transform',resolveExtensions:['.js','.jsx','.mjs'],logLevel:'silent'});
 const file=join(mkdtempSync(join(cache,'usam-resume-')),'world-hubs.mjs');writeFileSync(file,out.outputFiles[0].text);
 ui=await import(pathToFileURL(file).href);
});
const eng=missions.filter(m=>m.world==='english'),code=missions.find(m=>m.world==='coding');
const run=(id,mission,extra={})=>({id,missionId:mission.id,mode:'MISSION',status:'IN_PROGRESS',answers:[0],...extra});

test('no open session: nothing to resume',()=>{
 assert.equal(ui.resumeTarget('english',[]),null);
 assert.equal(ui.resumeTarget('english',undefined),null);
 assert.equal(ui.resumeTarget('english',[run('s1',eng[0],{status:'COMPLETE'})]),null);
});

test('only sessions of this world count',()=>{
 assert.equal(ui.resumeTarget('english',[run('c1',code)]),null);
 assert.equal(ui.resumeTarget('coding',[run('c1',code)]).run.id,'c1');
});

test('newest open session wins, with the right path and count',()=>{
 const r=ui.resumeTarget('english',[run('old',eng[0],{updatedAt:'2026-12-01T10:00:00Z'}),run('new',eng[1],{updatedAt:'2026-12-03T10:00:00Z',answers:[0,1]})]);
 assert.equal(r.run.id,'new');assert.equal(r.path,'/app/missions/'+eng[1].id+'/run/new');
 assert.equal(r.done,2);assert.equal(r.total,eng[1].questions.length);
});

test('practice sessions open the practice player; a full session is not offered',()=>{
 assert.equal(ui.resumeTarget('english',[run('p1',eng[0],{mode:'PRACTICE'})]).path,'/app/practice/session/p1');
 assert.equal(ui.resumeTarget('english',[run('f1',eng[0],{answers:eng[0].questions.map(()=>0)})]),null);
});

const en=(a,e)=>e;
const page=sessionRuns=>renderToStaticMarkup(React.createElement(ui.WorldHub,{worldId:'english',lang:'en',tr:en,nav(){},state:{completed:{},activities:[],sessionRuns}}));

test('rendered: the world page shows Continue where you stopped when a session is open',()=>{
 const h=page([run('s9',eng[0])]);
 assert.match(h,/data-testid="hub-resume"/);
 assert.match(h,new RegExp('Continue where you stopped: '+eng[0].en.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+' \\(1/'+eng[0].questions.length+'\\)'));
});

test('rendered: without an open session the old Continue a mission button stays',()=>{
 const h=page([]);
 assert.doesNotMatch(h,/hub-resume/);assert.match(h,/Continue a mission/);
});
