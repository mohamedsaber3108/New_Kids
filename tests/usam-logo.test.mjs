// Order 017/018 UI-01: the official USAM PNG logo files are never redrawn (VP-4 keeps them as the parent brand in the footer), plus kit motion tokens.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const read=p=>readFileSync(new URL(p,import.meta.url));
const text=p=>read(p).toString('utf8');
const isPng=buf=>buf.subarray(0,8).equals(Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]));

test('logo files are the official PNGs (no SVG redraw)',()=>{
 assert.ok(isPng(read('../public/brand/usam-logo.png')),'usam-logo.png is a PNG');
 assert.ok(isPng(read('../public/brand/usam-navigation-logo.png')),'usam-navigation-logo.png is a PNG');
 // the files are byte for byte the official ones (VP-4 changed the header, not these files)
 const sha=f=>createHash('sha256').update(read(f)).digest('hex');
 assert.equal(sha('../public/brand/usam-logo.png'),'1ed14839f7eef7c398fcfeb7914549178635c8b9211a0117858ee7769c8d34bd');
 assert.equal(sha('../public/brand/usam-navigation-logo.png'),'16a845fe41d0ea3ba754b9110fcb76180cb100dbe63e1eaade8e86e9b0c6ccee');
});

test('logo component sets alt, width and height',()=>{
 const src=text('../src/ui/UsamLogo.jsx');
 assert.ok(src.includes('alt="USAM"'));
 assert.ok(src.includes('width={width}')&&src.includes('height={height}'));
 assert.ok(!/\.svg/.test(src),'no SVG logo');
});

// VP-4 (owner decision of 2026-12-22): one final USAM Kids logo. The header and footer Mark is the new symbol with a live-text wordmark; the official USAM PNG stays
// untouched and is shown in the footer as the parent brand.
test('every page shows the one logo: the shared Mark uses the Kids symbol, and the footer keeps the official USAM logo',()=>{
 const main=text('../src/main.jsx');
 assert.ok(main.includes("import {KidsSymbol} from './ui/KidsSymbol.jsx';"));
 assert.ok(main.includes("import {UsamLogo} from './ui/UsamLogo.jsx';"));
 assert.ok(main.includes('function Mark({tr}){return <div className="mark"><KidsSymbol size={38}/>'));
 assert.ok(main.includes('className="by-usam"')&&main.includes('<UsamLogo height={22}/>'),'the footer shows the official USAM logo as the parent brand');
});

test('kit motion tokens are imported and keep the reduced-motion block',()=>{
 assert.ok(text('../src/brand.css').includes("@import './kit/motion-tokens.css';"));
 const kit=text('../src/kit/motion-tokens.css');
 assert.ok(kit.includes('--usam-motion-duration-hover'));
 assert.ok(kit.includes('@media (prefers-reduced-motion: reduce)'));
});
