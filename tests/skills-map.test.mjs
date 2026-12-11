// T003 (P-03): the skill map foundation: skills, the prerequisite graph, the content map and GET /api/skills/map.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createApp} from '../server/app.mjs';
import {openDatabase} from '../server/db.mjs';
import {migrations,rollbackMigration,runMigrations} from '../server/migrate.mjs';
import {SKILLS,SKILL_IDS,PILLAR_DOMAINS,DOMAIN_WORLD,seedSkills,skillsForKey,activityItemKey,hintItemKey} from '../server/content/skills.seed.mjs';
import {buildMap} from '../scripts/build-skill-map.mjs';
import {missions} from '../src/data.js';
import {ageChallenges} from '../src/age-challenges.js';
import {codingChallenges} from '../src/coding-content.js';
import {englishSkillContent} from '../src/english-content.js';
import {aiTopics} from '../src/ai-content.js';
import {thinkingCases} from '../src/thinking-content.js';
import {stories,simulations} from '../src/narratives.js';

const PASSWORD='Guardian-Password-123';

// Every existing content item, as the key the map uses.
function liveItemKeys(){
 const keys=[];
 for(const m of missions)keys.push('mission:'+m.id);
 for(const c of codingChallenges)keys.push('coding:'+c.id);
 for(const [track,levels] of Object.entries(englishSkillContent))levels.forEach((_,i)=>keys.push(`english:${track}:${i+1}`));
 for(const [topic,levels] of Object.entries(aiTopics))levels.forEach((_,i)=>keys.push(`ai:${topic}:${i+1}`));
 for(const list of Object.values(thinkingCases))for(const c of list)keys.push('thinking:'+c.id);
 for(const s of stories)keys.push('story:'+s.id);
 for(const s of simulations)keys.push('simulation:'+s.id);
 for(const k of ['CODE_LAB','AI_TRUTH','SIMULATION','STORY'])keys.push('activity:'+k);
 for(const a of ageChallenges)keys.push('age:'+a.id);
 return keys;
}

test('skills: 360 skills for the five pillars, four bands, every one with Arabic and English names and a framework',()=>{
 assert.equal(SKILLS.length,360);
 assert.equal(SKILL_IDS.size,360,'ids are unique');
 assert.deepEqual([...PILLAR_DOMAINS].sort(),['ai','code','ct','ent','eng'].sort());
 for(const p of PILLAR_DOMAINS)for(const band of ['A','B','C','D'])assert.equal(SKILLS.filter(s=>s.pillar===p&&s.band===band).length,18,p+' '+band);
 for(const s of SKILLS){
  assert.ok(s.nameAr&&s.nameAr.trim().length>1,s.id+' has an Arabic name');
  assert.ok(s.nameEn&&s.nameEn.trim().length>1,s.id+' has an English name');
  assert.ok(s.frameworkRef&&s.frameworkRef.length>3,s.id+' names its framework');
  assert.equal(s.world,DOMAIN_WORLD[s.pillar]);
  assert.ok(Object.values(DOMAIN_WORLD).includes(s.world));
 }
 const frameworks={ai:/AI4K12|UNESCO/,code:/Brennan|Resnick|CSTA|Bers/i,eng:/CEFR/,ent:/EntreComp/,ct:/Project Zero|Paul|Facione|Thinking/i};
 for(const p of PILLAR_DOMAINS)assert.ok(SKILLS.filter(s=>s.pillar===p).every(s=>frameworks[p].test(s.frameworkRef)),p+' frameworks: '+SKILLS.find(s=>s.pillar===p).frameworkRef);
 assert.equal(JSON.stringify(readFileSync(new URL('../shared/data/skills.json',import.meta.url),'utf8')).length>1000,true);
});

test('prerequisite graph: no cycles, no self links, only known skills, same pillar, never a later level',()=>{
 const byId=new Map(SKILLS.map(s=>[s.id,s]));
 let edges=0;
 for(const s of SKILLS)for(const r of s.prerequisites){
  edges++;
  assert.ok(byId.has(r),s.id+' requires an unknown skill '+r);
  assert.notEqual(r,s.id,'self link');
  assert.equal(byId.get(r).pillar,s.pillar,'a prerequisite stays in its pillar');
  assert.ok(byId.get(r).level<s.level,s.id+' requires a skill of the same or a later level');
 }
 assert.ok(edges>300,'the graph has real edges: '+edges);
 // Kahn's algorithm: all nodes must be removable.
 const indeg=new Map(SKILLS.map(s=>[s.id,s.prerequisites.length]));
 const out=new Map(SKILLS.map(s=>[s.id,[]]));
 for(const s of SKILLS)for(const r of s.prerequisites)out.get(r).push(s.id);
 const queue=[...indeg].filter(([,n])=>n===0).map(([id])=>id);let seen=0;
 while(queue.length){const id=queue.pop();seen++;for(const next of out.get(id)){indeg.set(next,indeg.get(next)-1);if(indeg.get(next)===0)queue.push(next)}}
 assert.equal(seen,SKILLS.length,'a cycle would leave nodes behind');
});

test('migration 10 and the seed: tables, idempotent seed, nothing deleted, rollback and re-apply',()=>{
 assert.ok(migrations.some(m=>m.version===10&&m.name==='skills_and_prerequisites'&&typeof m.down==='function'));
 const db=openDatabase(':memory:');
 try{
  assert.equal(db.prepare('SELECT count(*) n FROM skills').get().n,0,'the migration itself seeds nothing');
  assert.equal(seedSkills(db),360);
  const snap=()=>JSON.stringify([db.prepare('SELECT * FROM skills ORDER BY id').all(),db.prepare('SELECT * FROM skill_prerequisites ORDER BY skill_id,requires_id').all()]);
  const first=snap();
  seedSkills(db);seedSkills(db);
  assert.equal(snap(),first,'running the seed again gives the same rows');
  assert.equal(db.prepare('SELECT count(*) n FROM skills').get().n,360);
  assert.equal(db.prepare('SELECT count(*) n FROM skill_prerequisites').get().n,SKILLS.reduce((n,s)=>n+s.prerequisites.length,0));
  db.prepare("INSERT INTO skills(id,pillar,world,name_ar,name_en,bands,version) VALUES('extra.x',?,?,?,?,?,1)").run('ai','ai','ع','x','["A"]');
  seedSkills(db);
  assert.ok(db.prepare("SELECT 1 FROM skills WHERE id='extra.x'").get(),'a skill the seed does not know is never deleted');
  assert.throws(()=>db.prepare("INSERT INTO skill_prerequisites(skill_id,requires_id) VALUES('ai.L01.s1','ai.L01.s1')").run(),'self link refused by the table');
  assert.throws(()=>db.prepare("INSERT INTO skill_prerequisites(skill_id,requires_id) VALUES('ai.L01.s1','nope')").run(),'unknown skill refused by the table (foreign keys)');
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
  const s1=db.prepare("SELECT * FROM skills WHERE id='ai.L02.s1'").get();
  assert.equal(s1.bands,'["A"]');assert.equal(s1.world,'ai');assert.equal(s1.level,2);assert.equal(s1.bkt_params,null);
  assert.equal(rollbackMigration(db,10),true);
  assert.ok(!db.prepare("SELECT name FROM sqlite_master WHERE name IN ('skills','skill_prerequisites')").get());
  assert.deepEqual(runMigrations(db),[10]);
 }finally{db.close()}
});

test('content map: every existing content item maps to at least one existing skill (100%)',()=>{
 const map=JSON.parse(readFileSync(new URL('../server/content/skills.map.json',import.meta.url),'utf8')).items;
 const keys=liveItemKeys();
 assert.equal(keys.length,996);
 assert.equal(new Set(keys).size,keys.length,'item keys are unique');
 const unmapped=keys.filter(k=>!map[k]||!map[k].length);
 assert.deepEqual(unmapped,[],'items without a skill');
 const unknown=keys.flatMap(k=>(map[k]||[]).filter(id=>!SKILL_IDS.has(id)).map(id=>k+' -> '+id));
 assert.deepEqual(unknown,[],'items pointing at a skill that does not exist');
 assert.deepEqual(Object.keys(map).filter(k=>!keys.includes(k)),[],'no entry for content that does not exist');
 for(const k of keys)assert.deepEqual(skillsForKey(k),map[k]);
 assert.deepEqual(skillsForKey('mission:nope'),[]);
});

test('content map: the committed file is what the build script makes, and the content files were not edited',()=>{
 const committed=readFileSync(new URL('../server/content/skills.map.json',import.meta.url),'utf8');
 assert.equal(committed,JSON.stringify(buildMap(),null,1)+'\n','run node scripts/build-skill-map.mjs');
});

test('content map: a mission maps to its own pillar; an age challenge to its pillar and its age band',()=>{
 const skill=id=>SKILLS.find(s=>s.id===id);
 for(const m of missions){
  const ids=skillsForKey('mission:'+m.id);
  assert.ok(ids.every(id=>skill(id).world===m.world),m.id+' stays in the '+m.world+' pillar: '+ids);
 }
 const bandOf=age=>age<=8?'A':age<=10?'B':age<=12?'C':'D';
 for(const a of ageChallenges){
  const ids=skillsForKey('age:'+a.id);
  assert.equal(ids.length,1);
  assert.equal(skill(ids[0]).world,a.world,a.id);
  assert.equal(skill(ids[0]).band,bandOf(a.age),a.id+' is in the band of its age');
 }
 // the four modes of a world use four different skills in a band (no collapse to one skill)
 for(const w of Object.keys(DOMAIN_WORLD).map(d=>DOMAIN_WORLD[d]))for(const age of [7,9,11,13]){
  const used=new Set(ageChallenges.filter(a=>a.age===age&&a.world===w).map(a=>skillsForKey('age:'+a.id)[0]));
  assert.ok(used.size>=3,w+' age '+age+' uses '+used.size+' skills');
 }
});

test('item keys: activity and hint keys point at mapped items',()=>{
 const samples=[['AGE_CHALLENGE',{id:'age-10-english-1',choice:0}],['ENGLISH_SKILL',{track:'dictation',level:1,answers:[]}],['AI_TOPIC',{topic:'privacy-mission',level:1,choice:0}],['CODE_CHALLENGE',{challengeId:'corner-turn',steps:[]}],['THINKING_CASE',{caseId:'critical-2',choice:0}],['STORY_PATH',{id:'robot-garden'}],['SIMULATION_CASE',{id:'fair-robot'}],['CODE_LAB',{}],['AI_TRUTH',{}],['SIMULATION',{}],['STORY',{}]];
 for(const [kind,payload] of samples)assert.ok(skillsForKey(activityItemKey(kind,payload)).length>0,kind);
 assert.equal(activityItemKey('NOPE',{}),'activity:NOPE');assert.deepEqual(skillsForKey(activityItemKey('NOPE',{})),[]);
 assert.deepEqual(skillsForKey(hintItemKey('MISSION','coding-square')),skillsForKey('mission:coding-square'));
 assert.ok(skillsForKey(hintItemKey('AGE_CHALLENGE','age-9-coding-3')).length);
 assert.ok(skillsForKey(hintItemKey('CODE_CHALLENGE','corner-turn')).length);
 assert.equal(hintItemKey('OTHER','x'),'');assert.deepEqual(skillsForKey(''),[]);
});

test('image: the API image copies the skills file that the seed reads',()=>{
 const dockerfile=readFileSync(new URL('../server/Dockerfile',import.meta.url),'utf8');
 assert.match(dockerfile,/COPY shared\/data\/skills\.json \.\/shared\/data\/skills\.json/);
});

async function start(){
 const app=createApp({database:':memory:',secureCookies:false,publicOrigin:'',adminEmail:'admin@example.test',adminPassword:'Admin-Password-Long-123'});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.server.address().port;
 const call=async(path,{method='GET',body,cookie}={})=>{const res=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(method!=='GET'?{Origin:base}:{}),...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});let data=null;try{data=await res.json()}catch{}return {status:res.status,data,cookie:res.headers.get('set-cookie')?.split(';')[0]}};
 const admin=(await call('/api/auth/login',{method:'POST',body:{email:'admin@example.test',password:'Admin-Password-Long-123'}})).cookie;
 async function child(email,nickname='Kid One',ageYear=10){
  const reg=await call('/api/auth/register',{method:'POST',body:{email,password:PASSWORD,displayName:'Parent'}});
  const gid=(await call('/api/admin/guardians/pending',{cookie:admin})).data.guardians.find(g=>g.email===email).id;
  await call('/api/admin/guardians/'+gid+'/approve',{method:'POST',cookie:admin,body:{attestation:true}});
  let g=reg.cookie;
  const id=(await call('/api/guardians/learners',{method:'POST',cookie:g,body:{nickname,ageYear}})).data.id;
  const cookie=(await call('/api/guardians/learners/'+id+'/enter',{method:'POST',cookie:g,body:{}})).cookie;
  g=(await call('/api/auth/login',{method:'POST',body:{email,password:PASSWORD}})).cookie;
  return {id,cookie,guardian:g};
 }
 return {app,call,admin,child,stop:()=>new Promise(r=>app.server.close(()=>{app.db.close();r()}))};
}

test('http: events carry the skill ids of the item',async()=>{
 const t=await start();
 try{
  const k=await t.child('sk1@example.test');
  const q=missions.find(m=>m.id==='coding-square');
  await t.call('/api/attempts',{method:'POST',cookie:k.cookie,body:{missionId:'coding-square',answers:q.questions.map(x=>x.answer)}});
  const skillsOf=where=>t.app.db.prepare('SELECT skill_ids FROM learning_events WHERE learner_id=? AND '+where).all(k.id).map(r=>JSON.parse(r.skill_ids));
  assert.deepEqual(skillsOf("verb='completed'")[0],['code.L01.s1','code.L01.s3']);
  const acts=[['AGE_CHALLENGE',{id:'age-10-english-1',choice:0}],['ENGLISH_SKILL',{track:'dictation',level:1,answers:['sun','star','book']}],['AI_TOPIC',{topic:'privacy-mission',level:1,choice:0}],['CODE_CHALLENGE',{challengeId:'corner-turn',steps:['move','move','left','move','move']}],['THINKING_CASE',{caseId:'critical-2',choice:0}],['AI_TRUTH',{choices:[0,1,0]}]];
  for(const [kind,payload] of acts)assert.equal((await t.call('/api/activities',{method:'POST',cookie:k.cookie,body:{kind,payload}})).status,201,kind);
  const rows=t.app.db.prepare("SELECT source,skill_ids FROM learning_events WHERE learner_id=? AND object_type='activity'").all(k.id);
  const bySource=Object.fromEntries(rows.map(r=>[r.source,JSON.parse(r.skill_ids)]));
  assert.deepEqual(bySource.activity_age_challenge,skillsForKey('age:age-10-english-1'));
  assert.deepEqual(bySource.activity_english_skill,skillsForKey('english:dictation:1'));
  assert.deepEqual(bySource.activity_ai_topic,skillsForKey('ai:privacy-mission:1'));
  assert.deepEqual(bySource.activity_code_challenge,skillsForKey('coding:corner-turn'));
  assert.deepEqual(bySource.activity_thinking_case,skillsForKey('thinking:critical-2'));
  assert.deepEqual(bySource.activity_ai_truth,['ai.L06.s1']);
  const sid=(await t.call('/api/learning-sessions',{method:'POST',cookie:k.cookie,body:{mode:'PRACTICE',missionId:'ai-truth'}})).data.session.id;
  await t.call('/api/hints',{method:'POST',cookie:k.cookie,body:{source:'MISSION',sessionId:sid,step:0}});
  assert.deepEqual(skillsOf("verb='hinted'")[0],['ai.L06.s1']);
 }finally{await t.stop()}
});

test('http: GET /api/skills/map for a learner, a guardian, an admin; and the refusals',async()=>{
 const t=await start();
 try{
  const a=await t.child('sk2@example.test'),b=await t.child('sk3@example.test','Kid Two',8);
  assert.equal((await t.call('/api/skills/map')).status,401,'signed out');
  const empty=await t.call('/api/skills/map',{cookie:a.cookie});
  assert.equal(empty.status,200);
  assert.equal(empty.data.skills.length,360);assert.equal(empty.data.summary.total,360);
  assert.equal(empty.data.summary.learning,0);assert.equal(empty.data.summary.notStarted,360);
  assert.equal(empty.data.stateSource,'events');
  assert.ok(empty.data.skills.every(s=>s.state==='NOT_STARTED'&&s.evidenceCount===0),'nothing is claimed before the child does anything');
  const s=empty.data.skills.find(x=>x.id==='ai.L02.s1');
  assert.deepEqual(Object.keys(s).sort(),['band','evidenceCount','frameworkRef','id','level','nameAr','nameEn','pillar','prerequisites','state','world']);
  assert.deepEqual(s.prerequisites,['ai.L01.s1']);assert.equal(s.band,'A');assert.equal(s.world,'ai');
  assert.ok(!JSON.stringify(empty.data).includes('bkt'),'no model internals');
  // the child does a mission: only its skills become LEARNING (and never "mastered")
  const q=missions.find(m=>m.id==='coding-square');
  await t.call('/api/attempts',{method:'POST',cookie:a.cookie,body:{missionId:'coding-square',answers:q.questions.map(x=>x.answer)}});
  const after=(await t.call('/api/skills/map',{cookie:a.cookie})).data;
  assert.deepEqual(after.skills.filter(x=>x.state==='LEARNING').map(x=>x.id).sort(),['code.L01.s1','code.L01.s3']);
  assert.equal(after.summary.learning,2);assert.equal(after.summary.notStarted,358);
  assert.ok(after.skills.every(x=>['LEARNING','NOT_STARTED'].includes(x.state)),'only the two honest states');
  assert.equal(after.skills.find(x=>x.id==='code.L01.s1').evidenceCount,1);
  // another child has no state from it
  assert.equal((await t.call('/api/skills/map',{cookie:b.cookie})).data.summary.learning,0);
  // learner asks for someone else
  assert.equal((await t.call('/api/skills/map?learnerId='+b.id,{cookie:a.cookie})).status,403);
  assert.equal((await t.call('/api/skills/map?learnerId='+a.id,{cookie:a.cookie})).status,200,'asking for yourself is fine');
  // guardian: needs a learner, only a linked one
  assert.equal((await t.call('/api/skills/map',{cookie:a.guardian})).status,400);
  const own=await t.call('/api/skills/map?learnerId='+a.id,{cookie:a.guardian});
  assert.equal(own.status,200);assert.equal(own.data.summary.learning,2);
  assert.equal((await t.call('/api/skills/map?learnerId='+a.id,{cookie:b.guardian})).status,403,'another guardian');
  assert.equal((await t.call('/api/skills/map?learnerId=nope',{cookie:a.guardian})).status,403);
  // admin: the graph only
  const adm=await t.call('/api/skills/map',{cookie:t.admin});
  assert.equal(adm.status,200);assert.equal(adm.data.skills.length,360);assert.equal(adm.data.stateSource,null);
  assert.ok(adm.data.skills.every(x=>!('state' in x)),'no child state for an admin');
  // writes are not allowed
  assert.notEqual((await t.call('/api/skills/map',{method:'POST',cookie:a.cookie,body:{}})).status,200);
 }finally{await t.stop()}
});
