// UI gate runner (UQ-11, 16, 21, 24, 28 and the primary-action checks), with axe.
//   node scripts/ui-gate/run.mjs --changed [--routes /,/faq] [--out DIR]     core routes plus the routes you name
//   node scripts/ui-gate/run.mjs --all [--out DIR]
//   add --scope main to measure only the page body (header and footer are checked by UI-03 and UI-04)
//   add --baseline to fail only on failures that are not already in docs/execution/ui-baseline/axe.json (for CI before UI-01)
//   add --impeccable FILE to also scan the rendered pages with the impeccable detector (UQ-41)                           every public route
// It serves ./dist (run `npm run build` first), opens each route at 320/375/1280 in ar and en, saves a screenshot for
// 375 and 1280, and writes report.json. Exit 0 = no P0/P1 failure. P2 items are listed as warnings.
import {readFileSync, mkdirSync, writeFileSync, mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {serveDist} from './serve.mjs';
import {execFile} from 'node:child_process';
import {chromium} from 'playwright';
import AxeBuilder from '@axe-core/playwright';

const args = process.argv.slice(2);
const opt = name => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const routesFile = JSON.parse(readFileSync(new URL('./routes.json', import.meta.url), 'utf8'));
const out = opt('--out') || 'docs/execution/evidence/ui-gate-latest';
const extra = (opt('--routes') || '').split(',').filter(Boolean);
const routes = args.includes('--all') ? routesFile.public : [...new Set([...routesFile.core, ...extra])];
mkdirSync(out, {recursive: true});

const {server, base} = await serveDist();

// Runs inside the page. Returns plain numbers and short samples only.
function measure({expectPrimary, scope}) {
  const w = window.innerWidth;
  const root = scope ? document.querySelector(scope) : document.body;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const clipped = [], small = [];
  const where = el => el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : '');
  let node;
  while ((node = walker.nextNode())) {
    const text = node.textContent.trim();
    if (!text) continue;
    const el = node.parentElement;
    if (!el || el.closest('script,style,noscript,[aria-hidden="true"]')) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const r = range.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    // text inside a horizontal scroll container (a snap rail) is reachable by scrolling, so it is not clipped
    let railed = false;
    for (let a = el; a && a !== document.body; a = a.parentElement) { const o = getComputedStyle(a).overflowX; if ((o === 'auto' || o === 'scroll') && a.scrollWidth > a.clientWidth) { railed = true; break; } }
    if (!railed && (r.left < -1 || r.right > w + 1)) clipped.push(text.slice(0, 30) + ' @' + where(el));
    if (parseFloat(cs.fontSize) < 14 && !el.closest('[data-uq="fineprint"]')) small.push(text.slice(0, 20) + ' @' + where(el) + ' (' + cs.fontSize + ')');
  }
  const fixed = [...document.querySelectorAll('body *')].filter(e => getComputedStyle(e).position === 'fixed' && e.getBoundingClientRect().width > 0);
  const targets = [...document.querySelectorAll('h1,[data-uq="primary-action"]')];
  const overlaps = [];
  for (const f of fixed) {
    const a = f.getBoundingClientRect();
    for (const t of targets) {
      if (f.contains(t)) continue;
      const b = t.getBoundingClientRect();
      if (a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) overlaps.push((f.className || f.tagName) + ' over ' + (t.tagName.toLowerCase()));
    }
  }
  // UQ-13: interactive targets of at least 44 x 44 (links inside running text are exempt)
  const smallTargets = [...root.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,[role=button]')].filter(e => {
    if (e.closest('[aria-hidden="true"]') || e.offsetParent === null) return false;
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    if (e.tagName === 'A' && e.closest('p,li') && getComputedStyle(e).display === 'inline') return false;
    if (['checkbox', 'radio'].includes(e.type)) return false;
    return r.width < 44 || r.height < 44;
  }).map(e => where(e) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height));
  const primary = document.querySelector('[data-uq="primary-action"]');
  const pr = primary && primary.getBoundingClientRect();
  return {
    scrollOverflow: document.documentElement.scrollWidth > w + 1,
    clipped, small, overlaps, smallTargets,
    arabicIndic: /[\u0660-\u0669]/.test(root.innerText),
    primaryCount: document.querySelectorAll('[data-variant="primary"]').length,
    primaryInView: !!pr && pr.top >= 0 && pr.bottom <= window.innerHeight && pr.width > 0,
    expectPrimary,
    height: document.documentElement.scrollHeight,
  };
}

// The detector starts its own browser and cannot be told --no-sandbox. On CI and on hosts that forbid user namespaces
// (UI_GATE_NO_SANDBOX=1) it gets a one-line wrapper that adds the flag. One temp directory per run, removed at the end.
let wrapperDir = null;
function browserForDetector() {
  if (!process.env.CI && process.env.UI_GATE_NO_SANDBOX !== '1') return chromium.executablePath();
  if (!wrapperDir) {
    wrapperDir = mkdtempSync(join(tmpdir(), 'ui-gate-'));
    writeFileSync(join(wrapperDir, 'chrome'), `#!/bin/sh\nexec "${chromium.executablePath()}" --no-sandbox "$@"\n`, {mode: 0o755});
  }
  return join(wrapperDir, 'chrome');
}

const slug = r => (r === '/' ? 'home' : r.slice(1).replace(/\//g, '-'));
const browser = await chromium.launch({args: process.env.CI ? ['--no-sandbox'] : []});
const results = [];
for (const route of routes) {
  for (const lang of routesFile.languages) {
    const heights = {};
    for (const width of routesFile.viewports) {
      const context = await browser.newContext({viewport: {width, height: width === 1280 ? 800 : 667}, locale: lang === 'ar' ? 'ar-EG' : 'en-US'});
      await context.addInitScript(l => { try { localStorage.setItem('usamkids-lang', l); } catch { /* ignore */ } }, lang);
      const page = await context.newPage();
      await page.goto(base + route, {waitUntil: 'networkidle'});
      await page.waitForTimeout(600);
      const m = await page.evaluate(measure, {expectPrimary: routesFile.expectPrimaryAction.includes(route), scope: opt('--scope')});
      const axeBuilder = new AxeBuilder({page});
      if (opt('--scope')) axeBuilder.include(opt('--scope'));
      const axe = await axeBuilder.withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
      const contrast = axe.violations.filter(v => v.id === 'color-contrast').reduce((n, v) => n + v.nodes.length, 0);
      const serious = axe.violations.filter(v => v.id !== 'color-contrast' && ['serious', 'critical'].includes(v.impact));
      if (width !== 320) await page.screenshot({path: join(out, `${slug(route)}_${lang}_${width}.png`), fullPage: false});
      heights[width] = m.height;
      const checks = [
        {id: 'UQ-16', sev: 'P0', ok: !m.scrollOverflow && m.clipped.length === 0, detail: m.clipped.slice(0, 6).join(' | ') || (m.scrollOverflow ? 'horizontal scroll' : '')},
        {id: 'UQ-11', sev: 'P1', ok: contrast === 0, detail: contrast + ' contrast node(s)' + (contrast ? ': ' + axe.violations.filter(v => v.id === 'color-contrast').flatMap(v => v.nodes.slice(0, 3).map(n => n.target.join(' ') + ' ' + (n.any[0]?.data?.fgColor || '') + ' on ' + (n.any[0]?.data?.bgColor || ''))).join(' | ') : '')},
        {id: 'AXE', sev: 'P1', ok: serious.length === 0, detail: serious.map(v => v.id + ' x' + v.nodes.length).join(', ')},
        {id: 'UQ-21', sev: 'P1', ok: !m.arabicIndic, detail: 'Arabic-Indic digits in text'},
        {id: 'UQ-24', sev: 'P1', ok: m.small.length === 0, detail: m.small.length + ' text node(s) under 14px, e.g. ' + m.small.slice(0, 8).join(' | ')},
        {id: 'UQ-13', sev: 'P1', ok: m.smallTargets.length === 0, detail: m.smallTargets.length + ' target(s) under 44 px, e.g. ' + m.smallTargets.slice(0, 6).join(' | ')},
        {id: 'UQ-28', sev: 'P1', ok: m.overlaps.length === 0, detail: m.overlaps.slice(0, 2).join(' | ')},
      ];
      if (m.expectPrimary) {
        checks.push({id: 'UQ-02', sev: 'P1', ok: m.primaryCount === 1, detail: m.primaryCount + ' primary button(s) in the page'});
        checks.push({id: 'UQ-01', sev: 'P1', ok: m.primaryInView, detail: 'primary action not in the first viewport'});
      }
      results.push({route, lang, width, checks});
      await context.close();
    }
    const ratio = heights[375] && heights[1280] ? heights[375] / heights[1280] : Infinity;
    results.push({route, lang, width: 'ratio', checks: [{id: 'UQ-27', sev: 'P2', ok: ratio <= 4, detail: `mobile/desktop height ${Number.isFinite(ratio) ? ratio.toFixed(2) : 'not measured'}`}]});
  }
}
await browser.close();
// UQ-41: the impeccable detector scans the rendered page (it cannot read JSX or CSS source). --impeccable FILE writes the findings.
let impeccableFailed = false;
if (opt('--impeccable')) {
  const found = [];
  let detectorError = '';
  for (const route of routes) {
    // async on purpose: the server above runs in this process and must answer while the detector loads the page
    const r = await new Promise(resolve => execFile('npx', ['impeccable', 'detect', '--json', base + route], {encoding: 'utf8', timeout: 120000, env: {...process.env, DO_NOT_TRACK: '1', DISABLE_TELEMETRY: '1', IMPECCABLE_BROWSER: browserForDetector()}, maxBuffer: 1 << 26}, (err, stdout, stderr) => resolve({status: err ? (typeof err.code === 'number' ? err.code : 1) : 0, stdout, stderr})));
    let list = [];
    try { list = JSON.parse(r.stdout || '[]'); } catch { detectorError = 'impeccable printed no JSON on ' + route; }
    if (r.status !== 0 && r.status !== 2) detectorError = 'impeccable failed on ' + route + ' (exit ' + r.status + '): ' + String(r.stderr).slice(0, 200);
    for (const f of list) found.push({route, rule: f.antipattern, snippet: String(f.snippet || '').slice(0, 80)});
    if (detectorError) break;
  }
  writeFileSync(opt('--impeccable'), JSON.stringify(found, null, 1));
  console.log(`IMPECCABLE: ${found.length} finding(s) on ${routes.join(', ')}`);
  if (detectorError) { console.error(detectorError); impeccableFailed = true; }
}
if (wrapperDir) rmSync(wrapperDir, {recursive: true, force: true});
server.close();

const failures = results.flatMap(r => r.checks.filter(c => !c.ok).map(c => ({...c, route: r.route, lang: r.lang, width: r.width})));
// --baseline: a failure that is already in docs/execution/ui-baseline/axe.json (same route, language, width, check) is not new.
const known = args.includes('--baseline') ? JSON.parse(readFileSync('docs/execution/ui-baseline/axe.json', 'utf8')) : null;
const isKnown = f => known && known.routes.includes(f.route) && known.failures.some(k => k.route === f.route && k.lang === f.lang && k.width === f.width && k.id === f.id);
const blocking = failures.filter(f => (f.sev === 'P0' || f.sev === 'P1') && !isKnown(f));
const byId = {};
for (const f of failures) (byId[f.id] ||= []).push(f);
const checked = {};
for (const r of results) for (const c of r.checks) { checked[c.id] ||= {run: 0, failed: 0}; checked[c.id].run++; if (!c.ok) checked[c.id].failed++; }
writeFileSync(join(out, 'report.json'), JSON.stringify({routes, checked, summary: Object.fromEntries(Object.entries(byId).map(([k, v]) => [k, v.length])), failures}, null, 1));
for (const [id, list] of Object.entries(byId)) console.log(`${list[0].sev} ${id}: ${list.length} failing combination(s). e.g. ${list[0].route} ${list[0].lang} ${list[0].width}px: ${list[0].detail}`);
console.log(`UI GATE: ${blocking.length} blocking failure(s), ${failures.length - blocking.length} warning(s); ${results.length} checks; report ${join(out, 'report.json')}`);
process.exit(blocking.length || impeccableFailed ? 1 : 0);
