import {test} from 'node:test';
import assert from 'node:assert/strict';
import {changeResource,characters,roll,statistics} from '../src/adapter.mjs';
function fixture(){return {type:'character',isOwner:true,system:{attributes:{hp:{value:10,max:19}},resources:{heroPoints:{value:1,max:3}}},update:async function(v){this.last=v;},getStatistic:()=>({check:{roll:async p=>p}}),skills:{athletics:{label:'Athletics',mod:5,rank:1}}};}
test('HP clamps at zero',async()=>{const a=fixture();await changeResource(a,'hp',-30);assert.deepEqual(a.last,{'system.attributes.hp.value':0});});
test('hero points clamp at max',async()=>{const a=fixture();await changeResource(a,'hero',10);assert.deepEqual(a.last,{'system.resources.heroPoints.value':3});});
test('ownership enforced',async()=>{const a=fixture();a.isOwner=false;await assert.rejects(changeResource(a,'hp',1));await assert.rejects(roll(a,'athletics'));});
test('invalid changes rejected',async()=>{await assert.rejects(changeResource(fixture(),'other',1));await assert.rejects(changeResource(fixture(),'hp',NaN));});
test('character filter',()=>{globalThis.game={actors:{contents:[fixture(),{...fixture(),isOwner:false},{...fixture(),type:'npc'}]}};assert.equal(characters().length,1);});
test('delegated roll',async()=>{assert.deepEqual(await roll(fixture(),'athletics'),{skipDialog:true});});
test('skill values',()=>{assert.deepEqual(statistics(fixture(),'skills'),[{slug:'athletics',label:'Athletics',mod:5,rank:1}]);});
import {adjustCondition,setHP,modifiers,conditionChoices} from '../src/adapter.mjs';
test('condition delegates to PF2e',async()=>{const a=fixture();a.increaseCondition=async slug=>slug;assert.equal(await adjustCondition(a,'frightened',1),'frightened');});
test('condition removal delegates to PF2e',async()=>{const a=fixture();a.getCondition=()=>({});a.decreaseCondition=async slug=>slug;assert.equal(await adjustCondition(a,'frightened',-1),'frightened');});
test('condition rejects unknown slug and non-owner',async()=>{const a=fixture();await assert.rejects(adjustCondition(a,'unknown',1));a.isOwner=false;await assert.rejects(adjustCondition(a,'prone',1));});
test('set HP clamps and validates',async()=>{const a=fixture();await setHP(a,50);assert.equal(a.last['system.attributes.hp.value'],19);await assert.rejects(setHP(a,1.5));});
test('roll dialog preference delegated',async()=>{assert.deepEqual(await roll(fixture(),'athletics',false),{skipDialog:false});});
test('modifier details preserve inactive state',()=>{const a=fixture();a.getStatistic=()=>({check:{modifiers:[{label:'Item',modifier:2,ignored:true}]}});assert.deepEqual(modifiers(a,'athletics'),[{label:'Item',value:2,enabled:false}]);});
test('locked condition cannot be changed',async()=>{const a=fixture();a.getCondition=()=>({isLocked:true});a.decreaseCondition=async()=>{};await assert.rejects(adjustCondition(a,'frightened',-1));});
import {strikes,executeStrike,postAction,useBasicAction} from '../src/adapter.mjs';
function fighter(){const a=fixture();const s={type:'strike',ready:true,variants:[{roll:async()=>0},{roll:async()=>1},{roll:async()=>2}],damage:async()=> 'damage',critical:async()=> 'critical'};a.system.actions=[s,{type:'strike',visible:false},{type:'other'}];return [a,s];}
test('native strikes filtered',()=>{const [a,s]=fighter();assert.deepEqual(strikes(a),[s]);a.isOwner=false;assert.deepEqual(strikes(a),[]);});
test('all three native MAP variants delegated',async()=>{const [a,s]=fighter();for(let i=0;i<3;i++)assert.equal(await executeStrike(a,s,'attack',i),i);});
test('normal and critical damage delegated',async()=>{const [a,s]=fighter();assert.equal(await executeStrike(a,s,'damage'),'damage');assert.equal(await executeStrike(a,s,'critical'),'critical');});
test('invalid strike requests rejected',async()=>{const [a,s]=fighter();await assert.rejects(executeStrike(a,s,'attack',3));await assert.rejects(executeStrike(a,{},'damage'));s.ready=false;await assert.rejects(executeStrike(a,s,'damage'));a.isOwner=false;await assert.rejects(executeStrike(a,s,'attack'));});
test('owned action card delegates to item',async()=>{const [a]=fighter();a.items={contents:[{id:'a',type:'action',toMessage:async()=>42}]};assert.equal(await postAction(a,'a'),42);await assert.rejects(postAction(a,'b'));a.isOwner=false;await assert.rejects(postAction(a,'a'));});
test('basic actions bind selected actor and reject unknown slugs',async()=>{const [a]=fighter();globalThis.game={pf2e:{actions:new Map([['trip',{use:async p=>p.actors}]])}};assert.deepEqual(await useBasicAction(a,'trip'),[a]);await assert.rejects(useBasicAction(a,'unknown'));});

import {staminaOf,staminaUpdates,hpUpdates,applyHpChange,setStamina} from '../src/adapter.mjs';
function stamActor(){const calls=[];return {type:'character',isOwner:true,calls,hitPoints:{value:20,max:20,temp:0},system:{attributes:{hp:{value:20,max:20,temp:0,sp:{value:10,max:12}}}},
  calculateHealthDelta({hp,sp,delta}){calls.push({hp,sp,delta});return {updates:{'system.attributes.hp.sp.value':Math.max(0,sp.value-delta)},totalApplied:delta};},
  async update(v){this.last=v;}};}
test('AUD-B10 stamina variant: damage and healing go through the PF2e health calculation, never the plain HP rule',async()=>{
  globalThis.game={pf2e:{settings:{variants:{stamina:true}}}};
  const a=stamActor();
  assert.deepEqual(staminaOf(a),{value:10,max:12});
  await applyHpChange(a,4,'damage');
  assert.equal(a.calls.at(-1).delta,4);assert.deepEqual(a.last,{'system.attributes.hp.sp.value':6});
  await applyHpChange(a,3,'heal');assert.equal(a.calls.at(-1).delta,-3);
  await assert.rejects(()=>applyHpChange(a,0,'damage'),/Invalid/);
  await setStamina(a,50);assert.deepEqual(a.last,{'system.attributes.hp.sp.value':12});
  const plain={type:'character',isOwner:true,system:{attributes:{hp:{value:20,max:20,temp:0}}}};
  assert.throws(()=>staminaUpdates(plain,1,'damage'),/Stamina variant/);
  globalThis.game={pf2e:{settings:{variants:{stamina:false}}}};
  assert.equal(staminaOf(a),null);
  assert.deepEqual(hpUpdates(a,3,'damage',{value:20,max:20,temp:0}),{'system.attributes.hp.value':17});
  delete globalThis.game;
});

test('new conditions are offered and valueless duplicates are not created',async()=>{
 assert.ok(['blinded','deafened','unconscious'].every(s=>conditionChoices.includes(s)));
 assert.ok(!conditionChoices.includes('dying')&&!conditionChoices.includes('hidden'));
 const a=fixture();let n=0;a.getCondition=(s,o)=>o?.all?[{slug:s,value:null}]:null;a.increaseCondition=async()=>{n++;};
 await adjustCondition(a,'blinded',1);assert.equal(n,0);
 const b=fixture();b.getCondition=()=>({readonly:true});b.decreaseCondition=async()=>{};
 await assert.rejects(adjustCondition(b,'blinded',-1));
 const c=fixture();let m=0;c.getCondition=(s,o)=>o?.all?[]:null;c.increaseCondition=async()=>{m++;};
 await adjustCondition(c,'blinded',1);assert.equal(m,1);
});
