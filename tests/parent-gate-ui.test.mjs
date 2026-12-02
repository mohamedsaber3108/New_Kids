// Gate follow-up: error messages, Cancel makes no request and leaves the session, focus trap code.
import {test,before} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtempSync,mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL,fileURLToPath} from 'node:url';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createApp} from '../server/app.mjs';

let ui;
before(async()=>{
 const cache=fileURLToPath(new URL('../node_modules/.cache/',import.meta.url));mkdirSync(cache,{recursive:true});
 const out=await build({entryPoints:[fileURLToPath(new URL('../src/parent-gate.jsx',import.meta.url))],bundle:true,format:'esm',platform:'node',write:false,external:['react','react-dom'],jsx:'transform',logLevel:'silent'});
 const file=join(mkdtempSync(join(cache,'usam-gate-')),'parent-gate.mjs');writeFileSync(file,out.outputFiles[0].text);
 ui=await import(pathToFileURL(file).href);
});
const en=(a,e)=>e,ar=a=>a;

test('error messages: wrong password, too many tries, session ended, network (EN and AR)',()=>{
 assert.equal(ui.gateErrorMessage('parent_gate_failed',en),'That is not the grown-up password.');
 assert.equal(ui.gateErrorMessage('rate_limited',en),'Too many tries. Wait a minute.');
 assert.equal(ui.gateErrorMessage('sign_in_required',en),'The session ended. Ask a grown-up to sign in.');
 for(const c of ['Failed to fetch','api_unavailable','network_error'])assert.equal(ui.gateErrorMessage(c,en),'Could not reach the server. Try again.');
 assert.notEqual(ui.gateErrorMessage('Failed to fetch',ar),ui.gateErrorMessage('parent_gate_failed',ar));
});

test('Cancel calls onCancel only: no request and no navigation',async()=>{
 const calls=[],gone=[];let cancelled=0;
 const a=ui.gateActions({call:async(...x)=>{calls.push(x)},go:p=>gone.push(p),onCancel:()=>cancelled++});
 a.cancel();
 assert.equal(cancelled,1);assert.equal(calls.length,0);assert.equal(gone.length,0);
 assert.equal(await a.submit('pw'),null);assert.deepEqual(calls[0],['/learner/return-to-guardian',{method:'POST',body:{password:'pw'}}]);assert.deepEqual(gone,['/guardian']);
 const net=ui.gateActions({call:async()=>{throw new TypeError('Failed to fetch')},go:()=>{throw new Error('no')},onCancel:()=>{}});
 assert.equal(await net.submit('pw'),'Failed to fetch');
});

test('behaviour: after Cancel and after a wrong try the child session is unchanged',async()=>{
 const app=createApp({database:':memory:',secureCookies:false,publicOrigin:'',adminEmail:'admin@example.test',adminPassword:'Admin-Password-Long-123'});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.server.address().port;
 const http=async(path,{method='GET',body,cookie}={})=>{const res=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(method!=='GET'?{Origin:base}:{}),...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});let data=null;try{data=await res.json()}catch{}if(!res.ok)throw new Error(data?.error||'request_failed');return {data,cookie:res.headers.get('set-cookie')?.split(';')[0]}};
 try{
  const admin=(await http('/api/auth/login',{method:'POST',body:{email:'admin@example.test',password:'Admin-Password-Long-123'}})).cookie;
  const reg=await http('/api/auth/register',{method:'POST',body:{email:'cancel@example.test',password:'Guardian-Password-123',displayName:'Parent'}});
  const gid=(await http('/api/admin/guardians/pending',{cookie:admin})).data.guardians.find(g=>g.email==='cancel@example.test').id;
  await http('/api/admin/guardians/'+gid+'/approve',{method:'POST',cookie:admin,body:{attestation:true}});
  const kid=(await http('/api/guardians/learners',{method:'POST',cookie:reg.cookie,body:{nickname:'Kid',ageYear:9}})).data.id;
  const child=(await http('/api/guardians/learners/'+kid+'/enter',{method:'POST',cookie:reg.cookie,body:{}})).cookie;
  const count=()=>app.db.prepare('SELECT count(*) AS n FROM sessions WHERE learner_id=?').get(kid).n;
  const sessionsBefore=count();
  const act=ui.gateActions({call:(p,o)=>http('/api'+p,{...o,cookie:child}),go:()=>{},onCancel:()=>{}});
  act.cancel();
  assert.equal(count(),sessionsBefore,'Cancel leaves the child sessions as they were');
  assert.ok((await http('/api/learners/'+kid+'/snapshot',{cookie:child})).data,'child still signed in after Cancel');
  assert.equal(await act.submit('wrong-password'),'parent_gate_failed');
  assert.equal(count(),sessionsBefore,'a wrong try leaves the child sessions as they were');
 }finally{await new Promise(r=>app.server.close(()=>{app.db.close();r()}))}
});

test('dialog markup and focus code: role, label, Cancel, trap, restore, stable onCancel',()=>{
 const html=renderToStaticMarkup(React.createElement(ui.ParentGate,{tr:en,onCancel:()=>{}}));
 assert.match(html,/role="dialog" aria-modal="true" aria-labelledby="parent-gate-title"/);
 assert.match(html,/>Cancel</);assert.match(html,/autoComplete="new-password"|autocomplete="new-password"/);
 const src=readFileSync(new URL('../src/parent-gate.jsx',import.meta.url),'utf8');
 assert.ok(src.includes("if(e.key!=='Tab'||!box.current)return;"),'Tab is trapped');
 assert.ok(src.includes('before.focus()'),'focus is restored on close');
 assert.ok(src.includes('cancelRef.current=onCancel;')&&src.includes('},[]);'),'effect runs once; onCancel read through a ref');
});
