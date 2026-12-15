// PR 14 UX note: the Explorer profile chip shows only in demo mode or for a signed-in learner,
// never while the backend check is still loading.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');
const headerAt=main.indexOf('function header(){');
const header=main.slice(headerAt,main.indexOf('</header>',headerAt));

test('Explorer chip needs demo mode or a learner',()=>{
 assert.ok(header.includes("{isApp&&(backend===false||who==='LEARNER')?<SpaLink href=\"/app/settings\" nav={nav} className=\"profile-chip\""));
 assert.ok(!header.includes("{isApp&&(backend!==true||who==='LEARNER')?"),'old rule that showed the chip while loading is gone');
});
