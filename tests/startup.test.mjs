import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync,readdirSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {dirname,join} from 'node:path';
import {spawnSync} from 'node:child_process';
const base=dirname(dirname(fileURLToPath(import.meta.url)));
const manifest=JSON.parse(readFileSync(join(base,'module.json'),'utf8'));
test('all manifest assets exist; folders carry no version',()=>{
 const assets=[...manifest.esmodules,...manifest.styles,...manifest.languages.map(x=>x.path)];
 for(const a of assets){assert.ok(!/(^|\/)[\w-]*v\d{3,}\//.test(a),a);assert.ok(existsSync(join(base,a)),a);}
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
test('release build puts the version into entry, style and language file names',()=>{
 const out=join(base,'dist');const tag='v'+manifest.version;
 const r=spawnSync('python3',[join(base,'tools','build_release.py'),tag],{cwd:base,encoding:'utf8'});assert.equal(r.status,0,r.stderr+r.stdout);
 const built=JSON.parse(readFileSync(join(out,'module.json'),'utf8'));
 for(const a of [...built.esmodules,...built.styles,...built.languages.map(x=>x.path)])assert.ok(a.includes('-'+manifest.version+'.'),a);
});
