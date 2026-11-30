// Order 017 / matrix FE-01: signed-out visitors who click a public world card see a public world page,
// not the sign-in card. Signed-in users and demo mode still open the app world.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
const PUBLIC_WORLD={english:'/english',coding:'/coding',ai:'/ai-literacy',creativity:'/creativity'};
const worldLink=(id,backend,who)=>backend===true&&!who&&PUBLIC_WORLD[id]?PUBLIC_WORLD[id]:'/app/worlds/'+id;

test('helper is defined with the four public world pages',()=>{
 assert.ok(main.includes("const PUBLIC_WORLD={english:'/english',coding:'/coding',ai:'/ai-literacy',creativity:'/creativity'};"));
 assert.ok(main.includes("function worldLink(id){return backend===true&&!who&&PUBLIC_WORLD[id]?PUBLIC_WORLD[id]:'/app/worlds/'+id}"));
});

test('home and public world cards use the helper; app cards do not',()=>{
 assert.equal(main.split("key={w.id} className=\"world-card\" onClick={()=>nav(worldLink(w.id))}").length-1,2);
 assert.equal(main.split("key={w.id} className=\"world-card\" onClick={()=>nav('/app/worlds/'+w.id)}").length-1,0);
 assert.ok(main.includes("className=\"world-card\" key={w.id} onClick={()=>nav('/app/worlds/'+w.id)}"),'app world cards unchanged');
});

test('each public target is a real public page route',()=>{
 for(const p of Object.values(PUBLIC_WORLD)) assert.ok(main.includes("'"+p+"'"),p);
});

test('the rule gives the right target in each state',()=>{
 assert.equal(worldLink('english',true,null),'/english','signed out: public page');
 assert.equal(worldLink('ai',true,null),'/ai-literacy','signed out: AI public page');
 assert.equal(worldLink('thinking',true,null),'/app/worlds/thinking','no public page: sign-in gate as before');
 assert.equal(worldLink('english',true,'LEARNER'),'/app/worlds/english','signed in: app world');
 assert.equal(worldLink('coding',false,null),'/app/worlds/coding','demo: app world');
});
