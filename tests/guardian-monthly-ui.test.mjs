// Monthly report tab (part 2): renders the REAL component (src/guardian-monthly.jsx, compiled with esbuild).
import {test,before} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {monthlyReport} from '../server/engines/monthly-report.mjs';
import {worlds} from '../src/data.js';

let ui;
before(async()=>{
 const cache=fileURLToPath(new URL('../node_modules/.cache/',import.meta.url));mkdirSync(cache,{recursive:true});
 const dir=mkdtempSync(join(cache,'usam-monthly-'));
 const out=await build({entryPoints:[fileURLToPath(new URL('../src/guardian-monthly.jsx',import.meta.url))],bundle:true,format:'esm',platform:'node',write:false,external:['react','react-dom'],jsx:'transform',logLevel:'silent'});
 const file=join(dir,'guardian-monthly.mjs');writeFileSync(file,out.outputFiles[0].text);
 ui=await import(pathToFileURL(file).href);
});
const en=(ar,e)=>e,ar=a=>a;
const worldOfMission=()=>'english';
const NOW=Date.parse('2026-11-30T12:00:00Z');

test('populated month: tiles with change, lists, per-world table, IQ note (EN and AR)',()=>{
 const ev=[
  {missionId:'m1',kind:'quiz',score:4,total:4,at:'2026-11-02T10:00:00Z'},
  {missionId:'m2',kind:'quiz',score:4,total:4,at:'2026-11-03T10:00:00Z'},
  {missionId:'m3',kind:'quiz',score:3,total:4,at:'2026-11-04T10:00:00Z'},
  {missionId:'m1',kind:'quiz',score:2,total:4,at:'2026-10-04T10:00:00Z'}
 ];
 const report=monthlyReport({evidence:ev,usageByDay:[{day:'2026-11-02',minutes:10}],worlds,worldOfMission,month:'2026-11',now:NOW});
 const html=renderToStaticMarkup(React.createElement(ui.MonthlyReportView,{report,tr:en}));
 assert.match(html,/data-testid="tile-missionsCompleted"><strong>2<\/strong>/);
 assert.match(html,/Missions fully completed/);
 assert.match(html,/\+2 vs last month/);
 assert.match(html,/Strengths/);
 assert.match(html,/Activity by world/);
 assert.match(html,/Not a test score and not an IQ measure/);
 const english=worlds.find(w=>w.id==='english');
 assert.ok(html.includes(english.en),'world names, not ids');
 const arHtml=renderToStaticMarkup(React.createElement(ui.MonthlyReportView,{report,tr:ar}));
 assert.match(arHtml,/مهمات أُنجزت بالكامل/);
 assert.match(arHtml,/ليس مقياسًا للذكاء/);
 assert.ok(arHtml.includes(english.ar));
});

test('empty month: honest empty state and the note, no tiles',()=>{
 const report=monthlyReport({evidence:[],worlds,worldOfMission,month:'2026-08',now:NOW});
 const html=renderToStaticMarkup(React.createElement(ui.MonthlyReportView,{report,tr:en}));
 assert.match(html,/No recorded activity this month/);
 assert.match(html,/not an IQ measure/);
 assert.ok(!html.includes('tile-missionsCompleted'));
});

test('Change: same, up, down and missing values',()=>{
 const r=v=>renderToStaticMarkup(React.createElement(ui.Change,{value:v,tr:en}));
 assert.match(r(0),/Same as last month/);
 assert.match(r(3),/\+3 vs last month/);
 assert.match(r(-2),/-2 vs last month/);
 assert.equal(r(null),'');
});

test('guardian child page has the Monthly report tab wired to the component',()=>{
 const ops=readFileSync(new URL('../src/operations.jsx',import.meta.url),'utf8');
 assert.ok(ops.includes("import {GuardianMonthly} from './guardian-monthly.jsx';"));
 assert.ok(ops.includes("'activity','monthly','safety'"));
 assert.ok(ops.includes("monthly:tr('التقرير الشهري','Monthly report')"));
 assert.ok(ops.includes("{childTab==='monthly'&&<GuardianMonthly key={selected} learnerId={selected} tr={tr}/>}"));
});
