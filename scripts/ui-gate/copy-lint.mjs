// UQ-21, 22: copy lint. Banned phrases and patterns come from shared/data/copy_lexicon.json (synced from the kit).
//   node scripts/ui-gate/copy-lint.mjs            string literals on lines this branch added to src/**/*.jsx|js
//   node scripts/ui-gate/copy-lint.mjs --all      every string literal under src/
//   node scripts/ui-gate/copy-lint.mjs --strings "text one" "text two"
// Also flags Arabic-Indic digits in UI text (UQ-21).
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {join} from 'node:path';
import {addedLines} from './diff-lines.mjs';
import {fileURLToPath} from 'node:url';

const lex = JSON.parse(readFileSync(new URL('../../shared/data/copy_lexicon.json', import.meta.url), 'utf8'));
const phrases = [...lex.banned_ar, ...lex.banned_en].map(p => p.toLowerCase().replace(/[\u2018\u2019]/g, "'"));
const patterns = lex.banned_patterns_regex.map(p => new RegExp(p, 'i'));

// VP-4: words that only the team should read. A parent or a child never sees "operational approval", "rule-based", "this demo" or "in this release".
export const INTERNAL_NOTES = ['operational approval', 'operational verification', 'rule-based', 'rule-guided', 'this demo', 'this preview', 'in this release', 'production service', 'live ai model', 'owner approval', 'owner review', 'local preview', 'demo state', 'local demo', 'في هذا الإصدار', 'النسخة التجريبية', 'الموافقة التشغيلية', 'موافقة تشغيلية', 'التحقق التشغيلي', 'الجهة المالكة', 'مالك المنصة', 'بيانات المعاينة', 'المعاينة المحلية', 'نسخة المعاينة'];
// Staff-only screens may talk about the release; every other screen may not.
const STAFF_FILE = /(^|\/)(admin[^/]*|agent-ops|operations|moderation)\.jsx$|(^|\/)admin-control\//;
// An eyebrow (the small line over a heading) that is English only: <span className="kicker">WORD HARBOR</span>, or eyebrow:'WORD HARBOR' in a page spec.
const ENGLISH_EYEBROW = [/className="(kicker|eyebrow)[^"]*">\s*[A-Z][A-Z0-9 ,&'/-]{2,}\s*(\/|<|\{)/, /eyebrow:\s*'[A-Z][A-Z0-9 ,&'/-]{3,}'/];

/** Lines of source, not string literals: an English-only eyebrow. Returns hits. */
export function lintEyebrow(line) {
  return ENGLISH_EYEBROW.some(r => r.test(line)) ? [{rule: 'english-eyebrow', text: 'an eyebrow must be bilingual: use tr(arabic, english)'}] : [];
}

export function lintCopy(text, {file = ''} = {}) {
  const hits = [];
  const lower = text.toLowerCase().replace(/[\u2018\u2019]/g, "'");
  for (const p of phrases) {
    const hit = /^[ -~]+$/.test(p) ? new RegExp('(^|[^a-z])' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z]|$)').test(lower) : lower.includes(p);
    if (hit) hits.push({rule: 'banned-phrase', text: p});
  }
  for (const r of patterns) if (r.test(text)) hits.push({rule: 'banned-pattern', text: String(r)});
  if (/[\u0660-\u0669]/.test(text)) hits.push({rule: 'arabic-indic-digits', text: 'use Western digits 0-9'});
  if (!STAFF_FILE.test(file)) for (const n of INTERNAL_NOTES) if (/^[ -~]+$/.test(n) ? new RegExp('(^|[^a-z])' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z]|$)').test(lower) : lower.includes(n)) hits.push({rule: 'internal-note', text: n});
  return hits;
}

function literals(line) {
  const out = [];
  for (const m of line.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\\n]|\\.)*)`|>([^<>{}\n]+)</g)) out.push(m[1] ?? m[2] ?? m[3] ?? m[4]);
  return out.filter(s => s && /[\p{L}\u0660-\u0669]/u.test(s));
}

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, acc); else if (/\.(jsx|js)$/.test(name)) acc.push(p);
  }
  return acc;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const found = [];
  if (args.includes('--strings')) {
    for (const s of args.slice(args.indexOf('--strings') + 1)) lintCopy(s).forEach(h => found.push({file: '(arg)', line: 0, ...h, text: `${h.text} in "${s}"`}));
  } else {
    const lines = args.includes('--all')
      ? walk('src').filter(f => !/\.test\./.test(f)).flatMap(f => readFileSync(f, 'utf8').split('\n').map((text, i) => ({file: f, line: i + 1, text})))
      : addedLines('src', /\.(jsx|js)$/);
    for (const l of lines) {
      for (const s of literals(l.text)) lintCopy(s, {file: l.file}).forEach(h => found.push({file: l.file, line: l.line, ...h, text: `${h.text} in "${s.slice(0, 60)}"`}));
      if (!STAFF_FILE.test(l.file)) lintEyebrow(l.text).forEach(h => found.push({file: l.file, line: l.line, ...h}));
    }
  }
  for (const f of found.slice(0, 40)) console.log(`${f.file}:${f.line} ${f.rule}: ${f.text}`);
  console.log(`COPY LINT: ${found.length} hit(s)`);
  process.exit(found.length ? 1 : 0);
}
