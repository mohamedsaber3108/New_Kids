// UI-02 (UQ-37): font bytes the landing page really downloads, per language. Budget 120 KB.
//   npm run build && node scripts/ui-gate/font-check.mjs
import {chromium} from 'playwright';
import {serveDist} from './serve.mjs';
const {server, base} = await serveDist();
const b = await chromium.launch();
for (const lang of ['ar','en']) {
  const ctx = await b.newContext({viewport:{width:1280,height:800}});
  await ctx.addInitScript(l=>localStorage.setItem('usamkids-lang',l),lang);
  const p = await ctx.newPage(); const fonts=[];
  p.on('response', async r => { if (/\.woff2?$/.test(r.url())) fonts.push([r.url().split('/').pop(), (await r.body()).length]); });
  await p.goto(base+'/',{waitUntil:'networkidle'}); await p.waitForTimeout(800);
  console.log(lang, fonts.length, Math.round(fonts.reduce((n,f)=>n+f[1],0)/1024)+' KB', fonts.map(f=>f[0].replace(/-[\w]{8}\.woff2/,'')).join(' '));
  await ctx.close();
}
await b.close(); server.close();
