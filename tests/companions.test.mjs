// VP-6: the drawn companions (src/ui/Companion.jsx, compiled with the project's esbuild).
import {test, before, after} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL, fileURLToPath} from 'node:url';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {lintText} from '../scripts/ui-gate/token-lint.mjs';

let ui, dir, people;
before(async () => {
  const cache = fileURLToPath(new URL('../node_modules/.cache/', import.meta.url));
  mkdirSync(cache, {recursive: true});
  dir = mkdtempSync(join(cache, 'usam-companion-'));
  const out = await build({entryPoints: [fileURLToPath(new URL('../src/ui/Companion.jsx', import.meta.url))], bundle: true, format: 'esm', platform: 'node', write: false, external: ['react', 'react-dom'], loader: {'.jsx': 'jsx'}, jsx: 'automatic'});
  const file = join(dir, 'companion.mjs');
  writeFileSync(file, out.outputFiles[0].text);
  ui = await import(pathToFileURL(file).href);
  const data = await build({entryPoints: [fileURLToPath(new URL('../src/data.js', import.meta.url))], bundle: true, format: 'esm', platform: 'node', write: false});
  const dfile = join(dir, 'data.mjs');
  writeFileSync(dfile, data.outputFiles[0].text);
  people = (await import(pathToFileURL(dfile).href)).companions;
});
after(() => { try { rmSync(dir, {recursive: true, force: true}); } catch { /* ignore */ } });

const draw = props => renderToStaticMarkup(React.createElement(ui.Character, props));

test('every companion is a drawing, not a text face', () => {
  assert.ok(people.length >= 6);
  for (const person of people) {
    const html = draw({person});
    assert.match(html, /^<svg /, person.id);
    assert.ok(html.includes('aria-hidden="true"'), person.id + ' is decorative');
    assert.ok(!/[\u2726\u2318\u2727\u273f]|<span/.test(html), person.id + ' has no emoji or text face');
    assert.ok(html.includes('cf-body') && html.includes('cf-eyes'), person.id + ' has a body and eyes');
  }
});

test('the companions are told apart by what they wear', () => {
  const marks = new Set(people.map(p => draw({person: p}).match(/<g class="cf-acc">(.*?)<\/g>/)?.[1].slice(0, 60)));
  assert.ok(marks.size >= 9, 'at least nine different accessories, got ' + marks.size);
  assert.ok(people.every(p => draw({person: p}).includes('cf-acc')), 'everyone wears one');
});

test('four moods draw four different faces', () => {
  const person = people[0];
  const faces = ui.MOODS.map(mood => draw({person, mood}));
  assert.equal(new Set(faces).size, 4);
  assert.ok(faces[1].includes('cf-mouth-open') && faces[1].includes('cf-closed'), 'happy: open smile, happy eyes');
  assert.ok(faces[2].includes('cf-dots'), 'thinking: thought dots');
  assert.ok(faces[3].includes('cf-hand'), 'encouraging: a thumb up');
  assert.ok(draw({person, mood: 'nonsense'}) === faces[0], 'an unknown mood falls back to idle');
});

test('three looks by age: younger is rounder with bigger eyes', () => {
  const person = people[0];
  const radius = look => Number(draw({person, look}).match(/class="cf-white"[^>]*rx="([\d.]+)"/)[1]);
  assert.ok(radius('young') > radius('mid') && radius('mid') > radius('older'));
  assert.equal(ui.lookForAge('A'), 'young');
  assert.equal(ui.lookForAge('B'), 'mid');
  assert.equal(ui.lookForAge('9'), 'mid');
  assert.equal(ui.lookForAge('8'), 'young');
  assert.equal(ui.lookForAge('C'), 'mid');
  assert.equal(ui.lookForAge('D'), 'older');
  assert.equal(ui.lookForAge('7'), 'young');
  assert.equal(ui.lookForAge('10-12'), 'mid');
  assert.equal(ui.lookForAge('13-15'), 'older');
  assert.equal(ui.lookForAge(undefined), 'mid');
  const inPage = renderToStaticMarkup(React.createElement(ui.CompanionLook, {look: 'older'}, React.createElement(ui.Character, {person})));
  assert.ok(inPage.includes('data-look="older"'), 'the page look is used when none is given');
});

test('the drawing never loops by itself and needs no script to show', () => {
  const css = readFileSync(new URL('../src/companions.css', import.meta.url), 'utf8');
  assert.ok(!/infinite/.test(css), 'no infinite animation');
  assert.ok(/prefers-reduced-motion:reduce\)\{[^}]*cf-pop\{animation:none/.test(css), 'the pop is off for reduced motion');
  const src = readFileSync(new URL('../src/ui/Companion.jsx', import.meta.url), 'utf8');
  assert.ok(/prefers-reduced-motion: reduce/.test(src), 'the blink checks reduced motion');
  assert.ok(draw({person: people[0], live: true}).includes('data-blink="false"'), 'the first picture has open eyes');
});

test('the old text face is gone from the style sheets', () => {
  const css = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');
  assert.ok(!/character-ear|character-face|character-mark/.test(css));
  const main = readFileSync(new URL('../src/main.jsx', import.meta.url), 'utf8');
  assert.ok(!/character-ear|character-face|character-mark/.test(main));
  assert.ok(/from '\.\/ui\/Companion'/.test(main));
});

test('the colour rules pass the token lint', () => {
  const css = readFileSync(new URL('../src/companions.css', import.meta.url), 'utf8');
  assert.deepEqual(lintText(css, 'src/companions.css'), []);
});
