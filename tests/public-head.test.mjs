// Kit v6.1, step 06: every public page has its own head, and private areas stay out of search.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PUBLIC_HEAD, PRIVATE_AREAS, pageHtml, robotsTxt, sitemapXml} from '../src/public-head.js';
import {isKnownPage} from '../server/spa-routes.mjs';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');

test('every public page is a real page with its own title, description and canonical', () => {
  const paths = Object.keys(PUBLIC_HEAD);
  for (const p of paths) {
    assert.ok(isKnownPage(p), p);
    const out = pageHtml(html, p);
    assert.equal(out.split('<title>').length, 2);
    assert.equal(out.split('name="description"').length, 2);
    assert.ok(out.includes(`<link rel="canonical" href="https://kids.usamif.com${p}"/>`), p);
    assert.ok(out.includes('<div id="root"></div>'), 'the app is still there');
    assert.ok(PUBLIC_HEAD[p][1].length <= 170, p + ' description length');
  }
  for (const i of [0, 1]) assert.equal(new Set(paths.map(p => PUBLIC_HEAD[p][i])).size, paths.length, 'no page repeats the words of another');
});

test('no head holds a count of missions or a price', () => {
  for (const [p, words] of Object.entries(PUBLIC_HEAD)) assert.doesNotMatch(words.join(' '), /\d{3,}|\$|جنيه/, p);
});

test('private areas are in robots and never in the sitemap', () => {
  for (const a of PRIVATE_AREAS) { assert.ok(robotsTxt().includes('Disallow: ' + a + '\n')); assert.ok(!sitemapXml().includes('.com' + a)); }
});
