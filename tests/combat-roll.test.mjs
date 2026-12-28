import {test} from 'node:test';
import assert from 'node:assert/strict';
globalThis.game={i18n:{lang:'en',localize:k=>k}};
const {rollAndApplyRecovery,applyRecoveryReroll,degreeDelta,undoSize}=await import('../src/combat.mjs');
const {recoveryNote}=await import('../src/combat-ui.mjs');

function fakeActor({dying=2,wounded=0,hp=0}={}){
  const a={id:'r'+Math.random(),type:'character',isOwner:true,_c:{dying,wounded,unconscious:1}};
  a.system={attributes:{hp:{value:hp,max:20,temp:0},dying:{value:dying,max:4},wounded:{value:wounded,max:3},doomed:{value:0}}};
  const sync=()=>{for(const k of ['dying','wounded','doomed'])a.system.attributes[k].value=a._c[k]??0;};
  a.update=async u=>{for(const [k,v] of Object.entries(u))a.system.attributes.hp[k.split('.').pop()]=v;};
  a.getCondition=s=>a._c[s]?{slug:s,value:['dying','wounded'].includes(s)?a._c[s]:null,isLocked:false}:null;
  a.increaseCondition=async(s,o={})=>{const n=(a._c[s]??0)+(o.value??1);a._c[s]=o.max?Math.min(n,o.max):n;if(s==='dying')a._c.unconscious=1;sync();};
  a.decreaseCondition=async(s,o={})=>{if(o.forceRemove||(a._c[s]??0)<=1){delete a._c[s];if(s==='dying')delete a._c.unconscious;}else a._c[s]--;sync();};
  a.rollRecovery=async()=>a._nextRoll;
  sync();return a;
}
test('ROLL-1 degree of success maps to the dying change',()=>{
  assert.deepEqual([0,1,2,3].map(degreeDelta),[2,1,-1,-2]);
  assert.equal(degreeDelta(null),null);assert.equal(degreeDelta(7),null);assert.equal(degreeDelta(undefined),null);
});
test('ROLL-2 success lowers dying at once, failure raises it, critical success can stabilize',async()=>{
  const a=fakeActor({dying:2});
  a._nextRoll={degreeOfSuccess:2};
  let r=await rollAndApplyRecovery(a);assert.equal(r.applied,true);assert.equal(a._c.dying,1);
  a._nextRoll={degreeOfSuccess:1};r=await rollAndApplyRecovery(a);assert.equal(a._c.dying,2);
  a._nextRoll={options:{degreeOfSuccess:3}};r=await rollAndApplyRecovery(a);
  assert.equal(a._c.dying,undefined);assert.equal(a._c.wounded,1);assert.equal(a._c.unconscious,1);
  assert.equal(r.plan.dying,0);
});
test('ROLL-3 critical failure at dying 3 is death: nothing but the maximum is written',async()=>{
  const a=fakeActor({dying:3});a._nextRoll={degreeOfSuccess:0};
  const r=await rollAndApplyRecovery(a);
  assert.equal(r.plan.dead,true);assert.equal(a._c.dying,4);
  assert.match(recoveryNote(r),/Dead\. Tell your GM/);
});
test('ROLL-4 cancelled roll or unreadable degree changes nothing',async()=>{
  const a=fakeActor({dying:2});a._nextRoll=null;
  let r=await rollAndApplyRecovery(a);assert.equal(r.applied,false);assert.equal(a._c.dying,2);assert.equal(recoveryNote(r),'');
  a._nextRoll={};r=await rollAndApplyRecovery(a);assert.equal(r.reason,'no-degree');assert.equal(a._c.dying,2);
  assert.match(recoveryNote(r),/by hand/);
  assert.equal(undoSize(a),0);
});
test('ROLL-5 a change during the roll stops the automatic application',async()=>{
  const a=fakeActor({dying:2});
  a.rollRecovery=async()=>{a._c.dying=3;a.system.attributes.dying.value=3;return {degreeOfSuccess:3};};
  const r=await rollAndApplyRecovery(a);
  assert.equal(r.reason,'changed');assert.equal(a._c.dying,3);assert.match(recoveryNote(r),/changed in the meantime/);
});
test('ROLL-6 reroll undoes the first result and applies the new one, once per message',async()=>{
  const a=fakeActor({dying:2});a._nextRoll={degreeOfSuccess:2};
  await rollAndApplyRecovery(a);assert.equal(a._c.dying,1);
  const msg={id:'m1',rolls:[{degreeOfSuccess:1}]};
  const r=await applyRecoveryReroll(a,msg);
  assert.equal(r.applied,true);assert.equal(r.reroll,true);assert.equal(a._c.dying,3,'back to 2, then failure +1');
  assert.match(recoveryNote(r),/rerolled/);
  const again=await applyRecoveryReroll(a,msg);assert.equal(again.reason,'ignored');assert.equal(a._c.dying,3);
});
test('ROLL-7 reroll without our own earlier result does nothing; if the undo is blocked it says so',async()=>{
  const a=fakeActor({dying:2});
  assert.equal((await applyRecoveryReroll(a,{id:'x1',rolls:[{degreeOfSuccess:3}]})).reason,'no-previous');
  a._nextRoll={degreeOfSuccess:2};await rollAndApplyRecovery(a);
  a.system.attributes.hp.value=7;// GM changed HP in between
  const r=await applyRecoveryReroll(a,{id:'x2',rolls:[{degreeOfSuccess:3}]});
  assert.equal(r.reason,'undo-failed');assert.equal(a._c.dying,1);assert.match(recoveryNote(r),/by hand/);
});
