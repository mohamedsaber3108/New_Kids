// Order 017 / matrix FE-01: signed-out visitors who click a public world card see a public world page,
// not the sign-in card, also while the backend check is loading. Signed-in users and demo mode still open the app world.
// Public cards live on the home page (main.jsx landing) and on /worlds and /learn (public-journey.jsx).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
const pj=readFileSync(new URL('../src/public-journey.jsx',import.meta.url),'utf8');
const PUBLIC_WORLD={english:'/english',coding:'/coding',ai:'/ai-literacy',creativity:'/creativity'};
const worldLink=(id,backend,who)=>backend!==false&&!who&&PUBLIC_WORLD[id]?PUBLIC_WORLD[id]:'/app/worlds/'+id;

test('helper is defined with the four public world pages',()=>{
 assert.ok(main.includes("const PUBLIC_WORLD={english:'/english',coding:'/coding',ai:'/ai-literacy',creativity:'/creativity'};"));
 assert.ok(main.includes("function worldLink(id){return backend!==false&&!who&&PUBLIC_WORLD[id]?PUBLIC_WORLD[id]:'/app/worlds/'+id}"));
 assert.ok(!main.includes("function worldLink(id){return backend===true&&!who"),'old rule that sent loading visitors to sign-in is gone');
});

test('home-page world cards use the helper; app cards do not',()=>{
 assert.ok(main.split("key={w.id} className=\"world-card\" onClick={()=>nav(worldLink(w.id))}").length-1>=1,'home cards use worldLink');
 assert.equal(main.split("key={w.id} className=\"world-card\" onClick={()=>nav('/app/worlds/'+w.id)}").length-1,0);
 assert.ok(main.includes("className=\"world-card\" key={w.id} onClick={()=>nav('/app/worlds/'+w.id)}"),'app world cards unchanged');
});

test('/worlds and /learn (PublicJourney) world cards use the helper',()=>{
 assert.ok(main.includes('<PublicJourney key={path} path={path} tr={tr} lang={lang} nav={nav} speak={speak} worldLink={worldLink}/>'),'main.jsx passes worldLink');
 assert.ok(pj.includes("export function PublicJourney({path,tr,lang,nav,speak,worldLink=id=>'/app/worlds/'+id}){"),'safe default when not passed');
 assert.ok(pj.includes('<button key={w.id} onClick={()=>nav(worldLink(w.id))}>'),'public world cards use worldLink');
 assert.ok(!pj.includes("<button key={w.id} onClick={()=>nav('/app/worlds/'+w.id)}>"),'old direct app link is gone');
});

test('/worlds and /learn are rendered by PublicJourney',()=>{
 const at=main.indexOf("'/how-it-works','/learn','/worlds'");
 assert.ok(at>-1&&main.indexOf('<PublicJourney',at)>at,'route list sends /worlds and /learn to PublicJourney');
});

test('each public target is a real public page route',()=>{
 for(const p of Object.values(PUBLIC_WORLD)) assert.ok(main.includes("'"+p+"'"),p);
});

test('the rule gives the right target in each state',()=>{
 assert.equal(worldLink('english',true,null),'/english','signed out: public page');
 assert.equal(worldLink('english',null,null),'/english','loading, signed out: public page');
 assert.equal(worldLink('ai',true,null),'/ai-literacy','signed out: AI public page');
 assert.equal(worldLink('thinking',true,null),'/app/worlds/thinking','no public page: sign-in gate as before');
 assert.equal(worldLink('english',true,'LEARNER'),'/app/worlds/english','signed in: app world');
 assert.equal(worldLink('english',null,'LEARNER'),'/app/worlds/english','loading, signed in: app world');
 assert.equal(worldLink('coding',false,null),'/app/worlds/coding','demo: app world');
});
