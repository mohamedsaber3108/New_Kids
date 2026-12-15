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

export function lintCopy(text) {
  const hits = [];
  const lower = text.toLowerCase().replace(/[\u2018\u2019]/g, "'");
  for (const p of phrases) {
    const hit = /^[ -~]+$/.test(p) ? new RegExp('(^|[^a-z])' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^a-z]|$)').test(lower) : lower.includes(p);
    if (hit) hits.push({rule: 'banned-phrase', text: p});
  }
  for (const r of patterns) if (r.test(text)) hits.push({rule: 'banned-pattern', text: String(r)});
  if (/[\u0660-\u0669]/.test(text)) hits.push({rule: 'arabic-indic-digits', text: 'use Western digits 0-9'});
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
    for (const l of lines) for (const s of literals(l.text)) lintCopy(s).forEach(h => found.push({file: l.file, line: l.line, ...h, text: `${h.text} in "${s.slice(0, 60)}"`}));
  }
  for (const f of found.slice(0, 40)) console.log(`${f.file}:${f.line} ${f.rule}: ${f.text}`);
  console.log(`COPY LINT: ${found.length} hit(s)`);
  process.exit(found.length ? 1 : 0);
}
