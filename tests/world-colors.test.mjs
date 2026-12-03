import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {worlds} from '../src/data.js';

const css=readFileSync(new URL('../src/world-colors.css',import.meta.url),'utf8');
const hubs=readFileSync(new URL('../src/world-hubs.jsx',import.meta.url),'utf8');
const main=readFileSync(new URL('../src/main.jsx',import.meta.url),'utf8');

const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
const lum=h=>{const c=rgb(h).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};
const ratio=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
function tokens(prefix,id){
  const m=css.match(new RegExp('(?:^|\\n)'+prefix.replace(/[[\]]/g,'\\$&')+'\\[data-world='+id+'\\]\\{([^}]*)\\}'));
  assert.ok(m,'token rule for '+prefix+id);
  return Object.fromEntries([...m[1].matchAll(/--w-([a-z]+):(#[0-9a-f]{6})/g)].map(x=>[x[1],x[2]]));
}
const DARK_CARD='#1b3028';

test('every world has light tokens that match src/data.js', ()=>{
  assert.equal(worlds.length,5);
  for(const w of worlds){
    const t=tokens('',w.id);
    assert.equal(t.accent,w.color.toLowerCase(),w.id+' accent');
    assert.equal(t.strong,w.dark.toLowerCase(),w.id+' strong');
    assert.ok(t.tint&&t.ink,w.id+' tint and ink');
  }
});

test('light text pairs reach 4.5:1', ()=>{
  for(const w of worlds){
    const t=tokens('',w.id);
    for(const [bg,name] of [[t.tint,'tint'],[t.accent,'accent'],['#ffffff','white']])
      assert.ok(ratio(t.ink,bg)>=4.5,w.id+' ink on '+name+' '+ratio(t.ink,bg).toFixed(2));
    assert.ok(ratio('#ffffff',t.strong)>=4.5,w.id+' white on strong '+ratio('#ffffff',t.strong).toFixed(2));
  }
});

test('dark theme text pairs reach 4.5:1', ()=>{
  for(const w of worlds){
    const t=tokens('html[data-theme=dark] ',w.id);
    assert.ok(ratio(t.ink,t.tint)>=4.5,w.id+' dark ink on tint '+ratio(t.ink,t.tint).toFixed(2));
    assert.ok(ratio(t.ink,DARK_CARD)>=4.5,w.id+' dark ink on card '+ratio(t.ink,DARK_CARD).toFixed(2));
  }
  assert.match(css,/html\[data-theme=dark\] \.world-hub\[data-world\] \.hub-hero\{background:linear-gradient\(130deg,var\(--w-tint\),var\(--card\)\)\}/);
});

test('the world page sets data-world and the file loads after styles.css', ()=>{
  assert.match(hubs,/className="app-content world-hub" data-world=\{worldId\}/);
  const a=main.indexOf("import './styles.css';"),b=main.indexOf("import './world-colors.css';");
  assert.ok(a>=0&&b>a,'world-colors.css is imported after styles.css');
});
