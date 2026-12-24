// The worlds a child learns in, in one place: the seven worlds of the curriculum, and Mira's studio (the older creative activities).
// `worlds` of data.js stays the list of the first five worlds: old missions, drafts and projects point to it.
import {worlds, masteryForWorld} from './data.js';

export const NEW_WORLDS = Object.freeze([
  {id: 'entrepreneurship', domain: 'ent', ar: 'سوق الأفكار', en: 'Idea Market', subjectAr: 'ريادة الأعمال والمال', subjectEn: 'Entrepreneurship and money', textAr: 'حوّل فكرة إلى خطة، واحسب التكلفة والسعر.', textEn: 'Turn an idea into a plan, and work out cost and price.', color: '#eec06c', dark: '#6b4708', companion: 'adam', scene: 'market'},
  {id: 'math', domain: 'math', ar: 'جزيرة الأرقام', en: 'Number Island', subjectAr: 'الرياضيات', subjectEn: 'Mathematics', textAr: 'افهم الأرقام والأشكال بخطوات تجربها بنفسك.', textEn: 'Understand numbers and shapes by trying each step.', color: '#9fc4ee', dark: '#23507f', companion: 'rex', scene: 'island'},
  {id: 'life', domain: 'life', ar: 'بيت الحياة', en: 'Life House', subjectAr: 'مهارات الحياة والرفاه', subjectEn: 'Life skills and wellbeing', textAr: 'خطط ليومك، وتعامل مع مشاعرك وأصحابك.', textEn: 'Plan your day, and handle feelings and friends.', color: '#9ed6c4', dark: '#1f5f4d', companion: 'zein', scene: 'house'},
]);

const DOMAIN = {ai: 'ai', coding: 'code', english: 'eng', thinking: 'ct'};
const old = id => ({...worlds.find(w => w.id === id), domain: DOMAIN[id]});

/** The seven worlds, in the order of the curriculum. */
export const curriculumWorlds = Object.freeze([old('ai'), old('coding'), old('english'), NEW_WORLDS[0], old('thinking'), NEW_WORLDS[1], NEW_WORLDS[2]]);
/** Mira's studio: stories, drawing and making. It has no levels. */
export const studio = Object.freeze({...worlds.find(w => w.id === 'creativity'), studio: true});
/** Every world that recorded work can belong to. */
export const allWorlds = Object.freeze([...curriculumWorlds, studio]);
export const worldById = id => allWorlds.find(w => w.id === id);
/** The world of an address: its id, or the short id of the curriculum (`code`, `eng`, `ent`, `ct`). */
export const worldOfPath = id => worldById(id) || curriculumWorlds.find(w => w.domain === id);
/** How far a child is in a world: inside the level they are in when the account knows it, else in the older missions. */
export function progressIn(worldId, state, tr) {
  const p = state.worldProgress?.[worldId];
  if (!p) { const old = masteryForWorld(worldId, state.completed); return {percent: old.percent || 0, text: old.total ? `${old.done}/${old.total} ${tr('مهمات مكتملة', 'missions complete')}` : ''}; }
  return {percent: Math.round(p.levelDone / p.levelTotal * 100), text: tr(`المستوى ${p.level}: ${p.levelDone} من ${p.levelTotal} مهمة`, `Level ${p.level}: ${p.levelDone} of ${p.levelTotal} missions`)};
}
/** Every finished mission of a child, older and new. */
export const finishedCount = state => Object.keys(state.completed || {}).length + (state.finishedMissions || []).length;
