// Generates 03_CURRICULUM/evidence/standards_alignment.csv from skills.json + hand-made alignment tables.
// Usage: node align.mjs <KIT_ROOT>
import fs from 'node:fs';
import path from 'node:path';

const KIT = process.argv[2];
const skills = JSON.parse(fs.readFileSync(path.join(KIT, '03_CURRICULUM/skills.json'), 'utf8')).skills;
const matrix = fs.readFileSync(path.join(KIT, '03_CURRICULUM/curriculum_matrix.csv'), 'utf8').replace(/^﻿/, '').split(/\r?\n/);
const titles = {};
const splitCsv = l => { const out = []; let cur = '', inq = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (inq) { if (ch === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (ch === '"') inq = false; else cur += ch; } else if (ch === '"') inq = true; else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out; };
for (const l of matrix.slice(1)) { if (!l) continue; const p = splitCsv(l); titles[p[0] + '.' + p[3]] = p[5]; }

const bandOf = L => (L <= 6 ? 'A' : L <= 12 ? 'B' : L <= 18 ? 'C' : 'D');
const ages = { A: '7-8', B: '9-10', C: '11-12', D: '13-15' };
// Approximate Egyptian grade by level position (consistent with 00_curriculum_design.md band table: A G2-3, B G4-5, C G6-7, D G8-10).
const egypt = L => {
  if (L <= 3) return 'G2 (Primary 2)'; if (L <= 6) return 'G3 (Primary 3)';
  if (L <= 9) return 'G4 (Primary 4)'; if (L <= 12) return 'G5 (Primary 5)';
  if (L <= 15) return 'G6 (Primary 6)'; if (L <= 18) return 'G7 (Preparatory 1)';
  if (L <= 20) return 'G8 (Preparatory 2)'; if (L <= 22) return 'G9 (Preparatory 3)'; return 'G10 (Secondary 1)';
};

// ---------- MATH: [CCSS-M cluster/standard codes, England NC year + strand, confidence]
const MATH = {
  1: ['1.NBT.A; 1.NBT.B; 2.NBT.A.2', 'Y1-Y2 Number: number and place value', 'high'],
  2: ['2.OA.A; 2.OA.B; 2.NBT.B', 'Y2 Number: addition and subtraction', 'high'],
  3: ['1.G.A; 2.G.A.1; 4.G.A.3', 'Y2 Geometry: properties of shapes (incl. vertical line symmetry)', 'high'],
  4: ['2.MD.A; 1.MD.B.3; 2.MD.C.8', 'Y2 Measurement (length cm, time, money)', 'high'],
  5: ['2.OA.C; 3.OA.A', 'Y2-Y3 Number: multiplication and division', 'high'],
  6: ['2.MD.D.10; 3.MD.B.3; 3.OA.D.9', 'Y2-Y3 Statistics; patterns', 'high'],
  7: ['4.NBT.A', 'Y4-Y5 Number: place value to 1,000,000; rounding', 'high'],
  8: ['4.NBT.B; 5.NBT.B; 4.OA.A.3', 'Y5-Y6 Number: multiplication and division (long division Y6)', 'high'],
  9: ['3.NF.A; 4.NF.A; 4.NF.B.3', 'Y3-Y4 Number: fractions', 'high'],
  10: ['4.NF.C; 5.NBT.A.3; 4.MD.A.2', 'Y4-Y5 Number: fractions (including decimals)', 'high'],
  11: ['4.MD.C; 3.MD.C; 4.MD.A.3; 5.MD.C', 'Y4-Y6 Measurement; Geometry (angles)', 'high'],
  12: ['4.OA.A.3; 5.NF.A.2; MP1; MP4', 'Y5-Y6 problem solving across Number strands', 'approximate'],
  13: ['6.RP.A', 'Y6 Ratio and proportion; KS3 Ratio, proportion and rates of change', 'high'],
  14: ['6.NS.C; 7.NS.A; 6.EE.A.2c', 'Y6 Number (negative numbers, order of operations); KS3 Number', 'high'],
  15: ['6.EE.A; 6.EE.B; 7.EE.B.4a', 'Y6 Algebra; KS3 Algebra', 'high'],
  16: ['6.G.A.1; 7.G.B.4; 7.G.B.5; 6.NS.C.8', 'Y6 Geometry; KS3 Geometry and measures', 'high'],
  17: ['6.SP.B.5; 7.SP.C', 'Y6 Statistics (mean); KS3 Probability and Statistics', 'high'],
  18: ['MP4 (Model with mathematics); 7.EE.B.3', 'KS3 aims: solve problems / reason mathematically', 'approximate'],
  19: ['8.EE.B; 8.EE.C.7; 8.EE.C.8', 'KS3-KS4 Algebra (gradients, linear and simultaneous equations)', 'high'],
  20: ['8.F.A; 8.F.B; HSF-BF.B.3', 'KS3-KS4 Algebra (functions, graphs, graph transformations KS4 higher)', 'approximate'],
  21: ['8.EE.A.1; 8.EE.A.3; 8.EE.A.4; HSF-LE.A', 'KS3-KS4 Number (indices, standard form); growth and decay', 'high'],
  22: ['8.G.B; 8.G.A.4; 8.G.A.5; HSG-SRT.B', 'KS3-KS4 Geometry and measures (Pythagoras, similarity, proof)', 'high'],
  23: ['7.SP.A; 7.SP.C.8; HSS-IC.A', 'KS4 Probability; Statistics', 'high'],
  24: ['MP4; HSA-CED.A; HSF-LE.A.2', 'KS4 Ratio (compound interest); problem solving', 'approximate'],
};

// ---------- ENG: [CEFR, Cambridge English Qualifications stage, confidence]
const ENG = {};
for (let L = 1; L <= 24; L++) {
  let c, y;
  if (L <= 6) { c = 'Pre-A1'; y = 'Pre A1 Starters'; }
  else if (L <= 9) { c = 'A1'; y = 'A1 Movers'; }
  else if (L <= 12) { c = 'A1+/A2'; y = 'A1 Movers -> A2 Flyers'; }
  else if (L <= 15) { c = 'A2'; y = 'A2 Flyers / A2 Key for Schools'; }
  else if (L <= 18) { c = 'A2+/B1'; y = 'A2 Key -> B1 Preliminary for Schools'; }
  else if (L <= 21) { c = 'B1'; y = 'B1 Preliminary for Schools'; }
  else { c = 'B1+/B2'; y = 'B2 First for Schools (entry)'; }
  ENG[L] = [c, y, 'approximate'];
}

// ---------- CODE: [CSTA K-12 2017 identifiers (verified against CSTA revised 2017 PDF), confidence]
const CODE = {
  1: ['1A-AP-08; 1A-AP-10; 1A-AP-11', 'high'],
  2: ['1A-AP-10', 'high'],
  3: ['1A-AP-14', 'high'],
  4: ['1B-AP-10', 'high'],
  5: ['1B-AP-10', 'high'],
  6: ['1A-AP-12; 1B-AP-12; 1A-AP-15', 'high'],
  7: ['2-AP-12', 'high'],
  8: ['1B-AP-10; 2-AP-12', 'high'],
  9: ['1B-AP-09; 2-AP-11', 'high'],
  10: ['2-AP-14', 'high'],
  11: ['2-AP-11; 2-AP-12', 'approximate'],
  12: ['1B-AP-13; 2-AP-15; 2-AP-17; 2-AP-19', 'high'],
  13: ['2-AP-10; 3B-AP-24', 'approximate'],
  14: ['3A-AP-14', 'high'],
  15: ['1B-AP-08; 3B-AP-10; 3B-AP-11', 'high'],
  16: ['1B-AP-15; 2-AP-17', 'high'],
  17: ['3A-AP-16', 'approximate'],
  18: ['3A-AP-17; 3A-AP-18; 2-AP-15; 3A-AP-21', 'high'],
  19: ['2-AP-11; 2-AP-12; 2-AP-14', 'high'],
  20: ['3A-AP-17; 2-AP-10; 3B-AP-21', 'high'],
  21: ['3B-AP-12; 3A-DA-10; 3B-DA-05', 'approximate'],
  22: ['3B-AP-14; 3B-AP-16', 'approximate'],
  23: ['3B-AP-20; 2-AP-19; 3A-AP-23', 'high'],
  24: ['3B-AP-17; 3B-AP-21; 3A-AP-23', 'high'],
};

// ---------- AI: [AI4K12 big idea(s) + grade band, UNESCO 2024 student framework dimension + progression level, confidence]
const bi = { 1: 'BI1 Perception', 2: 'BI2 Representation & Reasoning', 3: 'BI3 Learning', 4: 'BI4 Natural Interaction', 5: 'BI5 Societal Impact' };
const gb = { A: 'K-2/3-5', B: '3-5', C: '6-8', D: '9-12' };
const ul = { A: 'Understand', B: 'Understand', C: 'Apply', D: 'Create' };
const AI = {
  1: [[2, 5], 'Human-centred mindset', 'approximate', 'Long & Magerko 2020 competency "Recognizing AI"'],
  2: [[1], 'AI techniques and applications', 'high', ''],
  3: [[2], 'AI techniques and applications', 'approximate', ''],
  4: [[3], 'AI techniques and applications', 'high', ''],
  5: [[4, 1], 'AI techniques and applications', 'high', ''],
  6: [[5], 'Ethics of AI', 'high', ''],
  7: [[3], 'AI techniques and applications', 'approximate', 'Long & Magerko "Data literacy"'],
  8: [[2, 3], 'AI techniques and applications', 'high', ''],
  9: [[3], 'AI techniques and applications', 'high', ''],
  10: [[5, 3], 'Ethics of AI', 'high', ''],
  11: [[4, 5], 'AI techniques and applications; Ethics of AI', 'approximate', 'AI4K12 (2019) predates mainstream generative AI'],
  12: [[5], 'AI system design', 'approximate', ''],
  13: [[3], 'AI techniques and applications', 'high', ''],
  14: [[3], 'AI techniques and applications', 'high', ''],
  15: [[4, 3], 'AI techniques and applications', 'approximate', 'LLM internals not explicit in AI4K12 grade-band progressions'],
  16: [[4], 'AI techniques and applications; Human-centred mindset', 'approximate', ''],
  17: [[5], 'Human-centred mindset; Ethics of AI', 'high', 'also CSTA 3A-IC-24; 3A-IC-29'],
  18: [[3, 5], 'AI system design', 'approximate', 'model cards: Mitchell et al. 2019'],
  19: [[3], 'AI techniques and applications', 'approximate', 'also CSTA 3B-DA-05'],
  20: [[3], 'AI techniques and applications', 'high', ''],
  21: [[3], 'AI techniques and applications', 'high', ''],
  22: [[4, 5], 'AI system design; Ethics of AI', 'approximate', ''],
  23: [[5], 'Ethics of AI; Human-centred mindset', 'high', 'also UNICEF Policy Guidance on AI for Children'],
  24: [[1, 2, 3, 4, 5], 'AI system design', 'approximate', ''],
};

// ---------- CT: [framework reference, confidence]
const CT = {
  1: ['Project Zero routine See-Think-Wonder; Paul-Elder element: information', 'high'],
  2: ['Paul-Elder elements: concepts, information (classification)', 'approximate'],
  3: ['Paul-Elder element: inference; standards: relevance, logic', 'approximate'],
  4: ['Paul-Elder element: implications & consequences (prediction)', 'approximate'],
  5: ['Stanford Civic Online Reasoning: What is the evidence?; Paul-Elder standard: accuracy', 'approximate'],
  6: ['P4C community of inquiry (Lipman); Paul-Elder standard: fairness', 'high'],
  7: ['Paul-Elder elements: information, point of view', 'approximate'],
  8: ['Paul-Elder element: implications & consequences', 'approximate'],
  9: ['Deductive reasoning; Paul-Elder standard: logic', 'approximate'],
  10: ['Paul-Elder element: assumptions; Common Sense topic News & Media Literacy', 'approximate'],
  11: ['Polya (1945) How to Solve It heuristics', 'high'],
  12: ['Paul-Elder elements: question at issue, information, inference', 'approximate'],
  13: ['Paul-Elder element: inference; standard: logic (premise/conclusion; validity vs strength)', 'high'],
  14: ['Paul-Elder standards: logic, fairness (informal fallacies)', 'approximate'],
  15: ['Stanford Civic Online Reasoning (lateral reading; Who is behind it?)', 'high'],
  16: ['Project Zero routine Circle of Viewpoints; Paul-Elder element: point of view', 'high'],
  17: ['Systems thinking (feedback loops); Project Zero Agency by Design: parts, purposes, complexities', 'approximate'],
  18: ['Paul-Elder full Elements of Thought + Intellectual Standards', 'approximate'],
  19: ['Propositional logic / syllogisms; Paul-Elder standard: logic', 'approximate'],
  20: ['ASA GAISE II (2020) statistical thinking; CCSS 7.SP.A (sampling)', 'high'],
  21: ['Tversky & Kahneman (1974) heuristics and biases; Paul-Elder egocentric/sociocentric thinking', 'approximate'],
  22: ['Paul-Elder ethical reasoning; ethical lenses', 'approximate'],
  23: ['Paul & Elder: The Art of Socratic Questioning', 'high'],
  24: ['Paul-Elder Intellectual Standards applied to writing', 'approximate'],
};

// ---------- ENT: [OECD PISA financial literacy content area, EntreComp competence(s), confidence]
const ENT = {
  1: ['', 'Spotting opportunities', 'high'],
  2: ['', 'Creativity; Valuing ideas', 'high'],
  3: ['', 'Working with others; Ethical & sustainable thinking', 'approximate'],
  4: ['Money and transactions; Planning and managing finances (saving)', 'Financial & economic literacy', 'high'],
  5: ['', 'Creativity; Learning through experience', 'high'],
  6: ['Money and transactions', 'Financial & economic literacy', 'high'],
  7: ['', 'Spotting opportunities', 'high'],
  8: ['', 'Creativity; Working with others', 'approximate'],
  9: ['', 'Creativity; Learning through experience', 'high'],
  10: ['', 'Valuing ideas; Vision', 'approximate'],
  11: ['Planning and managing finances', 'Financial & economic literacy', 'high'],
  12: ['Risk and reward', 'Coping with uncertainty, ambiguity & risk; Learning through experience', 'approximate'],
  13: ['', 'Planning & management; Valuing ideas', 'approximate'],
  14: ['', 'Spotting opportunities; Mobilising resources', 'approximate'],
  15: ['', 'Mobilising others; Working with others', 'high'],
  16: ['Planning and managing finances; Risk and reward; Financial landscape (scams)', 'Financial & economic literacy', 'high'],
  17: ['', 'Ethical & sustainable thinking; Vision', 'high'],
  18: ['', 'Taking the initiative; Mobilising others', 'approximate'],
  19: ['Risk and reward', 'Coping with uncertainty, ambiguity & risk; Learning through experience', 'approximate'],
  20: ['Planning and managing finances', 'Financial & economic literacy', 'approximate'],
  21: ['Financial landscape (consumer rights, advertising)', 'Mobilising others; Ethical & sustainable thinking', 'approximate'],
  22: ['', 'Motivation & perseverance; Mobilising others; Ethical & sustainable thinking', 'approximate'],
  23: ['Risk and reward; Financial landscape', 'Financial & economic literacy', 'high'],
  24: ['Planning and managing finances; Risk and reward', 'All 3 areas (Ideas & opportunities; Resources; Into action)', 'approximate'],
};

// ---------- LIFE: [CASEL competency, digital citizenship (Common Sense topic | DQ area), extra code, confidence]
const LIFE = {
  1: ['Self-awareness; Self-management', '', '', 'high'],
  2: ['Responsible decision-making', 'Common Sense: Privacy & Security; Media Balance & Well-Being | DQ: Digital Safety', 'CSTA 1A-IC-18', 'high'],
  3: ['Relationship skills; Social awareness', '', '', 'high'],
  4: ['Self-management', '', 'AASM sleep durations (Paruthi 2016)', 'approximate'],
  5: ['Responsible decision-making', '', '', 'high'],
  6: ['Social awareness; Responsible decision-making', '', '', 'approximate'],
  7: ['Responsible decision-making', 'Common Sense: Digital Footprint & Identity; Privacy & Security | DQ: Digital Identity; Digital Security', 'CSTA 1A-NI-04', 'high'],
  8: ['Relationship skills', '', '', 'high'],
  9: ['Self-management', '', '', 'high'],
  10: ['Relationship skills; Social awareness', 'Common Sense: Cyberbullying, Digital Drama & Hate Speech | DQ: Digital Safety', '', 'high'],
  11: ['Self-management', 'Common Sense: Media Balance & Well-Being | DQ: Digital Use', '', 'high'],
  12: ['Responsible decision-making', '', '', 'high'],
  13: ['Self-awareness', 'Common Sense: Digital Footprint & Identity | DQ: Digital Identity', '', 'approximate'],
  14: ['Responsible decision-making', 'Common Sense: Privacy & Security | DQ: Digital Security; Digital Rights', 'CSTA 2-IC-23', 'high'],
  15: ['Self-management; Responsible decision-making', 'Common Sense: News & Media Literacy; Media Balance & Well-Being | DQ: Digital Literacy', '', 'approximate'],
  16: ['Responsible decision-making', '', '', 'high'],
  17: ['Self-management; Self-awareness', '', '', 'high'],
  18: ['Social awareness; Responsible decision-making', '', '', 'approximate'],
  19: ['Self-awareness', '', '', 'approximate'],
  20: ['Responsible decision-making', 'Common Sense: Privacy & Security | DQ: Digital Security', 'CSTA 2-NI-05; 3A-NI-06', 'high'],
  21: ['Social awareness', 'DQ: Digital Rights; Digital Communication', 'UN SDGs', 'approximate'],
  22: ['Self-management', 'Common Sense: Media Balance & Well-Being | DQ: Digital Use', '', 'high'],
  23: ['Responsible decision-making', '', '', 'high'],
  24: ['Self-awareness; Self-management', '', '', 'approximate'],
};

const cols = ['domain', 'level', 'band', 'ages', 'title_en', 'skills_en',
  'math_ccss', 'math_england_nc', 'eng_cefr', 'eng_cambridge_stage', 'code_csta_2017',
  'ai_ai4k12_big_idea', 'ai_ai4k12_grade_band', 'ai_unesco_2024', 'ct_framework_ref',
  'ent_pisa_fl_content_area', 'ent_entrecomp', 'life_casel', 'life_digital_citizenship', 'other_refs',
  'egypt_grade_approx', 'confidence', 'notes'];
const q = v => { v = v == null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
const rows = [cols.join(',')];
const order = ['math', 'eng', 'code', 'ai', 'ct', 'ent', 'life'];
let n = 0;
for (const d of order) for (let L = 1; L <= 24; L++) {
  const b = bandOf(L);
  const sk = skills.filter(s => s.domain === d && s.level === L).map(s => s.name_en).join(' / ');
  const r = Object.fromEntries(cols.map(c => [c, '']));
  Object.assign(r, { domain: d, level: L, band: b, ages: ages[b], title_en: titles[d + '.' + L] || '', skills_en: sk, egypt_grade_approx: egypt(L) });
  let notes = 'egypt_grade is a placement estimate, not an MoE syllabus code';
  if (d === 'math') { const [c, e, k] = MATH[L]; r.math_ccss = c; r.math_england_nc = e; r.confidence = k; }
  if (d === 'eng') { const [c, y, k] = ENG[L]; r.eng_cefr = c; r.eng_cambridge_stage = y; r.confidence = k; notes = 'CEFR level is a design target; validate with a CEFR-linked placement test before claiming; ' + notes; }
  if (d === 'code') { const [c, k] = CODE[L]; r.code_csta_2017 = c; r.confidence = k; }
  if (d === 'ai') { const [ids, u, k, x] = AI[L]; r.ai_ai4k12_big_idea = ids.map(i => bi[i]).join('; '); r.ai_ai4k12_grade_band = gb[b]; r.ai_unesco_2024 = u + ' (' + ul[b] + ')'; r.other_refs = x; r.confidence = k; }
  if (d === 'ct') { const [c, k] = CT[L]; r.ct_framework_ref = c; r.confidence = k; }
  if (d === 'ent') { const [p, e, k] = ENT[L]; r.ent_pisa_fl_content_area = p; r.ent_entrecomp = e; r.confidence = k; }
  if (d === 'life') { const [c, dc, x, k] = LIFE[L]; r.life_casel = c; r.life_digital_citizenship = dc; r.other_refs = x; r.confidence = k; }
  r.notes = notes;
  rows.push(cols.map(c => q(r[c])).join(','));
  n++;
}
fs.writeFileSync(path.join(KIT, '03_CURRICULUM/evidence/standards_alignment.csv'), '﻿' + rows.join('\r\n') + '\r\n');
console.log('rows', n);
