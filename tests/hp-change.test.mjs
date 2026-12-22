import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
const dir=readdirSync('.').find(d=>/^src-v\d+$/.test(d));
const {hpDelta}=await import(pathToFileURL(join(process.cwd(),dir,'adapter.mjs')).href);
const V='system.attributes.hp.value',T='system.attributes.hp.temp';
test('HP-1 damage drains temporary HP first',()=>{
  assert.deepEqual(hpDelta({value:70,max:80,temp:12},14,'damage'),{[V]:68,[T]:0});
  assert.deepEqual(hpDelta({value:70,max:80,temp:12},5,'damage'),{[V]:70,[T]:7});
});
test('HP-2 damage without temporary HP does not write temp and never drops below 0',()=>{
  assert.deepEqual(hpDelta({value:3,max:80,temp:0},50,'damage'),{[V]:0});
});
test('HP-3 healing is capped at max and leaves temporary HP alone',()=>{
  assert.deepEqual(hpDelta({value:70,max:80,temp:12},100,'heal'),{[V]:80});
});
test('HP-4 invalid input is rejected',()=>{
  for(const amount of [0,-3,1.5,NaN,10000])assert.throws(()=>hpDelta({value:5,max:10,temp:0},amount,'damage'));
  assert.throws(()=>hpDelta({value:5,max:10,temp:0},3,'drain'));
  assert.throws(()=>hpDelta({value:NaN,max:10,temp:0},3,'heal'));
});
test('HP-5 max 0 is rejected',()=>{
  assert.throws(()=>hpDelta({value:0,max:0,temp:0},3,'heal'));
});
