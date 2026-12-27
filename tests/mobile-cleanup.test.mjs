import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cleanupWanted,noCanvasAction,applyNoCanvas,promotableWindow,MARKER} from '../src/mobile-cleanup.mjs';

const phone={mobile:true,isGM:false,mode:null,optIn:true};
function env({noCanvas=false,marked=false,guard=false}={}){
 const store=new Map(marked?[[MARKER,'1']]:[]);const session=new Map(guard?[['pf2e-mobile-player.cleanupReload','1']]:[]);
 const e={value:noCanvas,reloads:0,
  get:()=>e.value,set:async v=>{e.value=v;},
  storage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},
  session:{getItem:k=>session.get(k)??null,setItem:(k,v)=>session.set(k,v)},
  reload:()=>{e.reloads++;},store};
 return e;
}

test('CLEAN-1 only phone players without opt-out get the phone view',()=>{
 assert.equal(cleanupWanted(phone),true);
 assert.equal(cleanupWanted({...phone,isGM:true}),false);
 assert.equal(cleanupWanted({...phone,mobile:false}),false);
 assert.equal(cleanupWanted({...phone,mode:'0'}),false);
 assert.equal(cleanupWanted({...phone,optIn:false}),false);
 assert.equal(cleanupWanted({...phone,isGM:undefined}),false);
});
test('CLEAN-2 noCanvas is switched on from off, once, with a marker',async()=>{
 const e=env();assert.equal(await applyNoCanvas(e,phone),'enable');
 assert.equal(e.value,true);assert.equal(e.store.get(MARKER),'1');assert.equal(e.reloads,0);
 e.marked=true;assert.equal(await applyNoCanvas(e,phone),'none');
});
test('CLEAN-3 a value the player set by hand is never touched',async()=>{
 const e=env({noCanvas:true});assert.equal(await applyNoCanvas(e,phone),'none');assert.equal(e.store.has(MARKER),false);
 assert.equal(await applyNoCanvas(e,{...phone,isGM:true}),'none');assert.equal(e.value,true);
});
test('CLEAN-4 restore: module switched it on, view no longer applies, value goes back and the page reloads once',async()=>{
 const e=env({noCanvas:true,marked:true});
 assert.equal(await applyNoCanvas(e,{...phone,isGM:true}),'restore');
 assert.equal(e.value,false);assert.equal(e.store.has(MARKER),false);assert.equal(e.reloads,1);
 const f=env({noCanvas:true,marked:true,guard:true});await applyNoCanvas(f,{...phone,optIn:false});assert.equal(f.reloads,0);
});
test('CLEAN-5 stale marker is dropped without reload or write',async()=>{
 const e=env({noCanvas:false,marked:true});
 assert.equal(await applyNoCanvas(e,{...phone,mobile:false}),'forget');
 assert.equal(e.value,false);assert.equal(e.store.has(MARKER),false);assert.equal(e.reloads,0);
});
test('CLEAN-6 pure decision table',()=>{
 assert.deepEqual(noCanvasAction({wanted:true,noCanvas:false,marked:false}),{action:'enable'});
 assert.deepEqual(noCanvasAction({wanted:false,noCanvas:true,marked:false}),{action:'none'});
 assert.deepEqual(noCanvasAction({wanted:false,noCanvas:true,marked:true}),{action:'restore'});
});
test('CLEAN-7 broken storage never throws',async()=>{
 const e=env();e.storage={getItem(){throw Error('x');},setItem(){throw Error('x');},removeItem(){throw Error('x');}};
 assert.equal(await applyNoCanvas(e,phone),'enable');
});
test('CLEAN-8 windows inside the shell or already raised are not promoted',()=>{
 const mk=(inRoot,cls)=>({nodeType:1,classList:{contains:c=>c===cls}});
 const root={contains:n=>n.inRoot};
 assert.equal(promotableWindow({nodeType:1,classList:{contains:()=>false}},root),true);
 assert.equal(promotableWindow({nodeType:1,inRoot:true,classList:{contains:()=>false}},root),false);
 assert.equal(promotableWindow(mk(false,'mp-native-roll'),root),false);
 assert.equal(promotableWindow(null,root),false);
});
