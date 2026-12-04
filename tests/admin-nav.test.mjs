// ADM-01 (first part): kids-only admin menu; each admin tab has its own address.
import {test,before} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

let ui;
before(async()=>{
 const cache=fileURLToPath(new URL('../node_modules/.cache/',import.meta.url));mkdirSync(cache,{recursive:true});
 const out=await build({entryPoints:[fileURLToPath(new URL('../src/operations.jsx',import.meta.url))],bundle:true,format:'esm',platform:'node',write:false,external:['react','react-dom','lucide-react'],jsx:'transform',resolveExtensions:['.js','.jsx','.mjs'],logLevel:'silent'});
 const file=join(mkdtempSync(join(cache,'usam-adminnav-')),'operations.mjs');writeFileSync(file,out.outputFiles[0].text);
 ui=await import(pathToFileURL(file).href);
});
const en=(a,e)=>e;

test('each tab has an address and the address opens that tab',()=>{
 assert.deepEqual(ui.ADMIN_TABS,{overview:'/admin',guardians:'/admin/guardians',curriculum:'/admin/curriculum',moderation:'/admin/reports',audit:'/admin/audit'});
 for(const [tab,path] of Object.entries(ui.ADMIN_TABS)){assert.equal(ui.adminTabFromPath(path),tab);assert.equal(ui.adminTabFromPath(path+'/'),tab)}
 assert.equal(ui.adminTabFromPath('/admin/unknown'),null,'unknown admin address is not found, not Overview');
 assert.equal(ui.adminTabFromPath(undefined),null);
});

test('rendered: /admin/audit opens the audit tab and marks it as the current page',()=>{
 const h=renderToStaticMarkup(React.createElement(ui.StaffConsole,{role:'ADMIN',path:'/admin/audit',tr:en,nav(){},onLogout(){}}));
 assert.match(h,/aria-current="page"[^>]*>Audit log</);
 assert.match(h,/Recent actions/);
 assert.doesNotMatch(h,/Guardian verification queue/);
 const g=renderToStaticMarkup(React.createElement(ui.StaffConsole,{role:'ADMIN',path:'/admin/guardians',tr:en,nav(){},onLogout(){}}));
 assert.match(g,/Guardian verification queue/);
});

test('a moderator still sees only the reports tab',()=>{
 const h=renderToStaticMarkup(React.createElement(ui.StaffConsole,{role:'MODERATOR',path:'/admin/audit',tr:en,nav(){},onLogout(){}}));
 assert.doesNotMatch(h,/Audit log|Guardian verification queue/);
 assert.match(h,/aria-current="page"[^>]*>Reports</);
});

test('the admin side menu leads with the kids groups and has no money or shop item',()=>{
 const src=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
 const nav=src.slice(src.indexOf('admin:[[Home'),src.indexOf(']]',src.indexOf('admin:[[Home'))+2);
 const paths=[...nav.matchAll(/'(\/[a-z/-]*)'\]/g)].map(m=>m[1]);
 assert.deepEqual(paths.slice(0,6),['/admin','/admin/guardians','/moderator','/admin/missions','/admin/feature-flags','/admin/audit']);
 for(const label of ['Overview','Guardians','Safety desk','Content','Settings','Audit log'])assert.ok(nav.includes("'"+label+"'"),label);
 assert.doesNotMatch(nav,/payment|billing|shop|store|price|finance/i);
 assert.match(src,/adminTabFromPath\(path\)\?<StaffConsole role="ADMIN" path=\{path\}[^>]*\/>:notFound\(\)/,'unknown /admin/x shows Not found');
 assert.doesNotMatch(nav,/Safety and reports|Reports'/,'no label overlap with the Reports tab');
});

test('no remount on a tab switch: the tab comes from the address, StaffConsole has no key',()=>{
 const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8'),ops=readFileSync(new URL('../src/operations.jsx',import.meta.url),'utf8');
 assert.doesNotMatch(main,/<StaffConsole key=/);
 assert.match(ops,/const tab=role==='ADMIN'\?\(adminTabFromPath\(path\)\|\|'overview'\):modTab;/);
 assert.match(ops,/onClick=\{\(\)=>role==='ADMIN'\?nav\(ADMIN_TABS\[t\]\):setTab\(t\)\}/);
 // The browser gate scripts/verify-forms.mjs types a draft, switches tab and back, and checks the draft is kept.
 assert.match(readFileSync(new URL('../scripts/verify-forms.mjs',import.meta.url),'utf8'),/admin draft survives a tab switch and back/);
});

test('rendered: the same component shows a different tab when only the address changes',()=>{
 const one=renderToStaticMarkup(React.createElement(ui.StaffConsole,{role:'ADMIN',path:'/admin/curriculum',tr:en,nav(){},onLogout(){}}));
 assert.match(one,/New mission draft/);
 assert.match(renderToStaticMarkup(React.createElement(ui.StaffConsole,{role:'ADMIN',path:'/admin/reports',tr:en,nav(){},onLogout(){}})),/aria-current="page"[^>]*>Reports</);
 assert.match(one,/أولياء الأمور|Guardians/);
});
