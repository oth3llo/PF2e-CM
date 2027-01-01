import {test} from 'node:test';
import assert from 'node:assert/strict';
import {orderCharacters,startOptions,resumeActorId} from '../src/start-menu.mjs';

test('START-1 orderCharacters puts the last used character first, rest by name',()=>{
  const list=[{id:'c',name:'Zora'},{id:'a',name:'Ärger'},{id:'b',name:'Bran'}];
  assert.deepEqual(orderCharacters(list,'c').map(x=>x.id),['c','a','b']);
  assert.deepEqual(orderCharacters(list,null).map(x=>x.id),['a','b','c']);
  assert.deepEqual(orderCharacters(list,'zzz').map(x=>x.id),['a','b','c']);
});
test('START-2 orderCharacters tolerates empty lists and missing names',()=>{
  assert.deepEqual(orderCharacters(),[]);
  assert.equal(orderCharacters([{id:'x'},{id:'y',name:'Y'}]).length,2);
});
test('START-3 startOptions: load needs an owned character',()=>{
  assert.equal(startOptions({ownedCount:0}).load,false);
  assert.equal(startOptions({ownedCount:2}).load,true);
});
test('START-4 startOptions: creating is always possible, directly or by request',()=>{
  assert.equal(startOptions({canCreate:true}).create,'direct');
  assert.equal(startOptions({canCreate:false}).create,'request');
  assert.equal(startOptions({buildWrite:false,canCreate:true}).create,'direct');
});
test('START-5 resumeActorId resumes only an existing, loadable last character',()=>{
  const list=[{id:'a'},{id:'b'}];
  assert.equal(resumeActorId(list,'b'),'b');
  assert.equal(resumeActorId(list,'gone'),null);
  assert.equal(resumeActorId(list,null),null);
  assert.equal(resumeActorId([],'a'),null);
  assert.equal(resumeActorId(),null);
});
