// VP-22 (step 10): puts the pictures of a level into its bank. A short code in content-drafts/vp10/visuals/<domain>.Lnn.json becomes a `visual`
// with its description in both languages, checked by visualProblem(). A picture shows what the question already says, never the answer.
//   node scripts/vp10/visuals.mjs <domain> <level>
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {visualProblem} from '../../server/engines/activities/visual.mjs';

const root = new URL('../../', import.meta.url);
const OBJ = {child: ['طفل', 'a child'], tree: ['شجرة', 'a tree'], house: ['بيت', 'a house'], box: ['صندوق', 'a box'], book: ['كتاب', 'a book'], cup: ['كوب', 'a cup'], ball: ['كرة', 'a ball'], robot: ['روبوت', 'a robot'], cat: ['قطة', 'a cat'], bus: ['أتوبيس', 'a bus']};
const SH = {circle: ['دائرة', 'circle'], square: ['مربع', 'square'], rectangle: ['مستطيل', 'rectangle'], triangle: ['مثلث', 'triangle'], pentagon: ['خماسي', 'pentagon'], hexagon: ['سداسي', 'hexagon']};
const list = (words, and) => (words.length < 2 ? words.join('') : words.slice(0, -1).join(and === 'و' ? '، ' : ', ') + (and === 'و' ? ' و' : ' and ') + words.at(-1));
const nums = s => s.split(',').map(Number);

/** scene:child,robot | flow:4 | flow:4@2 | flow:3+loop | groups:5,5 | bars:4/3 | bars:28,31 | line:0-20/1@13 | shape:circle,square | balance:5,3 | table:yn/yy */
export function readVisual(code) {
  const [type, arg] = code.split(':');
  if (type === 'scene') { const o = arg.split(','); return {type, data: {objects: o}, alt: {ar: 'في الصورة ' + list(o.map(x => OBJ[x]?.[0]), 'و'), en: 'The picture shows ' + list(o.map(x => OBJ[x]?.[1]), 'and')}}; }
  if (type === 'flow') { const [, n, now, loop] = arg.match(/^(\d)(?:@(\d))?(\+loop)?$/); return {type, data: {steps: +n, ...(now ? {now: +now} : {}), ...(loop ? {loop: true} : {})}, alt: {ar: `${n} خطوات بالترتيب${now ? '، والخطوة ' + now + ' ملونة' : ''}${loop ? '، ثم نرجع للأولى' : ''}`, en: `${n} steps in order${now ? ', step ' + now + ' is coloured' : ''}${loop ? ', then back to the first' : ''}`}}; }
  if (type === 'groups') { const g = nums(arg); return {type, data: {groups: g}, alt: {ar: 'مجموعات نقط: ' + list(g.map(String), 'و'), en: 'Groups of dots: ' + list(g.map(String), 'and')}}; }
  if (type === 'bars' && arg.includes('/')) { const [p, f] = arg.split('/').map(Number); return {type, data: {parts: p, filled: f}, alt: {ar: `شريط من ${p} أجزاء، ${f} منها ملونة`, en: `A bar of ${p} parts, ${f} are coloured`}}; }
  if (type === 'bars') { const b = nums(arg); return {type, data: {bars: b}, alt: {ar: 'أعمدة طولها ' + list(b.map(String), 'و'), en: 'Bars of ' + list(b.map(String), 'and')}}; }
  if (type === 'line') { const [, a, b, st, m] = arg.match(/^(\d+)-(\d+)\/(\d+)@([\d,]*)$/); const marks = m ? nums(m) : []; return {type: 'number_line', data: {min: +a, max: +b, step: +st, marks}, alt: {ar: `خط أعداد من ${a} إلى ${b}${marks.length ? '، وعليه علامة عند ' + list(marks.map(String), 'و') : ''}`, en: `A number line from ${a} to ${b}${marks.length ? ', marked at ' + list(marks.map(String), 'and') : ''}`}}; }
  if (type === 'shape') { const s = arg.split(','); return {type, data: {shapes: s}, alt: {ar: 'أشكال: ' + list(s.map(x => SH[x]?.[0]), 'و'), en: 'Shapes: ' + list(s.map(x => SH[x]?.[1]), 'and')}}; }
  if (type === 'balance') { const [l, r] = nums(arg); return {type, data: {left: l, right: r}, alt: {ar: `ميزان عليه ${l} مكعبات في جهة و${r} في الأخرى`, en: `A balance with ${l} cubes on one side and ${r} on the other`}}; }
  if (type === 'table') { const rows = arg.split('/').map(r => [...r].map(c => ({y: true, n: false}[c] ?? null))); const say = {true: ['نعم', 'yes'], false: ['لا', 'no'], null: ['غير معروف', 'unknown']}; return {type: 'clue_table', data: {rows}, alt: {ar: rows.map((r, i) => `الصف ${i + 1}: ${r.map(c => say[c][0]).join('، ')}`).join('. '), en: rows.map((r, i) => `Row ${i + 1}: ${r.map(c => say[c][1]).join(', ')}`).join('. ')}}; }
  return {type, data: {}, alt: {ar: '', en: ''}};
}

export function addVisuals(bank, codes) {
  const problems = [];
  const put = (item, where, code) => { if (!item) { problems.push(where + ' is not in the bank'); return; } const v = readVisual(code), bad = visualProblem(v); if (bad) problems.push(`${where}: ${bad}`); else item.visual = v; };
  for (const [key, code] of Object.entries(codes)) {
    const [part, id] = key.split('.');
    if (part === 'play') { put(bank.play?.[key.slice(5)], key, code); continue; }
    if (part === 'sim') put(bank.simulation, key, code);
    else if (part === 'x') put(bank.situations[Number(id) - 1], key, code);
    else { const s = bank.skills[`${bank.domain}.L${String(bank.level).padStart(2, '0')}.${part}`]; put((id.startsWith('c') ? s?.scenarios : s?.statements)?.find(x => x.id === id), key, code); }
  }
  return problems;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [domain, level] = process.argv.slice(2), name = `${domain}.L${String(level).padStart(2, '0')}`;
  const file = new URL(`content-drafts/vp10/${name}.bank.json`, root), text = readFileSync(file, 'utf8'), bank = JSON.parse(text);
  const problems = addVisuals(bank, JSON.parse(readFileSync(new URL(`content-drafts/vp10/visuals/${name}.json`, root), 'utf8')));
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
  writeFileSync(file, JSON.stringify(bank, null, /^\{\n/.test(text) ? (text.match(/^\{\n( +)/)?.[1].length || 2) : 0) + (text.endsWith('\n') ? '\n' : ''));
}
