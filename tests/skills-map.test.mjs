// T003 (P-03): the skill map foundation: skills, the prerequisite graph, the content map and GET /api/skills/map.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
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
import {skillMap,MAPPING_NOTE} from '../server/routes/skills.mjs';

const PASSWORD='Guardian-Password-123';
const REACH_HAND=71,REACH_ALL=76;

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

test('skills: 504 skills for the seven domains, four bands, every one with Arabic and English names and a framework',()=>{
 assert.equal(SKILLS.length,504);
 assert.equal(SKILL_IDS.size,504,'ids are unique');
 assert.deepEqual([...PILLAR_DOMAINS].sort(),['ai','code','ct','ent','eng','life','math'].sort());
 for(const p of PILLAR_DOMAINS)for(const band of ['A','B','C','D'])assert.equal(SKILLS.filter(s=>s.pillar===p&&s.band===band).length,18,p+' '+band);
 for(const s of SKILLS){
  assert.ok(s.nameAr&&s.nameAr.trim().length>1,s.id+' has an Arabic name');
  assert.ok(s.nameEn&&s.nameEn.trim().length>1,s.id+' has an English name');
  assert.ok(s.frameworkRef&&s.frameworkRef.length>3,s.id+' names its framework');
  assert.equal(s.world,DOMAIN_WORLD[s.pillar]);
 }
 const frameworks={ai:/AI4K12|UNESCO/,code:/Brennan|Resnick|CSTA|Bers/i,eng:/CEFR/,ent:/EntreComp/,ct:/Project Zero|Paul|Facione|Thinking/i,math:/Singapore|NCTM|Egyptian/,life:/CASEL|UNICEF|Common Sense/};
 for(const p of PILLAR_DOMAINS)assert.ok(SKILLS.filter(s=>s.pillar===p).every(s=>frameworks[p].test(s.frameworkRef)),p+' frameworks: '+SKILLS.find(s=>s.pillar===p).frameworkRef);
});

test('prerequisite graph: no cycles, no self links, only known skills, same pillar, never a later level',()=>{
 const byId=new Map(SKILLS.map(s=>[s.id,s]));
 let edges=0;
 for(const s of SKILLS)for(const r of s.prerequisites){
  edges++;
  assert.ok(byId.has(r),s.id+' requires an unknown skill '+r);
  assert.notEqual(r,s.id,'self link');
  assert.equal(byId.get(r).pillar,s.pillar,'a prerequisite stays in its pillar');
  assert.ok(byId.get(r).level<s.level,s.id+' must require a skill of an earlier level, not the same or a later one');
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
  assert.equal(seedSkills(db),504);
  const snap=()=>JSON.stringify([db.prepare('SELECT * FROM skills ORDER BY id').all(),db.prepare('SELECT * FROM skill_prerequisites ORDER BY skill_id,requires_id').all()]);
  const first=snap();
  seedSkills(db);seedSkills(db);
  assert.equal(snap(),first,'running the seed again gives the same rows');
  assert.equal(db.prepare('SELECT count(*) n FROM skills').get().n,504);
  assert.equal(db.prepare('SELECT count(*) n FROM skill_prerequisites').get().n,SKILLS.reduce((n,s)=>n+s.prerequisites.length,0));
  db.prepare("INSERT INTO skills(id,pillar,world,name_ar,name_en,bands,version) VALUES('extra.x',?,?,?,?,?,1)").run('ai','ai','ع','x','["A"]');
  seedSkills(db);
  assert.ok(db.prepare("SELECT 1 FROM skills WHERE id='extra.x'").get(),'a skill the seed does not know is never deleted');
  assert.throws(()=>db.prepare("INSERT INTO skill_prerequisites(skill_id,requires_id) VALUES('ai.L01.s1','ai.L01.s1')").run(),'self link refused by the table');
  assert.throws(()=>db.prepare("INSERT INTO skill_prerequisites(skill_id,requires_id) VALUES('ai.L01.s1','nope')").run(),'unknown skill refused by the table (foreign keys)');
  assert.equal(db.prepare('PRAGMA foreign_key_check').all().length,0);
  const s1=db.prepare("SELECT * FROM skills WHERE id='ai.L02.s1'").get();
  assert.equal(s1.bands,'["A"]');assert.equal(s1.world,'ai');assert.equal(s1.level,2);assert.equal(s1.bkt_params,null);
  // links between seeded skills follow the file exactly: a stray link is removed, a stray skill is not
  db.prepare("INSERT INTO skill_prerequisites(skill_id,requires_id) VALUES('ai.L03.s1','ai.L01.s1')").run();
  seedSkills(db);
  assert.equal(db.prepare("SELECT count(*) n FROM skill_prerequisites WHERE skill_id='ai.L03.s1' AND requires_id='ai.L01.s1'").get().n,0,'a link the file does not have is removed');
  assert.equal(rollbackMigration(db,11),true);
  assert.equal(rollbackMigration(db,10),true);
  assert.ok(!db.prepare("SELECT name FROM sqlite_master WHERE name IN ('skills','skill_prerequisites')").get());
  assert.deepEqual(runMigrations(db),[10,11]);
 }finally{db.close()}
});

test('content map: every existing content item maps to at least one existing skill (100%)',()=>{
 const map=JSON.parse(readFileSync(new URL('../server/content/skills.map.json',import.meta.url),'utf8')).items;
 const keys=liveItemKeys();
 assert.ok(keys.length>=996,'the content the map was built for is still there: '+keys.length);
 assert.equal(new Set(keys).size,keys.length,'item keys are unique');
 const unmapped=keys.filter(k=>!map[k]||!map[k].length);
 assert.deepEqual(unmapped,[],'items without a skill');
 const unknown=keys.flatMap(k=>(map[k]||[]).filter(id=>!SKILL_IDS.has(id)).map(id=>k+' -> '+id));
 assert.deepEqual(unknown,[],'items pointing at a skill that does not exist');
 assert.deepEqual(Object.keys(map).filter(k=>!keys.includes(k)),[],'no entry for content that does not exist');
 for(const k of keys)assert.deepEqual(skillsForKey(k),map[k]);
 assert.deepEqual(skillsForKey('mission:nope'),[]);
});

test('content map: the committed file is what the build script makes',()=>{
 const committed=readFileSync(new URL('../server/content/skills.map.json',import.meta.url),'utf8');
 assert.equal(committed,JSON.stringify(buildMap(),null,1)+'\n','run node scripts/build-skill-map.mjs');
});

test('content map: a mission maps to its own pillar; an age challenge to the skill its template tests',()=>{
 const skill=id=>SKILLS.find(s=>s.id===id);
 // creativity content is the entrepreneurship pillar since T004 (the kit's ent domain has its own world)
 const worldOf=w=>w==='creativity'?'entrepreneurship':w;
 for(const m of missions){
  const ids=skillsForKey('mission:'+m.id);
  assert.ok(ids.every(id=>skill(id).world===worldOf(m.world)),m.id+' stays in the '+m.world+' pillar: '+ids);
 }
 // The generator builds every age from the same four templates, so the skill depends on (world, mode), not on the age.
 for(const a of ageChallenges){
  const ids=skillsForKey('age:'+a.id);
  assert.equal(ids.length,1);
  const mode=(a.sequence-1)%4;
  const expected=a.world==='thinking'&&mode<2?'math':worldOf(a.world); // the thinking arithmetic and number-pattern templates are math since T004
  assert.equal(skill(ids[0]).world,expected,a.id);
 }
 for(const w of ['english','coding','ai','creativity','thinking'])for(let mode=0;mode<4;mode++){
  const used=new Set(ageChallenges.filter(a=>a.world===w&&(a.sequence-1)%4===mode).map(a=>skillsForKey('age:'+a.id)[0]));
  assert.equal(used.size,1,w+' mode '+mode+' is one template, so one skill: '+[...used]);
 }
 for(const w of ['english','coding','ai','creativity','thinking'])assert.equal(new Set(ageChallenges.filter(a=>a.world===w).map(a=>skillsForKey('age:'+a.id)[0])).size,4,w+': the four templates use four different skills');
 // spot checks of what the templates really ask (these were wrong in a first version)
 const at=(age,world,seq)=>skillsForKey('age:'+ageChallenges.find(a=>a.age===age&&a.world===world&&a.sequence===seq).id)[0];
 assert.equal(at(10,'thinking',2),'math.L06.s3','"continue the pattern" is the number-pattern skill, at every age');
 assert.equal(at(15,'thinking',2),'math.L06.s3');
 assert.equal(at(8,'thinking',1),'math.L02.s1','adding two numbers is the add skill');
 assert.equal(at(11,'coding',3),'code.L08.s1','if / otherwise is the if-else skill, not syntax');
 assert.equal(at(8,'english',3),'eng.L02.s3','one / many / two is plurals');
 assert.equal(at(12,'ai',3),'ai.L10.s3','a fairness question');
 assert.equal(at(7,'creativity',3),'ent.L05.s3','improve after feedback');
 // stories and simulations stay in a pillar that fits them
 for(const sid of ['robot-garden'])assert.ok(skillsForKey('story:'+sid).every(id=>skill(id).pillar==='code'));
 for(const sid of ['garden-sensor','fair-robot','paper-waste'])assert.ok(skillsForKey('simulation:'+sid).length>=2);
 assert.deepEqual(skillsForKey('thinking:problem-1'),['ent.L08.s2']);
 assert.ok(!skillsForKey('english:vocabulary:2').includes('eng.L08.s3'),'places and directions words are not a there-is grammar skill');
 assert.deepEqual(skillsForKey('english:speaking:2'),['eng.L17.s3']);
 assert.ok(skillsForKey('ai:ethics:2').includes('ai.L06.s2'),'consent for an image touches privacy');
 assert.ok(skillsForKey('english:grammar:1').includes('eng.L07.s1'),'present simple');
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
 assert.match(dockerfile,/COPY shared\/data\/skills\.json shared\/data\/design_tokens\.json \.\/shared\/data\//);
});

async function start(){
 const app=createApp({database:':memory:',secureCookies:false,publicOrigin:'',adminEmail:'admin@example.test',adminPassword:'Admin-Password-Long-123',moderatorEmail:'mod@example.test',moderatorPassword:'Moderator-Password-123'});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.server.address().port;
 const call=async(path,{method='GET',body,cookie}={})=>{const res=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(method!=='GET'?{Origin:base}:{}),...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});let data=null;try{data=await res.json()}catch{}return {status:res.status,data,cookie:res.headers.get('set-cookie')?.split(';')[0]}};
 const admin=(await call('/api/auth/login',{method:'POST',body:{email:'admin@example.test',password:'Admin-Password-Long-123'}})).cookie;
 const moderator=(await call('/api/auth/login',{method:'POST',body:{email:'mod@example.test',password:'Moderator-Password-123'}})).cookie;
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
 return {app,call,admin,moderator,child,stop:()=>new Promise(r=>app.server.close(()=>{app.db.close();r()}))};
}

test('http: events carry the skill ids of the item',async()=>{
 const t=await start();
 try{
  const k=await t.child('sk1@example.test');
  const q=missions.find(m=>m.id==='coding-square');
  await t.call('/api/attempts',{method:'POST',cookie:k.cookie,body:{missionId:'coding-square',answers:q.questions.map(x=>x.answer)}});
  const skillsOf=where=>t.app.db.prepare('SELECT skill_ids FROM learning_events WHERE learner_id=? AND '+where).all(k.id).map(r=>JSON.parse(r.skill_ids));
  assert.deepEqual(skillsOf("verb='completed'")[0],['code.L01.s1','code.L01.s3','code.L02.s2']);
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
  const story=stories.find(x=>x.id==='robot-garden'),sim=simulations.find(x=>x.id==='fair-robot');
  const more=[['STORY_PATH',{id:story.id,choices:story.scenes.map(()=>0),reflection:'I learned to plan the route.',comprehension:0}],['SIMULATION_CASE',{id:sim.id,choices:sim.scenes.map(()=>0),reflection:'I learned to ask first.'}],['CODE_LAB',{steps:['move']}],['SIMULATION',{choices:[0,0,0]}],['STORY',{choices:[0,1,0]}]];
  for(const [kind,payload] of more)assert.equal((await t.call('/api/activities',{method:'POST',cookie:k.cookie,body:{kind,payload}})).status,201,kind);
  const rows2=Object.fromEntries(t.app.db.prepare("SELECT source,skill_ids FROM learning_events WHERE learner_id=? AND object_type='activity'").all(k.id).map(r=>[r.source,JSON.parse(r.skill_ids)]));
  assert.deepEqual(rows2.activity_story_path,skillsForKey('story:robot-garden'));
  assert.deepEqual(rows2.activity_simulation_case,skillsForKey('simulation:fair-robot'));
  assert.deepEqual(rows2.activity_code_lab,['code.L01.s3']);assert.deepEqual(rows2.activity_simulation,['ct.L12.s2']);assert.deepEqual(rows2.activity_story,['ent.L02.s2']);
  // a learning session: start, hint, answers, complete
  const sid=(await t.call('/api/learning-sessions',{method:'POST',cookie:k.cookie,body:{mode:'PRACTICE',missionId:'ai-truth'}})).data.session.id;
  await t.call('/api/hints',{method:'POST',cookie:k.cookie,body:{source:'MISSION',sessionId:sid,step:0}});
  assert.deepEqual(skillsOf("verb='hinted'")[0],['ai.L06.s1']);
  const m=missions.find(x=>x.id==='ai-truth');
  for(const x of m.questions)await t.call('/api/learning-sessions/'+sid,{method:'PATCH',cookie:k.cookie,body:{choice:x.answer}});
  assert.equal((await t.call('/api/learning-sessions/'+sid+'/complete',{method:'POST',cookie:k.cookie,body:{}})).status,201);
  // T007: simulation scenes also write answered events (with no skills), so this checks the mission answers only
  assert.ok(skillsOf("verb='answered' AND object_type='mission'").length===m.questions.length&&skillsOf("verb='answered' AND object_type='mission'").every(x=>x.join()==='ai.L06.s1'),'every answer is tagged');
  assert.deepEqual(skillsOf("verb='completed' AND session_id IS NOT NULL")[0],['ai.L06.s1']);
  // hints of age and code challenges
  assert.equal((await t.call('/api/hints',{method:'POST',cookie:k.cookie,body:{source:'AGE_CHALLENGE',itemId:'age-10-coding-3'}})).status,201);
  assert.equal((await t.call('/api/hints',{method:'POST',cookie:k.cookie,body:{source:'CODE_CHALLENGE',itemId:'corner-turn'}})).status,201);
  const hinted=skillsOf("verb='hinted'");
  assert.ok(hinted.some(x=>x.join()===skillsForKey('age:age-10-coding-3').join()),'age challenge hint');
  assert.ok(hinted.some(x=>x.join()===skillsForKey('coding:corner-turn').join()),'code challenge hint');
 }finally{await t.stop()}
});

test('http: GET /api/skills/map for a learner, a guardian, an admin; and the refusals',async()=>{
 const t=await start();
 try{
  const a=await t.child('sk2@example.test'),b=await t.child('sk3@example.test','Kid Two',8);
  assert.equal((await t.call('/api/skills/map')).status,401,'signed out');
  const empty=await t.call('/api/skills/map',{cookie:a.cookie});
  assert.equal(empty.status,200);
  assert.equal(empty.data.skills.length,504);assert.equal(empty.data.summary.total,504);
  assert.equal(empty.data.summary.learning,0);assert.equal(empty.data.summary.notStarted,504);
  assert.equal(empty.data.stateSource,'events');
  assert.ok(empty.data.skills.every(s=>s.state==='NOT_STARTED'&&s.evidenceCount===0),'nothing is claimed before the child does anything');
  const s=empty.data.skills.find(x=>x.id==='ai.L02.s1');
  assert.deepEqual(Object.keys(s).sort(),['band','evidenceCount','frameworkRef','id','level','mastery','nameAr','nameEn','pillar','prerequisites','state','world']);assert.equal(s.mastery,'NOT_STARTED','T006: the learner gets the mastery word only');
  assert.deepEqual(s.prerequisites,['ai.L01.s1']);assert.equal(s.band,'A');assert.equal(s.world,'ai');
  assert.ok(!JSON.stringify(empty.data).includes('bkt'),'no model internals');
  // the child does a mission: only its skills become LEARNING (and never "mastered")
  const q=missions.find(m=>m.id==='coding-square');
  await t.call('/api/attempts',{method:'POST',cookie:a.cookie,body:{missionId:'coding-square',answers:q.questions.map(x=>x.answer)}});
  const after=(await t.call('/api/skills/map',{cookie:a.cookie})).data;
  assert.deepEqual(after.skills.filter(x=>x.state==='LEARNING').map(x=>x.id).sort(),['code.L01.s1','code.L01.s3','code.L02.s2']);
  assert.equal(after.summary.learning,3);assert.equal(after.summary.notStarted,501);
  assert.ok(after.skills.every(x=>['LEARNING','NOT_STARTED'].includes(x.state)),'only the two honest states');
  assert.equal(after.skills.find(x=>x.id==='code.L01.s1').evidenceCount,1);
  // an age challenge (900 of the 996 items) also makes its skill LEARNING: its event is a completed one
  assert.equal((await t.call('/api/activities',{method:'POST',cookie:a.cookie,body:{kind:'AGE_CHALLENGE',payload:{id:'age-10-thinking-2',choice:0}}})).status,201);
  const withAge=(await t.call('/api/skills/map',{cookie:a.cookie})).data;
  assert.equal(withAge.skills.find(x=>x.id==='math.L06.s3').state,'LEARNING','continue-a-pattern template');
  assert.equal(withAge.summary.learning,4);
  assert.equal(withAge.skills.find(x=>x.id==='math.L06.s3').evidenceCount,1);
  // another child has no state from it
  assert.equal((await t.call('/api/skills/map',{cookie:b.cookie})).data.summary.learning,0);
  // learner asks for someone else
  assert.equal((await t.call('/api/skills/map?learnerId='+b.id,{cookie:a.cookie})).status,403);
  assert.equal((await t.call('/api/skills/map?learnerId='+a.id,{cookie:a.cookie})).status,200,'asking for yourself is fine');
  assert.equal((await t.call('/api/skills/map?learnerId='+a.id+'&learnerId='+b.id,{cookie:a.guardian})).status,400,'a repeated parameter is refused');
  // guardian: needs a learner, only a linked one
  assert.equal((await t.call('/api/skills/map',{cookie:a.guardian})).status,400);
  const own=await t.call('/api/skills/map?learnerId='+a.id,{cookie:a.guardian});
  assert.equal(own.status,200);assert.equal(own.data.summary.learning,4);
  assert.equal((await t.call('/api/skills/map?learnerId='+a.id,{cookie:b.guardian})).status,403,'another guardian');
  assert.equal((await t.call('/api/skills/map?learnerId=nope',{cookie:a.guardian})).status,403);
  // admin: the graph only
  const adm=await t.call('/api/skills/map',{cookie:t.admin});
  assert.equal(adm.status,200);assert.equal(adm.data.skills.length,504);assert.equal(adm.data.stateSource,null);
  assert.ok(adm.data.skills.every(x=>!('state' in x)),'no child state for an admin');
  // a moderator is not allowed, and an admin asking for a child still gets no state
  assert.equal((await t.call('/api/skills/map',{cookie:t.moderator})).status,403,'moderator');
  const admWith=await t.call('/api/skills/map?learnerId='+a.id,{cookie:t.admin});
  assert.equal(admWith.status,200);assert.ok(admWith.data.skills.every(x=>!('state' in x)),'the learnerId query does not unlock state for an admin');
  assert.equal(admWith.data.mapping.quality,'approximate');assert.equal(admWith.data.mapping.note,MAPPING_NOTE);
  assert.equal(after.mapping.quality,'approximate','the child view carries the caveat too');
  // writes are not allowed
  assert.equal((await t.call('/api/skills/map',{method:'POST',cookie:a.cookie,body:{}})).status,404,'the route is read-only');
 }finally{await t.stop()}
});

test('state: a hint alone is not learning; work on the item is; a repeated id in one event counts once',()=>{
 const db=openDatabase(':memory:');
 try{
  seedSkills(db);
  db.prepare('INSERT INTO users(id,role,email,password_hash,display_name,created_at) VALUES(?,?,?,?,?,?)').run('g1','GUARDIAN','g@example.test','h','G','2025-01-01');
  db.prepare("INSERT INTO learners(id,guardian_id,nickname,age_band,age_year,created_at) VALUES('k1','g1','Kid','7-9',8,'2025-01-01')").run();
  const ins=db.prepare("INSERT INTO learning_events(id,learner_id,at,verb,object_type,object_id,skill_ids,dedupe_key) VALUES(?,?,?,?,?,?,?,?)");
  ins.run('e1','k1','2026','hinted','hint','m','["code.L01.s1"]','d1');
  assert.equal(skillMap(db,'k1').summary.learning,0,'a hint alone');
  ins.run('e2','k1','2026','answered','mission','m','["code.L01.s1","code.L01.s1","code.L01.s2"]','d2');
  const map=skillMap(db,'k1');
  assert.equal(map.summary.learning,2);
  assert.equal(map.skills.find(x=>x.id==='code.L01.s1').evidenceCount,1,'a repeated id in one event counts once');
  ins.run('e3','k1','2026','completed','mission','m','not json','d3');
  ins.run('e4','k1','2026','completed','mission','m','{"a":1}','d4');
  assert.equal(skillMap(db,'k1').summary.learning,2,'a damaged value is ignored, not a crash');
  assert.equal(skillMap(db,null).stateSource,null);
 }finally{db.close()}
});

test('reach: how many skills the content touches (a number the plan states)',()=>{
 const map=JSON.parse(readFileSync(new URL('../server/content/skills.map.json',import.meta.url),'utf8')).items;
 const age=new Set(),hand=new Set();
 for(const [k,ids] of Object.entries(map))for(const id of ids)(k.startsWith('age:')?age:hand).add(id);
 const all=new Set([...age,...hand]);
 assert.deepEqual([age.size,hand.size,all.size],[20,REACH_HAND,REACH_ALL],'update docs/execution/plans/T003.md when this changes');
 assert.ok(all.size<SKILLS.length/2,'most skills have no content yet, and the API says so');
});

test('git: the synced kit data is tracked, not ignored (a clean checkout must have it)',()=>{
 const root=new URL('../',import.meta.url).pathname;
 for(const f of ['shared/data/skills.json','shared/data/design_tokens.json','factory/data/briefs.jsonl','factory/data/knowledge/ai.json']){
  let ignored=true;
  try{execFileSync('git',['-C',root,'check-ignore','-q',f]);}catch(e){ignored=e.status===0;}
  assert.equal(ignored,false,f+' is ignored by .gitignore');
 }
});
