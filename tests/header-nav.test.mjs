// Order 017 / matrix FE-01: a signed-out visitor on /app sees the public menu, not the learner menu.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
const headerAt=main.indexOf('function header(){');
const header=main.slice(headerAt,main.indexOf('</header>',headerAt));

test('header exists',()=>{
 assert.ok(headerAt>-1&&header.length>0);
});

test('signed-out visitors on a real backend get the public menu on /app pages',()=>{
 assert.ok(header.includes("{(isApp&&!(backend===true&&!who)?(shellArea==='learner'?"),'app menu needs a signed-in user');
 assert.ok(!header.includes("{(isApp?(shellArea==='learner'?"),'old learner-menu-for-everyone branch is gone');
});

test('the public menu keeps its five public pages',()=>{
 for(const p of ["'/worlds'","'/how-it-works'","'/characters'","'/parents'","'/safety'"])
  assert.ok(header.includes(p),p);
});

test('signed-out visitors still get the sign-in link',()=>{
 assert.ok(header.includes("backend===true&&!who&&path!=='/login'"));
});
