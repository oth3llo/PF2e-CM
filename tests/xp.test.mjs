import {test} from 'node:test';
import assert from 'node:assert/strict';
import {xpState,xpDeduction,parseGain,addXp,pendingApprovals,approveTarget} from '../src/xp.mjs';
const mk=(id,level,xp,max=1000)=>({id,name:id.toUpperCase(),type:'character',isOwner:true,_source:{system:{details:{level:{value:level},xp:{value:xp,max}}}},get level(){return this._source.system.details.level.value;},async update(u){this.calls=(this.calls??[]).concat([u]);for(const [p,v] of Object.entries(u))if(p==='system.details.xp.value')this._source.system.details.xp.value=v;}});
const settings=(on=true)=>{globalThis.game={user:null,settings:{get:(m,k)=>k==='setupDone'?true:k==='writeXp'?on:undefined}};};
test('XP-1 level follows from XP: each full max is one level, capped at 20',()=>{
 assert.deepEqual(xpState(mk('a',3,999)),{value:999,max:1000,level:3,pending:0,derived:3});
 assert.equal(xpState(mk('a',3,1000)).derived,4);assert.equal(xpState(mk('a',3,2500)).derived,5);assert.equal(xpState(mk('a',19,5000)).derived,20);
 assert.equal(xpState(mk('a',3,500,0)).derived,null);assert.equal(xpState(mk('a',3,-50)).value,0);
});
test('XP-2 deduction only with at least max XP, once per level',()=>{
 assert.equal(xpDeduction(mk('a',3,999)),null);assert.deepEqual(xpDeduction(mk('a',3,2500)),{path:'system.details.xp.value',value:1500,taken:1000});assert.equal(xpDeduction(mk('a',3,5,0)),null);
});
test('XP-3 gain input: whole nonzero numbers up to 5000, comma and text refused',()=>{
 assert.equal(parseGain('150'),150);assert.equal(parseGain(' -40 '),-40);assert.equal(parseGain('1,5'),null);assert.equal(parseGain('0'),null);assert.equal(parseGain('5001'),null);assert.equal(parseGain('abc'),null);assert.equal(parseGain(''),null);
});
test('XP-4 addXp writes the sum, never below zero, refuses when off, foreign or during a level up',async()=>{
 settings();const a=mk('a',3,100);await addXp(a,250);assert.equal(a._source.system.details.xp.value,350);await addXp(a,-5000);assert.equal(a._source.system.details.xp.value,0);
 settings(false);await assert.rejects(addXp(a,10),/switched off/);settings();
 const b=mk('b',3,0);b.isOwner=false;await assert.rejects(addXp(b,10),/not editable/);
 const c=mk('c',3,0);c._source.flags={'pf2e-mobile-player':{levelup:{attempt:'x'}}};await assert.rejects(addXp(c,10),/already running/);
 await assert.rejects(addXp(mk('d',3,0),'x'),/whole number/);
});
test('XP-5 pending approvals: only characters whose XP level exceeds the GM target',()=>{
 const list=[mk('a',3,1200),mk('b',3,1200),mk('c',3,100)];
 const group={mode:'group',groupLevel:4,perActor:{}};
 assert.deepEqual(pendingApprovals(list,group).map(x=>x.id),[]);
 const none={mode:'group',groupLevel:null,perActor:{}};
 assert.deepEqual(pendingApprovals(list,none).map(x=>[x.id,x.target,x.derived]),[['a',3,4],['b',3,4]]);
 assert.deepEqual(pendingApprovals(list,{mode:'character',perActor:{a:4}}).map(x=>x.id),['b']);
});
test('XP-6 approve in group mode switches to per character and leaves everybody else as they were',()=>{
 const list=[mk('a',3,1200),mk('b',3,1200),mk('c',3,100)];
 const t=approveTarget({mode:'group',groupLevel:3,perActor:{}},list,[{id:'a',derived:4}]);
 assert.equal(t.mode,'character');assert.deepEqual(t.perActor,{a:4});
 const t2=approveTarget({mode:'group',groupLevel:5,perActor:{}},list,[{id:'a',derived:4}]);assert.deepEqual(t2.perActor,{a:5,b:5,c:5});
 const t3=approveTarget({mode:'character',perActor:{a:6,b:3}},list,[{id:'a',derived:4},{id:'b',derived:4}]);assert.deepEqual(t3.perActor,{a:6,b:4});
});
