import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';

const dir=new URL('../src/',import.meta.url);
const files=readdirSync(dir).filter(f=>f.endsWith('.mjs'));

test('POP-1: no browser confirm/alert/prompt in module code (module dialog askConfirm is used)',()=>{
  const hits=[];
  for(const f of files){
    const src=readFileSync(new URL(f,dir),'utf8');
    if(/(^|[^.\w])(window\.|globalThis\.)?(confirm|alert|prompt)\(/m.test(src.replace(/\/\/.*$/gm,'').replace(/askConfirm\(/g,'')))hits.push(f);
  }
  assert.deepEqual(hits,[]);
});

test('POP-2: every askConfirm call passes title and confirmLabel',()=>{
  for(const f of files){
    if(f==='confirm.mjs')continue;
    const src=readFileSync(new URL(f,dir),'utf8');
    for(const m of src.matchAll(/askConfirm\(\{/g)){
      const chunk=src.slice(m.index,m.index+600);
      assert.match(chunk,/title:/,f);
      assert.match(chunk,/confirmLabel:/,f);
    }
  }
});
