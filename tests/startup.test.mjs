import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,readdirSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {dirname,join} from 'node:path';
const base=dirname(dirname(fileURLToPath(import.meta.url)));
const manifest=JSON.parse(readFileSync(join(base,'module.json'),'utf8'));
test('all manifest assets use release-specific URLs and exist',()=>{
 const suffix='v'+manifest.version.split('.').map(Number).join('');
 const assets=[...manifest.esmodules,...manifest.styles,...manifest.languages.map(x=>x.path)];
 for(const a of assets){assert.ok(a.split('/')[0].endsWith('-'+suffix),a);assert.ok(existsSync(join(base,a)),a);}
 const entryDir=dirname(join(base,manifest.esmodules[0]));
 for(const name of readdirSync(entryDir).filter(x=>x.endsWith('.mjs'))){
  const source=readFileSync(join(entryDir,name),'utf8');
  for(const [,dependency] of source.matchAll(/\bfrom\s+['"](\.\/[^'"]+)['"]/g)){
   assert.ok(!dependency.includes('..'),dependency);assert.ok(existsSync(join(entryDir,dependency)),dependency);
  }
 }
});
test('manifest entry imports and registers Foundry ready hook',async()=>{
 const hooks=new Map();globalThis.Hooks={on(k,f){hooks.set(k,f)},once(k,f){hooks.set(k,f)}};
 try {await import(pathToFileURL(join(base,manifest.esmodules[0])).href);assert.equal(typeof hooks.get('ready'),'function');}
 finally{delete globalThis.Hooks;}
});
