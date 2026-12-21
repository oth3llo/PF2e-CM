import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadLeveler,safeLevelerEvaluator} from '../src-v0771/leveler-loader.mjs';
const base=dirname(dirname(fileURLToPath(import.meta.url)));
const manifest=JSON.parse(readFileSync(join(base,'module.json'),'utf8'));
test('startup static graph excludes the optional engine; dynamic import target is packaged',()=>{
 const visited=new Set();
 function visit(path){if(visited.has(path))return;visited.add(path);const text=readFileSync(path,'utf8');for(const [,dep] of text.matchAll(/\bfrom\s+['"](\.\/[^'"]+)['"]/g))visit(join(dirname(path),dep));for(const [,dep] of text.matchAll(/\bimport\s*\(\s*['"](\.\/[^'"]+)['"]\s*\)/g))assert.ok(existsSync(join(dirname(path),dep)),dep);}
 visit(join(base,manifest.esmodules[0]));assert.ok([...visited].some(x=>x.endsWith('/leveler-loader.mjs')));assert.ok(![...visited].some(x=>/\/leveler-(?!loader\.mjs)[^/]+\.mjs$/.test(x)));
});
test('deferred loader returns a shared promise and resolves the original adapter',async()=>{const a=loadLeveler();assert.equal(a,loadLeveler());const m=await a;assert.equal(typeof m.createLevelerEvaluator,'function');assert.equal(typeof m.inspectPlanPrerequisites,'function');});
test('unavailable engine context or per-item checker errors are never treated as validated',()=>{const original=console.warn;console.warn=()=>{};try{assert.deepEqual(safeLevelerEvaluator({createLevelerEvaluator(){throw Error('context failure')}},{},1,{})({}),{status:'missing'});const e=safeLevelerEvaluator({createLevelerEvaluator(){return item=>{if(item.fail)throw Error('check failure');return {status:'review'};}}},{},1,{});assert.deepEqual(e({fail:true}),{status:'missing'});assert.deepEqual(e({}),{status:'review'});}finally{console.warn=original;}});
