// /api/health shows the commit the running build was started from (APP_COMMIT, set by deploy/deploy.sh).
// Anything that is not a hex sha is shown as "unknown", so the value cannot carry text.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';

const root=new URL('../',import.meta.url).pathname;
const program=`
import {createApp} from './server/app.mjs';
const app=createApp({database:':memory:',secureCookies:false,publicOrigin:''});
await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
const res=await fetch('http://127.0.0.1:'+app.server.address().port+'/api/health');
const body=await res.json();
console.log(JSON.stringify({status:res.status,commit:body.commit,service:body.service}));
app.server.close();app.db.close();
`;
function health(commit){
 const env={...process.env};delete env.APP_COMMIT;if(commit!==undefined)env.APP_COMMIT=commit;
 const r=spawnSync(process.execPath,['--input-type=module','-e',program],{cwd:root,encoding:'utf8',env});
 assert.equal(r.status,0,r.stderr);
 return JSON.parse(r.stdout.trim().split('\n').pop());
}

test('health: shows the commit sha the build was started from',()=>{
 const sha='d7844e732ca75a5829a2d0a61c3765b401c846c9';
 const h=health(sha);
 assert.equal(h.status,200);assert.equal(h.service,'usam-kids-api');assert.equal(h.commit,sha);
});

test('health: unset, empty or non-hex values show "unknown"',()=>{
 for(const value of [undefined,'','not-a-sha','abc','$(whoami)','D7844E7','d7844e7;rm -rf /','d7844e732ca75a5829a2d0a61c3765b401c846c9ff'])assert.equal(health(value).commit,'unknown',String(value));
});
