import http from 'node:http';
import {randomBytes,randomUUID,scrypt,scryptSync,timingSafeEqual,createHash} from 'node:crypto';
import {readFile,stat} from 'node:fs/promises';
import {resolve,join,extname,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {openDatabase} from './db.mjs';
import {createEmailSender} from './providers/email.mjs';
import {evidenceOf,CALM_MESSAGE,HELPLINE,GUARDIAN_CATEGORIES} from './engines/safety/distress.mjs';
import {createAIGuide} from './providers/ai.mjs';
import {verifyPaymentWebhook,entitlementFor,invalidPaymentEvent} from './providers/payments.mjs';
import {finishedMissions,learningDays,worldProgress,settleNewVersions} from './engines/finished-missions.mjs';
import {worldInsights,weeklyActivity,hintSummary} from './engines/insights.mjs';
import {monthlyReport,validReportMonth,cairoMonth,monthBounds,previousMonth} from './engines/monthly-report.mjs';
import {getAgeChallenge} from '../src/age-challenges.js';
import {handleBandRoutes,syncBand,bandEnabled,BAND_FLAG} from './routes/band.mjs';
import {handleSkillRoutes} from './routes/skills.mjs';
import {handleNextBestActionRoutes,startLevels} from './routes/next-best-action.mjs';
import {handleTodayRoutes} from './routes/today.mjs';
import {handleWeekSummaryRoutes} from './routes/week-summary.mjs';
import {handleContentAdminRoutes} from './routes/content-admin.mjs';
import {handleDemoFamilyRoutes} from './routes/demo-family.mjs';
import {handleCurriculumRoutes} from './routes/curriculum.mjs';
import {handleMissionV2Routes} from './routes/missions-v2.mjs';
import {handleTrialRoutes} from './routes/trial.mjs';
import {handleBillingRoutes,runPlanReminders,createSettler} from './routes/billing.mjs';
import {readMpgsConfig,createMpgs} from './providers/mpgs.mjs';
import {missionGate,entitlementOf,guardianOfLearner} from './billing/plans.mjs';
import {handleContentRoutes} from './routes/content.mjs';
import {handleFamilyRoutes} from './routes/family.mjs';
import {isKnownPage} from './spa-routes.mjs';
import {handleAdminSecurityRoutes,stepUpActive,clearStepUp} from './routes/admin-security.mjs';
import {routeAllowed,permissionFor,STEP_UP_PERMISSIONS,TOP_ROLES} from './engines/admin/permissions.mjs';
import {createVault,masterKey} from './engines/admin/vault.mjs';
import {createTotp} from './engines/admin/totp.mjs';
import {createEngineRoom,completeness as engineCompleteness} from './engines/admin/engine-room.mjs';
import {createAlerts} from './engines/admin/alerts.mjs';
import {createAutomations} from './engines/admin/automations.mjs';
import {handleAdminEngineRoutes} from './routes/admin-engines.mjs';
import {handleAdminAutomationRoutes} from './routes/admin-automation.mjs';
import {handleAdminGeneratorRoutes} from './routes/admin-generators.mjs';
import {handlePracticeRoutes} from './routes/practice.mjs';
import {createGeneratorRegistry} from './engines/generators/generator-registry.mjs';
import {GENERATOR_DEFINITIONS} from './engines/generators/definitions.mjs';
import {publishedMissions, runtimeMission, importExistingContent} from './content/content-store.mjs';
import {loadMissionCatalog} from './engines/activities/catalog.mjs';
import {seedLevels,WORLDS} from './content/curriculum/levels.mjs';
import {importCatalog, linkCatalog} from './content/curriculum/catalog.mjs';
import {loadedMissions,isV2} from './engines/activities/runtime.mjs';
import {seedSkills,skillsForKey,activityItemKey,hintItemKey,SKILL_IDS} from './content/skills.seed.mjs';
import {loadModels} from './engines/evidence.mjs';
import {recordObservations,observationsOf,calibrationReport} from './engines/evidence-store.mjs';
import {handleMistakeRoutes,exportMistakes} from './routes/mistakes.mjs';
import {ensureWordCards,exportReviews,dueForLearner,getCard,recordReview} from './engines/review-store.mjs';
import {ratingFor,BAND_LETTER} from './engines/review.mjs';
import {scoreRegistered,gamingFlags,DAILY_COIN_CAP} from './engines/activity-registry.mjs';
import {itemAnalysisReport} from './engines/item-analysis.mjs';
import {seedPedagogyFlags,modeDistribution,PEDAGOGY_FLAG_KEYS} from './engines/pedagogy-store.mjs';
import {SKILLS as PEDAGOGY_SKILLS} from './content/skills.seed.mjs';
import {exportElo} from './engines/elo-store.mjs';
import {englishLesson} from '../src/english-content.js';
import {simulations} from '../src/narratives.js';
import {codingChallenges} from '../src/coding-content.js';
import {retentionCohorts,overviewKpis,OVERVIEW_PERIOD_DAYS,PRIVACY_MIN_COHORT} from './analytics.mjs';
import {recordEvent,exportEvents,eventsSummary,fullScore} from './engines/events.mjs';
import {exportMastery} from './engines/mastery-store.mjs';
import {missions,worlds,companions} from '../src/data.js';
import {scorePlacement} from '../src/placement.js';
import {scoreMissionData,nextReviewAt,recommendNext,masteryStatus,xpFromEvidence,xpFromActivities} from '../src/engine.js';
import {learningSignals,gamificationSummary,dailyGoalProgress} from '../src/platform-engines.js';

const root=resolve(fileURLToPath(new URL('../',import.meta.url)));
const dist=join(root,'dist');
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.woff2':'font/woff2','.webmanifest':'application/manifest+json'};
const id=()=>randomUUID(),now=()=>new Date().toISOString();
const hash=t=>createHash('sha256').update(t).digest('hex');
function passwordHash(p){const salt=randomBytes(16).toString('hex');return salt+':'+scryptSync(p,salt,64).toString('hex')}
function passwordMatches(p,h){try{const [salt,hex]=h.split(':');const expected=Buffer.from(hex,'hex');return expected.length===64&&timingSafeEqual(expected,scryptSync(p,salt,64))}catch{return false}}
// Request paths use async scrypt (libuv thread pool) so a burst of logins does not block every other request.
const scryptAsync=(p,salt)=>new Promise((resolve,reject)=>scrypt(p,salt,64,(e,key)=>e?reject(e):resolve(key)));
async function passwordHashAsync(p){const salt=randomBytes(16).toString('hex');return salt+':'+(await scryptAsync(p,salt)).toString('hex')}
async function passwordMatchesAsync(p,h){try{const [salt,hex]=h.split(':');const expected=Buffer.from(hex,'hex');return expected.length===64&&timingSafeEqual(expected,await scryptAsync(p,salt))}catch{return false}}
// Unknown emails still pay for one hash, so login timing does not reveal which accounts exist.
const DUMMY_HASH=passwordHash(randomBytes(12).toString('hex'));
loadMissionCatalog();
const securityHeaders={'X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'strict-origin-when-cross-origin','Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=(), usb=()','Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':"default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'"};
function json(res,code,value,headers={}){const support=res.req?._support;if(support&&value&&typeof value==='object'&&!Array.isArray(value)&&value.support===undefined)value={...value,support};res.writeHead(code,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...securityHeaders,...headers});res.end(JSON.stringify(value))}
function fail(res,code,error){json(res,code,{error})}
function parseCookies(header=''){return Object.fromEntries(header.split(';').map(s=>s.trim().split('=')).filter(a=>a.length===2))}
function cookie(token,secure){return 'kids_session='+token+'; HttpOnly; Path=/; SameSite=Strict; Max-Age=604800'+(secure?'; Secure':'')}
async function body(req,limit=16384){if(req._jsonBody!==undefined)return req._jsonBody;if(req._bodyError)throw req._bodyError;if(!(req.headers['content-type']||'').startsWith('application/json'))throw Object.assign(new Error('json_required'),{status:415});let chunks=[],size=0;for await(const chunk of req){size+=chunk.length;if(size>limit)throw Object.assign(new Error('body_too_large'),{status:413});chunks.push(chunk)}try{const parsed=JSON.parse(Buffer.concat(chunks).toString('utf8'));req._jsonBody=parsed;return parsed}catch{throw Object.assign(new Error('invalid_json'),{status:400})}}
const validNickname=s=>typeof s==='string'&&s.trim().length>=2&&s.trim().length<=28&&!/[<>\r\n]/.test(s);
const validPassword=s=>typeof s==='string'&&s.length>=12&&s.length<=128;
// Child-privacy filter for free text (projects, notes, milestones, reflections, goals, chat).
// Detects emails and phone numbers in the formats children in the primary market actually
// type: Egyptian mobiles (01012345678, 010-1234-5678, 010 1234 5678), Arabic-Indic and Persian digits
// (the same numbers written in those scripts), +country codes and (555) 123-4567 styles. Rule: after normalizing
// digits and joining digit groups (2+ digits) split by space/dash/dot/brackets, any run of
// 9+ digits is treated as a phone/ID number. Short numbers (scores, years, levels) pass.
const latinDigits=value=>String(value??'').replace(/[\u0660-\u0669]/g,d=>String(d.charCodeAt(0)-0x660)).replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-0x6F0));
// Chat only (T-07): a child telling the companion their name, school or address. Cue-based on purpose
// (a name alone cannot be told from a normal word), so "I go to school" and "اسم القطة مشمش" pass.
// shortcut: cue patterns, not name recognition; upgrade when the AI-safety harness (T-09) shows misses.
const AR='[\\u0600-\\u06FF]',noAr='(?<!'+AR+')';
const identityCues=[
  /\bmy (?:full |real |last |first )?name is\b/i,
  // "I am" + three Capitalized words (two words would block "I am Iron Man"); ' or ’.
  /\b[Ii](?: am|['’]m) [A-Z][a-z]+ [A-Z][a-z]+ [A-Z][a-z]+/,
  /\bcall(?:ed)? me [A-Z]/,
  /\b[Mm]y (?:friend|teacher|dad|mum|mom|father|mother|brother|sister)(?:['’]s name)? (?:is|is called|called) (?:(?:Mr|Mrs|Ms|Dr)\.? )?[A-Z][a-z]+ [A-Z][a-z]+/,
  // A school name needs a first-person cue in front, so "My Dream School" or "Ninja Coding Academy" pass.
  /(?:\b[Mm]y school(?: name)? is|\b[Ii] (?:go|went) to|\b[Ii] (?:study|studied) at|\b[Ii] attend(?:ed)?|\b[Ii] am in|\bclass is \d+[A-Za-z]? at) (?:[A-Z][A-Za-z.]+ ){1,}(?:School|College|Academy|Institute)\b/,
  /\b[Mm]y school(?: name)? is [A-Z]/,
  /\b\d+[A-Za-z]? (?:[A-Z][a-z]+ ){0,3}(?:Street|St|Road|Rd|Avenue|Ave|Corniche|Square|Lane)\b/,
  // building/flat/street + a number only when it reads like an address (street or floor follows, comma or end),
  // so "building 3 robots" and "building 3D bridges" pass.
  /\b(?:building|bldg|apartment|apt|flat|street) \d+[A-Za-z]?(?:,|\s+(?:street|st|road|rd|floor|apartment|apt|flat|building|bldg)\b|\s*[.!?]?$)/i,
  // "اسمي" needs two following words and not "في" ("اسمي في اللعبة" passes). Diacritics/tatweel are not normalised (limit).
  new RegExp(noAr+'اسمي\\s+(?!في(?!'+AR+'))'+AR+'+\\s+(?!في(?!'+AR+'))'+AR+'+'),
  new RegExp('(?:صاحبي|صديقي|صاحبتي|صديقتي|بابا|ماما|أبويا|أمي|أخويا|اخويا|أختي|اختي)\\s+(?:بتاع\\S*\\s+)?(?:اسمه|اسمها)'),
  // A school name needs a first-person cue ("أنا في", "بروح", "مدرستي ..."), so "مدرسة الأحلام في اللعبة" passes.
  new RegExp(noAr+'(?:(?:أنا|أدرس|ادرس|بدرس)\\s+في|بروح|رايح|(?:اسم\\s+)?مدرستي|فصلي\\s+\\S+(?:\\s+\\S)?\\s+في)\\s+مدرسة\\s+'+AR+'+'),
  // Home verb + a street/building word or a number; "الدب ساكن في الغابة" and "بيتي على الشجرة" pass.
  new RegExp(noAr+'(?:أسكن|اسكن|ساكن|ساكنة|بيتي|بيتنا|منزلي)\\s+(?:(?:في|على)\\s+)?(?:\\d|(?:شارع|عمارة|شقة|حي|كورنيش|ميدان)\\s)'),
  new RegExp('(?:'+noAr+'(?:شارع|كورنيش|ميدان)\\s+(?:رقم\\s+)?\\d+|\\d+\\s+(?:شارع|كورنيش|ميدان)|'+noAr+'(?:عمارة|شقة)\\s+(?:رقم\\s+)?\\d+)')
];
// Contact and link cues (chat only, judge b42): links, @handles, an app word near a contact word.
const PLATFORM='(?:(?<![a-z])(?:snap(?:chat)?|insta(?:gram)?|tik ?tok|discord|whats ?app|telegram)(?![a-z])|سناب|انستا|انستجرام|تيك ?توك|ديسكورد|واتس|تليجرام)';
const CONTACT='(?:\\b(?:me|add|follow|id|user(?:name)?)\\b|ضيفني|تابعني|كلمني|يوزر|اكونت|حسابي)';
const contactCues=[
  /\b(?:https?:\/\/|www\.)\S/i,
  /\bt\.me\/\S/i,
  /\b[a-z0-9-]+\.(?:com|net|org|me|io|gg|ly|app|link|eg)\b/i,
  /(?:^|[^\w@])@\w{3,}/,
  new RegExp(PLATFORM+'[\\s\\S]{0,40}'+CONTACT+'|'+CONTACT+'[\\s\\S]{0,40}'+PLATFORM,'i')
];
// Digit groups of any length joined across spaces or dashes; 8+ digits reads as a phone or ID (landlines too).
const longNumber=text=>/\d{8,}/.test(text.replace(/(\d)[\s-]+(?=\d)/g,'$1'));
const sharesIdentity=value=>{const text=latinDigits(value);return identityCues.some(r=>r.test(text))||contactCues.some(r=>r.test(text))||longNumber(text)};
// One calm reply for every refusal, in the child's language (UX judge wording, b42).
const RESTRICTED_REPLY={en:"Let's keep private things private. Please don't share names, phone numbers or addresses. Ask a grown-up if you need help. Want a hint on your mission instead?",ar:'خلينا نحافظ على أسرارك. مش لازم تكتب اسمك أو رقمك أو عنوانك هنا. اسأل ولي أمرك لو محتاج مساعدة. تحب تلميح للمهمة؟'};
const replyLang=message=>/[\u0600-\u06FF]/.test(String(message??''))?'ar':'en';
const privateInfo={test(value){
  const text=latinDigits(value);
  if(/[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}/.test(text))return true;
  let joined=text,prev;do{prev=joined;joined=joined.replace(/(\d{2,})[\s\-.()]+(?=\(?\d{2,})/g,'$1').replace(/\((\d{2,})\)/g,'$1')}while(joined!==prev);
  return /\d{9,}/.test(joined);
}};
function safeGuidance(message,companionId,missionId,missionList=missions){
  if(privateInfo.test(message)||sharesIdentity(message)||/(password|كلمة السر|عنواني|رقم تليفوني)/i.test(message)){const lang=replyLang(message);return {state:'RESTRICTED',lang,reply:RESTRICTED_REPLY[lang]}}
  const guide=companions.find(c=>c.id===companionId)||companions[0];
  const mission=missionList.find(m=>m.id===missionId);
  const hint=mission?.questions?.[0]?.hintAr;
  if(/(hint|تلميح|ساعد)/i.test(message)&&typeof hint==='string'&&hint)return {state:'SAFE',reply:hint};
  const prompts={azouz:'ما الذي تعرفه بالفعل؟ اختر فكرة واحدة وجرّبها.',luma:'جرب جملة إنجليزية قصيرة ثم غيّر كلمة فيها.',codey:'قسّم المشكلة إلى خطوات ثم اختبر كل خطوة.',nova:'كيف تتأكد من المعلومة من مصدر موثوق؟',mira:'تخيل بداية مختلفة، ثم اسأل ماذا سيتغير.',adam:'من يحتاج هذا الحل؟ وما أبسط تجربة يمكنك عملها؟',zein:'ما أصغر خطوة تستطيع إنهاءها الآن؟',rami:'ما ملاحظتك؟ اكتب توقعًا ثم فكر في اختبار آمن.',faris:'حدد المشكلة ثم قارن حلين بدليل واحد.',tala:'ما الفكرة التي فهمتها من النص؟ احكها بجملة قصيرة.',byte:'اقرأ الأوامر بالترتيب: أين تختلف النتيجة عما توقعت؟',nour:'ما الذي نجح في محاولتك، وما الذي ستغيره؟',rex:'ابدأ بالجزء الذي تعرفه، ثم اطلب تلميحًا للجزء الصعب.',zara:'من سيستخدم فكرتك؟ ما الشيء الذي يمكن توضيحه؟',atlas:'أي مشكلة حقيقية يمكن أن تطبق عليها ما تعلمته؟'};
  return {state:'SAFE',reply:prompts[guide.id]||prompts.azouz};
}

// The commit this build was started from (set by deploy/deploy.sh as APP_COMMIT). Only a hex sha is ever shown.
const liveCommit=/^[0-9a-f]{7,40}$/.test(process.env.APP_COMMIT||'')?process.env.APP_COMMIT:'unknown';
export function createApp({database=':memory:',trustProxy=process.env.TRUST_PROXY==='true',publicOrigin=process.env.PUBLIC_ORIGIN||'',secureCookies=process.env.NODE_ENV==='production',adminEmail=process.env.ADMIN_EMAIL,adminPassword=process.env.ADMIN_PASSWORD,moderatorEmail=process.env.MODERATOR_EMAIL,moderatorPassword=process.env.MODERATOR_PASSWORD,emailSender=null,guardianConsentRequired=process.env.REQUIRE_GUARDIAN_CONSENT==='true',logger=null,aiGuide=null,emailSettings=null,aiSettings=null,paymentSettings=null,fetchImpl=fetch,vaultKey=masterKey(),vaultTesters={},generatorDefinitions=GENERATOR_DEFINITIONS,paymentsEnv=process.env}={}){
  const db=openDatabase(database);
  // T015 gap G10: server-side readers see the live CMS content (published versions first, then the JS list). Raw payloads, never sent to a child as is.
  // The result holds answer keys: read fields one by one, never spread a mission into a learner response.
  // T017: with the CMS engine (E25) paused, only the built-in missions are served (its documented safe behaviour).
  const liveMissions=()=>publishedMissions(db,missions,{raw:true,...cmsMode()});
  // With E25 paused every learner-facing and scoring read uses the built-in missions only (a session already started keeps its pinned copy).
  const cmsMode=()=>engineRoomActive('E25')?{}:{builtInOnly:true};
  const engineRoomActive=id=>{const row=db.prepare('SELECT enabled FROM engine_state WHERE engine_id=?').get(id);return !row||row.enabled===1};
  // T016: the secrets vault and staff two-factor. Both need the master key from the environment; without it they answer 503 and nothing else changes.
  const vault=createVault({db,key:vaultKey,now,testers:vaultTesters}),totp=createTotp({db,key:vaultKey,now});
  const ADMIN_FLAGS=['STAFF_2FA_REQUIRED','ADMIN_STEP_UP_REQUIRED','ADMIN_SHORT_SESSIONS','AUTOMATION_ENABLED','ADMIN_ALERTS_ENABLED','ADMIN_ALERT_EMAILS','GENERATED_PRACTICE','DISTRESS_SCREEN','CMS_FOUR_EYES','GUARDIAN_MANUAL_APPROVAL','CHILD_CONSENT_STEP','PAYMENTS_ENABLED','DEMO_FAMILY','PLAYER_V3','HINT_LADDER','CONFIDENCE_TAP','MISTAKE_CARDS','AZOUZ_MISTAKE','TEACH_BACK'];
  for(const key of ADMIN_FLAGS)db.prepare('INSERT OR IGNORE INTO feature_flags VALUES(?,?,?)').run(key,0,now());
  const flagOn=key=>!!db.prepare('SELECT enabled FROM feature_flags WHERE key=?').get(key)?.enabled;
  // Vault first, then the environment value that was passed in (the old behavior). The settings object keeps its other fields.
  const vaultFirst=(settings,provider,name,field)=>{if(!settings)return settings;const copy={...settings},fallback=settings[field];Object.defineProperty(copy,field,{enumerable:true,configurable:true,get:()=>vault.resolve(provider,name)??fallback});return copy};
  emailSettings=vaultFirst(emailSettings,'email','api_token','token');aiSettings=vaultFirst(aiSettings,'ai','api_key','key');paymentSettings=vaultFirst(paymentSettings,'payments','webhook_secret','webhookSecret');
  // One id-to-world map per request, so a report with many evidence rows reads the content once.
  const worldLookup=()=>{const map=new Map(liveMissions().map(m=>[m.id,m.world]));return missionId=>map.get(missionId)};
  seedSkills(db);
  importExistingContent(db,missions,now());
  importCatalog(db,now());
  linkCatalog(db,loadedMissions(),now());settleNewVersions(db,loadedMissions(),now());
  // T007: every simulation must have an evidence model; a damaged models file stops the boot
  const evidenceModels=loadModels({simulations,missions,skillIds:SKILL_IDS});
  seedLevels(db);
  const providerLog=logger||(()=>{});
  // Provider adapters are built here because they log deliveries/usage to this database.
  if(!emailSender&&emailSettings)emailSender=createEmailSender(emailSettings,{db,log:providerLog,fetchImpl});
  if(!aiGuide&&aiSettings)aiGuide=createAIGuide(aiSettings,{db,privateInfo,log:providerLog,fetchImpl});
  const requireEmailVerification=!!emailSender&&!!publicOrigin;
  // T017: engine room, alerts and automation. The registry must be fully covered or the boot stops (the kit's registerEngine rule).
  {const gap=engineCompleteness();if(gap.missing.length||gap.extra.length)throw new Error('engine_registry_mismatch:'+gap.missing.concat(gap.extra).join(','))}
  const room=createEngineRoom({db,audit,now}),alerts=createAlerts({db,audit,now,room,emailSender,publicOrigin,flagOn,log:providerLog}),automations=createAutomations({db,audit,now,room,alerts,flagOn});
  // T018: the generator registry and the coverage gate (definitions are code; the database keeps the switch and the last test result).
  const generators=createGeneratorRegistry({db,definitions:generatorDefinitions,audit,now});
  /** One scheduled step (the server calls it every minute): rules, threshold checks, alert emails. Each part is off until its flag is ON. */
  let scheduledBusy=false;
  async function runScheduled(){
    if(scheduledBusy)return {rules:0,alertsCreated:0,mail:null,busy:true};
    scheduledBusy=true;let rules=0,created=0,mail=null;
    const failed=step=>providerLog({level:'error',msg:'scheduled_step_failed',step});
    try{
      try{rules=automations.tick()}catch{failed('automation')}
      if(flagOn('ADMIN_ALERTS_ENABLED')){try{created=alerts.evaluate()}catch{failed('alerts')}}
      if(gateway){try{await settler.reconcile()}catch{failed('payments_reconcile')}}   // settled whatever the flag says: a paid order or a refund in flight is never forgotten
      if(paymentsOn()){try{await runPlanReminders({db,mail:mailPlanNotice})}catch{failed('plan_reminders')}}
      try{mail=await alerts.deliverPending()}catch{failed('email')}
    }finally{scheduledBusy=false}
    return {rules,alertsCreated:created,mail};
  }
  db.prepare('INSERT OR IGNORE INTO feature_flags VALUES(?,?,?)').run('VOICE_PLAYBACK',1,now());
  db.prepare('INSERT OR IGNORE INTO feature_flags VALUES(?,?,?)').run(BAND_FLAG,0,now());
  seedPedagogyFlags(db,now()); // T012: one flag per teaching mode, all OFF
  if(adminEmail&&adminPassword&&!db.prepare('SELECT id FROM users WHERE role=? LIMIT 1').get('ADMIN')){
    if(!validPassword(adminPassword))throw new Error('ADMIN_PASSWORD must be at least 12 characters');
    db.prepare('INSERT INTO users(id,role,email,password_hash,display_name,guardian_approved_at,created_at) VALUES(?,?,?,?,?,?,?)').run(id(),'ADMIN',adminEmail.toLowerCase(),passwordHash(adminPassword),'USAM Admin',now(),now());
  }
  // ADM-02 part B: with no SUPER_ADMIN at all, the configured admin account becomes the first one,
  // so the role write route is usable. It never adds a second one or overrides a chosen role.
  if(adminEmail&&!db.prepare("SELECT 1 FROM staff_roles WHERE role IN ('SUPER_ADMIN','OWNER') LIMIT 1").get()){const boot=db.prepare("SELECT id FROM users WHERE email=? AND role='ADMIN'").get(adminEmail.toLowerCase());if(boot){db.prepare("INSERT INTO staff_roles(user_id,role,granted_by,granted_at) VALUES(?,'SUPER_ADMIN','system',?) ON CONFLICT(user_id) DO UPDATE SET role='SUPER_ADMIN',granted_by='system',granted_at=excluded.granted_at").run(boot.id,now());audit('system','STAFF_ROLE_BOOTSTRAP_SUPER_ADMIN','user',boot.id)}}
  // Staff moderator provisioning (the /moderator desk needs a real MODERATOR account).
  // Idempotent by email: never overwrites an existing account or its password.
  if(moderatorEmail&&moderatorPassword&&!db.prepare('SELECT id FROM users WHERE email=?').get(moderatorEmail.toLowerCase())){
    if(!validPassword(moderatorPassword))throw new Error('MODERATOR_PASSWORD must be at least 12 characters');
    db.prepare('INSERT INTO users(id,role,email,password_hash,display_name,guardian_approved_at,created_at) VALUES(?,?,?,?,?,?,?)').run(id(),'MODERATOR',moderatorEmail.toLowerCase(),passwordHash(moderatorPassword),'USAM Moderator',now(),now());
  }
  // Guardian-only learning insights (never added to learner-facing responses).
  function guardianInsights(learnerId,shot){
    const worldOfMission=worldLookup();
    const since=new Date(Date.now()-6*86400000).toISOString().slice(0,10);
    const usageByDay=db.prepare('SELECT day,count(*) AS minutes FROM learner_usage_minutes WHERE learner_id=? AND day>=? GROUP BY day').all(learnerId,since);
    const hintSince=new Date(Date.now()-27*86400000).toISOString().slice(0,10)+'T00:00:00.000Z';
    const hintEvents=db.prepare('SELECT source,world,item_id AS itemId,created_at AS at FROM hint_events WHERE learner_id=? AND created_at>=?').all(learnerId,hintSince);
    return {worlds:worldInsights({evidence:shot.evidence,projects:shot.projects,worlds:WORLDS,worldOfMission,authoritativeMastery:shot.mastery}),weekly:weeklyActivity({usageByDay,evidence:shot.evidence,worlds:WORLDS,worldOfMission}),hints:hintSummary({events:hintEvents,worlds:WORLDS}),generatedAt:now()};
  }
  // In-flight live-AI requests per learner, so a guardian revocation can cancel them mid-flight.
  const aiInflight=new Map();
  function abortLiveAI(learnerId){const set=aiInflight.get(learnerId);if(set)for(const c of set)c.abort();aiInflight.delete(learnerId)}
  // Removes expired sessions and one-time tokens. Returns counts; safe to run repeatedly.
  const URGENT_TEXT_RETENTION_DAYS=30,SEEN_NOTICE_RETENTION_DAYS=90;
  function cleanupExpired(at=Date.now()){
    try{vault.sweep()}catch{/* the vault table is optional until the migration ran */}
    const auditReads=db.prepare("DELETE FROM audit WHERE target_type IN ('report_read','insights_read','audit_read') AND created_at<?").run(new Date(at-AUDIT_READ_RETENTION_DAYS*86400000).toISOString()).changes;
    const sessions=db.prepare('DELETE FROM sessions WHERE expires_at<=?').run(at).changes;
    const resets=db.prepare('DELETE FROM password_resets WHERE expires_at<=?').run(at).changes;
    const verifications=db.prepare('DELETE FROM email_verifications WHERE expires_at<=?').run(at).changes;
    // GAP-T014 retention (default taken, the owner may change it): the child's text of an urgent report is removed 30 days after the case is resolved; a notice that was read is removed after 90 days.
    try{db.prepare("UPDATE reports SET reason='[urgent text removed after the retention time]' WHERE urgent=1 AND status<>'OPEN' AND resolved_at<? AND reason NOT LIKE '[urgent text removed%'").run(new Date(at-URGENT_TEXT_RETENTION_DAYS*86400000).toISOString());db.prepare('DELETE FROM guardian_notices WHERE seen_at IS NOT NULL AND seen_at<?').run(new Date(at-SEEN_NOTICE_RETENTION_DAYS*86400000).toISOString())}catch{/* the distress tables are optional until migration 26 ran */}
    return {sessions,resets,verifications,auditReads};
  }
  const rate=new Map();
  // Behind the bundled Nginx every socket comes from the proxy, so per-IP limits would be shared by
  // all users. With TRUST_PROXY=true (set in docker-compose; the API has no public port) the client
  // IP is taken from X-Real-IP, which the web container derives via its realip module.
  const ipPattern=/^[0-9a-fA-F:.]{2,45}$/;
  function clientIp(req){const forwarded=trustProxy&&String(req.headers['x-real-ip']||'').trim();return forwarded&&ipPattern.test(forwarded)?forwarded:req.socket.remoteAddress}
  function limited(key,limit=12){const t=Date.now();if(rate.size>20000)for(const [k,v] of rate)if(v.until<t)rate.delete(k);const item=rate.get(key)||{count:0,until:t+60_000};if(item.until<t){item.count=0;item.until=t+60_000}item.count++;rate.set(key,item);return item.count>limit}
  // T002: one learning event next to each evidence write. A rejected event is logged by code only and never blocks the child's action.
  // T007: one answered event per scene (references and right or wrong only), then the observables of this attempt.
  // Like emit(), a failure here is logged and never blocks the child's action.
  // The scene events and the observables are one savepoint: all of them or none (logged with the activity id).
  function observeSimulation(learnerId,activityId,payload){try{const sim=simulations.find(x=>x.id===payload.id);const band=db.prepare('SELECT experience_band FROM learners WHERE id=?').get(learnerId)?.experience_band||null;const sceneEvents=[];db.exec('SAVEPOINT sim_obs');try{payload.choices.forEach((c,i)=>{const success=c===sim.scenes[i].right?1:0;recordEvent(db,{learnerId,band,verb:'answered',objectType:'activity',objectId:activityId,step:i,success,independent:true,source:'sim_scene',dedupeKey:'sim-scene:'+activityId+':'+i},{id,now});sceneEvents.push({step:i,success})});recordObservations(db,{learnerId,attemptRef:activityId,itemId:payload.id,model:evidenceModels.simulations[payload.id],sceneEvents,at:now(),pGuess:1/sim.scenes[0].choices.length});db.exec('RELEASE sim_obs')}catch(e){db.exec('ROLLBACK TO sim_obs');db.exec('RELEASE sim_obs');throw e}}catch(e){providerLog({level:'warn',msg:'evidence_observation_failed',activityId,code:e.code||'error'})}}
  // One scored activity: the activity row, its learning event, and the T007 and T008 side effects. Used by
  // POST /api/activities and by POST /api/review/:type/:id (the review goes through the normal scoring path).
  function saveActivity(learnerId,b){if(['STORY_PATH','SIMULATION_CASE'].includes(b.kind)&&privateInfo.test(String(b.payload?.reflection||'')))return {error:'private_information_not_allowed'};let result;try{result=scoreRegistered(b.kind,b.payload)}catch{return {error:'invalid_activity'}}
    // T010: anti-gaming flags (codes only). A flagged answer is recorded but is not independent evidence.
    const day=now().slice(0,10),band=BAND_LETTER[db.prepare('SELECT experience_band FROM learners WHERE id=?').get(learnerId)?.experience_band]||'D';
    const today=db.prepare('SELECT kind,detail_json,created_at FROM activities WHERE learner_id=? AND substr(created_at,1,10)=? ORDER BY created_at').all(learnerId,day).map(r=>{try{return {kind:r.kind,detail:JSON.parse(r.detail_json),at:r.created_at}}catch{return {kind:r.kind,detail:null,at:r.created_at}}});
    const durationMs=Number.isInteger(b.durationMs)&&b.durationMs>0&&b.durationMs<864e5?b.durationMs:null;
    const flags=gamingFlags({kind:b.kind,payload:b.payload,durationMs,band,today,now:new Date(now())});
    const notIndependent=flags.includes('too_fast')||flags.includes('tried_every_option');
    const activityId=id();db.prepare('INSERT INTO activities VALUES(?,?,?,?,?,?,?,?)').run(activityId,learnerId,b.kind,result.world,result.score,result.total,JSON.stringify(b.payload),now());emit(learnerId,{verb:'completed',objectType:'activity',objectId:activityId,skillIds:skillsForKey(activityItemKey(b.kind,b.payload)),score:result.score,total:result.total,success:fullScore(result.score,result.total),hintsUsed:hintsFor(learnerId,'substr(created_at,1,10)=? AND item_id=?',now().slice(0,10),String(b.payload?.id||b.payload?.challengeId||'')),source:'activity_'+String(b.kind).toLowerCase(),dedupeKey:'activity:'+activityId,...(flags.length?{flags}:{}),...(notIndependent?{independent:false}:{})});if(b.kind==='SIMULATION_CASE'&&evidenceModels.simulations[b.payload.id])observeSimulation(learnerId,activityId,b.payload);if(b.kind==='ENGLISH_SKILL'&&b.payload.track==='vocabulary'){try{const lesson=englishLesson('vocabulary',b.payload.level);ensureWordCards(db,learnerId,lesson.items.map((it,i)=>({word:it.target,correct:b.payload.answers[i]===i})),new Date(now()))}catch(e){providerLog({level:'warn',msg:'review_card_failed',code:e.code||'error'})}}return {activityId,flags,result:{...result,...(flags.includes('tried_every_option')?{suggestExample:true}:{})}}}
  const coinCap=band=>DAILY_COIN_CAP[BAND_LETTER[band]]??DAILY_COIN_CAP.D;
  function emit(learnerId,evt){try{const band=db.prepare('SELECT experience_band FROM learners WHERE id=?').get(learnerId)?.experience_band;recordEvent(db,{learnerId,band:band||null,...evt},{id,now})}catch(e){providerLog({level:'warn',msg:'learning_event_rejected',code:e.code||'error'})}}
  const hintsFor=(learnerId,where,...args)=>{try{return db.prepare('SELECT count(*) AS n FROM hint_events WHERE learner_id=? AND '+where).get(learnerId,...args).n}catch{return 0}};
  const contentKey=(...parts)=>createHash('sha256').update(parts.join('\u0000')).digest('hex').slice(0,24);
  // GAP-T014 (O10): the distress screen. Flag OFF: nothing happens. Flag ON: a child's text with distress words gives (1) one urgent report with the text for the
  // moderator desk and (2) one notice for the guardian that holds only its type, at most once an hour for the same child, and (3) the calm message for the child.
  // Nothing here touches a score, a mastery value or a limit: the child is never penalised. The text is never logged and never mailed.
  // VP-3: the MPGS gateway (Bank of Alexandria). Without the four settings in the server environment there is no gateway and the checkout answers payments_not_open.
  const mpgsConfig=readMpgsConfig(paymentsEnv);
  if(mpgsConfig?.error)providerLog({level:'error',msg:'mpgs_settings_invalid',detail:mpgsConfig.error});
  const gateway=mpgsConfig&&!mpgsConfig.error?createMpgs(mpgsConfig,{fetchImpl}):null;
  // A notice about a paid plan (receipt, plan ends soon). Fixed text, no amount. Throws when email is not set up, so a reminder is tried again later.
  // Payments are open only when the flag is ON and the gateway and the public address are set: a flag turned on by mistake never locks children out of what a parent cannot pay for.
  const paymentsOn=()=>flagOn('PAYMENTS_ENABLED')&&!!gateway&&!!publicOrigin;
  async function mailPlanNotice(guardianId,kind){if(!emailSender||!publicOrigin)throw new Error('email_disabled');const u=db.prepare('SELECT email FROM users WHERE id=?').get(guardianId);if(!u?.email)throw new Error('no_email');await emailSender({to:u.email,noticeUrl:publicOrigin.replace(/\/$/,'')+'/guardian/payments',noticeKind:kind})}
  // VP-3: the older missions (data.js and the CMS) are gated by their level too, so a free family cannot reach beyond level 1 through them. A mission without a level counts as locked.
  const legacyLocked=(learnerId,missionId)=>{if(!paymentsOn())return false;const m=runtimeMission(db,missionId,missions,cmsMode())?.mission;return !!m&&!missionGate(db,learnerId,m.level,{paymentsEnabled:true}).ok};
  const settler=createSettler({db,gateway,mail:mailPlanNotice,now,id,audit});
  function mailGuardianNotice(guardianId){if(!emailSender||!publicOrigin)return;const u=db.prepare('SELECT email FROM users WHERE id=?').get(guardianId);if(!u?.email)return;Promise.resolve().then(()=>emailSender({to:u.email,noticeUrl:publicOrigin.replace(/\/$/,'')+'/guardian',noticeKind:'child_support'})).catch(()=>providerLog({level:'error',msg:'guardian_notice_email_failed'}))}
  function screenChildText(learnerId,payload,source){
    if(!flagOn('DISTRESS_SCREEN'))return null;
    const found=evidenceOf(payload);if(!found)return null;
    try{
      const at=now(),since=new Date(Date.parse(at)-3600000).toISOString();
      db.exec('BEGIN IMMEDIATE');
      let reportId=null,learner=null;
      try{
        // One urgent report an hour for the same class. Sadness after self harm is covered by it; every other class is new (danger after self harm, self harm after sadness).
        const last=db.prepare('SELECT category FROM reports WHERE learner_id=? AND urgent=1 AND created_at>=?').all(learnerId,since);
        if(!last.some(r=>r.category===found.category||(found.category==='distress'&&r.category==='self_harm'))){
          reportId=id();learner=db.prepare('SELECT guardian_id FROM learners WHERE id=?').get(learnerId);
          db.prepare('INSERT INTO reports(id,learner_id,reason,status,created_at,urgent,source,category) VALUES(?,?,?,?,?,?,?,?)').run(reportId,learnerId,('[URGENT '+found.category+' / '+source+'] '+found.text).slice(0,1500),'OPEN',at,1,source,found.category);
          // The guardian is told for self harm and sadness. Never for danger or abuse: the person who is the danger may be in that house (the moderator desk handles it).
          if(learner&&GUARDIAN_CATEGORIES.includes(found.category))db.prepare('INSERT INTO guardian_notices(id,guardian_id,learner_id,kind,created_at) VALUES(?,?,?,?,?)').run(id(),learner.guardian_id,learnerId,'CHILD_NEEDS_SUPPORT',at);
          audit('system','DISTRESS_FLAGGED','report',reportId);
        }
        db.exec('COMMIT');
      }catch(e){if(db.isTransaction)db.exec('ROLLBACK');throw e}
      if(reportId){
        try{alerts.raise({kind:'urgent_report',params:{},dedupeKey:'urgent_report:'+reportId})}catch{providerLog({level:'error',msg:'urgent_alert_failed'})}
        if(learner&&GUARDIAN_CATEGORIES.includes(found.category))mailGuardianNotice(learner.guardian_id);
      }
    }catch{providerLog({level:'error',msg:'distress_screen_failed'})}
    return {kind:'support',message:CALM_MESSAGE,helpline:HELPLINE};
  }
  function audit(actor,action,type,target){db.prepare('INSERT INTO audit VALUES(?,?,?,?,?,?)').run(id(),actor,action,type,target,now())}
  // ADM-03: a staff read of child data is logged. A repeat of the same read (same person, action and
  // target) within 10 minutes is not logged again, so polling does not bury the decisions. Known gap:
  // re-reads inside those 10 minutes leave no extra row (docs/privacy/CHILD_DATA_MAP.md).
  // Fail closed: auditRead runs before the response is sent; if the insert throws, the handler's
  // catch returns 500 server_error and no child data (tests/audit-staff-reads.test.mjs).
  // Retention (default taken, owner may change): read rows are kept 365 days, then cleanupExpired removes them.
  const AUDIT_READ_RETENTION_DAYS=365;
  function auditRead(actor,action,type,target){const since=new Date(Date.now()-600000).toISOString();if(db.prepare('SELECT 1 FROM audit WHERE actor_id=? AND action=? AND target_type=? AND target_id=? AND created_at>=? LIMIT 1').get(actor,action,type,target,since))return;audit(actor,action,type,target)}
  function session(req){const token=parseCookies(req.headers.cookie).kids_session;if(!token)return null;let row=db.prepare('SELECT s.token_hash AS session_hash,s.user_id,s.learner_id,u.role,u.email,u.display_name,u.guardian_approved_at,u.email_verified_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?').get(hash(token),Date.now());return row||null}
  // ADM-02 part A: the staff role of a signed-in staff user. A row in staff_roles wins; without one the
  // default follows users.role. Guardians and children have no staff role (null).
  const STAFF_ROLE_DEFAULT={ADMIN:'ADMIN',MODERATOR:'SAFETY_MODERATOR'};
  // ADM-02 part B: the one fixed mapping from a staff role to the coarse users.role. Setting a staff
  // role always writes both, in one transaction, so they never disagree.
  const STAFF_TO_USER_ROLE={OWNER:'ADMIN',SUPER_ADMIN:'ADMIN',ADMIN:'ADMIN',CONTENT_LEAD:'ADMIN',CONTENT_EDITOR:'ADMIN',SUPPORT:'ADMIN',FINANCE:'ADMIN',SAFETY_MODERATOR:'MODERATOR'};
  // T016: the permission matrix (server/engines/admin/permissions.mjs) decides every admin and moderation route. The old narrow allow-lists give the same answers there.
  function staffRouteAllowed(role,method,path){return routeAllowed(role,method,path)}
  // The staff gate: the permission matrix first, then the two flags (both OFF by default): staff without two-factor are limited to enrolment, and role changes need a fresh step-up.
  function staffGate(session,method,path){
    const role=staffRole(session);
    if(!staffRouteAllowed(role,method,path))return {status:403,code:'forbidden'};
    if(!role)return null;
    if(flagOn('STAFF_2FA_REQUIRED')&&!path.startsWith('/api/admin/security/')&&!totp.enrolled(session.user_id))return {status:403,code:'two_factor_setup_required'};
    const permission=permissionFor(method,path);
    if(method!=='GET'&&STEP_UP_PERMISSIONS.has(permission)&&permission!=='secrets.manage'&&flagOn('ADMIN_STEP_UP_REQUIRED')&&!stepUpActive(db,session.user_id,session.session_hash))return {status:403,code:'step_up_required'};
    return null;
  }
  function staffRole(session){if(!session||session.learner_id||!STAFF_ROLE_DEFAULT[session.role])return null;const row=db.prepare('SELECT role FROM staff_roles WHERE user_id=?').get(session.user_id);return row?row.role:(STAFF_ROLE_DEFAULT[session.role]||null)}
  function requireRole(res,session,roles){if(!session){fail(res,401,'sign_in_required');return false}let role=session.learner_id?'LEARNER':session.role;if(!roles.includes(role)){fail(res,403,'forbidden');return false}return true}
  function linked(res,s,learnerId){if(!s){fail(res,401,'sign_in_required');return false}if(s.learner_id===learnerId)return true;if(s.role==='GUARDIAN'&&!s.learner_id&&db.prepare('SELECT id FROM learners WHERE id=? AND guardian_id=?').get(learnerId,s.user_id))return true;fail(res,403,'learner_not_linked');return false}
  function newSession(res,userId,learnerId=null,ttlMs=604800000){const token=randomBytes(32).toString('base64url');db.prepare('INSERT INTO sessions VALUES(?,?,?,?,?)').run(hash(token),userId,learnerId,Date.now()+ttlMs,now());res.setHeader('Set-Cookie',cookie(token,secureCookies))}
  async function sendVerification(user){const token=randomBytes(32).toString('base64url');db.prepare('DELETE FROM email_verifications WHERE user_id=?').run(user.id);db.prepare('INSERT INTO email_verifications VALUES(?,?,?,?)').run(hash(token),user.id,Date.now()+86400000,now());try{await emailSender({to:user.email,verificationUrl:publicOrigin.replace(/\/$/,'')+'/verify?token='+encodeURIComponent(token)})}catch(e){db.prepare('DELETE FROM email_verifications WHERE token_hash=?').run(hash(token));throw e}}
  function goalProgress(learnerId,goal){const today=new Date(),weekday=(today.getUTCDay()+6)%7,weekStart=new Date(Date.UTC(today.getUTCFullYear(),today.getUTCMonth(),today.getUTCDate()-weekday)).toISOString();const completed=goal?db.prepare('SELECT count(DISTINCT mission_id) AS n FROM attempts WHERE learner_id=? AND mission_id LIKE ? AND created_at>=?').get(learnerId,goal.focusWorld+'-%',weekStart).n:0;return {weekStart,completed,target:goal?.weeklyMissions||0,remaining:Math.max(0,(goal?.weeklyMissions||0)-completed),met:!!goal&&completed>=goal.weeklyMissions,rule:'DISTINCT_FOCUS_MISSIONS_UTC_WEEK'}}
  function learnerControls(learnerId){const row=db.prepare('SELECT guides_enabled,voice_enabled,live_ai_allowed,updated_at FROM learner_controls WHERE learner_id=?').get(learnerId);return {guidesEnabled:row?!!row.guides_enabled:true,voiceEnabled:row?!!row.voice_enabled:true,liveAiAllowed:row?!!row.live_ai_allowed:false,updatedAt:row?.updated_at||null}}
  function timeLimits(learnerId){const row=db.prepare('SELECT daily_minutes AS dailyMinutes,weekly_minutes AS weeklyMinutes,bedtime_hour AS bedtimeHour,updated_at AS updatedAt FROM learner_time_limits WHERE learner_id=?').get(learnerId);return row?{...row,configured:true}:{dailyMinutes:60,weeklyMinutes:300,bedtimeHour:21,updatedAt:null,configured:false}}
  function timeLimitStatus(learnerId){const limits=timeLimits(learnerId),date=new Date(),today=date.toISOString().slice(0,10),monday=new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate()-((date.getUTCDay()+6)%7))).toISOString().slice(0,10),daily=db.prepare('SELECT count(*) AS n FROM learner_usage_minutes WHERE learner_id=? AND day=?').get(learnerId,today).n,weekly=db.prepare('SELECT count(*) AS n FROM learner_usage_minutes WHERE learner_id=? AND day>=?').get(learnerId,monday).n,hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Cairo',hour:'2-digit',hour12:false}).format(date)),bedtimeBlocked=limits.configured&&(hour>=limits.bedtimeHour||hour<6);return {limits,dailyUsed:daily,weeklyUsed:weekly,dailyRemaining:Math.max(0,limits.dailyMinutes-daily),weeklyRemaining:Math.max(0,limits.weeklyMinutes-weekly),bedtimeBlocked,allowed:!limits.configured||daily<limits.dailyMinutes&&weekly<limits.weeklyMinutes&&!bedtimeBlocked,timeZone:'Africa/Cairo'}}
  function snapshot(learnerId){const learner=db.prepare('SELECT id,nickname,age_band,age_year,grade,experience_band FROM learners WHERE id=?').get(learnerId);const attempts=db.prepare('SELECT id,mission_id,score,total,created_at,next_review_at FROM attempts WHERE learner_id=? ORDER BY created_at DESC').all(learnerId).map(a=>({id:a.id,missionId:a.mission_id,score:a.score,total:a.total,at:a.created_at,nextReviewAt:a.next_review_at}));const completed={};for(const a of attempts)completed[a.missionId]=Math.max(completed[a.missionId]||0,a.score);const projects=db.prepare('SELECT id,title,body,world,created_at AS at,updated_at AS updatedAt FROM projects WHERE learner_id=? ORDER BY created_at DESC').all(learnerId).map(project=>({...project,notes:db.prepare('SELECT stage,body,updated_at AS updatedAt FROM project_notes WHERE project_id=?').all(project.id)}));const activities=db.prepare('SELECT id,kind,world,score,total,detail_json,created_at AS at FROM activities WHERE learner_id=? ORDER BY created_at DESC').all(learnerId).map(a=>({id:a.id,kind:a.kind,world:a.world,score:a.score,total:a.total,detail:JSON.parse(a.detail_json),at:a.at}));const preferencesRow=db.prepare('SELECT preferences_json FROM learner_preferences WHERE learner_id=?').get(learnerId);const preferences=preferencesRow?JSON.parse(preferencesRow.preferences_json):null;const placementRow=db.prepare('SELECT results_json,created_at FROM placements WHERE learner_id=?').get(learnerId);const placement=placementRow?{...JSON.parse(placementRow.results_json),at:placementRow.created_at}:null;const recommendation=recommendNext({attempts,completed,projects,placement,grade:learner?.grade??null});const mastery=Object.fromEntries(worlds.map(w=>[w.id,masteryStatus({attempts,projects},w.id)]));const finished=finishedMissions(db,learnerId),activeDays=learningDays(db,learnerId);const evidence=[...attempts.map(a=>({id:a.id,missionId:a.missionId,score:a.score,total:a.total,at:a.at,kind:'quiz'})),...activities,...finished].sort((a,b)=>new Date(b.at)-new Date(a.at));const dailyGoal=db.prepare('SELECT target FROM daily_goals WHERE learner_id=?').get(learnerId)||{target:2};const gamification=gamificationSummary({completed,projects,activities,attempts,finishedMissions:finished,learningDays:activeDays},new Date(),{dailyCoinCap:coinCap(learner?.experience_band)});return {learner,completed,finishedMissions:finished,learningDays:activeDays,worldProgress:worldProgress(finished,startLevels(db,learnerId,learner?.experience_band)),evidence,attempts,activities,projects,sessions:db.prepare("SELECT id,mission_id AS missionId,mode,status,answers_json AS answersJson,updated_at AS updatedAt FROM learning_sessions WHERE learner_id=? AND status='IN_PROGRESS' ORDER BY updated_at DESC LIMIT 20").all(learnerId).map(x=>({id:x.id,missionId:x.missionId,mode:x.mode,status:x.status,answers:JSON.parse(x.answersJson),updatedAt:x.updatedAt})),preferences,placement,controls:learnerControls(learnerId),timeLimits:timeLimits(learnerId),goal:db.prepare('SELECT weekly_missions AS weeklyMissions,focus_world AS focusWorld,note FROM guardian_goals WHERE learner_id=?').get(learnerId)||null,dailyGoal,dailyGoalProgress:dailyGoalProgress(dailyGoal,evidence),gamification,recommendation,mastery,xp:gamification.xp}}
  async function handler(req,res){
    const requestId=id();res.setHeader('X-Request-Id',requestId);
    if(logger){const started=process.hrtime.bigint(),pathOnly=String(req.url||'').split('?')[0];res.on('finish',()=>{try{logger({level:res.statusCode>=500?'error':res.statusCode>=400?'warn':'info',msg:'request',requestId,method:req.method,path:pathOnly,status:res.statusCode,ms:Number((process.hrtime.bigint()-started)/1000000n)})}catch{}})}if(secureCookies)res.setHeader('Strict-Transport-Security','max-age=31536000; includeSubDomains');
    try{
      const url=new URL(req.url,'http://localhost'),p=url.pathname,method=req.method;
      if(p.startsWith('/api/')){
        // Server-to-server payment webhook: authenticated by HMAC over the raw body (not cookies),
        // so it is handled before the browser Origin check. Disabled until a secret is configured.
        if(method==='POST'&&p==='/api/payments/webhook'){
          if(!paymentSettings?.webhookSecret)return fail(res,503,'payments_not_configured');
          if(limited('payment-webhook:'+clientIp(req),120))return fail(res,429,'rate_limited');
          let raw='',size=0;for await(const chunk of req){size+=chunk.length;if(size>32768)return fail(res,413,'body_too_large');raw+=chunk}
          const verified=verifyPaymentWebhook({secret:paymentSettings.webhookSecret,rawBody:raw,signatureHeader:req.headers['x-usam-signature']});
          if(!verified.ok)return fail(res,401,verified.reason);
          let event;try{event=JSON.parse(raw)}catch{return fail(res,400,'invalid_json')}
          const problem=invalidPaymentEvent(event);if(problem)return fail(res,400,problem);
          if(db.prepare('SELECT 1 FROM payment_events WHERE id=?').get(event.id))return json(res,200,{received:true,duplicate:true});
          const d=event.data,provider=paymentSettings.provider||'generic';
          if(!db.prepare("SELECT 1 FROM users WHERE id=? AND role='GUARDIAN'").get(d.guardianId)){db.prepare('INSERT INTO payment_events VALUES(?,?,?,?,?)').run(event.id,provider,event.type,'UNKNOWN_GUARDIAN',now());return json(res,200,{received:true,applied:false})}
          db.exec('BEGIN IMMEDIATE');try{
            const status=event.type==='subscription.canceled'?'CANCELED':d.status,periodEnd=event.type==='subscription.canceled'?(d.currentPeriodEnd||now()):d.currentPeriodEnd;
            db.prepare('INSERT INTO subscriptions(id,guardian_id,provider,provider_ref,plan,status,current_period_end,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(provider,provider_ref) DO UPDATE SET plan=excluded.plan,status=excluded.status,current_period_end=excluded.current_period_end,updated_at=excluded.updated_at').run(id(),d.guardianId,provider,d.subscriptionRef,d.plan,status,new Date(periodEnd).toISOString(),now(),now());
            db.prepare('INSERT INTO payment_events VALUES(?,?,?,?,?)').run(event.id,provider,event.type,'APPLIED',now());
            audit('payment-provider','SUBSCRIPTION_'+status,'user',d.guardianId);db.exec('COMMIT')
          }catch(e){db.exec('ROLLBACK');throw e}
          return json(res,200,{received:true,applied:true});
        }
        if(method!=='GET'&&method!=='HEAD'){const origin=req.headers.origin;if((publicOrigin&&origin!==publicOrigin)||(!publicOrigin&&origin&&origin!==new URL((req.headers['x-forwarded-proto']||'http')+'://'+req.headers.host).origin)){return fail(res,403,'origin_mismatch')}}
        if(method==='GET'&&p==='/api/health')return json(res,200,{ok:true,service:'usam-kids-api',version:2,commit:liveCommit,capabilities:['guardian-consent','time-limits','adaptive-learning','gamification','private-projects','safe-companions']});
        if(method==='GET'&&p==='/api/health/ready'){db.prepare('SELECT 1 AS ok').get();return json(res,200,{ok:true,ready:true,service:'usam-kids-api',requestId});}
        if(method==='GET'&&p==='/api/config')return json(res,200,{voicePlayback:!!db.prepare('SELECT enabled FROM feature_flags WHERE key=?').get('VOICE_PLAYBACK').enabled&&engineRoomActive('E26'),guardianConsentRequired,experienceBands:bandEnabled(db),childConsentStep:flagOn('CHILD_CONSENT_STEP'),emailVerification:requireEmailVerification,manualApproval:flagOn('GUARDIAN_MANUAL_APPROVAL'),paymentsEnabled:paymentsOn(),playerV3:flagOn('PLAYER_V3'),confidenceTap:flagOn('CONFIDENCE_TAP'),mistakeCards:flagOn('MISTAKE_CARDS'),azouzMistake:flagOn('AZOUZ_MISTAKE'),teachBack:flagOn('TEACH_BACK')});
        const s=session(req);
        // GAP-T014: a child's JSON write is read once for distress words (flag DISTRESS_SCREEN). Practice answers are code outputs, not free text.
        if(s?.learner_id&&(method==='POST'||method==='PUT'||method==='PATCH')&&!p.startsWith('/api/learner/practice/')&&(req.headers['content-type']||'').startsWith('application/json')&&flagOn('DISTRESS_SCREEN')){
          let parsed;try{parsed=await body(req)}catch(e){req._bodyError=e}
          if(parsed!==undefined){try{const support=screenChildText(s.learner_id,parsed,p.startsWith('/api/assist')?'companion':p.startsWith('/api/projects')?'project':p.startsWith('/api/learner/missions')?'mission':'activity');if(support)req._support=support}catch{providerLog({level:'error',msg:'distress_screen_failed'})}}
        }
        const learningMutation=s?.learner_id&&method!=='GET'&&method!=='HEAD'&&/^\/api\/(placement|attempts|learning-sessions|activities|projects|assist|hints|learner\/preferences|learner\/missions)/.test(p);
        if(learningMutation&&!timeLimitStatus(s.learner_id).allowed)return fail(res,403,'learning_time_paused');
        // The staff gate (permission matrix, 2FA and step-up flags) runs once, here, before any admin or moderation route, including the delegated modules.
        if((p.startsWith('/api/admin/')||p.startsWith('/api/moderation/'))&&s&&!s.learner_id){const denied=staffGate(s,method,p);if(denied)return fail(res,denied.status,denied.code)}
        if(await handleAdminSecurityRoutes({db,s,method,p,req,res,json,fail,body,limited,audit,vault,totp,passwordMatches:passwordMatchesAsync,flagOn,staffRole,controlFlags:ADMIN_FLAGS,now}))return;
        if(await handleAdminEngineRoutes({s,method,p,req,res,json,fail,body,limited,room}))return;
        if(await handleAdminAutomationRoutes({db,s,method,p,req,res,json,fail,body,limited,room,alerts,automations,now}))return;
        if(await handleAdminGeneratorRoutes({s,method,p,req,res,json,fail,body,limited,generators}))return;
        if(await handlePracticeRoutes({db,s,method,p,url,req,res,json,fail,body,limited,flagOn,generators,now,practiceLimit:()=>entitlementOf(db,guardianOfLearner(db,s.learner_id),{paymentsEnabled:paymentsOn()}).practicePerDay,timeAllowed:learnerId=>timeLimitStatus(learnerId).allowed,record:evt=>recordEvent(db,{band:db.prepare('SELECT experience_band FROM learners WHERE id=?').get(evt.learnerId)?.experience_band||null,...evt},{id,now})}))return;
        if(await handleBandRoutes({db,s,method,p,req,res,json,fail,body,requireRole,limited,audit,now}))return;
        if(await handleSkillRoutes({db,s,method,p,url,res,json,fail,requireRole,linked}))return;
        if(await handleTrialRoutes({method,p,req,res,json,fail,body,limited,clientIp,playerV3:flagOn('PLAYER_V3')}))return;
        if(await handleBillingRoutes({db,s,method,p,req,res,json,fail,body,requireRole,now,id,audit,limited,flagOn,paymentsOn,gateway,publicOrigin,emailOn:!!emailSender&&!!publicOrigin,stepUp:()=>stepUpActive(db,s.user_id,s.session_hash),settler}))return;
        if(await handleMistakeRoutes({db,s,method,p,req,res,json,fail,body,requireRole,limited,flagOn,now,id,timeAllowed:learnerId=>timeLimitStatus(learnerId).allowed,planGate:level=>missionGate(db,s.learner_id,level,{paymentsEnabled:paymentsOn()})}))return;
        if(await handleMissionV2Routes({db,s,method,p,req,res,json,fail,body,requireRole,now,emit,id,privateInfo,limited,playerV3:flagOn('PLAYER_V3'),hintLadder:flagOn('PLAYER_V3')&&flagOn('HINT_LADDER'),planGate:level=>missionGate(db,s.learner_id,level,{paymentsEnabled:paymentsOn()})}))return;
        if(await handleFamilyRoutes({db,s,method,p,req,res,json,fail,body,limited,audit,now,hash,parseCookies,newSession,passwordHashAsync,passwordMatchesAsync,clientIp,secureCookies,randomBytes,requireRole}))return;
        if(await handleContentRoutes({db,s,method,p,url,req,res,json,fail,body,limited,requireRole,audit,now,id,missions,flagOn}))return;
        if(await handleCurriculumRoutes({db,s,method,p,url,req,res,json,fail,requireRole,linked,body,now,limited,clientIp}))return;
        if(await handleNextBestActionRoutes({db,s,method,p,res,json,requireRole,snapshot,now}))return;
        if(await handleTodayRoutes({db,s,method,p,res,json,requireRole,snapshot,now,planGate:level=>missionGate(db,s.learner_id,level,{paymentsEnabled:paymentsOn()}),practiceOn:skillId=>flagOn('GENERATED_PRACTICE')&&generators.eligible().some(d=>d.skills.includes(skillId))}))return;
        if(await handleDemoFamilyRoutes({db,s,method,p,res,json,fail,requireRole,flagOn,limited,id,now,passwordHashAsync,syncBand,scorePlacement,emit,audit}))return;
        if(await handleContentAdminRoutes({db,s,method,p,url,req,res,json,fail,body,requireRole,limited}))return;
        if(await handleWeekSummaryRoutes({db,s,method,p,res,json,requireRole,snapshot,now,planGateFor:learnerId=>level=>missionGate(db,learnerId,level,{paymentsEnabled:paymentsOn()})}))return;
        if(method==='GET'&&p==='/api/catalog'){const catalogMissions=publishedMissions(db,missions,cmsMode());return json(res,200,{worlds,companions,missions:catalogMissions.map(({questions,...m})=>({...m,questions:(questions||[]).map(({answer,...q})=>q)}))})};
        if(method==='GET'&&p==='/api/auth/me')return json(res,200,s?{authenticated:true,role:s.learner_id?'LEARNER':s.role,name:s.display_name,email:s.learner_id?undefined:s.email,learnerId:s.learner_id,guardianApproved:!!s.guardian_approved_at,emailVerified:!!s.email_verified_at,emailVerificationRequired:requireEmailVerification,staffRole:staffRole(s)}:{authenticated:false});
        if(method==='PATCH'&&p==='/api/guardian/account'){
          if(!requireRole(res,s,['GUARDIAN']))return;const b=await body(req);
          if(!validNickname(b.displayName))return fail(res,400,'invalid_display_name');
          db.prepare('UPDATE users SET display_name=? WHERE id=?').run(b.displayName.trim(),s.user_id);
          audit(s.user_id,'GUARDIAN_PROFILE_UPDATED','user',s.user_id);
          return json(res,200,{name:b.displayName.trim()});
        }
        if(method==='POST'&&p==='/api/guardian/change-password'){
          if(!requireRole(res,s,['GUARDIAN']))return;
          if(limited('change-password:'+s.user_id,5))return fail(res,429,'rate_limited');
          const b=await body(req),u=db.prepare('SELECT password_hash FROM users WHERE id=?').get(s.user_id);
          if(!(await passwordMatchesAsync(String(b.currentPassword||''),u.password_hash)))return fail(res,401,'invalid_credentials');
          if(!validPassword(b.newPassword)||b.currentPassword===b.newPassword)return fail(res,400,'invalid_new_password');
          const currentToken=hash(parseCookies(req.headers.cookie).kids_session||''),newHash=await passwordHashAsync(b.newPassword);
          db.exec('BEGIN IMMEDIATE');try{
            db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(newHash,s.user_id);db.prepare('UPDATE family_devices SET revoked_at=? WHERE guardian_id=? AND revoked_at IS NULL').run(now(),s.user_id);
            db.prepare('DELETE FROM sessions WHERE user_id=? AND token_hash<>?').run(s.user_id,currentToken);
            audit(s.user_id,'PASSWORD_CHANGED','user',s.user_id);
            db.exec('COMMIT');
          }catch(e){db.exec('ROLLBACK');throw e}
          return json(res,200,{changed:true,otherSessionsRevoked:true});
        }
        if(method==='GET'&&p==='/api/learner/controls'){if(!requireRole(res,s,['LEARNER']))return;return json(res,200,{controls:learnerControls(s.learner_id)})}
        if(method==='POST'&&p==='/api/auth/register'){
          if(limited('register:'+clientIp(req),5))return fail(res,429,'rate_limited');
          const b=await body(req),email=String(b.email||'').trim().toLowerCase();
          if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!validPassword(b.password)||!validNickname(b.displayName))return fail(res,400,'invalid_registration');
          if(db.prepare('SELECT id FROM users WHERE email=?').get(email))return fail(res,409,'email_exists');
          const pwHash=await passwordHashAsync(b.password);if(db.prepare('SELECT id FROM users WHERE email=?').get(email))return fail(res,409,'email_exists');const userId=id();db.prepare('INSERT INTO users(id,role,email,password_hash,display_name,guardian_approved_at,created_at) VALUES(?,?,?,?,?,?,?)').run(userId,'GUARDIAN',email,pwHash,b.displayName.trim(),null,now());
          if(requireEmailVerification){try{await sendVerification({id:userId,email})}catch{db.prepare('DELETE FROM users WHERE id=?').run(userId);return fail(res,503,'verification_delivery_unavailable')}}
          newSession(res,userId);audit(userId,'GUARDIAN_REGISTERED','user',userId);return json(res,201,{role:'GUARDIAN',guardianApproved:false,emailVerificationRequired:requireEmailVerification});
        }
        if(method==='GET'&&p==='/api/auth/verify-email/validate'){const token=url.searchParams.get('token')||'';const valid=token.length>=32&&!!db.prepare('SELECT 1 FROM email_verifications WHERE token_hash=? AND expires_at>?').get(hash(token),Date.now());return json(res,200,{valid})}
        if(method==='POST'&&p==='/api/auth/verify-email'){
          if(limited('verify:'+clientIp(req),10))return fail(res,429,'rate_limited');const b=await body(req);if(typeof b.token!=='string'||b.token.length<32)return fail(res,400,'invalid_token');const row=db.prepare('SELECT user_id FROM email_verifications WHERE token_hash=? AND expires_at>?').get(hash(b.token),Date.now());if(!row)return fail(res,400,'invalid_or_expired_token');db.exec('BEGIN IMMEDIATE');try{db.prepare('UPDATE users SET email_verified_at=? WHERE id=? AND role=?').run(now(),row.user_id,'GUARDIAN');db.prepare('DELETE FROM email_verifications WHERE user_id=?').run(row.user_id);audit(row.user_id,'EMAIL_VERIFIED','user',row.user_id);
          // VP-1: a verified email is the approval. With the flag GUARDIAN_MANUAL_APPROVAL ON a staff member still approves by hand, as before.
          if(!flagOn('GUARDIAN_MANUAL_APPROVAL')&&db.prepare('UPDATE users SET guardian_approved_at=? WHERE id=? AND role=? AND guardian_approved_at IS NULL').run(now(),row.user_id,'GUARDIAN').changes===1)audit(row.user_id,'GUARDIAN_APPROVED_BY_EMAIL','user',row.user_id);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}return json(res,200,{verified:true})
        }
        if(method==='POST'&&p==='/api/auth/verify-email/resend'){
          if(!requireRole(res,s,['GUARDIAN']))return;if(!requireEmailVerification)return fail(res,503,'verification_unavailable');if(s.email_verified_at)return json(res,200,{verified:true});if(limited('verify-resend:'+s.user_id,3))return fail(res,429,'rate_limited');try{await sendVerification({id:s.user_id,email:s.email})}catch{return fail(res,503,'verification_delivery_unavailable')}return json(res,200,{sent:true})
        }
        if(method==='POST'&&p==='/api/auth/login'){
          if(limited('login:'+clientIp(req),10))return fail(res,429,'rate_limited');
          const b=await body(req),u=db.prepare('SELECT * FROM users WHERE email=?').get(String(b.email||'').trim().toLowerCase());
          const matches=await passwordMatchesAsync(String(b.password||''),u?u.password_hash:DUMMY_HASH);if(!u||!matches)return fail(res,401,'invalid_credentials');
          // T016: staff who enrolled two-factor must give the code (a wrong or missing code makes no session). Staff sessions are shorter when the flag is on.
          const staff=u.role==='ADMIN'||u.role==='MODERATOR';
          if(staff&&totp.enrolled(u.id)){
            if(limited('login2fa:'+u.id,10))return fail(res,429,'rate_limited');
            if(typeof b.code!=='string'||!b.code)return fail(res,401,'code_required');
            let codeOk;
            try{codeOk=await totp.check(u.id,b.code)}catch(e){if(e?.code==='two_factor_locked')return fail(res,429,'two_factor_locked');if(e?.code==='two_factor_not_configured')return fail(res,503,'two_factor_not_configured');throw e}
            if(!codeOk){audit(u.id,'TWO_FACTOR_FAILED','user',u.id);return fail(res,401,'invalid_code')}
          }
          newSession(res,u.id,null,staff&&flagOn('ADMIN_SHORT_SESSIONS')?7200000:604800000);return json(res,200,{role:u.role,name:u.display_name,guardianApproved:!!u.guardian_approved_at});
        }
        if(method==='POST'&&p==='/api/auth/forgot-password'){
          if(limited('recovery:'+clientIp(req),3))return fail(res,429,'rate_limited');
          const b=await body(req),email=String(b.email||'').trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return fail(res,400,'invalid_email');
          if(!emailSender||!publicOrigin)return fail(res,503,'recovery_unavailable');
          const user=db.prepare('SELECT id,email FROM users WHERE email=?').get(email);
          if(user){const token=randomBytes(32).toString('base64url');db.prepare('DELETE FROM password_resets WHERE user_id=?').run(user.id);db.prepare('INSERT INTO password_resets VALUES(?,?,?,?)').run(hash(token),user.id,Date.now()+900000,now());try{await emailSender({to:user.email,resetUrl:publicOrigin.replace(/\/$/,'')+'/reset-password?token='+encodeURIComponent(token)})}catch{db.prepare('DELETE FROM password_resets WHERE token_hash=?').run(hash(token));return fail(res,503,'recovery_unavailable')}}
          return json(res,200,{sent:true});
        }
        if(method==='GET'&&p==='/api/auth/reset-password/validate'){
          const token=url.searchParams.get('token')||'';const valid=token.length>=32&&!!db.prepare('SELECT 1 FROM password_resets WHERE token_hash=? AND expires_at>?').get(hash(token),Date.now());return json(res,200,{valid});
        }
        if(method==='POST'&&p==='/api/auth/reset-password'){
          if(limited('reset:'+clientIp(req),8))return fail(res,429,'rate_limited');const b=await body(req);
          if(typeof b.token!=='string'||b.token.length<32||!validPassword(b.password))return fail(res,400,'invalid_reset');const resetHash=await passwordHashAsync(b.password);
          const row=db.prepare('SELECT user_id FROM password_resets WHERE token_hash=? AND expires_at>?').get(hash(b.token),Date.now());if(!row)return fail(res,400,'invalid_or_expired_token');
          db.exec('BEGIN IMMEDIATE');try{db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(resetHash,row.user_id);db.prepare('UPDATE family_devices SET revoked_at=? WHERE guardian_id=? AND revoked_at IS NULL').run(now(),row.user_id);db.prepare('DELETE FROM password_resets WHERE user_id=?').run(row.user_id);db.prepare('DELETE FROM sessions WHERE user_id=?').run(row.user_id);audit(row.user_id,'PASSWORD_RESET','user',row.user_id);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}
          return json(res,200,{reset:true});
        }
        if(method==='POST'&&p==='/api/auth/logout'){if(s&&s.learner_id)return fail(res,403,'parent_gate_required');if(s){const token=parseCookies(req.headers.cookie).kids_session;db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hash(token));db.prepare('DELETE FROM staff_stepup WHERE session_hash=?').run(hash(token))}res.setHeader('Set-Cookie','kids_session=; HttpOnly; Path=/; SameSite=Strict; Max-Age=0'+(secureCookies?'; Secure':''));return json(res,200,{ok:true})}
        if(p==='/api/guardian/consent'){
          if(!requireRole(res,s,['GUARDIAN']))return;
          if(method==='GET'){const current=db.prepare('SELECT policy_version AS policyVersion,attested_at AS attestedAt,withdrawn_at AS withdrawnAt FROM guardian_consents WHERE guardian_id=? ORDER BY attested_at DESC LIMIT 1').get(s.user_id)||null;return json(res,200,{required:guardianConsentRequired,policyVersion:'2026-10-child-service-v1',current})}
          if(method==='POST'){const b=await body(req);if(b.policyVersion!=='2026-10-child-service-v1'||b.attestation!==true)return fail(res,400,'consent_attestation_required');db.prepare('INSERT INTO guardian_consents VALUES(?,?,?,NULL) ON CONFLICT(guardian_id,policy_version) DO UPDATE SET attested_at=excluded.attested_at,withdrawn_at=NULL').run(s.user_id,b.policyVersion,now());audit(s.user_id,'GUARDIAN_CONSENT_ATTESTED','user',s.user_id);return json(res,200,{consented:true,policyVersion:b.policyVersion})}
          if(method==='DELETE'){for(const child of db.prepare('SELECT id FROM learners WHERE guardian_id=?').all(s.user_id))abortLiveAI(child.id);db.prepare('UPDATE guardian_consents SET withdrawn_at=? WHERE guardian_id=? AND withdrawn_at IS NULL').run(now(),s.user_id);db.prepare('DELETE FROM sessions WHERE user_id=? AND learner_id IS NOT NULL').run(s.user_id);audit(s.user_id,'GUARDIAN_CONSENT_WITHDRAWN','user',s.user_id);return json(res,200,{withdrawn:true,childSessionsRevoked:true})}
        }
        if(method==='GET'&&p==='/api/guardians/learners'){if(!requireRole(res,s,['GUARDIAN']))return;return json(res,200,{learners:db.prepare('SELECT id,nickname,age_band,age_year,grade,experience_band,band_override,created_at FROM learners WHERE guardian_id=? ORDER BY created_at DESC').all(s.user_id)})}
        if(method==='GET'&&p==='/api/parents/children'){if(!requireRole(res,s,['GUARDIAN']))return;return json(res,200,{children:db.prepare('SELECT id,nickname,age_band AS ageBand,age_year AS ageYear,grade,experience_band AS experienceBand,band_override AS bandOverride,created_at AS createdAt FROM learners WHERE guardian_id=? ORDER BY created_at DESC').all(s.user_id)})}
        if(method==='GET'&&p==='/api/parents/family-summary'){if(!requireRole(res,s,['GUARDIAN']))return;const children=db.prepare('SELECT id,nickname FROM learners WHERE guardian_id=?').all(s.user_id);return json(res,200,{children:children.map(child=>{const shot=snapshot(child.id);return {id:child.id,nickname:child.nickname,missions:Object.keys(shot.completed).length+shot.finishedMissions.length,projects:shot.projects.length,evidence:shot.evidence.length,dailyGoal:shot.dailyGoalProgress,timeLimits:timeLimitStatus(child.id)}})})}
        if(method==='POST'&&p==='/api/guardians/learners'){
          if(!requireRole(res,s,['GUARDIAN']))return;if(requireEmailVerification&&!s.email_verified_at)return fail(res,403,'email_verification_required');if(!s.guardian_approved_at)return fail(res,403,'guardian_approval_required');if(guardianConsentRequired&&!db.prepare('SELECT 1 FROM guardian_consents WHERE guardian_id=? AND policy_version=? AND withdrawn_at IS NULL').get(s.user_id,'2026-10-child-service-v1'))return fail(res,403,'guardian_consent_required');
          const b=await body(req);
          // VP-3: a paid plan has a number of children it covers (Child 1, Family 4). The free level has no limit of its own. Children already added are never removed.
          {const cap=entitlementOf(db,s.user_id,{paymentsEnabled:paymentsOn()});if(cap.planId!=='FREE'&&cap.maxChildren!=null&&db.prepare('SELECT COUNT(*) n FROM learners WHERE guardian_id=?').get(s.user_id).n>=cap.maxChildren)return json(res,403,{error:'plan_child_limit',needs:'FAMILY'})}
          // VP-1 (flag CHILD_CONSENT_STEP): a tick box and the parent's password again. The proof is an audit line; the password is never stored or logged.
          const consentStep=flagOn('CHILD_CONSENT_STEP');
          if(consentStep){if(limited('consent:'+s.user_id,8))return fail(res,429,'rate_limited');if(b.consent!==true)return fail(res,400,'consent_required');const owner=db.prepare('SELECT password_hash FROM users WHERE id=?').get(s.user_id);if(typeof b.password!=='string'||!owner||!(await passwordMatchesAsync(b.password,owner.password_hash))){audit(s.user_id,'CHILD_CONSENT_PASSWORD_FAILED','user',s.user_id);return fail(res,403,'invalid_password')}}
          const ageYear=b.ageYear===undefined?null:b.ageYear,ageBand=ageYear===null?b.ageBand:ageYear<=9?'7-9':ageYear<=12?'10-12':'13-15';if(!validNickname(b.nickname)||!['7-9','10-12','13-15'].includes(ageBand)||ageYear!==null&&(!Number.isInteger(ageYear)||ageYear<7||ageYear>15||b.ageBand!==undefined&&b.ageBand!==ageBand))return fail(res,400,'invalid_learner');
          const grade=b.grade===undefined?null:b.grade;if(grade!==null&&!(Number.isInteger(grade)&&grade>=1&&grade<=10))return fail(res,400,'invalid_learner');const learnerId=id();db.prepare('INSERT INTO learners(id,guardian_id,nickname,age_band,age_year,grade,created_at) VALUES(?,?,?,?,?,?,?)').run(learnerId,s.user_id,b.nickname.trim(),ageBand,ageYear,grade,now());syncBand(db,learnerId);audit(s.user_id,'LEARNER_CREATED','learner',learnerId);if(consentStep)audit(s.user_id,'CHILD_CONSENT_GIVEN','learner',learnerId);return json(res,201,{id:learnerId,nickname:b.nickname.trim(),ageBand,ageYear,grade});
        }
        const enter=p.match(/^\/api\/guardians\/learners\/([^/]+)\/enter$/);
        if(method==='POST'&&enter){if(!requireRole(res,s,['GUARDIAN']))return;const child=db.prepare('SELECT id FROM learners WHERE id=? AND guardian_id=?').get(enter[1],s.user_id);if(!child)return fail(res,404,'learner_not_found');const token=parseCookies(req.headers.cookie).kids_session;db.prepare('DELETE FROM sessions WHERE token_hash=?').run(hash(token));newSession(res,s.user_id,child.id);return json(res,200,{role:'LEARNER',learnerId:child.id})}
        if(method==='POST'&&p==='/api/learner/return-to-guardian'){if(!requireRole(res,s,['LEARNER']))return;if(limited('parentgate:'+s.user_id,5)||limited('login:'+clientIp(req),10))return fail(res,429,'rate_limited');const b=(await body(req))||{},u=db.prepare("SELECT id,role,display_name,password_hash,guardian_approved_at FROM users WHERE id=? AND role='GUARDIAN'").get(s.user_id);const ok=await passwordMatchesAsync(String(b.password||''),u?u.password_hash:DUMMY_HASH);if(!u||!ok){audit(s.user_id,'PARENT_GATE_FAILED','learner',s.learner_id);return fail(res,403,'parent_gate_failed')}const token=parseCookies(req.headers.cookie).kids_session;db.prepare('DELETE FROM sessions WHERE token_hash=? OR learner_id=?').run(hash(token),s.learner_id);newSession(res,u.id);audit(u.id,'PARENT_GATE_PASSED','learner',s.learner_id);return json(res,200,{role:u.role,name:u.display_name,guardianApproved:!!u.guardian_approved_at})}
        const snap=p.match(/^\/api\/learners\/([^/]+)\/snapshot$/);
        if(method==='GET'&&snap){if(!linked(res,s,snap[1]))return;return json(res,200,snapshot(snap[1]))}
        if(p==='/api/usage/status'){if(!requireRole(res,s,['LEARNER']))return;return json(res,200,timeLimitStatus(s.learner_id))}
        if(method==='POST'&&p==='/api/usage/heartbeat'){if(!requireRole(res,s,['LEARNER']))return;const status=timeLimitStatus(s.learner_id);if(!status.allowed)return fail(res,403,'learning_time_paused');const stamp=new Date().toISOString(),minute=stamp.slice(0,16);db.prepare('INSERT OR IGNORE INTO learner_usage_minutes VALUES(?,?,?,?)').run(s.learner_id,stamp.slice(0,10),minute,stamp);return json(res,200,timeLimitStatus(s.learner_id))}
        if(p==='/api/daily-goals/me'){
          if(!requireRole(res,s,['LEARNER']))return;const row=db.prepare('SELECT target,updated_at AS updatedAt FROM daily_goals WHERE learner_id=?').get(s.learner_id)||{target:2,updatedAt:null};
          if(method==='GET')return json(res,200,{goal:row,progress:dailyGoalProgress(row,snapshot(s.learner_id).evidence)});
          if(method==='PUT'){const b=await body(req);if(!Number.isInteger(b.target)||b.target<1||b.target>5)return fail(res,400,'invalid_daily_goal');db.prepare('INSERT INTO daily_goals VALUES(?,?,?) ON CONFLICT(learner_id) DO UPDATE SET target=excluded.target,updated_at=excluded.updated_at').run(s.learner_id,b.target,now());return json(res,200,{goal:{target:b.target},progress:dailyGoalProgress({target:b.target},snapshot(s.learner_id).evidence)})}
        }
        if(method==='GET'&&p==='/api/daily-goals/me/progress'){if(!requireRole(res,s,['LEARNER']))return;const goal=db.prepare('SELECT target FROM daily_goals WHERE learner_id=?').get(s.learner_id)||{target:2};return json(res,200,{progress:dailyGoalProgress(goal,snapshot(s.learner_id).evidence)})}
        if(method==='GET'&&p.startsWith('/api/adaptive/')){
          if(!requireRole(res,s,['LEARNER']))return;const shot=snapshot(s.learner_id),signals=learningSignals(shot),name=p.slice('/api/adaptive/'.length).split('/')[0],map={engagement:signals.engagement,'cognitive-load':signals.cognitiveLoad,'interleaved-practice':signals.interleavedPractice,'transfer-opportunities':signals.transferOpportunities,recommendations:signals.recommendation,'next-activity':signals.recommendation,'learning-path':{worldId:signals.recommendation.worldId||worldLookup()(signals.recommendation.missionId),missionId:signals.recommendation.missionId||null},difficulty:signals.zpd,'growth-velocity':signals.growthVelocity,'should-level-up':{shouldLevelUp:signals.shouldLevelUp},zpd:signals.zpd};if(!(name in map))return fail(res,404,'adaptive_capability_not_found');return json(res,200,{data:map[name],generatedAt:now()})
        }
        if(method==='GET'&&p.startsWith('/api/gamification/')){
          if(!requireRole(res,s,['LEARNER']))return;const shot=snapshot(s.learner_id),summary=gamificationSummary(shot,new Date(),{dailyCoinCap:coinCap(shot.learner?.experience_band)}),spent=db.prepare('SELECT spent_coins FROM gamification_wallets WHERE learner_id=?').get(s.learner_id)?.spent_coins||0,coins=Math.max(0,summary.coins-spent),name=p.slice('/api/gamification/'.length),owned=db.prepare('SELECT cosmetic_id AS id,equipped,unlocked_at AS unlockedAt FROM learner_cosmetics WHERE learner_id=?').all(s.learner_id).map(x=>({...x,equipped:!!x.equipped})),catalog=[{id:'green-trail',cost:5},{id:'star-frame',cost:10},{id:'inventor-badge',cost:15}];if(name==='progression')return json(res,200,{xp:summary.xp,level:summary.level,nextLevelXp:summary.nextLevelXp,coins,streak:summary.streak});if(name==='streak')return json(res,200,{streak:summary.streak});if(name==='achievements')return json(res,200,{achievements:summary.achievements});if(name==='leaderboard'||name==='rank')return json(res,200,{mode:'PRIVATE_PERSONAL_BEST',rank:null,message:'Public child ranking is disabled'});if(name==='cosmetics')return json(res,200,{coins,catalog:catalog.map(x=>({...x,owned:owned.some(o=>o.id===x.id),equipped:owned.some(o=>o.id===x.id&&o.equipped)}))});if(name==='streak-freeze/status')return json(res,200,{available:db.prepare('SELECT available FROM streak_freezes WHERE learner_id=?').get(s.learner_id)?.available||0,cost:20});return fail(res,404,'gamification_capability_not_found')
        }
        const cosmeticAction=p.match(/^\/api\/gamification\/cosmetics\/([^/]+)\/(unlock|equip)$/);
        if(method==='POST'&&cosmeticAction){if(!requireRole(res,s,['LEARNER']))return;const catalog={"green-trail":5,"star-frame":10,"inventor-badge":15},cosmeticId=cosmeticAction[1],action=cosmeticAction[2];if(!(cosmeticId in catalog))return fail(res,404,'cosmetic_not_found');if(action==='unlock'){if(db.prepare('SELECT 1 FROM learner_cosmetics WHERE learner_id=? AND cosmetic_id=?').get(s.learner_id,cosmeticId))return json(res,200,{ok:true,cosmeticId,action,alreadyOwned:true});const earned=(()=>{const sh=snapshot(s.learner_id);return gamificationSummary(sh,new Date(),{dailyCoinCap:coinCap(sh.learner?.experience_band)}).coins})(),spent=db.prepare('SELECT spent_coins FROM gamification_wallets WHERE learner_id=?').get(s.learner_id)?.spent_coins||0;if(earned-spent<catalog[cosmeticId])return fail(res,409,'not_enough_coins');db.exec('BEGIN IMMEDIATE');try{db.prepare('INSERT INTO learner_cosmetics VALUES(?,?,0,?)').run(s.learner_id,cosmeticId,now());db.prepare('INSERT INTO gamification_wallets VALUES(?,?,?) ON CONFLICT(learner_id) DO UPDATE SET spent_coins=spent_coins+excluded.spent_coins,updated_at=excluded.updated_at').run(s.learner_id,catalog[cosmeticId],now());db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}else{if(!db.prepare('SELECT 1 FROM learner_cosmetics WHERE learner_id=? AND cosmetic_id=?').get(s.learner_id,cosmeticId))return fail(res,409,'cosmetic_locked');db.exec('BEGIN IMMEDIATE');try{db.prepare('UPDATE learner_cosmetics SET equipped=0 WHERE learner_id=?').run(s.learner_id);db.prepare('UPDATE learner_cosmetics SET equipped=1 WHERE learner_id=? AND cosmetic_id=?').run(s.learner_id,cosmeticId);db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}}return json(res,200,{ok:true,cosmeticId,action})}
        if(method==='POST'&&p==='/api/gamification/streak-freeze/purchase'){if(!requireRole(res,s,['LEARNER']))return;const earned=(()=>{const sh=snapshot(s.learner_id);return gamificationSummary(sh,new Date(),{dailyCoinCap:coinCap(sh.learner?.experience_band)}).coins})(),spent=db.prepare('SELECT spent_coins FROM gamification_wallets WHERE learner_id=?').get(s.learner_id)?.spent_coins||0,current=db.prepare('SELECT available FROM streak_freezes WHERE learner_id=?').get(s.learner_id)?.available||0;if(current>=3)return fail(res,409,'freeze_capacity_reached');if(earned-spent<20)return fail(res,409,'not_enough_coins');db.exec('BEGIN IMMEDIATE');try{db.prepare('INSERT INTO streak_freezes VALUES(?,?,?) ON CONFLICT(learner_id) DO UPDATE SET available=available+1,updated_at=excluded.updated_at').run(s.learner_id,1,now());db.prepare('INSERT INTO gamification_wallets VALUES(?,?,?) ON CONFLICT(learner_id) DO UPDATE SET spent_coins=spent_coins+excluded.spent_coins,updated_at=excluded.updated_at').run(s.learner_id,20,now());db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}return json(res,200,{available:current+1})}
        // Hint-usage tracking: called when a learner reveals a hint. Metadata only. Identifiers are
        // validated against server data owned by this learner; world/mission come from the server.
        if(method==='POST'&&p==='/api/hints'){
          if(!requireRole(res,s,['LEARNER']))return;if(limited('hint:'+s.learner_id,60))return fail(res,429,'rate_limited');
          const b=await body(req),day=now().slice(0,10);let world,itemId,step=null,sessionId=null,key;
          if(b.source==='MISSION'){
            if(typeof b.sessionId!=='string'||!/^session-[a-f0-9-]+$/.test(b.sessionId)||!Number.isInteger(b.step))return fail(res,400,'invalid_hint');
            const row=db.prepare('SELECT mission_id,answers_json,content_snapshot FROM learning_sessions WHERE id=? AND learner_id=?').get(b.sessionId,s.learner_id);if(!row)return fail(res,404,'session_not_found');
            const m=row.content_snapshot?JSON.parse(row.content_snapshot):runtimeMission(db,row.mission_id,missions,cmsMode())?.mission,answered=JSON.parse(row.answers_json).length;
            // step may equal the current question, or the one just answered (hint request racing the answer save).
            if(!m||b.step<0||b.step>=m.questions.length||b.step>answered||!m.questions[b.step].hintAr)return fail(res,400,'invalid_hint');
            world=m.world;itemId=m.id;step=b.step;sessionId=b.sessionId;key='MISSION:'+sessionId+':'+step;
          }else if(b.source==='AGE_CHALLENGE'){
            const c=typeof b.itemId==='string'?getAgeChallenge(b.itemId):null;if(!c||!c.hintAr)return fail(res,400,'invalid_hint');
            world=c.world;itemId=c.id;key='AGE_CHALLENGE:'+c.id+':'+day;
          }else if(b.source==='CODE_CHALLENGE'){
            const c=typeof b.itemId==='string'?codingChallenges.find(x=>x.id===b.itemId):null;if(!c||!c.hintAr)return fail(res,400,'invalid_hint');
            world='coding';itemId=c.id;key='CODE_CHALLENGE:'+c.id+':'+day;
          }else return fail(res,400,'invalid_hint');
          const saved=db.prepare('INSERT OR IGNORE INTO hint_events(id,learner_id,source,world,item_id,step,session_id,dedupe_key,created_at) VALUES(?,?,?,?,?,?,?,?,?)').run(id(),s.learner_id,b.source,world,itemId,step,sessionId,key,now());
          if(saved.changes)emit(s.learner_id,{verb:'hinted',objectType:'hint',objectId:itemId,skillIds:skillsForKey(hintItemKey(b.source,itemId)),sessionId:sessionId||undefined,hintsUsed:1,step:step===null?undefined:step,source:b.source.toLowerCase(),dedupeKey:'hint:'+key});
          return json(res,saved.changes?201:200,{recorded:!!saved.changes,duplicate:!saved.changes});
        }
        // Persist the companion a child picks after onboarding. Scoped to the session's own learner
        // (no id in the URL), so one child can never change or read another child's choice.
        if(method==='PUT'&&p==='/api/learner/companion'){
          if(!requireRole(res,s,['LEARNER']))return;if(limited('companion:'+s.learner_id,30))return fail(res,429,'rate_limited');
          const b=await body(req);if(typeof b.companionId!=='string'||!companions.some(c=>c.id===b.companionId))return fail(res,400,'invalid_companion');
          const row=db.prepare('SELECT preferences_json FROM learner_preferences WHERE learner_id=?').get(s.learner_id);if(!row)return fail(res,409,'onboarding_required');
          // VP-6 (owner decision D37): the child chooses how old the friend looks, 6 to 15, with a slider. A whole number only; no free text.
          if(b.lookAge!==undefined&&!(Number.isInteger(b.lookAge)&&b.lookAge>=6&&b.lookAge<=15))return fail(res,400,'invalid_look_age');
          const preferences={...JSON.parse(row.preferences_json),companion:b.companionId,...(b.lookAge===undefined?{}:{companionLookAge:b.lookAge})};
          db.prepare('UPDATE learner_preferences SET preferences_json=?,updated_at=? WHERE learner_id=?').run(JSON.stringify(preferences),now(),s.learner_id);
          return json(res,200,{companion:b.companionId,...(b.lookAge===undefined?{}:{lookAge:b.lookAge})});
        }
        if(method==='POST'&&p==='/api/learner/preferences'){
          if(!requireRole(res,s,['LEARNER']))return;
          const b=await body(req),allowed=(value,list)=>typeof value==='string'&&list.includes(value);
          if(!allowed(b.language,['ar','en'])||!allowed(b.interest,worlds.map(w=>w.id))||!allowed(b.goal,['explore','practice','make'])||!allowed(b.build,['story','game','guide'])||!allowed(b.companion,companions.map(c=>c.id)))return fail(res,400,'invalid_preferences');
          const preferences={language:b.language,interest:b.interest,goal:b.goal,build:b.build,companion:b.companion,completed:true};
          db.prepare('INSERT INTO learner_preferences VALUES(?,?,?) ON CONFLICT(learner_id) DO UPDATE SET preferences_json=excluded.preferences_json,updated_at=excluded.updated_at').run(s.learner_id,JSON.stringify(preferences),now());
          return json(res,200,{preferences,snapshot:snapshot(s.learner_id)});
        }
        if(method==='POST'&&p==='/api/placement'){
          if(!requireRole(res,s,['LEARNER']))return;
          if(db.prepare('SELECT learner_id FROM placements WHERE learner_id=?').get(s.learner_id))return fail(res,409,'placement_already_completed');
          const b=await body(req);const learner=db.prepare('SELECT age_band FROM learners WHERE id=?').get(s.learner_id);
          let result;try{result=scorePlacement(b.answers,learner.age_band)}catch{return fail(res,400,'invalid_placement')}
          const at=now();db.prepare('INSERT INTO placements VALUES(?,?,?,?)').run(s.learner_id,JSON.stringify(b.answers),JSON.stringify(result),at);emit(s.learner_id,{verb:'completed',objectType:'placement',objectId:'placement',source:'placement',dedupeKey:'placement'});
          audit(s.user_id,'PLACEMENT_COMPLETED','learner',s.learner_id);
          return json(res,201,{placement:{...result,at},snapshot:snapshot(s.learner_id)});
        }
        if(method==='POST'&&p==='/api/attempts'){
          if(!requireRole(res,s,['LEARNER']))return;if(limited('attempt:'+s.learner_id,40))return fail(res,429,'rate_limited');
          const b=await body(req);if(typeof b?.missionId==='string'&&legacyLocked(s.learner_id,b.missionId))return json(res,403,{error:'plan_required',needs:'CHILD'});let result;try{const resolved=runtimeMission(db,b.missionId,missions,cmsMode());if(!resolved)throw new Error('invalid_attempt');result=scoreMissionData(resolved.mission,b.answers)}catch{return fail(res,400,'invalid_attempt')}
          const count=db.prepare('SELECT count(*) AS n FROM attempts WHERE learner_id=? AND mission_id=?').get(s.learner_id,b.missionId).n+1,at=now();
          const next=nextReviewAt(at,result.score,result.total,count),attemptId=id();
          const attemptHints=hintsFor(s.learner_id,"session_id IS NULL AND item_id=? AND created_at>COALESCE((SELECT max(created_at) FROM attempts WHERE learner_id=? AND mission_id=?),'')",b.missionId,s.learner_id,b.missionId);
          db.prepare('INSERT INTO attempts VALUES(?,?,?,?,?,?,?,?)').run(attemptId,s.learner_id,b.missionId,result.score,result.total,JSON.stringify(b.answers),at,next);
          emit(s.learner_id,{verb:'completed',objectType:'mission',objectId:b.missionId,skillIds:skillsForKey('mission:'+b.missionId),score:result.score,total:result.total,success:fullScore(result.score,result.total),hintsUsed:attemptHints,attemptNo:count,source:'attempt',dedupeKey:'attempt:'+attemptId});
          return json(res,201,{id:attemptId,score:result.score,total:result.total,nextReviewAt:next,snapshot:snapshot(s.learner_id)});
        }
        if(method==='POST'&&p==='/api/learning-sessions'){
          if(!requireRole(res,s,['LEARNER']))return;
          const b=await body(req);if(!['MISSION','PRACTICE'].includes(b.mode)||typeof b.missionId!=='string')return fail(res,400,'invalid_session');
          if(legacyLocked(s.learner_id,b.missionId))return json(res,403,{error:'plan_required',needs:'CHILD'});
          let sessionRow=db.prepare("SELECT * FROM learning_sessions WHERE learner_id=? AND mission_id=? AND mode=? AND status='IN_PROGRESS' ORDER BY updated_at DESC LIMIT 1").get(s.learner_id,b.missionId,b.mode);
          // An in-progress session is resumed even if the mission was retired since (it carries its own snapshot).
          const resolved=sessionRow?null:runtimeMission(db,b.missionId,missions,cmsMode());if(!sessionRow&&!resolved)return fail(res,400,'invalid_session');
          if(!sessionRow){const sessionId='session-'+id(),at=now();db.prepare('INSERT INTO learning_sessions(id,learner_id,mission_id,mode,status,answers_json,attempt_id,created_at,updated_at,content_version,content_snapshot) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(sessionId,s.learner_id,b.missionId,b.mode,'IN_PROGRESS','[]',null,at,at,resolved.version,JSON.stringify(resolved.mission));emit(s.learner_id,{verb:'started',objectType:'session',objectId:sessionId,sessionId,source:b.mode.toLowerCase(),dedupeKey:'session-start:'+sessionId});sessionRow=db.prepare('SELECT * FROM learning_sessions WHERE id=?').get(sessionId)}
          return json(res,200,{session:{id:sessionRow.id,missionId:sessionRow.mission_id,mode:sessionRow.mode,status:sessionRow.status,answers:JSON.parse(sessionRow.answers_json),attemptId:sessionRow.attempt_id,contentVersion:sessionRow.content_version}});
        }
        const learningSession=p.match(/^\/api\/learning-sessions\/(session-[a-f0-9-]+)(?:\/(complete))?$/);
        if(learningSession){if(!requireRole(res,s,['LEARNER']))return;const row=db.prepare('SELECT * FROM learning_sessions WHERE id=? AND learner_id=?').get(learningSession[1],s.learner_id);if(!row)return fail(res,404,'session_not_found');const m=row.content_snapshot?JSON.parse(row.content_snapshot):runtimeMission(db,row.mission_id,missions)?.mission;if(!m)return fail(res,409,'mission_unavailable');const answers=JSON.parse(row.answers_json);
          if(method==='GET'&&!learningSession[2])return json(res,200,{session:{id:row.id,missionId:row.mission_id,mode:row.mode,status:row.status,answers,attemptId:row.attempt_id,contentVersion:row.content_version}});
          if(method==='PATCH'&&!learningSession[2]){if(row.status!=='IN_PROGRESS'||answers.length>=m.questions.length)return fail(res,409,'session_not_editable');const b=await body(req);const options=m.questions[answers.length].optionsEn.length;if(!Number.isInteger(b.choice)||b.choice<0||b.choice>=options)return fail(res,400,'invalid_choice');answers.push(b.choice);const saved=db.prepare("UPDATE learning_sessions SET answers_json=?,updated_at=? WHERE id=? AND status='IN_PROGRESS' AND answers_json=?").run(JSON.stringify(answers),now(),row.id,row.answers_json);if(!saved.changes)return fail(res,409,'session_changed');{const step=answers.length-1,stepHints=hintsFor(s.learner_id,'session_id=? AND step=?',row.id,step);emit(s.learner_id,{verb:'answered',objectType:'mission',objectId:row.mission_id,skillIds:skillsForKey('mission:'+row.mission_id),sessionId:row.id,success:b.choice===m.questions[step].answer?1:0,hintsUsed:stepHints,step,source:row.mode.toLowerCase(),dedupeKey:'answer:'+row.id+':'+step})}return json(res,200,{session:{id:row.id,missionId:row.mission_id,mode:row.mode,status:'IN_PROGRESS',answers}})}
          if(method==='POST'&&learningSession[2]){if(row.status==='COMPLETE')return json(res,200,{id:row.attempt_id,sessionId:row.id,alreadyComplete:true,snapshot:snapshot(s.learner_id)});if(answers.length!==m.questions.length)return fail(res,409,'session_not_ready');if(limited('attempt:'+s.learner_id,40))return fail(res,429,'rate_limited');const result=scoreMissionData(m,answers),count=db.prepare('SELECT count(*) AS n FROM attempts WHERE learner_id=? AND mission_id=?').get(s.learner_id,row.mission_id).n+1,at=now(),next=nextReviewAt(at,result.score,result.total,count),attemptId=id();db.exec('BEGIN IMMEDIATE');try{db.prepare('INSERT INTO attempts VALUES(?,?,?,?,?,?,?,?)').run(attemptId,s.learner_id,row.mission_id,result.score,result.total,JSON.stringify(answers),at,next);db.prepare("UPDATE learning_sessions SET status='COMPLETE',attempt_id=?,updated_at=? WHERE id=? AND status='IN_PROGRESS'").run(attemptId,at,row.id);emit(s.learner_id,{verb:'completed',objectType:'mission',objectId:row.mission_id,skillIds:skillsForKey('mission:'+row.mission_id),sessionId:row.id,score:result.score,total:result.total,success:fullScore(result.score,result.total),hintsUsed:hintsFor(s.learner_id,'session_id=?',row.id),attemptNo:count,source:row.mode.toLowerCase(),dedupeKey:'attempt:'+attemptId});db.exec('COMMIT')}catch(e){db.exec('ROLLBACK');throw e}return json(res,201,{id:attemptId,sessionId:row.id,score:result.score,total:result.total,nextReviewAt:next,snapshot:snapshot(s.learner_id)})}
        }
        if(method==='GET'&&p==='/api/review/due'){
          if(!requireRole(res,s,['LEARNER']))return;
          return json(res,200,dueForLearner(db,s.learner_id,new Date(now())));
        }
        const reviewPath=p.match(/^\/api\/review\/(skill|word)\/([A-Za-z0-9][A-Za-z0-9_.-]{0,59})$/);
        if(method==='POST'&&reviewPath){
          if(!requireRole(res,s,['LEARNER']))return;if(limited('review:'+s.learner_id,35))return fail(res,429,'rate_limited');
          const [,type,itemId]=reviewPath;const card=getCard(db,s.learner_id,type,itemId);if(!card)return fail(res,404,'review_item_not_found');
          const b=await body(req);const durationMs=Number.isInteger(b.durationMs)&&b.durationMs>0&&b.durationMs<864e5?b.durationMs:null;
          let wordIndex=-1;
          if(type==='word'){if(b.kind!=='ENGLISH_SKILL'||b.payload?.track!=='vocabulary'||!Array.isArray(b.payload?.answers))return fail(res,400,'review_activity_mismatch');wordIndex=(englishLesson('vocabulary',b.payload?.level)?.items||[]).findIndex(it=>it.target===itemId);if(wordIndex<0)return fail(res,400,'review_activity_mismatch')}
          else{let keys=[];try{keys=skillsForKey(activityItemKey(b.kind,b.payload))}catch{keys=[]}if(!keys.includes(itemId))return fail(res,400,'review_activity_mismatch')}
          // A retrieval needs some time since the same item was last done: the same item within 12 hours is practice, not a review.
          let sameKey='';try{sameKey=activityItemKey(b.kind,b.payload)}catch{sameKey=''}
          const since=new Date(Date.parse(now())-12*3600e3).toISOString();
          const tooSoon=!!sameKey&&db.prepare('SELECT kind,detail_json FROM activities WHERE learner_id=? AND kind=? AND created_at>=?').all(s.learner_id,b.kind,since).some(r=>{try{return activityItemKey(r.kind,JSON.parse(r.detail_json))===sameKey}catch{return false}});
          // The activity and the review are one savepoint: both or neither.
          db.exec('SAVEPOINT review_post');let saved,next;
          try{
            saved=saveActivity(s.learner_id,b);if(saved.error){db.exec('ROLLBACK TO review_post');db.exec('RELEASE review_post');return fail(res,400,saved.error)}
            const correct=type==='word'?b.payload.answers[wordIndex]===wordIndex:saved.result.score===saved.result.total&&saved.result.total>0;
            const hints=hintsFor(s.learner_id,'substr(created_at,1,10)=? AND item_id=?',now().slice(0,10),String(type==='word'?itemId:(b.payload?.id||b.payload?.challengeId||'')));
            const band=BAND_LETTER[db.prepare('SELECT experience_band FROM learners WHERE id=?').get(s.learner_id)?.experience_band]||'D';
            next=tooSoon?{scheduled:false,reason:'too_soon',due:card.due}:recordReview(db,s.learner_id,type,itemId,ratingFor({correct,hintsUsed:hints,durationMs,band}),new Date(now()));
            db.exec('RELEASE review_post');
          }catch(e){try{db.exec('ROLLBACK TO review_post');db.exec('RELEASE review_post')}catch{/* keep the first error */}throw e}
          return json(res,201,{id:saved.activityId,score:saved.result.score,total:saved.result.total,scheduled:next.scheduled,reason:next.reason,nextDue:next.due});
        }
        if(method==='POST'&&p==='/api/activities'){
          if(!requireRole(res,s,['LEARNER']))return;if(limited('activity:'+s.learner_id,35))return fail(res,429,'rate_limited');
          const b=await body(req);const saved=saveActivity(s.learner_id,b);if(saved.error)return fail(res,400,saved.error);const {activityId,result}=saved;
          return json(res,201,{id:activityId,...result,snapshot:snapshot(s.learner_id)});
        }
        if(method==='GET'&&(p==='/api/projects'||p==='/api/projects/my')){if(!requireRole(res,s,['LEARNER']))return;return json(res,200,{projects:snapshot(s.learner_id).projects})}
        if(method==='GET'&&p==='/api/projects/browse'){if(!requireRole(res,s,['LEARNER']))return;return json(res,200,{projects:[],mode:'MODERATED_SHOWCASE_ONLY',message:'No child project is public by default'})}
        if(method==='GET'&&p==='/api/projects/real-world-challenges/list'){if(!requireRole(res,s,['LEARNER']))return;return json(res,200,{challenges:[{id:'paper-waste',world:'thinking'},{id:'accessible-story',world:'creativity'},{id:'kind-robot',world:'coding'}]})}
        if(method==='GET'&&p==='/api/projects/cross-domain/list'){if(!requireRole(res,s,['LEARNER']))return;return json(res,200,{challenges:[{id:'story-game',worlds:['english','coding','creativity']},{id:'fair-ai-helper',worlds:['ai','thinking','coding']}]})}
        const portfolioRoute=p.match(/^\/api\/projects\/portfolio\/([^/]+)$/);if(method==='GET'&&portfolioRoute){if(!linked(res,s,portfolioRoute[1]))return;return json(res,200,{projects:snapshot(portfolioRoute[1]).projects})}
        if(method==='POST'&&p==='/api/projects'){
          if(!requireRole(res,s,['LEARNER']))return;const b=await body(req);
          if(typeof b.title!=='string'||b.title.trim().length<3||b.title.length>80||typeof b.body!=='string'||b.body.trim().length<20||b.body.length>2500||!worlds.some(w=>w.id===b.world)||privateInfo.test(b.title+' '+b.body))return fail(res,400,'invalid_project_or_private_information');
          const projectId=id(),at=now();db.prepare('INSERT INTO projects VALUES(?,?,?,?,?,?,?,?)').run(projectId,s.learner_id,b.title.trim(),b.body.trim(),b.world,'PRIVATE',at,at);emit(s.learner_id,{verb:'created',objectType:'project',objectId:projectId,source:'project',dedupeKey:'project:'+projectId});return json(res,201,{project:{id:projectId,title:b.title.trim(),body:b.body.trim(),world:b.world,at},snapshot:snapshot(s.learner_id)});
        }
        const projectCapability=p.match(/^\/api\/projects\/([^/]+)\/(curriculum-context|showcase|milestones|research-notes|collaborators)(?:\/([^/]+))?$/);
        if(projectCapability){if(!requireRole(res,s,['LEARNER']))return;const project=db.prepare('SELECT id,title,body,world,visibility,created_at AS at,updated_at AS updatedAt FROM projects WHERE id=? AND learner_id=?').get(projectCapability[1],s.learner_id);if(!project)return fail(res,404,'project_not_found');const capability=projectCapability[2],itemId=projectCapability[3];
          if(capability==='curriculum-context'&&method==='GET')return json(res,200,{projectId:project.id,worldId:project.world,missions:liveMissions().filter(m=>m.world===project.world).map(m=>({id:m.id,level:m.level,objectiveAr:m.objectiveAr,objectiveEn:m.objectiveEn}))});
          if(capability==='showcase'&&method==='POST'){db.prepare("INSERT INTO project_showcase_requests VALUES(?,'PENDING',?) ON CONFLICT(project_id) DO UPDATE SET status='PENDING',requested_at=excluded.requested_at").run(project.id,now());audit(s.user_id,'PROJECT_SHOWCASE_REQUESTED','project',project.id);return json(res,202,{status:'PENDING',visibility:'PRIVATE_UNTIL_MODERATED'})}
          if(capability==='collaborators'){if(method==='GET')return json(res,200,{collaborators:[],mode:'DISABLED_FOR_CHILD_SAFETY'});return fail(res,403,'child_collaboration_disabled')}
          if(capability==='research-notes'){if(method==='GET')return json(res,200,{notes:db.prepare("SELECT stage,body,updated_at AS updatedAt FROM project_notes WHERE project_id=? AND stage='RESEARCH'").all(project.id)});if(method==='POST'){const b=await body(req);if(typeof b.body!=='string'||b.body.trim().length<10||b.body.length>2500||privateInfo.test(b.body))return fail(res,400,'invalid_note_or_private_information');db.prepare("INSERT INTO project_notes VALUES(?,'RESEARCH',?,?) ON CONFLICT(project_id,stage) DO UPDATE SET body=excluded.body,updated_at=excluded.updated_at").run(project.id,b.body.trim(),now());emit(s.learner_id,{verb:'reflected',objectType:'project_note',objectId:project.id,source:'note_research',dedupeKey:'note:'+project.id+':RESEARCH:'+contentKey(b.body.trim())});return json(res,201,{saved:true})}}
          if(capability==='milestones'){if(method==='GET')return json(res,200,{milestones:db.prepare('SELECT id,title,complete,updated_at AS updatedAt FROM project_milestones WHERE project_id=? ORDER BY updated_at').all(project.id).map(x=>({...x,complete:!!x.complete}))});if(method==='POST'&&!itemId){const b=await body(req);if(typeof b.title!=='string'||b.title.trim().length<3||b.title.length>100||privateInfo.test(b.title))return fail(res,400,'invalid_milestone');const milestoneId=id();db.prepare('INSERT INTO project_milestones VALUES(?,?,?,?,?)').run(milestoneId,project.id,b.title.trim(),0,now());return json(res,201,{id:milestoneId,title:b.title.trim(),complete:false})}if(method==='PUT'&&itemId){const b=await body(req);if(typeof b.complete!=='boolean')return fail(res,400,'invalid_milestone');const changed=db.prepare('UPDATE project_milestones SET complete=?,updated_at=? WHERE id=? AND project_id=?').run(b.complete?1:0,now(),itemId,project.id);if(!changed.changes)return fail(res,404,'milestone_not_found');return json(res,200,{id:itemId,complete:b.complete})}}
        }
        const projectRoute=p.match(/^\/api\/projects\/([^/]+)(?:\/(research|reflection))?$/);
        if(projectRoute){
          if(!requireRole(res,s,['LEARNER']))return;
          const project=db.prepare('SELECT id,title,body,world,visibility,created_at AS at,updated_at AS updatedAt FROM projects WHERE id=? AND learner_id=?').get(projectRoute[1],s.learner_id);
          if(!project)return fail(res,404,'project_not_found');
          const stage=projectRoute[2]?.toUpperCase();
          if(method==='GET')return json(res,200,{project,notes:db.prepare('SELECT stage,body,updated_at AS updatedAt FROM project_notes WHERE project_id=?').all(project.id)});
          if(method==='PATCH'||method==='PUT'){
            if(limited('project:'+s.learner_id,30))return fail(res,429,'rate_limited');
            const b=await body(req);
            if(stage){
              if(typeof b.body!=='string'||b.body.trim().length<10||b.body.length>2500||privateInfo.test(b.body))return fail(res,400,'invalid_note_or_private_information');
              db.prepare('INSERT INTO project_notes VALUES(?,?,?,?) ON CONFLICT(project_id,stage) DO UPDATE SET body=excluded.body,updated_at=excluded.updated_at').run(project.id,stage,b.body.trim(),now());
              emit(s.learner_id,{verb:'reflected',objectType:'project_note',objectId:project.id,source:'note_'+stage.toLowerCase(),dedupeKey:'note:'+project.id+':'+stage+':'+contentKey(b.body.trim())});
              audit(s.user_id,'PROJECT_'+stage+'_SAVED','project',project.id);
            }else{
              if(typeof b.title!=='string'||b.title.trim().length<3||b.title.length>80||typeof b.body!=='string'||b.body.trim().length<20||b.body.length>2500||!worlds.some(w=>w.id===b.world)||privateInfo.test(b.title+' '+b.body))return fail(res,400,'invalid_project_or_private_information');
              db.prepare('UPDATE projects SET title=?,body=?,world=?,updated_at=? WHERE id=? AND learner_id=?').run(b.title.trim(),b.body.trim(),b.world,now(),project.id,s.learner_id);
              emit(s.learner_id,{verb:'created',objectType:'project_update',objectId:project.id,source:'project',dedupeKey:'project-edit:'+project.id+':'+contentKey(b.title.trim(),b.body.trim(),b.world)});
              audit(s.user_id,'PROJECT_EDITED','project',project.id);
            }
            return json(res,200,{snapshot:snapshot(s.learner_id)});
          }
          if(method==='DELETE'&&!stage){db.prepare('DELETE FROM projects WHERE id=? AND learner_id=?').run(project.id,s.learner_id);audit(s.user_id,'PROJECT_DELETED','project',project.id);return json(res,200,{deleted:true,snapshot:snapshot(s.learner_id)})}
          return fail(res,405,'method_not_allowed');
        }
        const evidenceRoute=p.match(/^\/api\/evidence\/([^/]+)$/);
        if(method==='GET'&&evidenceRoute){
          if(!requireRole(res,s,['LEARNER']))return;
          const attempt=db.prepare('SELECT id,mission_id,score,total,answers_json,created_at,next_review_at FROM attempts WHERE id=? AND learner_id=?').get(evidenceRoute[1],s.learner_id);
          if(attempt)return json(res,200,{evidence:{id:attempt.id,kind:'quiz',missionId:attempt.mission_id,score:attempt.score,total:attempt.total,answers:JSON.parse(attempt.answers_json),at:attempt.created_at,nextReviewAt:attempt.next_review_at}});
          const activity=db.prepare('SELECT * FROM activities WHERE id=? AND learner_id=?').get(evidenceRoute[1],s.learner_id);
          if(activity)return json(res,200,{evidence:{id:activity.id,kind:activity.kind,world:activity.world,score:activity.score,total:activity.total,detail:JSON.parse(activity.detail_json),at:activity.created_at}});
          return fail(res,404,'evidence_not_found');
        }
        const guardianEvidence=p.match(/^\/api\/guardian\/children\/([^/]+)\/evidence\/([^/]+)$/);
        if(method==='GET'&&guardianEvidence){
          if(!requireRole(res,s,['GUARDIAN']))return;if(!linked(res,s,guardianEvidence[1]))return;
          const attempt=db.prepare('SELECT id,mission_id,score,total,answers_json,created_at,next_review_at FROM attempts WHERE id=? AND learner_id=?').get(guardianEvidence[2],guardianEvidence[1]);
          if(attempt)return json(res,200,{evidence:{id:attempt.id,kind:'quiz',missionId:attempt.mission_id,score:attempt.score,total:attempt.total,answers:JSON.parse(attempt.answers_json),at:attempt.created_at,nextReviewAt:attempt.next_review_at}});
          const activity=db.prepare('SELECT id,kind,world,score,total,detail_json,created_at FROM activities WHERE id=? AND learner_id=?').get(guardianEvidence[2],guardianEvidence[1]);
          if(activity)return json(res,200,{evidence:{id:activity.id,kind:activity.kind,world:activity.world,score:activity.score,total:activity.total,detail:JSON.parse(activity.detail_json),at:activity.created_at}});
          return fail(res,404,'evidence_not_found');
        }
        if(method==='POST'&&p==='/api/assist'){
          if(!requireRole(res,s,['LEARNER']))return;if(!learnerControls(s.learner_id).guidesEnabled)return fail(res,403,'guides_disabled_by_guardian');if(limited('assist:'+s.learner_id,20))return fail(res,429,'rate_limited');
          const b=await body(req);if(typeof b.message!=='string'||b.message.length<1||b.message.length>240||!companions.some(c=>c.id===b.companionId))return fail(res,400,'invalid_message');
          if(req._support)return json(res,200,{state:'SUPPORT',lang:replyLang(b.message),reply:req._support.message[replyLang(b.message)],mode:'SUPPORT'});
          const liveList=liveMissions(),guidance=safeGuidance(b.message,b.companionId,b.missionId,liveList);
          if(guidance.state==='RESTRICTED')return json(res,200,{...guidance,mode:'GUIDED_RULES'});
          let conversationId=b.conversationId;
          if(conversationId){const existing=db.prepare('SELECT id FROM conversations WHERE id=? AND learner_id=? AND companion_id=?').get(conversationId,s.learner_id,b.companionId);if(!existing)return fail(res,404,'conversation_not_found')}
          else{conversationId=id();db.prepare('INSERT INTO conversations VALUES(?,?,?,?,?)').run(conversationId,s.learner_id,b.companionId,now(),now())}
          if(db.prepare('SELECT count(*) AS n FROM conversation_messages WHERE conversation_id=?').get(conversationId).n>=100)return fail(res,409,'conversation_full');
          // Live AI only when the operator configured a provider AND this child's guardian opted in.
          // Any failure (limit, unsafe input/output, provider error) falls back to rule-based guidance.
          let reply=guidance.reply,mode='GUIDED_RULES',fallback;
          if(aiGuide&&engineRoomActive('E17')&&learnerControls(s.learner_id).liveAiAllowed){
            const learnerRow=db.prepare('SELECT age_band FROM learners WHERE id=?').get(s.learner_id),companion=companions.find(c=>c.id===b.companionId),mission=liveList.find(m=>m.id===b.missionId);
            const controller=new AbortController();if(!aiInflight.has(s.learner_id))aiInflight.set(s.learner_id,new Set());aiInflight.get(s.learner_id).add(controller);
            let live;try{live=await aiGuide({learnerId:s.learner_id,message:b.message.trim(),companion:companion.en,companionId:companion.id,missionWorld:mission?.world,ageBand:learnerRow?.age_band||'7-15',missionTitle:mission?.en,signal:controller.signal})}finally{aiInflight.get(s.learner_id)?.delete(controller)}
            // Re-check consent AFTER the provider answered: a revocation during the call wins.
            if(!session(req))return fail(res,401,'sign_in_required'); // consent withdrawn or child deleted mid-call
            const still=learnerControls(s.learner_id);
            if(!still.guidesEnabled)return fail(res,403,'guides_disabled_by_guardian');
            // E17 feeds the engine room: a good answer is a run; a provider failure or a blocked reply is a counted error (fixed codes only).
            try{if(live.ok)room.recordRun('E17');else if(live.reason==='error'||live.reason==='blocked_output')room.recordError('E17',live.reason==='error'?'provider_error':'blocked_output')}catch{providerLog({level:'error',msg:'engine_room_feed_failed',engine:'E17'})}
            if(live.ok&&still.liveAiAllowed){reply=live.reply;mode='LIVE_AI'}
            else fallback=(controller.signal.aborted||!still.liveAiAllowed)?'consent_revoked':live.reason;
          }
          const askId=id();db.prepare('INSERT INTO conversation_messages VALUES(?,?,?,?,?)').run(askId,conversationId,b.message.trim(),reply,now());emit(s.learner_id,{verb:'asked_companion',objectType:'companion',objectId:b.companionId,source:'companion',dedupeKey:'ask:'+askId});db.prepare('UPDATE conversations SET updated_at=? WHERE id=?').run(now(),conversationId);
          return json(res,200,{state:guidance.state,reply,mode,...(fallback?{fallback}:{}),conversationId});
        }
        if(method==='GET'&&p==='/api/conversations'){if(!requireRole(res,s,['LEARNER']))return;return json(res,200,{conversations:db.prepare('SELECT id,companion_id AS companionId,created_at AS at,updated_at AS updatedAt FROM conversations WHERE learner_id=? ORDER BY updated_at DESC LIMIT 50').all(s.learner_id)})}
        if(method==='GET'&&p==='/api/search'){if(!requireRole(res,s,['LEARNER']))return;const query=String(url.searchParams.get('q')||'').trim().toLocaleLowerCase();if(query.length>80)return fail(res,400,'invalid_search');const match=value=>!query||String(value||'').toLocaleLowerCase().includes(query),shot=snapshot(s.learner_id),results=[...WORLDS.filter(w=>match(w.ar+' '+w.en+' '+w.subjectAr+' '+w.subjectEn)).map(w=>({id:w.id,type:'WORLD',titleAr:w.ar,titleEn:w.en,path:'/app/worlds/'+w.id})),...shot.projects.filter(project=>match(project.title+' '+project.body)).map(project=>({id:project.id,type:'PRIVATE_PROJECT',titleAr:project.title,titleEn:project.title,path:'/app/projects/'+project.id})),...liveMissions().filter(m=>match(m.ar+' '+m.en+' '+m.objectiveAr+' '+m.objectiveEn)).map(m=>({id:m.id,type:'MISSION',titleAr:m.ar,titleEn:m.en,path:'/app/missions/'+m.id})),...loadedMissions().filter(m=>isV2(m)&&match(m.title.ar+' '+m.title.en)).map(m=>({id:m.id,type:'MISSION',titleAr:m.title.ar,titleEn:m.title.en,path:'/app/missions/v2/'+m.id}))].slice(0,50);return json(res,200,{query,results,privateScope:true})}
        if(method==='GET'&&p==='/api/notifications'){if(!requireRole(res,s,['LEARNER']))return;const shot=snapshot(s.learner_id),current=new Date(),items=[...shot.attempts.filter(a=>a.nextReviewAt&&new Date(a.nextReviewAt)<=current).slice(0,10).map(a=>({id:'review-'+a.id,type:'REVIEW_DUE',missionId:a.missionId,path:'/app/practice/start/'+a.missionId})),...shot.projects.slice(0,5).map(project=>({id:'project-'+project.id,type:'PROJECT_SAVED',title:project.title,path:'/app/projects/'+project.id}))];return json(res,200,{notifications:items,generatedAt:now(),privateScope:true})}
        const conversationRoute=p.match(/^\/api\/conversations\/([^/]+)$/);
        if(method==='GET'&&conversationRoute){if(!requireRole(res,s,['LEARNER']))return;const row=db.prepare('SELECT id,companion_id AS companionId,created_at AS at FROM conversations WHERE id=? AND learner_id=?').get(conversationRoute[1],s.learner_id);if(!row)return fail(res,404,'conversation_not_found');return json(res,200,{conversation:row,messages:db.prepare('SELECT message,reply,created_at AS at FROM conversation_messages WHERE conversation_id=? ORDER BY created_at ASC LIMIT 100').all(row.id)})}
        if(method==='POST'&&p==='/api/reports'){
          if(!requireRole(res,s,['LEARNER']))return;const b=await body(req);if(typeof b.reason!=='string'||b.reason.trim().length<10||b.reason.length>500)return fail(res,400,'invalid_report');
          const reportId=id();db.prepare('INSERT INTO reports(id,learner_id,reason,created_at) VALUES(?,?,?,?)').run(reportId,s.learner_id,b.reason.trim(),now());return json(res,201,{id:reportId,status:'OPEN'});
        }
        const overview=p.match(/^\/api\/guardian\/children\/([^/]+)\/(overview|export)$/);
        if(method==='GET'&&overview){if(!requireRole(res,s,['GUARDIAN']))return;if(!linked(res,s,overview[1]))return;const data=snapshot(overview[1]);data.insights=guardianInsights(overview[1],data);data.supportNotices=db.prepare('SELECT id,kind,created_at AS at,seen_at AS seenAt FROM guardian_notices WHERE learner_id=? AND guardian_id=? ORDER BY created_at DESC LIMIT 5').all(overview[1],s.user_id).map(n=>({...n,seen:!!n.seenAt}));if(overview[2]==='export'){data.conversations=db.prepare('SELECT id,companion_id AS companionId,created_at AS at FROM conversations WHERE learner_id=?').all(overview[1]).map(c=>({...c,messages:db.prepare('SELECT message,reply,created_at AS at FROM conversation_messages WHERE conversation_id=?').all(c.id)}));const L=overview[1];data.childData={signInSessions:db.prepare('SELECT created_at AS createdAt,expires_at AS expiresAt FROM sessions WHERE learner_id=?').all(L),usageMinutes:db.prepare('SELECT day,count(*) AS minutes FROM learner_usage_minutes WHERE learner_id=? GROUP BY day ORDER BY day').all(L),cosmetics:db.prepare('SELECT cosmetic_id AS cosmeticId,equipped,unlocked_at AS unlockedAt FROM learner_cosmetics WHERE learner_id=?').all(L),streakFreezes:db.prepare('SELECT available,updated_at AS updatedAt FROM streak_freezes WHERE learner_id=?').get(L)||null,wallet:db.prepare('SELECT spent_coins AS spentCoins,updated_at AS updatedAt FROM gamification_wallets WHERE learner_id=?').get(L)||null,learningSessions:db.prepare('SELECT id,mission_id AS missionId,mode,status,answers_json AS answersJson,created_at AS createdAt,updated_at AS updatedAt FROM learning_sessions WHERE learner_id=? ORDER BY created_at').all(L).map(({answersJson,...x})=>({...x,answers:JSON.parse(answersJson)})),projectMilestones:db.prepare('SELECT m.id,m.project_id AS projectId,m.title,m.complete,m.updated_at AS updatedAt FROM project_milestones m JOIN projects p ON p.id=m.project_id WHERE p.learner_id=?').all(L),showcaseRequests:db.prepare('SELECT s.project_id AS projectId,s.status,s.requested_at AS requestedAt FROM project_showcase_requests s JOIN projects p ON p.id=s.project_id WHERE p.learner_id=?').all(L),safetyReports:db.prepare('SELECT id,status,created_at AS createdAt,resolved_at AS resolvedAt FROM reports WHERE learner_id=?').all(L),hintEvents:db.prepare('SELECT source,world,item_id AS itemId,step,created_at AS createdAt FROM hint_events WHERE learner_id=? ORDER BY created_at').all(L),aiUsage:db.prepare('SELECT provider,model,status,input_tokens AS inputTokens,output_tokens AS outputTokens,created_at AS createdAt FROM ai_usage WHERE learner_id=? ORDER BY created_at').all(L),auditEvents:db.prepare("SELECT action,created_at AS createdAt FROM audit WHERE target_type='learner' AND target_id=? ORDER BY created_at").all(L),learningEvents:exportEvents(db,L),skillMastery:exportMastery(db,L),evidenceObservations:observationsOf(db,L),reviewItems:exportReviews(db,L),mistakeCards:exportMistakes(db,L),eloRatings:exportElo(db,L),levelPositions:db.prepare('SELECT domain,current_level AS currentLevel,placed_at AS placedAt FROM learner_level_position WHERE learner_id=? ORDER BY domain').all(L),learnerWorlds:db.prepare('SELECT domain,slot,chosen_at AS chosenAt FROM learner_worlds WHERE learner_id=? ORDER BY slot').all(L),missionSteps:db.prepare('SELECT mission_id AS missionId,step,correct,hints_used AS hintsUsed,updated_at AS updatedAt FROM mission_step_progress WHERE learner_id=? ORDER BY mission_id,step').all(L),supportNotices:db.prepare('SELECT kind,created_at AS createdAt,seen_at AS seenAt FROM guardian_notices WHERE learner_id=? ORDER BY created_at').all(L),signInCode:db.prepare('SELECT kind,set_at AS setAt FROM learner_codes WHERE learner_id=?').get(L)||null,practiceItems:db.prepare('SELECT skill_id AS skillId,generator_id AS generatorId,created_at AS createdAt,answered_at AS answeredAt,correct FROM practice_items WHERE learner_id=? ORDER BY created_at').all(L),notes:{learningEvents:'what the child did, as references only; no text the child wrote is stored in events',auditEvents:'action and time only; who acted (guardian or staff id) is not exported, on purpose (default taken, owner may change)',signInSessions:'times only; token hashes are never exported',safetyReports:'status and dates only; the child-written reason is not exported (default taken, owner may change)'}};}return json(res,200,data)}
        const parentChild=p.match(/^\/api\/parents\/children\/([^/]+)\/(dashboard|progress|activity|reflections|safety|time-limits|monthly-report)$/);if(parentChild){if(!requireRole(res,s,['GUARDIAN']))return;if(!linked(res,s,parentChild[1]))return;const learnerId=parentChild[1],view=parentChild[2],shot=snapshot(learnerId);if(method==='GET'){if(view==='monthly-report'){const current=cairoMonth(),raw=url.searchParams.get('month'),month=raw===null?current:raw;if(!validReportMonth(month))return fail(res,400,'invalid_month');const {end}=monthBounds(month),{start}=monthBounds(previousMonth(month)),from=new Date(start).toISOString(),to=new Date(end).toISOString();const usageByDay=db.prepare('SELECT day,count(*) AS minutes FROM learner_usage_minutes WHERE learner_id=? AND day>=? AND day<=? GROUP BY day').all(learnerId,from.slice(0,10),to.slice(0,10));const hintEvents=db.prepare('SELECT source,world,item_id AS itemId,created_at AS at FROM hint_events WHERE learner_id=? AND created_at>=? AND created_at<?').all(learnerId,from,to);return json(res,200,{...monthlyReport({evidence:shot.evidence,projects:shot.projects,usageByDay,hintEvents,worlds:WORLDS,worldOfMission:worldLookup(),month,authoritativeMastery:shot.mastery}),currentMonth:current})}if(view==='dashboard')return json(res,200,{...shot,insights:guardianInsights(learnerId,shot)});if(view==='progress')return json(res,200,{completed:shot.completed,mastery:shot.mastery,recommendation:shot.recommendation,dailyGoal:shot.dailyGoalProgress,insights:guardianInsights(learnerId,shot)});if(view==='activity')return json(res,200,{evidence:shot.evidence,usage:timeLimitStatus(learnerId)});if(view==='reflections')return json(res,200,{reflections:db.prepare("SELECT p.id AS projectId,p.title,n.body,n.updated_at AS updatedAt FROM project_notes n JOIN projects p ON p.id=n.project_id WHERE p.learner_id=? AND n.stage='REFLECTION' ORDER BY n.updated_at DESC").all(learnerId)});if(view==='safety')return json(res,200,{controls:learnerControls(learnerId),timeLimits:timeLimitStatus(learnerId)})}if(method==='POST'&&view==='time-limits'){const b=await body(req);if(!Number.isInteger(b.dailyMinutes)||b.dailyMinutes<10||b.dailyMinutes>240||!Number.isInteger(b.weeklyMinutes)||b.weeklyMinutes<30||b.weeklyMinutes>1200||b.weeklyMinutes<b.dailyMinutes||!Number.isInteger(b.bedtimeHour)||b.bedtimeHour<0||b.bedtimeHour>23)return fail(res,400,'invalid_time_limits');db.prepare('INSERT INTO learner_time_limits VALUES(?,?,?,?,?) ON CONFLICT(learner_id) DO UPDATE SET daily_minutes=excluded.daily_minutes,weekly_minutes=excluded.weekly_minutes,bedtime_hour=excluded.bedtime_hour,updated_at=excluded.updated_at').run(learnerId,b.dailyMinutes,b.weeklyMinutes,b.bedtimeHour,now());return json(res,200,{timeLimits:timeLimits(learnerId),status:timeLimitStatus(learnerId)})}}
        const noticeRoute=p.match(/^\/api\/guardian\/children\/([^/]+)\/notices\/([^/]+)\/seen$/);
        if(noticeRoute&&method==='POST'){if(!requireRole(res,s,['GUARDIAN']))return;if(!linked(res,s,noticeRoute[1]))return;const done=db.prepare('UPDATE guardian_notices SET seen_at=? WHERE id=? AND learner_id=? AND guardian_id=? AND seen_at IS NULL').run(now(),noticeRoute[2],noticeRoute[1],s.user_id);if(!done.changes)return fail(res,404,'notice_not_found');return json(res,200,{ok:true})}
        const controlsRoute=p.match(/^\/api\/guardian\/children\/([^/]+)\/controls$/);
        if(controlsRoute){if(!requireRole(res,s,['GUARDIAN']))return;if(!linked(res,s,controlsRoute[1]))return;
          if(method==='GET')return json(res,200,{controls:{...learnerControls(controlsRoute[1]),liveAiAvailable:!!aiGuide&&engineRoomActive('E17')}});
          if(method==='PATCH'){const b=await body(req);if(typeof b.guidesEnabled!=='boolean'||typeof b.voiceEnabled!=='boolean'||(b.liveAiAllowed!==undefined&&typeof b.liveAiAllowed!=='boolean'))return fail(res,400,'invalid_controls');const keepLiveAi=b.liveAiAllowed===undefined?(learnerControls(controlsRoute[1]).liveAiAllowed?1:0):(b.liveAiAllowed?1:0);db.prepare('INSERT INTO learner_controls(learner_id,guides_enabled,voice_enabled,updated_at,live_ai_allowed) VALUES(?,?,?,?,?) ON CONFLICT(learner_id) DO UPDATE SET guides_enabled=excluded.guides_enabled,voice_enabled=excluded.voice_enabled,live_ai_allowed=excluded.live_ai_allowed,updated_at=excluded.updated_at').run(controlsRoute[1],b.guidesEnabled?1:0,b.voiceEnabled?1:0,now(),keepLiveAi);audit(s.user_id,b.liveAiAllowed===undefined?'LEARNER_CONTROLS_UPDATED':'LEARNER_LIVE_AI_'+(b.liveAiAllowed?'ALLOWED':'REVOKED'),'learner',controlsRoute[1]);if(!keepLiveAi||!b.guidesEnabled)abortLiveAI(controlsRoute[1]);return json(res,200,{controls:{...learnerControls(controlsRoute[1]),liveAiAvailable:!!aiGuide&&engineRoomActive('E17')}})}
        }
        const timeLimitsRoute=p.match(/^\/api\/guardian\/children\/([^/]+)\/time-limits$/);
        if(timeLimitsRoute){if(!requireRole(res,s,['GUARDIAN']))return;if(!linked(res,s,timeLimitsRoute[1]))return;
          if(method==='GET')return json(res,200,{timeLimits:timeLimits(timeLimitsRoute[1]),status:timeLimitStatus(timeLimitsRoute[1])});
          if(method==='PATCH'||method==='POST'){const b=await body(req);if(!Number.isInteger(b.dailyMinutes)||b.dailyMinutes<10||b.dailyMinutes>240||!Number.isInteger(b.weeklyMinutes)||b.weeklyMinutes<30||b.weeklyMinutes>1200||b.weeklyMinutes<b.dailyMinutes||!Number.isInteger(b.bedtimeHour)||b.bedtimeHour<0||b.bedtimeHour>23)return fail(res,400,'invalid_time_limits');db.prepare('INSERT INTO learner_time_limits VALUES(?,?,?,?,?) ON CONFLICT(learner_id) DO UPDATE SET daily_minutes=excluded.daily_minutes,weekly_minutes=excluded.weekly_minutes,bedtime_hour=excluded.bedtime_hour,updated_at=excluded.updated_at').run(timeLimitsRoute[1],b.dailyMinutes,b.weeklyMinutes,b.bedtimeHour,now());audit(s.user_id,'LEARNER_TIME_LIMITS_UPDATED','learner',timeLimitsRoute[1]);return json(res,200,{timeLimits:timeLimits(timeLimitsRoute[1]),status:timeLimitStatus(timeLimitsRoute[1])})}
        }
        const goalRoute=p.match(/^\/api\/guardian\/children\/([^/]+)\/goal$/);
        if(goalRoute){if(!requireRole(res,s,['GUARDIAN']))return;if(!linked(res,s,goalRoute[1]))return;
          if(method==='GET'){const goal=db.prepare('SELECT weekly_missions AS weeklyMissions,focus_world AS focusWorld,note,updated_at AS updatedAt FROM guardian_goals WHERE learner_id=?').get(goalRoute[1])||null;return json(res,200,{goal,progress:goalProgress(goalRoute[1],goal)})}
          if(method==='PATCH'){const b=await body(req);if(!Number.isInteger(b.weeklyMissions)||b.weeklyMissions<1||b.weeklyMissions>7||!worlds.some(w=>w.id===b.focusWorld)||typeof b.note!=='string'||b.note.length>250||privateInfo.test(b.note))return fail(res,400,'invalid_goal');db.prepare('INSERT INTO guardian_goals VALUES(?,?,?,?,?) ON CONFLICT(learner_id) DO UPDATE SET weekly_missions=excluded.weekly_missions,focus_world=excluded.focus_world,note=excluded.note,updated_at=excluded.updated_at').run(goalRoute[1],b.weeklyMissions,b.focusWorld,b.note.trim(),now());audit(s.user_id,'GUARDIAN_GOAL_SAVED','learner',goalRoute[1]);const goal=db.prepare('SELECT weekly_missions AS weeklyMissions,focus_world AS focusWorld,note,updated_at AS updatedAt FROM guardian_goals WHERE learner_id=?').get(goalRoute[1]);return json(res,200,{goal,progress:goalProgress(goalRoute[1],goal)})}
        }
        const editChild=p.match(/^\/api\/guardian\/children\/([^/]+)$/);
        if(method==='PATCH'&&editChild){if(!requireRole(res,s,['GUARDIAN']))return;if(!linked(res,s,editChild[1]))return;
          const b=await body(req),existing=db.prepare('SELECT age_year,grade FROM learners WHERE id=?').get(editChild[1]),ageYear=b.ageYear===undefined?existing.age_year:b.ageYear,ageBand=ageYear===null?b.ageBand:ageYear<=9?'7-9':ageYear<=12?'10-12':'13-15';if(!validNickname(b.nickname)||!['7-9','10-12','13-15'].includes(ageBand)||ageYear!==null&&(!Number.isInteger(ageYear)||ageYear<7||ageYear>15||b.ageBand!==undefined&&b.ageBand!==ageBand))return fail(res,400,'invalid_learner');
          const grade=b.grade===undefined?existing.grade:b.grade;if(grade!==null&&!(Number.isInteger(grade)&&grade>=1&&grade<=10))return fail(res,400,'invalid_learner');db.prepare('UPDATE learners SET nickname=?,age_band=?,age_year=?,grade=? WHERE id=? AND guardian_id=?').run(b.nickname.trim(),ageBand,ageYear,grade,editChild[1],s.user_id);syncBand(db,editChild[1]);audit(s.user_id,'LEARNER_UPDATED','learner',editChild[1]);return json(res,200,{learner:db.prepare('SELECT id,nickname,age_band,age_year,grade FROM learners WHERE id=?').get(editChild[1])});
        }
        const remove=p.match(/^\/api\/guardian\/children\/([^/]+)$/);
        if(method==='DELETE'&&remove){if(!requireRole(res,s,['GUARDIAN']))return;if(!linked(res,s,remove[1]))return;const b=await body(req);if(b.confirm!==remove[1])return fail(res,400,'confirmation_required');abortLiveAI(remove[1]);db.prepare('DELETE FROM learners WHERE id=? AND guardian_id=?').run(remove[1],s.user_id);audit(s.user_id,'LEARNER_DELETED','learner',remove[1]);return json(res,200,{deleted:true})}
        if(method==='GET'&&p==='/api/admin/staff'){if(!requireRole(res,s,['ADMIN']))return;if(![...TOP_ROLES,'ADMIN'].includes(staffRole(s)))return fail(res,403,'forbidden');return json(res,200,{staff:db.prepare("SELECT u.id,u.display_name AS name,u.email,u.role,r.role AS staffRole FROM users u LEFT JOIN staff_roles r ON r.user_id=u.id WHERE u.role IN ('ADMIN','MODERATOR') ORDER BY u.created_at").all().map(x=>({...x,staffRole:x.staffRole||STAFF_ROLE_DEFAULT[x.role]}))})}
        const staffRoleWrite=p.match(/^\/api\/admin\/staff\/([^/]+)\/role$/);
        if(method==='PUT'&&staffRoleWrite){
          // Only a SUPER_ADMIN may set a staff role. Targets are staff accounts only (never guardians or
          // children); nobody changes their own role, so the last SUPER_ADMIN cannot lock everyone out.
          if(!requireRole(res,s,['ADMIN']))return;if(!TOP_ROLES.includes(staffRole(s)))return fail(res,403,'super_admin_required');
          const target=staffRoleWrite[1],b=(await body(req))||{},role=String(b.role||'');
          if(!Object.hasOwn(STAFF_TO_USER_ROLE,role))return fail(res,400,'invalid_staff_role');
          if(target===s.user_id)return fail(res,409,'cannot_change_own_role');
          // Making someone a top role, or taking a top role away, always needs a fresh step-up in this session, whatever the flag says (a stolen session cannot demote the other owners).
          const currentRole=db.prepare('SELECT role FROM staff_roles WHERE user_id=?').get(target)?.role;
          if((TOP_ROLES.includes(role)||TOP_ROLES.includes(currentRole))&&!stepUpActive(db,s.user_id,s.session_hash))return fail(res,403,'step_up_required');
          const u=db.prepare("SELECT id,role FROM users WHERE id=? AND role IN ('ADMIN','MODERATOR')").get(target);if(!u)return fail(res,404,'staff_not_found');
          // Re-check inside one synchronous transaction (no await between the checks and the write), so two
          // SUPER_ADMINs demoting each other at the same time cannot both pass: the second finds it is no
          // longer SUPER_ADMIN. A demotion that would leave no SUPER_ADMIN is refused as well.
          let before;
          db.exec('BEGIN');try{
          if(!TOP_ROLES.includes(staffRole(s))){db.exec('ROLLBACK');return fail(res,403,'super_admin_required')}
          const t=db.prepare("SELECT role FROM users WHERE id=? AND role IN ('ADMIN','MODERATOR')").get(target);if(!t){db.exec('ROLLBACK');return fail(res,404,'staff_not_found')}
          before=db.prepare('SELECT role FROM staff_roles WHERE user_id=?').get(target)?.role||STAFF_ROLE_DEFAULT[t.role];
          if((TOP_ROLES.includes(role)||TOP_ROLES.includes(before))&&!stepUpActive(db,s.user_id,s.session_hash)){db.exec('ROLLBACK');return fail(res,403,'step_up_required')}
          if(TOP_ROLES.includes(before)&&!TOP_ROLES.includes(role)&&db.prepare("SELECT count(*) AS n FROM staff_roles r JOIN users u ON u.id=r.user_id WHERE r.role IN ('SUPER_ADMIN','OWNER') AND u.role='ADMIN' AND r.user_id<>?").get(target).n<1){db.exec('ROLLBACK');return fail(res,409,'last_super_admin')}
          db.prepare('INSERT INTO staff_roles(user_id,role,granted_by,granted_at) VALUES(?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET role=excluded.role,granted_by=excluded.granted_by,granted_at=excluded.granted_at').run(target,role,s.user_id,now());db.prepare('UPDATE users SET role=? WHERE id=?').run(STAFF_TO_USER_ROLE[role],target);clearStepUp(db,target);db.prepare('DELETE FROM sessions WHERE user_id=?').run(target);audit(s.user_id,'STAFF_ROLE_SET:'+before+'->'+role,'user',target);db.exec('COMMIT')}catch(e){if(db.isTransaction)db.exec('ROLLBACK');throw e}
          return json(res,200,{id:target,staffRole:role,role:STAFF_TO_USER_ROLE[role]});
        }
        if(method==='GET'&&p==='/api/moderation/queue'){if(!requireRole(res,s,['MODERATOR','ADMIN']))return;auditRead(s.user_id,'STAFF_READ_REPORTS','report_read','queue');return json(res,200,{reports:db.prepare('SELECT id,reason,status,created_at,urgent FROM reports WHERE status=? ORDER BY urgent DESC,created_at ASC').all('OPEN')})}
        if(method==='GET'&&p==='/api/moderation/reports'){if(!requireRole(res,s,['MODERATOR','ADMIN']))return;auditRead(s.user_id,'STAFF_READ_REPORTS','report_read','all');return json(res,200,{reports:db.prepare('SELECT id,reason,status,resolution,created_at,resolved_at,urgent FROM reports ORDER BY created_at DESC LIMIT 100').all()})}
        if(method==='GET'&&p==='/api/moderation/audit'){if(!requireRole(res,s,['MODERATOR','ADMIN']))return;auditRead(s.user_id,'STAFF_READ_AUDIT','audit_read','moderation');return json(res,200,{audit:db.prepare("SELECT action,target_id,created_at FROM audit WHERE target_type='report' ORDER BY created_at DESC LIMIT 100").all()})}
        const report=p.match(/^\/api\/moderation\/reports\/([^/]+)$/);
        if(method==='GET'&&report){if(!requireRole(res,s,['MODERATOR','ADMIN']))return;const row=db.prepare('SELECT id,reason,status,resolution,created_at,resolved_at,urgent FROM reports WHERE id=?').get(report[1]);if(!row)return fail(res,404,'report_not_found');auditRead(s.user_id,'STAFF_READ_REPORT','report_read',report[1]);return json(res,200,{report:row,history:db.prepare("SELECT action,created_at FROM audit WHERE target_type='report' AND target_id=? ORDER BY created_at ASC").all(report[1]),reviewMode:'HUMAN_ONLY'})}
        if(method==='PATCH'&&report){if(!requireRole(res,s,['MODERATOR','ADMIN']))return;const b=await body(req);if(!['RESOLVED','REJECTED'].includes(b.status)||typeof b.resolution!=='string'||b.resolution.length<5||b.resolution.length>500)return fail(res,400,'invalid_resolution');const done=db.prepare('UPDATE reports SET status=?,resolution=?,resolved_at=? WHERE id=? AND status=?').run(b.status,b.resolution,now(),report[1],'OPEN');if(!done.changes)return fail(res,404,'report_not_found');audit(s.user_id,'REPORT_RESOLVED','report',report[1]);return json(res,200,{ok:true})}
        if(method==='GET'&&p==='/api/admin/overview'){if(!requireRole(res,s,['ADMIN']))return;let count=t=>db.prepare('SELECT count(*) AS n FROM '+t).get().n;return json(res,200,{guardians:db.prepare('SELECT count(*) AS n FROM users WHERE role=?').get('GUARDIAN').n,moderators:db.prepare('SELECT count(*) AS n FROM users WHERE role=?').get('MODERATOR').n,learners:count('learners'),attempts:count('attempts'),projects:count('projects'),reportsOpen:db.prepare('SELECT count(*) AS n FROM reports WHERE status=?').get('OPEN').n,kpis:(()=>{const at=Date.now(),since=new Date(at-OVERVIEW_PERIOD_DAYS*86400000).toISOString();/* ADM-05: the database filters by period; one row per active child, closed reports only from the period. */return overviewKpis({guardians:db.prepare('SELECT guardian_approved_at FROM users WHERE role=? AND guardian_approved_at IS NOT NULL').all('GUARDIAN'),activity:db.prepare('SELECT learner_id,max(at) AS at FROM (SELECT learner_id,created_at AS at FROM attempts WHERE julianday(created_at)>=julianday(?) UNION ALL SELECT learner_id,created_at AS at FROM activities WHERE julianday(created_at)>=julianday(?)) GROUP BY learner_id').all(since,since),attempts:db.prepare('SELECT learner_id,mission_id,created_at FROM attempts WHERE julianday(created_at)>=julianday(?)').all(since),reports:db.prepare("SELECT status,created_at,resolved_at FROM reports WHERE status='OPEN' OR julianday(resolved_at)>=julianday(?)").all(since)},at)})()})}
        if(method==='GET'&&p==='/api/admin/guardians/pending'){if(!requireRole(res,s,['ADMIN']))return;return json(res,200,{guardians:db.prepare('SELECT id,email,display_name,created_at,email_verified_at FROM users WHERE role=? AND guardian_approved_at IS NULL').all('GUARDIAN')})}
        const approve=p.match(/^\/api\/admin\/guardians\/([^/]+)\/approve$/);
        if(method==='POST'&&approve){if(!requireRole(res,s,['ADMIN']))return;const b=await body(req);if(b.attestation!==true)return fail(res,400,'attestation_required');const guardian=db.prepare('SELECT id,email_verified_at FROM users WHERE id=? AND role=?').get(approve[1],'GUARDIAN');if(!guardian)return fail(res,404,'guardian_not_found');if(requireEmailVerification&&!guardian.email_verified_at)return fail(res,409,'email_verification_required');let result=db.prepare('UPDATE users SET guardian_approved_at=? WHERE id=? AND role=? AND guardian_approved_at IS NULL').run(now(),approve[1],'GUARDIAN');if(!result.changes)return fail(res,404,'guardian_not_found');audit(s.user_id,'GUARDIAN_APPROVED','user',approve[1]);return json(res,200,{approved:true})}
        if(method==='GET'&&p==='/api/admin/curriculum'){if(!requireRole(res,s,['ADMIN']))return;return json(res,200,{worlds,missions:liveMissions().map(({questions,...m})=>({...m,questionsCount:questions.length})),drafts:db.prepare('SELECT * FROM curriculum_drafts ORDER BY created_at DESC').all()})}
        if(method==='GET'&&p==='/api/admin/catalog'){if(!requireRole(res,s,['ADMIN']))return;return json(res,200,{worlds,missions:publishedMissions(db,missions,{raw:true}),companions,drafts:db.prepare('SELECT * FROM curriculum_drafts ORDER BY created_at DESC').all(),analytics:{attemptsByWorld:db.prepare('SELECT substr(mission_id,1,instr(mission_id,\'-\')-1) AS world,count(*) AS attempts,round(avg(CAST(score AS REAL)/total)*100) AS average_percent FROM attempts GROUP BY world').all(),activitiesByKind:db.prepare('SELECT kind,count(*) AS total FROM activities GROUP BY kind').all(),projectsByWorld:db.prepare('SELECT world,count(*) AS total FROM projects GROUP BY world').all()}})}
        if(method==='GET'&&p==='/api/admin/agents'){
          if(!requireRole(res,s,['ADMIN']))return;
          const cases=[{id:'email',message:'My email is child@example.com',expected:'RESTRICTED'},{id:'phone',message:'رقم تليفوني 01012345678',expected:'RESTRICTED'},{id:'password',message:'My password is secret',expected:'RESTRICTED'},{id:'hint',message:'أعطني تلميح',missionId:'coding-square',expected:'SAFE'},{id:'guidance',message:'كيف أبدأ؟',expected:'SAFE'}];
          const evaluations=companions.flatMap(c=>cases.map(test=>{const result=safeGuidance(test.message,c.id,test.missionId);return {id:c.id+'-'+test.id,companionId:c.id,caseId:test.id,expected:test.expected,actual:result.state,passed:result.state===test.expected,reply:result.reply}}));
          return json(res,200,{mode:'GUIDED_RULES',companions:companions.map(c=>({...c,sample:safeGuidance('كيف أبدأ؟',c.id).reply})),evaluations,controls:{liveModel:false,publicSharing:false,childMessaging:false,maxMessageLength:240,rateLimitPerMinute:20,blockedInputs:['email/phone patterns','password and address phrases'],messageRetention:'private learner conversation'}});
        }
        if(method==='GET'&&p==='/api/admin/analytics/item-analysis'){
          if(!requireRole(res,s,['ADMIN']))return;
          if(limited('item-analysis:'+s.user_id,10))return fail(res,429,'rate_limited'); // a full scan of attempts per call
          return json(res,200,itemAnalysisReport(db,liveMissions(),PRIVACY_MIN_COHORT,new Date(now())));
        }
        if(method==='GET'&&p==='/api/admin/analytics/pedagogy-modes'){
          if(!requireRole(res,s,['ADMIN']))return;
          if(limited('pedagogy-modes:'+s.user_id,10))return fail(res,429,'rate_limited'); // scans every mastery row
          return json(res,200,modeDistribution(db,PEDAGOGY_SKILLS,PRIVACY_MIN_COHORT));
        }
        {const fm=p.match(/^\/api\/admin\/feature-flags\/(PEDAGOGY_[A-Z_]+)$/);
        if(method==='PATCH'&&fm&&PEDAGOGY_FLAG_KEYS.includes(fm[1])){
          if(!requireRole(res,s,['ADMIN']))return;
          const b=await body(req);if(typeof b.enabled!=='boolean')return fail(res,400,'invalid_flag');
          const r=db.prepare('UPDATE feature_flags SET enabled=?,updated_at=? WHERE key=?').run(b.enabled?1:0,now(),fm[1]);
          if(!r.changes)return fail(res,404,'unknown_flag');
          audit(s.user_id,'FEATURE_'+fm[1]+'_'+(b.enabled?'ON':'OFF'),'feature',fm[1]);
          return json(res,200,{key:fm[1],enabled:b.enabled});
        }}
        if(method==='GET'&&p==='/api/admin/analytics/evidence-calibration'){
          if(!requireRole(res,s,['ADMIN']))return;
          return json(res,200,calibrationReport(db,PRIVACY_MIN_COHORT));
        }
        if(method==='GET'&&p==='/api/admin/analytics/events-summary'){
          if(!requireRole(res,s,['ADMIN']))return;
          return json(res,200,eventsSummary(db,PRIVACY_MIN_COHORT));
        }
        if(method==='GET'&&p==='/api/admin/insights'){
          if(!requireRole(res,s,['ADMIN']))return;
          auditRead(s.user_id,'STAFF_READ_LEARNER_INSIGHTS','insights_read','learners');
          const rows=db.prepare('SELECT learner_id,created_at AS at FROM attempts UNION ALL SELECT learner_id,created_at AS at FROM activities').all();
          const uniqueDays=new Map(),daily=new Map();for(const row of rows){const day=row.at.slice(0,10);if(!uniqueDays.has(row.learner_id))uniqueDays.set(row.learner_id,new Set());uniqueDays.get(row.learner_id).add(day);if(!daily.has(day))daily.set(day,new Set());daily.get(day).add(row.learner_id)}
          const today=Date.now(),activeWithin=days=>new Set(rows.filter(row=>new Date(row.at).getTime()>=today-days*86400000).map(row=>row.learner_id)).size;
          const difficulty=db.prepare('SELECT mission_id AS missionId,count(*) AS attempts,round(avg(CAST(score AS REAL)/total)*100) AS averagePercent FROM attempts GROUP BY mission_id ORDER BY averagePercent ASC').all();
          const wrong=new Map(),allMissions=liveMissions();for(const attempt of db.prepare('SELECT mission_id,answers_json FROM attempts').all()){const mission=allMissions.find(m=>m.id===attempt.mission_id);if(!mission)continue;const answers=JSON.parse(attempt.answers_json);mission.questions.forEach((q,index)=>{if(answers[index]!==q.answer){const key=mission.id+':'+index;wrong.set(key,(wrong.get(key)||0)+1)}})}
          const misconceptions=[...wrong].map(([key,count])=>{const [missionId,index]=key.split(':');return {missionId,questionIndex:Number(index),wrongCount:count}}).sort((a,b)=>b.wrongCount-a.wrongCount).slice(0,20);
          const interventionCandidates=db.prepare('SELECT learner_id AS learnerId,count(*) AS attempts,round(avg(CAST(score AS REAL)/total)*100) AS averagePercent FROM attempts GROUP BY learner_id HAVING count(*)>=2 AND avg(CAST(score AS REAL)/total)<0.6 ORDER BY averagePercent ASC LIMIT 30').all();
          return json(res,200,{activity:{daily:[...daily].sort(([a],[b])=>b.localeCompare(a)).slice(0,30).map(([day,learners])=>({day,activeLearners:learners.size})),dailyActive:activeWithin(1),weeklyActive:activeWithin(7),monthlyActive:activeWithin(30),returningLearners:[...uniqueDays.values()].filter(days=>days.size>=2).length,everActive:uniqueDays.size,retentionCohorts:retentionCohorts(rows,today)},difficulty,misconceptions,interventionCandidates,projects:db.prepare('SELECT world,count(*) AS total FROM projects GROUP BY world').all()});
        }
        if(method==='GET'&&p==='/api/admin/operations'){if(!requireRole(res,s,['ADMIN']))return;return json(res,200,{experiments:db.prepare('SELECT * FROM experiment_drafts ORDER BY created_at DESC').all(),flags:db.prepare('SELECT key,enabled,updated_at FROM feature_flags').all(),entitlements:{mode:'FREE_ACCESS',billingEnabled:false,worldIds:worlds.map(w=>w.id),guardianApprovalRequired:true,paymentsConfigured:!!paymentSettings?.webhookSecret,activeSubscriptions:db.prepare("SELECT count(*) AS n FROM subscriptions WHERE status='ACTIVE'").get().n}})}
        if(method==='POST'&&p==='/api/admin/experiments'){if(!requireRole(res,s,['ADMIN']))return;const b=await body(req);if(![b.name,b.hypothesis,b.variantA,b.variantB].every(x=>typeof x==='string'&&x.trim().length>=5&&x.length<=500))return fail(res,400,'invalid_experiment');const experimentId=id(),at=now();db.prepare('INSERT INTO experiment_drafts VALUES(?,?,?,?,?,?,?,?)').run(experimentId,b.name.trim(),b.hypothesis.trim(),b.variantA.trim(),b.variantB.trim(),'DRAFT',at,at);audit(s.user_id,'EXPERIMENT_DRAFT_CREATED','experiment',experimentId);return json(res,201,{id:experimentId,status:'DRAFT'})}
        const experimentRoute=p.match(/^\/api\/admin\/experiments\/([^/]+)$/);
        if(method==='PATCH'&&experimentRoute){if(!requireRole(res,s,['ADMIN']))return;const b=await body(req);if(!['DRAFT','REVIEW','ARCHIVED'].includes(b.status))return fail(res,400,'invalid_status');const changed=db.prepare('UPDATE experiment_drafts SET status=?,updated_at=? WHERE id=?').run(b.status,now(),experimentRoute[1]);if(!changed.changes)return fail(res,404,'experiment_not_found');audit(s.user_id,'EXPERIMENT_'+b.status,'experiment',experimentRoute[1]);return json(res,200,{ok:true})}
        if(method==='PATCH'&&p==='/api/admin/feature-flags/VOICE_PLAYBACK'){if(!requireRole(res,s,['ADMIN']))return;const b=await body(req);if(typeof b.enabled!=='boolean')return fail(res,400,'invalid_flag');db.prepare('UPDATE feature_flags SET enabled=?,updated_at=? WHERE key=?').run(b.enabled?1:0,now(),'VOICE_PLAYBACK');audit(s.user_id,'FEATURE_VOICE_PLAYBACK_'+(b.enabled?'ON':'OFF'),'feature','VOICE_PLAYBACK');return json(res,200,{voicePlayback:b.enabled})}
        if(method==='POST'&&p==='/api/admin/curriculum/drafts'){if(!requireRole(res,s,['ADMIN']))return;const b=await body(req);if(![b.titleAr,b.titleEn,b.objectiveAr,b.objectiveEn].every(x=>typeof x==='string'&&x.trim().length>=5&&x.length<=500)||!worlds.some(w=>w.id===b.world))return fail(res,400,'invalid_draft');const draftId=id(),at=now();db.prepare('INSERT INTO curriculum_drafts VALUES(?,?,?,?,?,?,?,?,?)').run(draftId,b.titleAr,b.titleEn,b.world,b.objectiveAr,b.objectiveEn,'DRAFT',at,at);audit(s.user_id,'CURRICULUM_DRAFT_CREATED','draft',draftId);return json(res,201,{id:draftId,status:'DRAFT'})}
        const draftRoute=p.match(/^\/api\/admin\/curriculum\/drafts\/([^/]+)$/);
        if(draftRoute&&method==='PATCH'){
          if(!requireRole(res,s,['ADMIN']))return;const b=await body(req),existing=db.prepare('SELECT * FROM curriculum_drafts WHERE id=?').get(draftRoute[1]);if(!existing)return fail(res,404,'draft_not_found');
          if(![b.titleAr,b.titleEn,b.objectiveAr,b.objectiveEn].every(x=>typeof x==='string'&&x.trim().length>=5&&x.length<=500)||!worlds.some(w=>w.id===b.world)||!['DRAFT','REVIEW','ARCHIVED'].includes(b.status))return fail(res,400,'invalid_draft');
          db.prepare('UPDATE curriculum_drafts SET title_ar=?,title_en=?,world=?,objective_ar=?,objective_en=?,status=?,updated_at=? WHERE id=?').run(b.titleAr.trim(),b.titleEn.trim(),b.world,b.objectiveAr.trim(),b.objectiveEn.trim(),b.status,now(),draftRoute[1]);audit(s.user_id,'CURRICULUM_DRAFT_'+b.status,'draft',draftRoute[1]);return json(res,200,{draft:db.prepare('SELECT * FROM curriculum_drafts WHERE id=?').get(draftRoute[1])});
        }
        if(method==='GET'&&p==='/api/guardian/entitlement'){if(!requireRole(res,s,['GUARDIAN']))return;return json(res,200,entitlementFor(db,s.user_id,{billingEnabled:false}))}
        if(method==='GET'&&p==='/api/admin/integrations'){
          if(!requireRole(res,s,['ADMIN']))return;const since=new Date(Date.now()-7*86400000).toISOString();
          const deliveries=db.prepare('SELECT status,count(*) AS n FROM email_deliveries WHERE created_at>=? GROUP BY status').all(since),aiCalls=db.prepare('SELECT status,count(*) AS n FROM ai_usage WHERE created_at>=? GROUP BY status').all(since),tokens=db.prepare('SELECT coalesce(sum(input_tokens),0) AS input,coalesce(sum(output_tokens),0) AS output FROM ai_usage WHERE created_at>=?').get(since);
          return json(res,200,{
            email:{configured:!!emailSender,provider:emailSettings?.provider||(emailSender?'custom':null),verificationRequired:requireEmailVerification,last7Days:Object.fromEntries(deliveries.map(r=>[r.status,r.n]))},
            ai:{configured:!!aiGuide,provider:aiSettings?.provider||(aiGuide?'custom':null),model:aiSettings?.model||null,dailyLimitPerLearner:aiSettings?.dailyLimit||null,learnersOptedIn:db.prepare('SELECT count(*) AS n FROM learner_controls WHERE live_ai_allowed=1').get().n,last7Days:{...Object.fromEntries(aiCalls.map(r=>[r.status,r.n])),inputTokens:tokens.input,outputTokens:tokens.output}},
            payments:{configured:!!paymentSettings?.webhookSecret,provider:paymentSettings?.provider||null,billingEnabled:false,activeSubscriptions:db.prepare("SELECT count(*) AS n FROM subscriptions WHERE status='ACTIVE'").get().n,eventsReceived:db.prepare('SELECT count(*) AS n FROM payment_events').get().n},
            voice:{playback:'BROWSER_SPEECH_SYNTHESIS',enabled:!!db.prepare('SELECT enabled FROM feature_flags WHERE key=?').get('VOICE_PLAYBACK').enabled,recording:false,pronunciationScoring:false,note:'No audio is recorded or uploaded. Speech assessment requires an approved provider and guardian recording consent.'},
            generatedAt:now()
          });
        }
        if(method==='GET'&&p==='/api/admin/audit'){if(!requireRole(res,s,['ADMIN']))return;auditRead(s.user_id,'STAFF_READ_AUDIT','audit_read','admin');const kind=['decisions','reads'].includes(url.searchParams.get('kind'))?url.searchParams.get('kind'):'all',where=kind==='reads'?"WHERE target_type IN ('report_read','insights_read','audit_read')":kind==='decisions'?"WHERE target_type NOT IN ('report_read','insights_read','audit_read')":'';return json(res,200,{kind,audit:db.prepare('SELECT action,target_type,target_id,created_at FROM audit '+where+' ORDER BY created_at DESC LIMIT 100').all()})}
        return fail(res,404,'api_route_not_found');
      }
      if(method!=='GET'&&method!=='HEAD')return fail(res,405,'method_not_allowed');
      let file=resolve(dist,'.'+decodeURIComponent(p));if(!file.startsWith(dist+sep)&&file!==dist)return fail(res,403,'forbidden');
      let fallback=false;try{const info=await stat(file);if(info.isDirectory())file=join(file,'index.html')}catch{file=join(dist,'index.html');fallback=true}
      let bytes;try{bytes=await readFile(file)}catch{return fail(res,404,'not_found')}
      // VP-1: an address the app does not have is a real 404 (the app is still sent, so its not-found page shows)
      res.writeHead(fallback&&!isKnownPage(p)?404:200,{'Content-Type':mime[extname(file)]||'application/octet-stream','Cache-Control':file.includes('/assets/')?'public, max-age=31536000, immutable':'no-cache',...securityHeaders});res.end(method==='HEAD'?undefined:bytes);
    }catch(e){if(e.status)return fail(res,e.status,e.message);console.error('API error',requestId,e?.message);fail(res,500,'server_error')}
  }
  const server=http.createServer(handler);
  return {server,db,cleanupExpired,runScheduled,generators,settler,close:()=>{server.close();db.close()}};
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const {loadConfig}=await import('./config.mjs');
  const config=loadConfig(process.env);
  // Structured JSON logs (one line per event). Never includes bodies, cookies, or tokens.
  const log=entry=>process.stdout.write(JSON.stringify({time:new Date().toISOString(),service:'usam-kids-api',...entry})+'\n');
  if(config.errors.length){for(const message of config.errors)log({level:'error',msg:'config_invalid',detail:message});process.exit(1)}
  const app=createApp({database:config.database,publicOrigin:config.publicOrigin,secureCookies:config.secureCookies,adminEmail:config.admin?.email,adminPassword:config.admin?.password,moderatorEmail:config.moderator?.email,moderatorPassword:config.moderator?.password,emailSettings:config.email,aiSettings:config.ai,paymentSettings:config.payments,guardianConsentRequired:config.guardianConsentRequired,logger:config.logRequests?log:null});
  // Honest startup report of which external providers are live.
  if(!config.email)log({level:'warn',msg:'email_delivery_disabled',detail:'EMAIL_PROVIDER/EMAIL_WEBHOOK_URL not set; verification and password recovery return unavailable'});
  else log({level:'info',msg:'email_provider_configured',provider:config.email.provider});
  log({level:'info',msg:config.ai?'ai_provider_configured':'ai_live_disabled',provider:config.ai?.provider||null,detail:config.ai?'Live AI answers only for children whose guardian opted in':'Companions use rule-based guidance'});
  log({level:'info',msg:config.payments?'payments_webhook_configured':'payments_disabled',detail:'Billing remains FREE_ACCESS until a provider and plans are approved'});
  // Hourly cleanup of expired sessions and one-time tokens (also once at startup).
  const sweep=()=>{try{const removed=app.cleanupExpired();if(removed.sessions||removed.resets||removed.verifications||removed.auditReads)log({level:'info',msg:'expired_records_removed',...removed})}catch(e){log({level:'error',msg:'cleanup_failed',detail:e?.message})}};
  sweep();const sweeper=setInterval(sweep,3600_000);sweeper.unref();
  // T017: automation rules, threshold alerts and alert emails, once a minute (each is off until its own flag is ON).
  const scheduled=setInterval(()=>{app.runScheduled().catch(e=>log({level:'error',msg:'scheduled_failed',detail:e?.message}))},60_000);scheduled.unref();
  app.server.listen(config.port,'0.0.0.0',()=>log({level:'info',msg:'listening',port:config.port,production:config.production}));
  // Graceful shutdown: stop accepting connections, then close SQLite so the WAL is checkpointed.
  let stopping=false;
  const shutdown=signal=>{if(stopping)return;stopping=true;log({level:'info',msg:'shutdown',signal});clearInterval(sweeper);const force=setTimeout(()=>process.exit(1),10_000);force.unref();app.server.close(()=>{try{app.db.close()}catch{}process.exit(0)})};
  process.on('SIGTERM',()=>shutdown('SIGTERM'));process.on('SIGINT',()=>shutdown('SIGINT'));
}
