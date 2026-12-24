// Checks this kit: node tools/validate.mjs
import {readFileSync, readdirSync, existsSync} from 'node:fs';
import {publishProblems} from '../reference/entitlements.mjs';
const at = f => new URL('../' + f, import.meta.url), read = f => readFileSync(at(f), 'utf8');
const bad = [], ok = (c, m) => { if (!c) bad.push(m); };
const seed = JSON.parse(read('data/plans.seed.json')), markets = JSON.parse(read('data/markets.seed.json'));
for (const p of publishProblems(seed)) bad.push(p);
for (const p of seed.plans) for (const c of ['egp', 'usd']) if (p[c]) ok(p[c].year === p[c].month * 10, `${p.id} ${c}: a year is ten months`);
ok(new Set(markets.countries.map(c => c.code)).size === markets.countries.length, 'country twice');
for (const c of markets.countries) ok(c.charge_currency === (c.code === 'EG' ? 'EGP' : 'USD'), c.code + ' charge currency');
for (const p of seed.plans) if (Array.isArray(p.markets)) for (const m of p.markets) ok(markets.countries.find(c => c.code === m)?.plus, m + ' is not a Plus country');
const steps = JSON.parse(read('data/steps.json')), roadmap = read('01_ROADMAP.md'), vps = new Set(steps.map(s => s.vp));
steps.forEach((s, i) => {
  ok(s.step === String(i + 1).padStart(2, '0'), 'step order at ' + s.step);
  ok(read(`phases/PHASE_${s.phase}.md`).includes(`## Step ${s.step}. ${s.title}`), `step ${s.step} in its phase`);
  ok(roadmap.includes(`| ${s.step} | ${s.title} |`), `step ${s.step} in the roadmap`);
  ok(read('owner/STEPS_AR.md').includes(`| ${s.step} | ${s.title_ar} |`), `step ${s.step} in Arabic`);
  ok(s.allow.length > 0, `step ${s.step} has files`);
  for (const n of s.needs) ok(n < s.step && steps.some(x => x.step === n), `step ${s.step} needs ${n}`);
});
for (const f of seed.features) { ok(f.status === 'LIVE' ? !f.closed_by : vps.has(f.closed_by), f.key + ' closed_by'); ok(read('specs/PRICING.md').includes(f.name_en), f.key + ' in the pricing page'); }
const section = read('data/section_H.md'), ids = [...section.matchAll(/^\| (H\d+) \|.*\|$/gm)].map(m => m[1]);
ok(ids.length === 21 && new Set(ids).size === 21, 'section H has 21 rows');
for (const s of steps) for (const r of s.rows) ok(ids.includes(r), `step ${s.step} closes ${r}`);
const pages = ['', 'phases/', 'specs/', 'analysis/', 'owner/'].flatMap(d => readdirSync(at('./' + d)).filter(x => x.endsWith('.md')).map(x => d + x));
for (const f of pages) for (const m of read(f).matchAll(/`(?:docs\/execution\/v6\/)?((?:data|reference|phases|specs|analysis|owner|tools)\/[\w.-]+\.\w+|0\d_[\w.-]+\.md)`/g)) ok(existsSync(at(m[1])), `${f} points to ${m[1]}`);
if (bad.length) { console.error(bad.join('\n')); process.exit(1); }
console.log(`OK: ${seed.plans.length} plans, ${seed.features.length} features, ${markets.countries.length} countries, ${steps.length} steps, ${ids.length} checklist rows`);
