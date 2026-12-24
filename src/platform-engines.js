import {missions,worlds} from './data.js';
import {recommendNext,xpFromActivities,xpFromEvidence} from './engine.js';

const day=value=>new Date(value).toISOString().slice(0,10);

export function learningSignals({attempts=[],activities=[],completed={},projects=[],placement=null},now=new Date()){
  const recent=[...attempts,...activities].filter(x=>now-new Date(x.at)<=7*86400000);
  const scores=recent.filter(x=>Number(x.total)>0).map(x=>Number(x.score)/Number(x.total));
  const accuracy=scores.length?scores.reduce((a,b)=>a+b,0)/scores.length:null;
  const due=attempts.filter(x=>x.nextReviewAt&&new Date(x.nextReviewAt)<=now).length;
  const recommendation=recommendNext({attempts,completed,projects,placement},now);
  const difficulty=accuracy===null?'START':accuracy<.5?'SUPPORT':accuracy>.85?'CHALLENGE':'RIGHT_FIT';
  return {
    engagement:{activeDays:new Set(recent.map(x=>day(x.at))).size,recentEvidence:recent.length},
    cognitiveLoad:{state:due>=4?'HIGH':due>=2?'WATCH':'READY',dueReviews:due},
    interleavedPractice:attempts.filter(x=>x.nextReviewAt&&new Date(x.nextReviewAt)<=now).slice(0,5).map(x=>x.missionId),
    transferOpportunities:worlds.filter(w=>completed[missions.find(m=>m.world===w.id)?.id]&&!projects.some(p=>p.world===w.id)).map(w=>({worldId:w.id,type:'PROJECT'})),
    zpd:{difficulty,accuracy:accuracy===null?null:Math.round(accuracy*100)},
    recommendation,
    growthVelocity:{evidenceLast7Days:recent.length,activeDays:new Set(recent.map(x=>day(x.at))).size},
    shouldLevelUp:accuracy!==null&&accuracy>=.85&&scores.length>=3
  };
}

// T010: coins. Without a cap, the old rule: XP / 25. With a daily cap, the XP of dated activities is counted per UTC
// day and each day gives at most `dailyCoinCap` coins; XP with no date (missions and projects) keeps the old rule.
function coinsFor(xp,activities,dailyCoinCap){
  if(!Number.isFinite(dailyCoinCap))return Math.floor(xp/25);
  // the same-day XP rule works within one day, so the XP of each day's activities is exact on its own
  const byDay=new Map();
  for(const a of activities)if(a.at){const d=day(a.at);if(!byDay.has(d))byDay.set(d,[]);byDay.get(d).push(a)}
  let datedXp=0,coins=0;
  for(const list of byDay.values()){const v=xpFromActivities(list);datedXp+=v;coins+=Math.min(dailyCoinCap,Math.floor(v/25))}
  return coins+Math.floor(Math.max(0,xp-datedXp)/25);
}
/** XP of one finished v2 mission: the same as a perfect older mission of three questions. Finishing it again gives nothing more. */
export const MISSION_XP=30;
/** Days in a row with some learning. Today is not over, so yesterday still counts. `days`: 'YYYY-MM-DD' (UTC). */
export function streakFrom(days,now=new Date()){
  const active=new Set(days);let streak=0,cursor=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),now.getUTCDate()));
  if(!active.has(day(cursor)))cursor=new Date(cursor-86400000);
  while(active.has(day(cursor))){streak++;cursor=new Date(cursor-86400000)}
  return streak;
}
export function gamificationSummary({completed={},projects=[],activities=[],attempts=[],finishedMissions=[],learningDays=[]},now=new Date(),{dailyCoinCap=Infinity}={}){
  const xp=xpFromEvidence({completed,projects})+xpFromActivities(activities)+finishedMissions.length*MISSION_XP;
  const streak=streakFrom([...learningDays,...[...attempts,...activities].map(x=>day(x.at))],now);
  const completedCount=Object.keys(completed).length+finishedMissions.length,evidenceCount=attempts.length+activities.length+finishedMissions.length;
  const achievements=[
    {id:'first-step',earned:completedCount>=1,progress:Math.min(completedCount,1),target:1},
    {id:'world-walker',earned:completedCount>=5,progress:Math.min(completedCount,5),target:5},
    {id:'maker',earned:projects.length>=1,progress:Math.min(projects.length,1),target:1},
    {id:'evidence-builder',earned:evidenceCount>=10,progress:Math.min(evidenceCount,10),target:10}
  ];
  return {xp,level:Math.floor(xp/250)+1,nextLevelXp:(Math.floor(xp/250)+1)*250,streak,achievements,coins:coinsFor(xp,activities,dailyCoinCap)};
}

export function dailyGoalProgress(goal,evidence,now=new Date()){
  const today=day(now),count=new Set(evidence.filter(x=>day(x.at)===today).map(x=>x.missionId||x.id)).size,target=goal?.target||2;
  return {date:today,count,target,remaining:Math.max(0,target-count),met:count>=target};
}
