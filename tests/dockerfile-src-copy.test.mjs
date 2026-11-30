import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,statSync} from 'node:fs';
import {dirname,resolve,relative,sep,join} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const dockerfile=readFileSync(join(root,'server','Dockerfile'),'utf8').replace(/\\\r?\n/g,' ');
const lines=dockerfile.split(/\r?\n/).map(l=>l.trim());

// Paths (relative to the repo root, forward slashes) the image copies. A directory entry covers its children.
function copied(){
  const out=[];
  for(const l of lines){
    const m=l.match(/^COPY\s+(.*)$/i);
    if(!m) continue;
    const args=m[1].split(/\s+/).filter(a=>!a.startsWith('--'));
    for(const a of args.slice(0,-1)) out.push(a.replace(/^\.\//,'').replace(/\/+$/,'').replace(/^\.$/,''));
  }
  return out;
}
const covered=(file,entries)=>entries.some(e=>e===''||file===e||file.startsWith(e+'/'));

// Server entry files: every "node <file>" in CMD, ENTRYPOINT, RUN or HEALTHCHECK lines.
function entries(){
  const out=new Set();
  for(const l of lines){
    if(!/^(CMD|ENTRYPOINT|RUN|HEALTHCHECK)\b/i.test(l)) continue;
    for(const m of l.matchAll(/\bnode["',\s]+(?:--[\w-]+["',\s]+)*([\w./-]+\.(?:mjs|js|cjs))/g)) out.add(m[1].replace(/^\.\//,''));
  }
  return [...out];
}

const IMPORT_RE=/(?:\bfrom\s*|\bimport\s*\(?\s*|\bimport\s+)['"]((?:\.\.?)\/[^'"]+)['"]/g;
function walk(starts){
  const seen=new Set();
  const stack=[...starts];
  while(stack.length){
    const rel=stack.pop();
    if(seen.has(rel)) continue;
    seen.add(rel);
    const abs=join(root,rel);
    if(!existsSync(abs)||!statSync(abs).isFile()) continue;
    const src=readFileSync(abs,'utf8');
    for(const m of src.matchAll(IMPORT_RE)){
      const target=relative(root,resolve(dirname(abs),m[1])).split(sep).join('/');
      stack.push(target);
    }
  }
  return [...seen];
}

test('Dockerfile runs at least one server entry file',()=>{
  assert.ok(entries().length>0,'no "node <file>" found in server/Dockerfile');
});

test('every src file imported by a server entry is copied into the image',()=>{
  const starts=entries();
  const files=walk(starts);
  const copies=copied();
  const missing=files.filter(f=>f.startsWith('src/')&&!covered(f,copies));
  const absent=files.filter(f=>!existsSync(join(root,f)));
  assert.deepEqual(absent,[],'imported files do not exist: '+absent.join(', '));
  assert.deepEqual(missing,[],'src files imported but not in a COPY line of server/Dockerfile: '+missing.join(', '));
});
