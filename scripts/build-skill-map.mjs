// T003 (P-03) and T004 (P-32): builds server/content/skills.map.json, the map from every existing content item to skill ids,
// and server/content/curriculum/legacy-map.json, the same map with the level of each item (the level of its first skill).
// The content files are never edited. Hand-made items are listed here one by one; the 900 generated age
// challenges are mapped by (world, mode) because the generator builds them from four templates per world.
// Run: node scripts/build-skill-map.mjs        (writes the file)
//      node scripts/build-skill-map.mjs --check (exits 1 when the committed file is out of date)
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {missions} from '../src/data.js';
import {ageChallenges} from '../src/age-challenges.js';
import {codingChallenges} from '../src/coding-content.js';
import {englishSkillContent} from '../src/english-content.js';
import {aiTopics} from '../src/ai-content.js';
import {thinkingCases} from '../src/thinking-content.js';
import {stories, simulations} from '../src/narratives.js';
import {PILLAR_DOMAINS} from '../server/content/pillars.mjs';

const root = new URL('../', import.meta.url);
const skillsFile = JSON.parse(readFileSync(new URL('shared/data/skills.json', root), 'utf8'));
const known = new Set(skillsFile.skills.filter(s => PILLAR_DOMAINS.includes(s.domain)).map(s => s.id));

// ---- hand-mapped items (each line is a decision a reviewer can read) ----
const MISSIONS = {
  'english-hello': ['eng.L01.s1'], 'english-story': ['eng.L11.s2'], 'coding-square': ['code.L01.s1', 'code.L01.s3', 'code.L02.s2'],
  'coding-debug': ['code.L03.s1', 'code.L03.s2'], 'ai-truth': ['ai.L06.s1'], 'ai-prompt': ['ai.L16.s1'],
  'creativity-story': ['ent.L02.s1', 'ent.L02.s2'], 'thinking-evidence': ['ct.L01.s3', 'ct.L05.s2'],
  'english-colors': ['eng.L01.s3'], 'english-daily': ['eng.L07.s1', 'eng.L12.s1'], 'english-evidence': ['eng.L11.s2', 'eng.L11.s3'],
  'coding-pattern': ['code.L02.s1', 'code.L02.s2'], 'coding-condition': ['code.L04.s2', 'code.L08.s1'],
  'coding-data': ['code.L09.s1', 'code.L09.s2'], 'ai-private': ['ai.L06.s2'], 'ai-bias': ['ai.L10.s1', 'ai.L10.s3'],
  'ai-evaluate': ['ai.L16.s3', 'ai.L11.s2'], 'creativity-ideas': ['ent.L02.s1'], 'creativity-prototype': ['ent.L05.s1', 'ent.L09.s1'],
  'creativity-iteration': ['ent.L05.s3', 'ent.L09.s3'], 'thinking-compare': ['ct.L02.s1'], 'thinking-causes': ['ct.L08.s1', 'ct.L08.s2'],
  'thinking-systems': ['ct.L17.s1', 'ct.L17.s2'],
};
const CODING = {'straight-path': ['code.L01.s3'], 'corner-turn': ['code.L01.s1', 'code.L01.s3'], 'route-plan': ['code.L15.s3']};
// English tracks: three levels each.
const ENGLISH = {
  vocabulary: [['eng.L02.s1'], ['eng.L02.s1'], ['eng.L16.s3']],
  grammar: [['eng.L07.s1'], ['eng.L09.s1'], ['eng.L14.s1']],
  reading: [['eng.L05.s3'], ['eng.L11.s2'], ['eng.L11.s3']],
  listening: [['eng.L06.s1', 'eng.L02.s1'], ['eng.L04.s3'], ['eng.L17.s1']],
  speaking: [['eng.L01.s1'], ['eng.L17.s3'], ['eng.L14.s1']],
  pronunciation: [['eng.L05.s1'], ['eng.L17.s2'], ['eng.L17.s2']],
  writing: [['eng.L12.s2'], ['eng.L12.s1'], ['eng.L18.s2']],
  conversation: [['eng.L01.s1'], ['eng.L10.s1'], ['eng.L14.s2']],
  dictation: [['eng.L05.s2'], ['eng.L12.s2'], ['eng.L12.s2']],
  shadowing: [['eng.L05.s3'], ['eng.L17.s2'], ['eng.L17.s2']],
  stories: [['eng.L06.s1'], ['eng.L09.s3'], ['eng.L16.s1']],
};
const AI = {
  'prompt-lab': [['ai.L05.s3'], ['ai.L16.s1'], ['ai.L16.s2']],
  'bias-detective': [['ai.L10.s3'], ['ai.L10.s1'], ['ai.L10.s3']],
  'privacy-mission': [['ai.L06.s2'], ['ai.L06.s2'], ['ai.L06.s2']],
  ethics: [['ai.L12.s3'], ['ai.L06.s2', 'ai.L17.s3'], ['ai.L10.s3']],
  evaluation: [['ai.L06.s1'], ['ai.L11.s3'], ['ai.L16.s3']],
  'human-oversight': [['ai.L06.s3'], ['ai.L12.s3'], ['ai.L23.s1']],
};
const THINKING = {
  'critical-1': ['ct.L05.s2'], 'critical-2': ['ct.L05.s2'], 'critical-3': ['ct.L20.s3'],
  'problem-1': ['ent.L08.s2'], 'problem-2': ['ct.L12.s2'], 'problem-3': ['ent.L12.s2'],
  'computational-1': ['ct.L02.s2'], 'computational-2': ['code.L02.s2'], 'computational-3': ['code.L08.s1'],
};
const STORIES = {'box-and-star': ['ct.L06.s2', 'ent.L03.s1'], 'map-of-questions': ['eng.L11.s1', 'ct.L05.s2'], 'robot-garden': ['code.L03.s1', 'code.L01.s3']};
const SIMULATIONS = {'paper-waste': ['ct.L12.s3', 'ent.L08.s2'], 'fair-robot': ['ai.L10.s3', 'ai.L06.s2'], 'garden-sensor': ['code.L04.s2', 'ct.L12.s2']};
// Activity kinds whose payload names no item (fixed-shape legacy kinds).
const KINDS = {CODE_LAB: ['code.L01.s3'], AI_TRUTH: ['ai.L06.s1'], SIMULATION: ['ct.L12.s2'], STORY: ['ent.L02.s2']};

// ---- generated age challenges: (world, mode) -> the one skill the question template tests. Mode = (sequence - 1) % 4.
// The generator uses the same four templates for every age (only the numbers, the place and a one-line prefix change),
// so the skill does not change with the child's age. These links are coarse: T004 remaps content to levels.
const AGE_RULES = {
  english: ['eng.L02.s1', 'eng.L04.s2', 'eng.L02.s3', 'eng.L05.s3'],       // word meaning (nearest vocabulary skill), "I can see a ___" (nearest sentence skill), one/many/two, read and match a word
  coding: ['code.L01.s1', 'code.L02.s3', 'code.L08.s1', 'code.L02.s2'],    // add steps (arithmetic stand-in), count a repeat, if/otherwise, repeat block with a turn
  ai: ['ai.L06.s1', 'ai.L06.s2', 'ai.L10.s3', 'ai.L06.s3'],               // check an AI claim, privacy, a fairness question, who decides
  creativity: ['ent.L02.s1', 'ent.L02.s2', 'ent.L05.s3', 'ent.L09.s3'],   // opening idea, develop a step, improve after feedback, reflect for the next version
  thinking: ['math.L02.s1', 'math.L06.s3', 'ct.L05.s2', 'ct.L12.s2'],     // add (math, since T004), number pattern (math), best evidence, first experiment
};

export function buildMap() {
  const items = {};
  const add = (key, ids) => { items[key] = ids; };
  for (const m of missions) add('mission:' + m.id, MISSIONS[m.id] ?? []);
  for (const c of codingChallenges) add('coding:' + c.id, CODING[c.id] ?? []);
  for (const [track, levels] of Object.entries(englishSkillContent)) levels.forEach((_, i) => add(`english:${track}:${i + 1}`, ENGLISH[track]?.[i] ?? []));
  for (const [topic, levels] of Object.entries(aiTopics)) levels.forEach((_, i) => add(`ai:${topic}:${i + 1}`, AI[topic]?.[i] ?? []));
  for (const list of Object.values(thinkingCases)) for (const c of list) add('thinking:' + c.id, THINKING[c.id] ?? []);
  for (const s of stories) add('story:' + s.id, STORIES[s.id] ?? []);
  for (const s of simulations) add('simulation:' + s.id, SIMULATIONS[s.id] ?? []);
  for (const [kind, ids] of Object.entries(KINDS)) add('activity:' + kind, ids);
  for (const a of ageChallenges) {
    add('age:' + a.id, [AGE_RULES[a.world]?.[(a.sequence - 1) % 4]].filter(Boolean));
  }
  const bad = Object.entries(items).flatMap(([k, ids]) => (ids.length ? ids : ['(none)']).filter(id => !known.has(id)).map(id => `${k} -> ${id}`));
  if (bad.length) throw new Error('unmapped or unknown skills: ' + bad.slice(0, 10).join('; '));
  const sorted = Object.fromEntries(Object.keys(items).sort().map(k => [k, items[k]]));
  return {version: 1, skillsVersion: skillsFile.version, note: 'Built by scripts/build-skill-map.mjs. Do not edit by hand.', items: sorted};
}

/** Skill id 'ai.L02.s1' -> level id 'ai.L02'. */
export const levelOfSkill = id => id.split('.').slice(0, 2).join('.');

/**
 * The level of an item: the domain of its first skill, and the lowest level among the item's skills of that domain.
 * The order of the other skills does not matter, and an item never moves to another domain.
 */
export function levelOfItem(ids) {
  const domain = ids[0].split('.')[0];
  const levels = ids.filter(id => id.split('.')[0] === domain).map(id => Number(id.split('.')[1].slice(1)));
  return `${domain}.L${String(Math.min(...levels)).padStart(2, '0')}`;
}

export function buildLegacyMap(map = buildMap()) {
  const items = Object.fromEntries(Object.entries(map.items).map(([k, ids]) => [k, {level: levelOfItem(ids), skills: ids}]));
  return {version: 1, note: 'Built by scripts/build-skill-map.mjs. Do not edit by hand. level = the lowest level among the item skills of the domain of its first skill.', items};
}

export const MAP_PATH = fileURLToPath(new URL('server/content/skills.map.json', root));
export const LEGACY_PATH = fileURLToPath(new URL('server/content/curriculum/legacy-map.json', root));
const text = () => JSON.stringify(buildMap(), null, 1) + '\n';
const legacyText = () => JSON.stringify(buildLegacyMap(), null, 1) + '\n';

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (process.argv.includes('--check')) {
    const same = readFileSync(MAP_PATH, 'utf8') === text() && readFileSync(LEGACY_PATH, 'utf8') === legacyText();
    console.log(same ? 'skills.map.json and legacy-map.json are up to date' : 'the skill map files are OUT OF DATE: run node scripts/build-skill-map.mjs');
    process.exit(same ? 0 : 1);
  }
  writeFileSync(MAP_PATH, text());
  writeFileSync(LEGACY_PATH, legacyText());
  console.log('wrote', MAP_PATH, 'and', LEGACY_PATH, Object.keys(buildMap().items).length, 'items');
}
