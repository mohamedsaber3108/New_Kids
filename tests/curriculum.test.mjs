// T004 (P-32): the curriculum in the app: levels, worlds, the legacy map, the two endpoints.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createApp} from '../server/app.mjs';
import {openDatabase} from '../server/db.mjs';
import {migrations,rollbackMigration,runMigrations} from '../server/migrate.mjs';
import {LEVELS,LEVEL_IDS,WORLDS,parseCsv,seedLevels,validateLevels} from '../server/content/curriculum/levels.mjs';
import {SKILLS,SKILL_IDS,PILLAR_DOMAINS,DOMAIN_WORLD,seedSkills} from '../server/content/skills.seed.mjs';
import {runKitScript} from '../scripts/curriculum-build.mjs';
import {levelsView,coverageView} from '../server/routes/curriculum.mjs';
import {skillMap} from '../server/routes/skills.mjs';
import {levelOfItem} from '../scripts/build-skill-map.mjs';
import {worlds as appWorlds,companions,missions} from '../src/data.js';

const PASSWORD='Guardian-Password-123';
const read=(rel)=>readFileSync(new URL(rel,import.meta.url),'utf8');
const readBuf=(rel)=>readFileSync(new URL(rel,import.meta.url));

test('source: the app copy of the kit script is byte for byte the kit file, and its output equals the kit output',()=>{
 assert.ok(readBuf('../server/content/curriculum/curriculum_source.mjs').equals(readBuf('../kit/03_CURRICULUM/curriculum_source.mjs')),'curriculum_source.mjs is unchanged');
 const made=runKitScript();
 assert.equal(read('../server/content/curriculum/generated/skills.json'),made['skills.json'],'generated skills.json is what the script makes');
 assert.equal(read('../server/content/curriculum/generated/curriculum_matrix.csv'),made['curriculum_matrix.csv'],'generated matrix is what the script makes');
 assert.ok(readBuf('../server/content/curriculum/generated/skills.json').equals(readBuf('../shared/data/skills.json')),'and equals the synced kit skills');
 assert.ok(readBuf('../server/content/curriculum/generated/curriculum_matrix.csv').equals(readBuf('../kit/03_CURRICULUM/curriculum_matrix.csv')),'and the kit matrix');
});

test('levels: 7 domains x 24 levels, bands, three real skills each, names in both languages',()=>{
 assert.equal(LEVELS.length,168);assert.equal(LEVEL_IDS.size,168);
 assert.deepEqual([...new Set(LEVELS.map(l=>l.domain))].sort(),[...PILLAR_DOMAINS].sort());
 for(const d of PILLAR_DOMAINS){
  const mine=LEVELS.filter(l=>l.domain===d);
  assert.deepEqual(mine.map(l=>l.level),Array.from({length:24},(_,i)=>i+1),d+' has levels 1 to 24');
  assert.deepEqual(mine.map(l=>l.band).join(''),'AAAAAABBBBBBCCCCCCDDDDDD',d+' bands');
 }
 for(const l of LEVELS){
  assert.match(l.id,/^[a-z]+\.L\d\d$/);
  assert.equal(l.skillIds.length,3,l.id);
  for(const id of l.skillIds){
   assert.ok(SKILL_IDS.has(id),l.id+' names an unknown skill '+id);assert.ok(id.startsWith(l.id+'.'),'a level owns its own skills');
   const sk=SKILLS.find(x=>x.id===id);
   assert.equal(sk.band,l.band,id+' is in the band of its level');assert.equal(sk.level,l.level,id+' has the level of its level');
  }
  assert.ok(l.titleAr.trim()&&l.titleEn.trim(),l.id+' titles');
  assert.equal(l.world,DOMAIN_WORLD[l.domain]);
  assert.ok(l.coreMissions===12&&l.projects===1&&l.situations===2&&l.simulations===1,'targets of the kit at scale 1');
 }
 assert.equal(SKILLS.length,504);
 assert.equal(SKILLS.filter(s=>!LEVEL_IDS.has(s.id.split('.').slice(0,2).join('.'))).length,0,'every skill belongs to a level');
});

test('csv reader: quotes, doubled quotes, commas, newlines in quotes, a byte order mark; damaged files stop the boot',()=>{
 assert.deepEqual(parseCsv('\uFEFFa,b\n1,"x,y"\n2,"say ""hi"""\r\n'),[{a:'1',b:'x,y'},{a:'2',b:'say "hi"'}]);
 assert.deepEqual(parseCsv('a,b\n1,"two\nlines"\n\n3,4\n'),[{a:'1',b:'two\nlines'},{a:'3',b:'4'}],'a newline inside quotes, and a blank line');
 assert.throws(()=>parseCsv('a,b\n1\n'),/row 2 has 1 fields, expected 2/,'a short row is an error, not a silent drop');
 assert.throws(()=>parseCsv(''),/empty/);
 assert.throws(()=>parseCsv('\n\n'),/empty/);
 assert.throws(()=>parseCsv('a,b\n1,"never closed\n2,3'),/never closed/);
 assert.deepEqual(parseCsv('a,b\n'),[],'a header only has no rows (the level count check stops the boot)');
});

test('boot check: a short, damaged or inconsistent level list is refused',()=>{
 const good=[...LEVELS];
 assert.equal(validateLevels(good).length,168);
 const bad=(levels,message)=>assert.throws(()=>validateLevels(levels),message);
 bad(good.slice(0,100),/expected 168 levels, found 100/);
 bad([],/expected 168/);
 bad([...good.slice(1),good[1]],/appears twice/);
 bad([{...good[0],level:0},...good.slice(1)],/damaged row/);
 bad([{...good[0],level:25},...good.slice(1)],/damaged row/);
 bad([{...good[0],level:1.5},...good.slice(1)],/damaged row/);
 bad([{...good[0],band:'Z'},...good.slice(1)],/damaged row/);
 bad([{...good[0],titleEn:''},...good.slice(1)],/damaged row/);
 bad([{...good[0],domain:'nope'},...good.slice(1)],/damaged row/);
 bad([{...good[0],skillIds:['nope.L01.s1',...good[0].skillIds.slice(1)]},...good.slice(1)],/unknown skill/);
 bad([{...good[0],skillIds:['ai.L02.s1',...good[0].skillIds.slice(1)]},...good.slice(1)],/another level/);
});

test('worlds: the five existing ids are kept; math, entrepreneurship and life are registered with rex, adam, zein',()=>{
 const byId=Object.fromEntries(WORLDS.map(w=>[w.id,w]));
 for(const id of ['english','coding','ai','creativity','thinking'])assert.ok(appWorlds.some(w=>w.id===id)&&byId[id],id+' keeps its id');
 for(const w of appWorlds){assert.ok(byId[w.id].color,w.id+' has a colour');assert.equal(byId[w.id].existing,true);assert.equal(byId[w.id].ar,w.ar);assert.equal(byId[w.id].en,w.en);assert.equal(byId[w.id].companion,w.companion)}
 assert.ok(byId.math.color&&byId.entrepreneurship.color&&byId.life.color,'the new worlds have a colour from the tokens');
 const tokens=JSON.parse(read('../shared/data/design_tokens.json'));
 assert.deepEqual([byId.math.companion,byId.entrepreneurship.companion,byId.life.companion],['rex','adam','zein']);
 assert.equal(byId.math.color,tokens.color.world.math);assert.equal(byId.entrepreneurship.color,tokens.color.world.ent);assert.equal(byId.life.color,tokens.color.world.life);
 for(const id of ['math','entrepreneurship','life']){assert.equal(byId[id].existing,false);assert.ok(byId[id].ar&&byId[id].en);assert.ok(companions.some(c=>c.id===byId[id].companion))}
 assert.equal(WORLDS.length,8);
 assert.equal(new Set(WORLDS.map(w=>w.id)).size,8);
 for(const d of PILLAR_DOMAINS)assert.ok(byId[DOMAIN_WORLD[d]],d+' has a world');
});

test('legacy map: every existing content item maps to a level and to skills that exist (100%, no orphan)',()=>{
 const legacy=JSON.parse(read('../server/content/curriculum/legacy-map.json')).items;
 const flat=JSON.parse(read('../server/content/skills.map.json')).items;
 assert.deepEqual(Object.keys(legacy),Object.keys(flat),'same items as the skill map');
 for(const [key,item] of Object.entries(legacy)){
  assert.ok(LEVEL_IDS.has(item.level),key+' maps to a missing level '+item.level);
  assert.deepEqual(item.skills,flat[key]);
  assert.ok(item.skills.length>=1&&item.skills.every(id=>SKILL_IDS.has(id)),key+' has an orphan skill');
  assert.equal(item.level.split('.')[0],item.skills[0].split('.')[0],key+': the level is in the domain of the first skill');
  assert.ok(item.skills.some(id=>id.startsWith(item.level+'.')),key+': the level is one of the levels of its skills');
 }
 assert.ok(Object.keys(legacy).length>=996);
 const missionKeys=missions.map(m=>'mission:'+m.id);
 assert.ok(missionKeys.every(k=>legacy[k]),'every mission');
});

test('legacy map: the level of an item is the lowest level of its skills in the domain of its first skill',()=>{
 assert.equal(levelOfItem(['ent.L05.s1','ent.L09.s1']),'ent.L05');
 assert.equal(levelOfItem(['ent.L09.s1','ent.L05.s1']),'ent.L05','the order of the skills does not matter');
 assert.equal(levelOfItem(['eng.L06.s1','eng.L02.s1']),'eng.L02');
 assert.equal(levelOfItem(['ct.L06.s2','ent.L03.s1']),'ct.L06','an item never moves to the other domain');
 const legacy=JSON.parse(read('../server/content/curriculum/legacy-map.json')).items;
 assert.equal(legacy['mission:creativity-prototype'].level,'ent.L05');
 assert.equal(legacy['english:listening:1'].level,'eng.L02');
 assert.equal(legacy['mission:ai-evaluate'].level,'ai.L11');
 assert.equal(legacy['story:box-and-star'].level,'ct.L06');
 assert.equal(legacy['age:age-10-thinking-1'].level,'math.L02','the adding template');
 assert.equal(legacy['age:age-10-thinking-2'].level,'math.L06','the number-pattern template');
});

test('seed failure: a seed that fails half way leaves no partial levels and throws the original error',()=>{
 const db=openDatabase(':memory:');
 try{
  let runs=0;
  const wrapped={exec:(sql)=>db.exec(sql),prepare:(sql)=>{const stmt=db.prepare(sql);return /INSERT INTO levels/.test(sql)?{run:(...a)=>{runs+=1;if(runs===5)throw new Error('disk is full (simulated)');return stmt.run(...a)}}:stmt}};
  assert.throws(()=>seedLevels(wrapped),/disk is full \(simulated\)/);
  assert.equal(db.prepare('SELECT count(*) n FROM levels').get().n,0,'nothing half written');
  assert.equal(seedLevels(db),168,'and the next boot works');
 }finally{db.close()}
});

test('retired skills: not listed, and not listed as a prerequisite either',()=>{
 const db=openDatabase(':memory:');
 try{
  seedSkills(db);
  db.prepare("UPDATE skills SET retired_at='2026-01-01' WHERE id='ai.L01.s1'").run();
  const map=skillMap(db,null);
  assert.equal(map.skills.length,503);
  assert.ok(!map.skills.some(x=>x.id==='ai.L01.s1'));
  assert.deepEqual(map.skills.find(x=>x.id==='ai.L02.s1').prerequisites,[],'a retired prerequisite is not shown');
 }finally{db.close()}
});

test('migration 11 and the seed: tables, idempotent, nothing deleted, retired not deleted, rollback and re-apply',()=>{
 assert.ok(migrations.some(m=>m.version===11&&m.name==='curriculum_levels'&&typeof m.down==='function'));
 const db=openDatabase(':memory:');
 try{
  assert.equal(db.prepare('SELECT count(*) n FROM levels').get().n,0,'the migration itself seeds nothing');
  assert.equal(seedLevels(db),168);
  const snap=()=>JSON.stringify(db.prepare('SELECT * FROM levels ORDER BY id').all());
  const first=snap();
  seedLevels(db);seedLevels(db);
  assert.equal(snap(),first,'running the seed again gives the same rows');
  assert.throws(()=>db.prepare("INSERT INTO levels(id,domain,level,band,title_ar,title_en,world_id) VALUES('x.L01','x',1,'Z','a','b','w')").run(),'band is checked');
  // a level that is no longer in the file is retired, never deleted, and comes back when the file has it again
  db.prepare("INSERT INTO levels(id,domain,level,band,title_ar,title_en,world_id) VALUES('old.L01','old',1,'A','قديم','Old','ai')").run();
  seedLevels(db);
  const old=db.prepare("SELECT retired_at FROM levels WHERE id='old.L01'").get();
  assert.ok(old&&old.retired_at,'kept and marked retired');
  assert.equal(db.prepare('SELECT count(*) n FROM levels WHERE retired_at IS NULL').get().n,168);
  db.prepare("UPDATE levels SET retired_at='2026-01-01' WHERE id='ai.L01'").run();
  seedLevels(db);
  assert.equal(db.prepare("SELECT retired_at FROM levels WHERE id='ai.L01'").get().retired_at,null,'back when the file has it');
  // skills: same rule
  seedSkills(db);
  db.prepare("INSERT INTO skills(id,pillar,world,name_ar,name_en,bands,version) VALUES('gone.x','ai','ai','ع','x','[\"A\"]',1)").run();
  seedSkills(db);
  assert.ok(db.prepare("SELECT retired_at FROM skills WHERE id='gone.x'").get().retired_at,'a skill the file does not have is retired, not deleted');
  assert.equal(db.prepare('SELECT count(*) n FROM skills WHERE retired_at IS NULL').get().n,504);
  assert.equal(rollbackMigration(db,11),true);
  assert.ok(!db.prepare("SELECT name FROM sqlite_master WHERE name='levels'").get());
  assert.ok(!db.prepare('PRAGMA table_info(skills)').all().some(c=>c.name==='retired_at'));
  assert.deepEqual(runMigrations(db),[11]);
 }finally{db.close()}
});

test('views: levels with progress counts, and coverage numbers',()=>{
 const db=openDatabase(':memory:');
 try{
  seedSkills(db);seedLevels(db);
  const all=levelsView(db);
  assert.equal(all.levels.length,168);assert.equal(all.worlds.length,8);assert.equal(all.progressSource,null);
  assert.ok(all.levels.every(l=>!('progress' in l)),'no child progress without a child');
  const one=levelsView(db,{domain:'math'});
  assert.equal(one.levels.length,24);assert.ok(one.levels.every(l=>l.domain==='math'&&l.world==='math'));
  db.prepare('UPDATE levels SET retired_at=? WHERE id=?').run('2026-01-01','math.L24');
  assert.equal(levelsView(db,{domain:'math'}).levels.length,23,'a retired level is not offered');
  const cov=coverageView();
  assert.equal(cov.rows.length,168);
  assert.equal(cov.totals.targetCoreMissions,168*12);
  assert.equal(cov.totals.targetSimulations,168);
  assert.equal(cov.totals.ageChallenges,900);
  assert.equal(cov.totals.authoredSimulations,3);
  assert.equal(cov.totals.authoredMissions,89,'23 missions, 3 coding, 33 english, 18 ai, 9 thinking, 3 stories');
  assert.equal(cov.totals.fixedActivities,4,'the four fixed activity kinds are listed apart');
  const legacy=JSON.parse(read('../server/content/curriculum/legacy-map.json')).items;
  const levelsWithItems=new Set(Object.entries(legacy).filter(([k])=>!/^(age|simulation|activity):/.test(k)).map(([,v])=>v.level));
  assert.equal(cov.totals.levelsWithNoAuthoredMission,168-levelsWithItems.size,'counted from the legacy map');
  assert.ok(cov.totals.levelsWithNoAuthoredMission>100,'most levels have no authored content yet, and the view says so');
  const row=cov.rows.find(r=>r.id==='code.L01');
  assert.equal(row.target.coreMissions,12);assert.ok(row.authored.missions>=1);assert.equal(row.missionsMissing,12-row.authored.missions);
  assert.ok(row.generators.length>=1&&row.generators.every(g=>/^gen\.[a-z0-9_.*]*[a-z0-9_*]$/.test(g.id)&&g.available===false),'ids end without a dot');
  for(const r of cov.rows)assert.ok(r.generators.length>=1&&r.generators.every(g=>/^gen\.[a-z0-9_.*]*[a-z0-9_*]$/.test(g.id)),r.id+' generator ids are clean');
  assert.ok(cov.rows.every(r=>r.authored.projects===0&&r.authored.situations===0),'projects and situations are not counted yet');
  assert.ok(/not counted/.test(cov.note));
 }finally{db.close()}
});

async function start(){
 const app=createApp({database:':memory:',secureCookies:false,publicOrigin:'',adminEmail:'admin@example.test',adminPassword:'Admin-Password-Long-123',moderatorEmail:'mod@example.test',moderatorPassword:'Moderator-Password-123'});
 await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
 const base='http://127.0.0.1:'+app.server.address().port;
 const call=async(path,{method='GET',body,cookie}={})=>{const res=await fetch(base+path,{method,headers:{...(body?{'Content-Type':'application/json'}:{}),...(method!=='GET'?{Origin:base}:{}),...(cookie?{Cookie:cookie}:{})},body:body?JSON.stringify(body):undefined});let data=null;try{data=await res.json()}catch{}return {status:res.status,data,cookie:res.headers.get('set-cookie')?.split(';')[0]}};
 const login=async(email,password)=>(await call('/api/auth/login',{method:'POST',body:{email,password}})).cookie;
 const admin=await login('admin@example.test','Admin-Password-Long-123'),moderator=await login('mod@example.test','Moderator-Password-123');
 async function child(email,nickname='Kid One',ageYear=10){
  const reg=await call('/api/auth/register',{method:'POST',body:{email,password:PASSWORD,displayName:'Parent'}});
  const gid=(await call('/api/admin/guardians/pending',{cookie:admin})).data.guardians.find(g=>g.email===email).id;
  await call('/api/admin/guardians/'+gid+'/approve',{method:'POST',cookie:admin,body:{attestation:true}});
  const id=(await call('/api/guardians/learners',{method:'POST',cookie:reg.cookie,body:{nickname,ageYear}})).data.id;
  const cookie=(await call('/api/guardians/learners/'+id+'/enter',{method:'POST',cookie:reg.cookie,body:{}})).cookie;
  return {id,cookie,guardian:await login(email,PASSWORD)};
 }
 return {app,call,admin,moderator,child,stop:()=>new Promise(r=>app.server.close(()=>{app.db.close();r()}))};
}

test('http: GET /api/curriculum/levels for a learner, a guardian, an admin, and the refusals',async()=>{
 const t=await start();
 try{
  const a=await t.child('cu1@example.test'),b=await t.child('cu2@example.test','Kid Two',8);
  assert.equal((await t.call('/api/curriculum/levels')).status,401);
  const r=await t.call('/api/curriculum/levels',{cookie:a.cookie});
  assert.equal(r.status,200);assert.equal(r.data.levels.length,168);assert.equal(r.data.worlds.length,8);assert.equal(r.data.progressSource,'events');
  assert.ok(r.data.levels.every(l=>l.progress.skillsTotal===3&&l.progress.skillsLearning===0),'counts only, nothing started');
  assert.deepEqual(Object.keys(r.data.levels[0]).sort(),['band','domain','id','level','progress','skillIds','titleAr','titleEn','world']);
  assert.equal((await t.call('/api/curriculum/levels?domain=math',{cookie:a.cookie})).data.levels.length,24);
  assert.equal((await t.call('/api/curriculum/levels?domain=nope',{cookie:a.cookie})).status,400);
  assert.equal((await t.call('/api/curriculum/levels?domain=',{cookie:a.cookie})).status,400,'an empty domain is not a domain');
  assert.equal((await t.call('/api/curriculum/levels?domain=math&domain=nope',{cookie:a.cookie})).status,400,'repeated parameters are refused');
  assert.equal((await t.call('/api/curriculum/levels?learnerId='+a.id+'&learnerId='+b.id,{cookie:a.cookie})).status,400);
  // progress follows the child's work
  const q=missions.find(m=>m.id==='coding-square');
  await t.call('/api/attempts',{method:'POST',cookie:a.cookie,body:{missionId:'coding-square',answers:q.questions.map(x=>x.answer)}});
  const after=(await t.call('/api/curriculum/levels?domain=code',{cookie:a.cookie})).data;
  assert.equal(after.levels.find(l=>l.id==='code.L01').progress.skillsLearning,2);
  assert.equal(after.levels.find(l=>l.id==='code.L02').progress.skillsLearning,1);
  assert.equal((await t.call('/api/curriculum/levels?domain=code',{cookie:b.cookie})).data.levels.find(l=>l.id==='code.L01').progress.skillsLearning,0,'another child is untouched');
  // learner asking for another child
  assert.equal((await t.call('/api/curriculum/levels?learnerId='+b.id,{cookie:a.cookie})).status,403);
  // guardian
  assert.equal((await t.call('/api/curriculum/levels',{cookie:a.guardian})).status,400);
  assert.equal((await t.call('/api/curriculum/levels?learnerId='+a.id+'&domain=code',{cookie:a.guardian})).data.levels.find(l=>l.id==='code.L01').progress.skillsLearning,2);
  assert.equal((await t.call('/api/curriculum/levels?learnerId='+a.id,{cookie:b.guardian})).status,403,'another guardian');
  assert.equal((await t.call('/api/curriculum/levels?learnerId=nope',{cookie:a.guardian})).status,403);
  // admin: no child progress, even when asked
  const adm=await t.call('/api/curriculum/levels?learnerId='+a.id,{cookie:t.admin});
  assert.equal(adm.status,200);assert.equal(adm.data.progressSource,null);assert.ok(adm.data.levels.every(l=>!('progress' in l)));
  assert.equal((await t.call('/api/curriculum/levels',{cookie:t.moderator})).status,403,'moderator');
  assert.equal((await t.call('/api/curriculum/levels',{method:'POST',cookie:a.cookie,body:{}})).status,404,'read only');
 }finally{await t.stop()}
});

test('http: GET /api/admin/curriculum/coverage is admin only',async()=>{
 const t=await start();
 try{
  const a=await t.child('cu3@example.test');
  assert.equal((await t.call('/api/admin/curriculum/coverage')).status,401);
  assert.equal((await t.call('/api/admin/curriculum/coverage',{cookie:a.cookie})).status,403,'learner');
  assert.equal((await t.call('/api/admin/curriculum/coverage',{cookie:a.guardian})).status,403,'guardian');
  assert.equal((await t.call('/api/admin/curriculum/coverage',{cookie:t.moderator})).status,403,'moderator');
  const r=await t.call('/api/admin/curriculum/coverage',{cookie:t.admin});
  assert.equal(r.status,200);assert.equal(r.data.rows.length,168);assert.equal(r.data.totals.levels,168);
  assert.ok(!JSON.stringify(r.data).includes(a.id),'no child data in the coverage view');
  const adminId=t.app.db.prepare("SELECT id FROM users WHERE role='ADMIN' LIMIT 1").get().id;
  for(const role of ['SUPPORT','CONTENT_EDITOR']){
   t.app.db.prepare('INSERT OR REPLACE INTO staff_roles(user_id,role,granted_by,granted_at) VALUES(?,?,?,?)').run(adminId,role,adminId,'t');
   assert.equal((await t.call('/api/admin/curriculum/coverage',{cookie:t.admin})).status,403,role+' is refused');
  }
 }finally{await t.stop()}
});

test('image: the API image copies the design tokens and the matrix reaches it through the server folder',()=>{
 const dockerfile=read('../server/Dockerfile');
 assert.match(dockerfile,/shared\/data\/design_tokens\.json/);
 assert.match(dockerfile,/COPY server \.\/server/);
 assert.ok(readBuf('../server/content/curriculum/generated/curriculum_matrix.csv').length>1000,'the matrix is under server/');
});
