// UQ-05, 08, 19, 26, 32: token lint for CSS lines and for style objects in JSX (camelCase and bare numbers are handled).
// `src/kit/` (generated tokens) is skipped.
//   node scripts/ui-gate/token-lint.mjs            lint the lines this branch added versus origin/main
//   node scripts/ui-gate/token-lint.mjs --all      count every violation under src/ (the baseline number)
//   node scripts/ui-gate/token-lint.mjs --files a.css b.jsx
// Exit 0 = no violation, 1 = violations. A line with `ui-gate-ignore` is skipped (use it with a reason).
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {addedLines} from './diff-lines.mjs';
import {fileURLToPath} from 'node:url';

const tokens = JSON.parse(readFileSync(new URL('../../shared/data/design_tokens.json', import.meta.url), 'utf8'));
const SPACE = new Set(tokens.space_px);
const DURATIONS = new Set(Object.values(tokens.motion.duration_ms));
const SPACING_PROPS = /(^|[\s;{"'])((?:margin|padding)(?:-(?:top|bottom|left|right|inline|block)(?:-(?:start|end))?)?|gap|row-gap|column-gap)\s*:\s*([^;}"'`]+)/gi;
const PHYSICAL = /(^|[\s;{"'])(margin-left|margin-right|padding-left|padding-right|border-left|border-right|left|right)\s*:/i;
const ANIMATED_BAD = /transition(?:-property)?\s*:[^;}]*\b(width|height|top|left|right|bottom|margin|padding)\b/i;

// JSX style objects use camelCase and bare numbers (`{marginLeft: 16}`): turn them into CSS text first.
const CAMEL = /\b(margin|padding)(Top|Bottom|Left|Right|Inline|Block)?(Start|End)?\b|\b(fontSize|borderRadius|rowGap|columnGap)\b/g;
function normalise(line) {
  let out = line.replace(/url\([^)]*\)/g, 'url()').replace(/["'`]/g, ' ');
  out = out.replace(CAMEL, m => m.replace(/[A-Z]/g, c => '-' + c.toLowerCase()));
  out = out.replace(/\b(margin|padding|gap|font-size|border-radius|row-gap|column-gap)((?:-[a-z]+)*)\s*:\s*(-?\d+(?:\.\d+)?)(?=\s*[,}])/g, '$1$2:$3px');
  return out;
}

// Returns [{rule, text}] for one line of CSS or JSX.
export function lintLine(raw) {
  if (raw.includes('ui-gate-ignore')) return [];
  const line = normalise(raw);
  const out = [];
  const flag = (rule, text) => out.push({rule, text});
  if (/[:,\s]#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/.test(' ' + line)) flag('raw-colour', 'raw hex colour; use a var(--usam-*) token');
  if (/\b(?:rgba?|hsla?)\(/i.test(line)) flag('raw-colour', 'raw rgb()/hsl() colour; use a var(--usam-*) token');
  if (/font-size\s*:\s*[\d.]+px/i.test(line)) flag('px-font-size', 'font size in px; use a type-scale token (rem)');
  for (const m of line.matchAll(SPACING_PROPS)) {
    for (const v of m[3].match(/(-?[\d.]+)px/g) || []) {
      const n = Math.abs(parseFloat(v));
      if (!SPACE.has(n)) flag('off-scale-spacing', `${m[2]}: ${v} is not on the 0/4/8/12/16/24/32/48/64 scale`);
    }
  }
  if (PHYSICAL.test(line) && !/ltr-canvas|data-ltr/.test(line)) flag('physical-direction', 'physical left/right; use logical properties');
  for (const m of line.matchAll(/border-radius\s*:\s*([^;}]+)/gi)) {
    for (const v of m[1].match(/[\d.]+px/g) || []) {
      const n = parseFloat(v);
      if (![0, 8, 14, 22, 999].includes(n)) flag('raw-radius', `radius ${n}px is not sm 8, md 14, lg 22 or pill 999`);
    }
  }
  for (const m of line.matchAll(/(?:transition|animation)[\w-]*\s*:([^;}]*)/gi)) {
    for (const d of m[1].matchAll(/(\d+(?:\.\d+)?)(ms|s)\b/g)) {
      const ms = d[2] === 's' ? parseFloat(d[1]) * 1000 : parseFloat(d[1]);
      if (!DURATIONS.has(ms) && ms !== 0) flag('off-token-motion', `duration ${d[1]}${d[2]} is not one of 80/160/240/400/900 ms`);
    }
    if (/\ball\b/.test(m[1]) && /transition/i.test(m[0])) flag('animates-layout', 'transition: all can animate layout; name transform and opacity');
  }
  if (ANIMATED_BAD.test(line)) flag('animates-layout', 'animates a layout property; animate only transform and opacity');
  return out;
}

export function lintText(text, file = '') {
  const violations = [];
  text.split('\n').forEach((line, i) => lintLine(line).forEach(v => violations.push({file, line: i + 1, ...v})));
  return violations;
}

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (!(dir === 'src' && name === 'kit')) walk(p, acc); } else if (/\.(css|jsx)$/.test(name)) acc.push(p);
  }
  return acc;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  let violations = [];
  if (args.includes('--files')) {
    for (const f of args.slice(args.indexOf('--files') + 1)) violations.push(...lintText(readFileSync(f, 'utf8'), f));
  } else if (args.includes('--all')) {
    for (const f of walk('src')) violations.push(...lintText(readFileSync(f, 'utf8'), f));
  } else {
    for (const l of addedLines('src', /\.(css|jsx)$/)) violations.push(...lintLine(l.text).map(v => ({file: l.file, line: l.line, ...v})));
  }
  const byRule = {};
  for (const v of violations) byRule[v.rule] = (byRule[v.rule] || 0) + 1;
  for (const v of violations.slice(0, 40)) console.log(`${v.file}:${v.line} ${v.rule}: ${v.text}`);
  if (violations.length > 40) console.log(`... and ${violations.length - 40} more`);
  console.log(`TOKEN LINT: ${violations.length} violation(s) ${JSON.stringify(byRule)}`);
  process.exit(violations.length ? 1 : 0);
}
