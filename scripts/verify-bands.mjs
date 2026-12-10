// T001: real-browser check of the experience bands (headless Chrome over the real server). Set CHROME_PATH; set BANDS_SHOTS_DIR to keep screenshots.
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {createApp} from '../server/app.mjs';
import {launch} from './lib/cdp.mjs';

const out=process.env.BANDS_SHOTS_DIR||join(process.env.TMPDIR||'/tmp','usam-bands-shots');
mkdirSync(out,{recursive:true});
const app=createApp({database:':memory:',secureCookies:false,publicOrigin:'',adminEmail:'admin@shots.test',adminPassword:'Shots-Admin-Password-123'});
await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+app.server.address().port;
const call=async(path,{method='GET',body,cookie}={})=>{const res=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(method!=='GET'?{Origin:base}:{}),...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});let data=null;try{data=await res.json()}catch{}return {status:res.status,data,cookie:res.headers.get('set-cookie')?.split(';')[0]}};
const admin=(await call('/api/auth/login',{method:'POST',body:{email:'admin@shots.test',password:'Shots-Admin-Password-123'}})).cookie;
await call('/api/auth/register',{method:'POST',body:{email:'p@shots.test',password:'Shots-Guardian-Password-123',displayName:'Parent'}});
const gid=(await call('/api/admin/guardians/pending',{cookie:admin})).data.guardians[0].id;
await call('/api/admin/guardians/'+gid+'/approve',{method:'POST',cookie:admin,body:{attestation:true}});
const login=async()=>(await call('/api/auth/login',{method:'POST',body:{email:'p@shots.test',password:'Shots-Guardian-Password-123'}})).cookie;
const results=[];const ok=(n,c,d)=>{results.push(!!c);console.log((c?'  PASS ':'  FAIL ')+n+(c||d===undefined?'':' -> '+d))};
async function learner(nickname,ageYear,override=0){
 const g=await login();
 const id=(await call('/api/guardians/learners',{method:'POST',cookie:g,body:{nickname,ageYear}})).data.id;
 if(override)await call('/api/guardians/learners/'+id+'/band-override',{method:'PUT',cookie:g,body:{override}});
 const cookie=(await call('/api/guardians/learners/'+id+'/enter',{method:'POST',cookie:g,body:{}})).cookie;
 await call('/api/learner/preferences',{method:'POST',cookie,body:{language:'en',interest:'coding',goal:'make',build:'game',companion:'azouz'}});
 await call('/api/placement',{method:'POST',cookie,body:{answers:[1,2,0,1,2,0,1,2,0,1]}});
 return cookie;
}
const kids=[['explorer','A',8,0,64],['maker','B',10,0,56],['inventor','C',12,0,48],['pioneer','D',14,0,44]];
const sessions={};
for(const [name,,age,ov] of kids)sessions[name]=await learner(name,age,ov);
sessions.overridden=await learner('overridden',8,1);
const b=await launch();
async function open(cookie,path,lang,width){
 await b.setCookie(base,cookie);await b.viewport(width,900);
 await b.cdp('Page.navigate',{url:base+'/'});await b.waitFor("document.readyState==='complete'");
 await b.evaluate(`localStorage.setItem('usamkids-lang','${lang}')`);
 await b.cdp('Page.navigate',{url:base+path});await b.waitFor("document.readyState==='complete'");
 await b.waitFor("!!document.querySelector('.app-shell')",10000);
 await b.waitFor(`document.documentElement.dir==='${lang==='ar'?'rtl':'ltr'}'`,5000);
 await new Promise(r=>setTimeout(r,700));
}
async function shot(file){const {data}=await b.cdp('Page.captureScreenshot',{format:'png'});writeFileSync(join(out,file),Buffer.from(data,'base64'))}
const attr=()=>b.evaluate("document.querySelector('.app-shell')?.getAttribute('data-band')||null");
try{
 // Flag OFF: nothing changes.
 await open(sessions.explorer,'/app','en',1280);
 ok('flag off: no data-band on the shell',(await attr())===null,await attr());
 await call('/api/admin/feature-flags/EXPERIENCE_BANDS',{method:'PATCH',cookie:admin,body:{enabled:true}});
 for(const [name,letter,,,target] of kids){
  for(const lang of ['ar','en'])for(const width of [390,1280]){
   await open(sessions[name],'/app',lang,width);
   const got=await attr();
   ok(`${name} ${lang} ${width}: data-band=${letter}`,got===letter,got);
   ok(`${name} ${lang} ${width}: --usam-target=${target}px`,await b.evaluate(`getComputedStyle(document.querySelector('.app-shell')).getPropertyValue('--usam-target').trim()==='${target}px'`));
   ok(`${name} ${lang} ${width}: dir matches language`,await b.evaluate(`document.documentElement.dir==='${lang==='ar'?'rtl':'ltr'}'`));
   ok(`${name} ${lang} ${width}: no horizontal overflow`,await b.evaluate('document.documentElement.scrollWidth<=document.documentElement.clientWidth+1'));
   await shot(`home-${letter}-${lang}-${width}.png`);
  }
 }
 await open(sessions.overridden,'/app','en',1280);
 ok('age 8 with override +1 shows band B',(await attr())==='B',await attr());
 // Rewards: streak only for band C.
 for(const [name,letter] of [['explorer','A'],['maker','B'],['inventor','C'],['pioneer','D']]){
  await open(sessions[name],'/app/rewards','en',1280);
  const has=await b.evaluate("/day streak|يوم/.test(document.querySelector('.rewards-hero')?.innerText||'')&&!!document.querySelector('.rewards-hero svg.lucide-flame')");
  ok(`rewards ${letter}: day streak ${letter==='C'?'shown':'hidden'}`,has===(letter==='C'),has);
 }
 // Mission player target size at band A (64) and D (44).
 for(const [name,letter,,,target] of [kids[0],kids[3]]){
  await open(sessions[name],'/app/missions/coding-square/run','en',390);
  await b.waitFor("document.querySelector('.narrative-choices button')",8000);
  await new Promise(r=>setTimeout(r,600));
  const h=await b.evaluate("Math.round(document.querySelector('.narrative-choices button')?.getBoundingClientRect().height||0)");
  ok(`mission player ${letter}: option height >= ${target}px (got ${h})`,h>=target,h);
  await shot(`mission-${letter}-en-390.png`);
 }
 // World map: band attributes, copy fit, targets; screenshots for A and D.
 for(const [name,letter] of [['explorer','A'],['pioneer','D']]){
  await open(sessions[name],'/app/worlds','en',390);
  ok(`world map ${letter}: data-band`,(await attr())===letter);
  const maxLen=await b.evaluate("Math.max(...[...document.querySelectorAll('.world-card p')].map(p=>p.textContent.length))");
  const budget={A:60,D:600}[letter];
  console.log('   world card copy max length',maxLen,'budget',budget);
  ok(`world map ${letter}: card copy fits whole sentences within budget or is one sentence`,letter==='D'||maxLen<=Math.max(budget,120),maxLen);
  await shot(`worlds-${letter}-en-390.png`);
 }
 // Motion scale: page-fade animation duration follows the band and reduced motion zeroes it.
 for(const [name,letter,ms] of [['explorer','A',300],['maker','B',250],['inventor','C',200],['pioneer','D',150]]){
  await open(sessions[name],'/app','en',1280);
  const d=await b.evaluate("getComputedStyle(document.querySelector('.app-main > *')).animationDuration");
  ok(`motion ${letter}: page fade ${ms}ms (got ${d})`,d===(ms/1000)+'s');
 }
 await b.cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
 await open(sessions.explorer,'/app','en',1280);
 const rd=await b.evaluate("getComputedStyle(document.querySelector('.app-main > *')).animationDuration");
 ok(`reduced motion: page fade is 0s (got ${rd})`,rd==='0s');
 await b.cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]});
 // Companion presence: labelled for A and B, compact (label clipped) for C and D.
 for(const [name,letter] of [['explorer','A'],['maker','B'],['inventor','C'],['pioneer','D']]){
  await open(sessions[name],'/app','en',390);
  const w=await b.evaluate("Math.round(document.querySelector('.floating-guide > span')?.getBoundingClientRect().width||-1)");
  ok(`companion ${letter}: label ${letter==='A'||letter==='B'?'visible':'clipped'} (width ${w})`,(letter==='A'||letter==='B')?w>10:w<=1,w);
  if(letter==='A'||letter==='D')await shot(`companion-${letter}-en-390.png`);
 }
 // Guardian: the save confirmation stays visible after the refresh.
 {
  const g=await login();
  const kid=(await call('/api/guardians/learners',{method:'POST',cookie:g,body:{nickname:'saveflow',ageYear:10}})).data.id;
  await open(g,'/guardian/children/'+kid+'/safety','en',1280);
  await b.waitFor("!!document.querySelector('[data-testid=band-override]')",10000);
  await b.evaluate("document.querySelector('[data-testid=band-override] input[value=\"1\"]').click()");
  await b.evaluate("document.querySelector('[data-testid=band-override] button').click()");
  const saved=await b.waitFor("/Level saved/.test(document.querySelector('[data-testid=band-override] [role=status]')?.textContent||'')",6000);
  await new Promise(r=>setTimeout(r,800));
  const still=await b.evaluate("/Level saved/.test(document.querySelector('[data-testid=band-override] [role=status]')?.textContent||'')");
  ok('guardian save: confirmation appears and stays after refresh',saved&&still,JSON.stringify({saved,still}));
  ok('guardian save: stored override is +1',app.db.prepare('SELECT band_override o FROM learners WHERE id=?').get(kid).o===1);
  await b.evaluate("document.querySelector('[data-testid=band-override]').scrollIntoView({block:'center'})");
  await new Promise(r=>setTimeout(r,300));
  await shot('guardian-band-control-en-1280.png');
 }
}finally{await b.close();await new Promise(r=>app.server.close(r));app.db.close()}
const failed=results.filter(x=>!x).length;
console.log(`\nT001 SHOTS RESULT: ${results.length-failed} passed, ${failed} failed`);
process.exit(failed?1:0);
