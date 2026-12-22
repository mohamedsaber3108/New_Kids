// VP-4: makes the PNG icons (phone home screen, install, favicon fallback) from the one symbol file.
//   node scripts/brand/make-icons.mjs
// Output: public/brand/icon-192.png, icon-512.png, icon-maskable-512.png (symbol smaller, full green background, for Android masks), public/apple-touch-icon.png (180).
import {readFileSync, mkdirSync} from 'node:fs';
import {chromium} from 'playwright';

const root = new URL('../../', import.meta.url);
const symbol = readFileSync(new URL('public/favicon.svg', root), 'utf8');
mkdirSync(new URL('public/brand/', root), {recursive: true});
const browser = await chromium.launch({headless: true, args: ['--no-sandbox']});
const page = await browser.newPage();
async function shot(file, size, inner = 1) {
  const pad = Math.round(size * (1 - inner) / 2);
  await page.setViewportSize({width: size, height: size});
  await page.setContent(`<!doctype html><body style="margin:0;background:${inner < 1 ? '#105e43' : 'transparent'}"><div style="width:${size}px;height:${size}px;display:grid;place-items:center"><div style="width:${size - 2 * pad}px;height:${size - 2 * pad}px">${symbol.replace('<svg ', '<svg width="100%" height="100%" ')}</div></div></body>`);
  await page.screenshot({path: new URL(file, root).pathname, omitBackground: inner === 1});
  console.log('wrote', file);
}
await shot('public/brand/icon-192.png', 192);
await shot('public/brand/icon-512.png', 512);
await shot('public/brand/icon-maskable-512.png', 512, 0.66);
await shot('public/apple-touch-icon.png', 180);
await browser.close();
