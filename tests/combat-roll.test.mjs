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
const {avoidDeath,canHeroReroll,heroReroll,undoLast,snapshot}=await import('../src/combat.mjs');
function heroActor({dying=2,wounded=1,hero=3,hp=0}={}){
  const a=fakeActor({dying,wounded,hp});a.system.resources={heroPoints:{value:hero,max:3}};
  const upd=a.update;a.update=async u=>{for(const [k,v] of Object.entries(u)){if(k==='system.resources.heroPoints.value')a.system.resources.heroPoints.value=v;}await upd(Object.fromEntries(Object.entries(u).filter(([k])=>k.includes('attributes.hp'))));};
  return a;
}
test('HERO-1 avoiding death spends all hero points, ends dying, keeps wounded, stays unconscious and can be undone',async()=>{
  const a=heroActor({dying:3,wounded:1,hero:3});
  const r=await avoidDeath(a);
  assert.equal(r.spent,3);assert.equal(a.system.resources.heroPoints.value,0);
  assert.equal(a._c.dying,undefined);assert.equal(a._c.wounded,1);assert.equal(a._c.unconscious,1);
  await undoLast(a);
  assert.equal(a.system.resources.heroPoints.value,3);assert.equal(a._c.dying,3);assert.equal(a._c.wounded,1);
});
test('HERO-2 avoiding death needs a hero point and 0 HP; a character at 0 HP without dying becomes stable unconscious',async()=>{
  await assert.rejects(()=>avoidDeath(heroActor({hero:0})),/No hero points/);
  await assert.rejects(()=>avoidDeath(heroActor({hp:5,dying:0,hero:1})),/0 HP/);
  const a=heroActor({dying:0,wounded:0,hero:2});delete a._c.dying;delete a._c.unconscious;a.system.attributes.dying.value=0;
  await avoidDeath(a);assert.equal(a._c.unconscious,1);assert.equal(a._c.dying,undefined);assert.equal(a.system.resources.heroPoints.value,0);
});
test('HERO-3 reroll button only for own, not yet rerolled check rolls with a hero point left',()=>{
  const a=heroActor({hero:1});
  globalThis.game={user:{isGM:false},i18n:globalThis.game.i18n,pf2e:{Check:{rerollFromMessage:async()=>{}}}};
  const msg=(over={})=>({actor:{id:a.id},isAuthor:true,rolls:[{}],flags:{pf2e:{context:{type:'skill-check',isReroll:false}}},...over});
  assert.equal(canHeroReroll(a,msg()),true);
  assert.equal(canHeroReroll(a,msg({flags:{pf2e:{context:{type:'skill-check',isReroll:true}}}})),false);
  assert.equal(canHeroReroll(a,msg({flags:{pf2e:{context:{type:'damage-roll'}}}})),false);
  assert.equal(canHeroReroll(a,msg({actor:{id:'other'}})),false);
  assert.equal(canHeroReroll(a,msg({isAuthor:false})),false);
  a.system.resources.heroPoints.value=0;assert.equal(canHeroReroll(a,msg()),false);
});
test('HERO-4 reroll calls PF2e with the hero point resource',async()=>{
  const a=heroActor({hero:2});let args;
  globalThis.game={user:{isGM:false},i18n:globalThis.game.i18n,pf2e:{Check:{rerollFromMessage:async(m,o)=>{args=[m.id,o];}}}};
  await heroReroll(a,{id:'m9',actor:{id:a.id},isAuthor:true,rolls:[{}],flags:{pf2e:{context:{type:'saving-throw'}}}});
  assert.deepEqual(args,['m9',{resource:'hero-points',keep:'new'}]);
  await assert.rejects(()=>heroReroll(a,{id:'m8',actor:{id:'x'},isAuthor:true,rolls:[{}],flags:{pf2e:{context:{type:'saving-throw'}}}}),/not possible/);
});

test('HERO-5 recovery reroll with a hero point: the spent point stays spent, first result undone, new one applied',async()=>{
  const a=heroActor({dying:2,wounded:0,hero:3});a._nextRoll={degreeOfSuccess:2};
  await rollAndApplyRecovery(a);assert.equal(a._c.dying,1);
  a.system.resources.heroPoints.value=2;// PF2e zieht den Punkt vor der neuen Nachricht ab
  const r=await applyRecoveryReroll(a,{id:'h1',rolls:[{degreeOfSuccess:1}]});
  assert.equal(r.applied,true);assert.equal(a._c.dying,3);assert.equal(a.system.resources.heroPoints.value,2);
});
