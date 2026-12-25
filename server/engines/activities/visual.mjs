// VP-22 (step 10): the data of the eight pictures. A picture with an unknown type or impossible numbers stops the build.
export const OBJECTS = Object.freeze(['child', 'tree', 'house', 'box', 'book', 'cup', 'ball', 'robot', 'cat', 'bus']);
export const SHAPES = Object.freeze(['circle', 'square', 'rectangle', 'triangle', 'pentagon', 'hexagon']);

const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const num = v => typeof v === 'number' && Number.isFinite(v);
const only = (d, names) => Object.keys(d).every(k => names.includes(k));

const CHECKS = {
  // {min, max, step, marks: [numbers]}: a line with every step drawn and some points marked
  number_line: d => only(d, ['min', 'max', 'step', 'marks']) && num(d.min) && num(d.max) && num(d.step) && d.step > 0 && d.max > d.min && (d.max - d.min) / d.step <= 20 && Array.isArray(d.marks) && d.marks.every(m => num(m) && m >= d.min && m <= d.max),
  // {parts, filled}: one bar cut in equal parts; or {bars: [numbers]}: bars side by side
  bars: d => (Array.isArray(d.bars) ? only(d, ['bars']) && d.bars.length >= 2 && d.bars.length <= 7 && d.bars.every(b => int(b, 0, 100)) && Math.max(...d.bars) > 0 : only(d, ['parts', 'filled']) && int(d.parts, 2, 12) && int(d.filled, 0, d.parts)),
  // {groups: [counts]}: dots in rings
  groups: d => only(d, ['groups']) && Array.isArray(d.groups) && d.groups.length >= 1 && d.groups.length <= 6 && d.groups.every(g => int(g, 0, 12)),
  // {shapes: [names]}
  shape: d => only(d, ['shapes']) && Array.isArray(d.shapes) && d.shapes.length >= 1 && d.shapes.length <= 6 && d.shapes.every(s => SHAPES.includes(s)),
  // {steps, now?, loop?}: boxes joined by arrows; `now` colours one, `loop` returns to the first
  flow: d => only(d, ['steps', 'now', 'loop']) && int(d.steps, 2, 6) && (d.now === undefined || int(d.now, 1, d.steps)) && (d.loop === undefined || typeof d.loop === 'boolean'),
  // {left, right}: weights on the two sides
  balance: d => only(d, ['left', 'right']) && int(d.left, 0, 12) && int(d.right, 0, 12),
  // {rows: [[true|false|null]]}: a table of yes, no and unknown
  clue_table: d => only(d, ['rows']) && Array.isArray(d.rows) && int(d.rows.length, 2, 4) && d.rows.every(r => Array.isArray(r) && r.length === d.rows[0].length && int(r.length, 2, 4) && r.every(c => c === null || typeof c === 'boolean')),
  // {objects: [names]}
  scene: d => only(d, ['objects']) && Array.isArray(d.objects) && int(d.objects.length, 1, 5) && d.objects.every(o => OBJECTS.includes(o)),
};
export const VISUAL_TYPES = Object.freeze(Object.keys(CHECKS));

/** A text that says what is wrong with a visual, or null. */
export function visualProblem(v) {
  if (!v || typeof v !== 'object' || !CHECKS[v.type]) return 'unknown visual type ' + v?.type;
  if (Object.keys(v).some(k => !['type', 'data', 'alt'].includes(k))) return 'unknown field in the visual';
  if (typeof v.alt?.ar !== 'string' || typeof v.alt?.en !== 'string' || v.alt.ar.length < 3 || v.alt.en.length < 3) return 'the visual needs a description in both languages';
  if (!/[\u0600-\u06FF]/.test(v.alt.ar)) return 'the Arabic description is not Arabic';
  if (!v.data || typeof v.data !== 'object' || !CHECKS[v.type](v.data)) return 'bad data for ' + v.type;
  return null;
}
