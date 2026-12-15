// UQ-37: weight of the built files. P2 until UI-22, so it prints warnings and exits 0 unless --strict.
//   node scripts/ui-gate/budget.mjs [--strict]
// Budgets: entry JS <= 250 KB gzip, CSS <= 50 KB gzip, font files <= 120 KB, no logo above 15 KB. The 'all JS' row uses the same limit as a guide.
import {readFileSync, readdirSync, statSync, existsSync} from 'node:fs';
import {join, extname} from 'node:path';
import {gzipSync} from 'node:zlib';

const dir = 'dist/assets';
if (!existsSync(dir)) { console.error('dist/assets is missing: run npm run build first'); process.exit(2); }
const files = readdirSync(dir).map(name => ({name, path: join(dir, name), size: statSync(join(dir, name)).size}));
const gz = f => gzipSync(readFileSync(f.path)).length;
const html = readFileSync('dist/index.html', 'utf8');
const entryJs = [...html.matchAll(/assets\/([\w.-]+\.js)/g)].map(m => m[1]);
const sum = list => list.reduce((n, f) => n + f, 0);
const entry = files.filter(f => entryJs.includes(f.name));
const css = files.filter(f => extname(f.name) === '.css');
const fonts = files.filter(f => ['.woff', '.woff2'].includes(extname(f.name)));
const logos = files.filter(f => /logo/i.test(f.name) && /\.(png|webp)$/.test(f.name));
const rows = [
  ['entry JS (gzip)', sum(entry.map(gz)), 250 * 1024],
  ['all JS (gzip)', sum(files.filter(f => extname(f.name) === '.js').map(gz)), 250 * 1024],
  ['CSS (gzip)', sum(css.map(gz)), 50 * 1024],
  ['font files in dist (all weights, woff2 and woff)', sum(fonts.map(f => f.size)), 120 * 1024],
  ['largest logo file', Math.max(0, ...logos.map(f => f.size)), 15 * 1024],
];
let over = 0;
for (const [name, size, limit] of rows) {
  const bad = size > limit;
  if (bad) over++;
  console.log(`${bad ? 'WARN' : 'ok  '} ${name}: ${(size / 1024).toFixed(1)} KB (budget ${(limit / 1024).toFixed(0)} KB)`);
}
console.log(`BUDGET: ${over} item(s) over (P2 until UI-22)`);
process.exit(over && process.argv.includes('--strict') ? 1 : 0);
