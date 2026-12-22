#!/usr/bin/env node
// VP-10: the input pack of one domain and one level for the author of its bank: the band and its limits, the 3 knowledge cards, and the 16 briefs.
//   node scripts/vp10/make-input.mjs <domain> <level>   -> content-drafts/vp10/input/<domain>.L<NN>.input.json
import {readFileSync, writeFileSync, mkdirSync} from 'node:fs';
import {BAND_OF_LEVEL, loadCards} from './bank.mjs';
import {briefsOf} from './build-missions.mjs';

const root = new URL('../../', import.meta.url);
const [domain, levelText] = process.argv.slice(2), level = Number(levelText);
if (!domain || !Number.isInteger(level)) { console.error('usage: node scripts/vp10/make-input.mjs <domain> <level>'); process.exit(2); }
const pad = String(level).padStart(2, '0');
const band = BAND_OF_LEVEL(level);
const style = JSON.parse(readFileSync(new URL('kit/09_DATA/style_guide.json', root), 'utf8'));
const cards = loadCards(domain);
const briefs = briefsOf(domain, level);
const skillIds = [1, 2, 3].map(n => `${domain}.L${pad}.s${n}`);
const first = briefs[0];
const specs = readFileSync(new URL('kit/03_CURRICULUM/specs/missions.jsonl', root), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l)).filter(s => s.domain === domain && s.level === level);
const nameOf = Object.fromEntries(specs.map(s => [s.skill_id, {ar: s.skill_ar, en: s.skill_en}]));
const pack = {
  domain, level, band, ages: first.ages,
  registers: Object.fromEntries(Object.entries(style.register_by_field).map(([k, v]) => [k, typeof v === 'object' ? v[band] : v])),
  limits: style.readability[band],
  skills: skillIds.map(id => ({skill_id: id, name: nameOf[id], card: cards.get(id)})),
  briefs: briefs.map(b => ({spec_id: b.spec_id, kind: b.kind, slot: b.slot, skills: b.skills, goal: b.goal, context: b.context, companion: b.companion, constraints: b.constraints, accuracy_notes: b.accuracy_notes})),
};
mkdirSync(new URL('content-drafts/vp10/input/', root), {recursive: true});
writeFileSync(new URL(`content-drafts/vp10/input/${domain}.L${pad}.input.json`, root), JSON.stringify(pack, null, 1) + '\n');
console.log('wrote the input pack for', domain, 'level', level, '(band ' + band + ')');
