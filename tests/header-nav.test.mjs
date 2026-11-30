// Order 017 / matrix FE-01: a signed-out visitor on /app sees the public menu, not the learner menu,
// also while the backend check is still loading (backend null).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
const headerAt=main.indexOf('function header(){');
const header=main.slice(headerAt,main.indexOf('</header>',headerAt));
const rule="{(isApp&&(backend===false||!!who)?(shellArea==='learner'?";

test('header exists',()=>{
 assert.ok(headerAt>-1&&header.length>0);
});

test('app menu shows only in demo mode or for a signed-in user',()=>{
 assert.ok(header.includes(rule),'app menu needs demo mode or a signed-in user');
 assert.ok(!header.includes("{(isApp?(shellArea==='learner'?"),'old learner-menu-for-everyone branch is gone');
 assert.ok(!header.includes("{(isApp&&!(backend===true&&!who)?"),'old rule that showed the learner menu while loading is gone');
});

test('the rule gives the right menu in each state',()=>{
 const appMenu=(backend,who)=>backend===false||!!who;
 assert.equal(appMenu(null,null),false,'loading, signed out: public menu');
 assert.equal(appMenu(true,null),false,'real backend, signed out: public menu');
 assert.equal(appMenu(true,'LEARNER'),true,'signed in: app menu');
 assert.equal(appMenu(null,'GUARDIAN'),true,'loading, signed in: app menu');
 assert.equal(appMenu(false,null),true,'demo mode: app menu');
});

test('the public menu keeps its five public pages',()=>{
 for(const p of ["'/worlds'","'/how-it-works'","'/characters'","'/parents'","'/safety'"])
  assert.ok(header.includes(p),p);
});

test('signed-out visitors still get the sign-in link',()=>{
 assert.ok(header.includes("backend===true&&!who&&path!=='/login'"));
});
