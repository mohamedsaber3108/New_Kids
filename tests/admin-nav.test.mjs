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
 assert.equal(ui.adminTabFromPath('/admin/unknown'),'overview');
 assert.equal(ui.adminTabFromPath(undefined),'overview');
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
 for(const label of ['Overview','Guardians','Safety and reports','Content','Settings','Audit log'])assert.ok(nav.includes("'"+label+"'"),label);
 assert.doesNotMatch(nav,/payment|billing|shop|store|price|finance/i);
 assert.match(src,/<StaffConsole key=\{path\} role="ADMIN" path=\{path\}/);
});
