import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sourceTitle,sourceAllowed,filterBySource,cleanFilter,collectSources,buildFilter,readFilter,visibleRows,docVisible,DEFAULT_FILTER} from '../src/source-filter.mjs';
import {searchIndex,getChoice} from '../src/compendium.mjs';

const row=(name,title,extra={})=>({name,type:'feat',system:{publication:title===undefined?undefined:{title},...extra}});
const rows=[row('A','Player Core'),row('B','Guns & Gears'),row('C',''),row('D','player core '),{name:'E',type:'feat',system:{source:{value:'Old Book'}}}];
const onlyCore={active:true,allowed:['Player Core'],unknown:true};

test('SRC-01 inactive filter and GM see everything (existing worlds unchanged)',()=>{
  assert.equal(filterBySource(rows,DEFAULT_FILTER,false).length,5);
  assert.equal(filterBySource(rows,onlyCore,true).length,5);
});
test('SRC-02 active filter keeps allowed sources (case and spacing insensitive) and unknown entries by toggle',()=>{
  assert.deepEqual(filterBySource(rows,onlyCore).map(r=>r.name),['A','C','D']);
  assert.deepEqual(filterBySource(rows,{...onlyCore,unknown:false}).map(r=>r.name),['A','D']);
});
test('SRC-03 legacy system.source.value and flat index keys are read',()=>{
  assert.equal(sourceTitle(rows[4]),'Old Book');
  assert.equal(sourceTitle({'system.publication.title':' X  Y '}),'X Y');
  assert.equal(sourceAllowed(rows[4],{active:true,allowed:['old book'],unknown:false}),true);
});
test('SRC-04 cleanFilter repairs broken values',()=>{
  assert.deepEqual(cleanFilter(null),DEFAULT_FILTER);
  assert.deepEqual(cleanFilter({active:true,allowed:['a','a',3,null],unknown:false}),{active:true,allowed:['a','3'],unknown:false});
  assert.equal(cleanFilter({active:'yes'}).active,false);
});
test('SRC-05 collectSources counts per source and unknown entries',()=>{
  const c=collectSources(rows);
  assert.deepEqual(c.sources.map(s=>[s.title,s.count]),[['Guns & Gears',1],['Old Book',1],['Player Core',2]]);
  assert.equal(c.unknown,1);
});
test('SRC-06 buildFilter: everything checked means no filter, otherwise allowed list',()=>{
  assert.equal(buildFilter(['A','B'],['A','B'],true).active,false);
  assert.deepEqual(buildFilter(['A','B'],['A'],true),{active:true,allowed:['A'],unknown:true});
  assert.equal(buildFilter(['A'],['A'],false).active,true);
});
test('SRC-07 world setting drives visibleRows and docVisible; read error means no filter',()=>{
  const mk=(value,isGM=false)=>({user:{isGM},settings:{get:()=>value}});
  assert.equal(visibleRows(rows,mk(onlyCore)).length,3);
  assert.equal(visibleRows(rows,mk(onlyCore,true)).length,5);
  assert.equal(docVisible(rows[1],mk(onlyCore)),false);
  assert.deepEqual(readFilter({settings:{get(){throw Error('x');}}}),DEFAULT_FILTER);
});
test('SRC-08 compendium search and choice respect the filter; planned entries stay reachable',async()=>{
  const docs=new Map(rows.slice(0,3).map((r,i)=>[`i${i}`,{...r,id:`i${i}`}]));
  const pack={collection:'p',visible:true,documentName:'Item',index:{size:3,values:()=>[...docs.values()]},getIndex:async()=>({contents:[...docs.values()]}),getDocument:async id=>docs.get(id)};
  globalThis.game={user:{isGM:false},packs:{contents:[pack]},settings:{get:()=>onlyCore},i18n:{lang:'en'}};
  try{
    assert.deepEqual((await searchIndex(pack,['feat'],'')).map(r=>r.name),['A','C']);
    await assert.rejects(getChoice(pack,'i1',['feat']));
    assert.equal((await getChoice(pack,'i1',['feat'],true)).name,'B');
    assert.equal((await getChoice(pack,'i0',['feat'])).name,'A');
  }finally{delete globalThis.game;}
});
