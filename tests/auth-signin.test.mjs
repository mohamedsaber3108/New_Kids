// Order 017 kids steps 1-2: sign-in page messages, markup and the full-width sign-in gate.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {authMessage,AUTH_CODES} from '../src/auth-messages.js';

const tr=(ar,en)=>({ar,en});
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');

test('auth messages: every code has Arabic and English text and no raw code is shown',()=>{
 for(const code of [...AUTH_CODES,'unknown_code','Failed to fetch']){
  const m=authMessage(code,tr);
  assert.ok(/[\u0600-\u06FF]/.test(m.ar),code+' has Arabic');
  assert.ok(m.en.length>10,code+' has English');
  assert.ok(!m.en.includes(code)&&!m.ar.includes(code),code+' is not shown raw');
 }
});

test('auth messages: codes the sign-in and sign-up routes return are covered',()=>{
 const server=read('../server/app.mjs');
 for(const code of ['invalid_credentials','rate_limited','email_exists','invalid_registration','origin_mismatch']){
  assert.ok(server.includes("'"+code+"'"),code+' is a real server code');
  assert.ok(AUTH_CODES.includes(code),code+' has a message');
 }
});

test('sign-in page markup: LTR email and password, focusable error, links wrapped, child note',()=>{
 const src=read('../src/operations.jsx');
 assert.ok(src.includes('type="email" dir="ltr"'),'email is LTR');
 assert.ok(src.includes('type="password" dir="ltr"'),'password is LTR');
 assert.ok(src.includes('ref={errorRef}')&&src.includes('errorRef.current?.focus()'),'error gets focus');
 assert.ok(src.includes('{authMessage(error,tr)}'),'error shows a human message');
 assert.ok(src.includes('<div className="auth-links">'),'links are wrapped');
 assert.ok(src.includes('className="auth-note"'),'child note is shown');
});

test('sign-in gate: a page with no sidebar uses the full width',()=>{
 assert.ok(read('../src/auth-shell.css').includes('.app-shell:not(:has(> .app-sidebar)){display:block}'));
 assert.ok(read('../src/main.jsx').includes("import './auth-shell.css';"));
});
