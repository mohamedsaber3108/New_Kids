// VP-6: writes docs/execution/brand/characters.html, the character sheet: every companion, each mood, each age look.
// It renders the real component (src/ui/Companion.jsx), so the sheet can never differ from the product.
// Run with: node scripts/brand/make-character-sheet.mjs
import {build} from 'esbuild';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

const root = fileURLToPath(new URL('../../', import.meta.url));
const cache = join(root, 'node_modules/.cache');
mkdirSync(cache, {recursive: true});
const dir = mkdtempSync(join(cache, 'usam-sheet-'));
try {
  const bundle = async (entry, name) => {
    const out = await build({entryPoints: [join(root, entry)], bundle: true, format: 'esm', platform: 'node', write: false, external: ['react', 'react-dom'], loader: {'.jsx': 'jsx'}, jsx: 'automatic'});
    const file = join(dir, name);
    writeFileSync(file, out.outputFiles[0].text);
    return import(pathToFileURL(file).href);
  };
  const ui = await bundle('src/ui/Companion.jsx', 'companion.mjs');
  const {companions} = await bundle('src/data.js', 'data.mjs');
  const css = readFileSync(join(root, 'src/companions.css'), 'utf8');
  const cell = (person, props, label) => `<li class="sheet-cell">${renderToStaticMarkup(React.createElement(ui.Character, {person, size: 'lg', ...props}))}<small>${label}</small></li>`;
  const section = (title, items) => `<section><h2>${title}</h2><ul class="sheet-grid">${items.join('')}</ul></section>`;
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>USAM Kids character sheet</title>
<style>
:root{--usam-ink:#1c2b24;--usam-ink-muted:#4d5d55;--usam-line:#d7dfd9;--usam-surface:#fff;--usam-bg:#f7f6ee;--usam-space-8:8px;--usam-space-16:16px;--usam-radius-md:14px}
body{margin:0;padding:32px;background:var(--usam-bg);color:var(--usam-ink);font-family:system-ui,sans-serif}
h1{margin:0 0 8px}h2{margin:32px 0 12px}p{color:var(--usam-ink-muted);max-width:60ch}
.character.lg{width:96px;height:104px}
${css}
</style></head><body>
<h1>USAM Kids character sheet</h1>
<p>Made from the same component the product uses (src/ui/Companion.jsx). Four moods: idle, happy, thinking, encouraging. Three looks by age: young (6 to 8, bands A and B), mid (9 to 12, band C), older (13 to 15, band D).</p>
${section('All companions (idle, mid look)', companions.map(p => cell(p, {look: 'mid'}, `${p.en} · ${p.ar}`)))}
${section('Four moods (Azouz)', ui.MOODS.map(m => cell(companions[0], {mood: m, look: 'mid'}, m)))}
${section('Three looks by age (Codey, idle)', ui.LOOKS.map(l => cell(companions[2], {look: l}, l)))}
${section('Every companion in every mood', companions.flatMap(p => ui.MOODS.map(m => cell(p, {mood: m, look: 'mid'}, `${p.en} · ${m}`))))}
</body></html>
`;
  mkdirSync(join(root, 'docs/execution/brand'), {recursive: true});
  writeFileSync(join(root, 'docs/execution/brand/characters.html'), html);
  console.log('wrote docs/execution/brand/characters.html (' + companions.length + ' companions)');
} finally {
  rmSync(dir, {recursive: true, force: true});
}
