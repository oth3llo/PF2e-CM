import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectSide,prefetchProjection} from '../src/build-projection.mjs';
import {buildBounds} from '../src/build-state.mjs';

const today={proficiencies:{fortitude:2,reflex:1,will:1,perception:1,heavy:1,'heavy-armor':1},weaponProficiencies:{simple:2,martial:2},speeds:new Map(),size:'med',
 spellcasting:{hasClassSpellcasting:true,maxSlotRank:2,spellNames:new Set()}};
const rule=(path,value,extra={})=>({key:'ActiveEffectLike',mode:'upgrade',path,value,...extra});

test('PREQ-PRJ-1 class feature rules raise ranks, speeds, size and slot rank on top of today',()=>{
 const side=projectSide(today,{classRules:[rule('system.saves.reflex.rank',2),rule('system.proficiencies.attacks.martial.rank',3),rule('system.proficiencies.defenses.heavy.rank',2),{key:'BaseSpeed',selector:'swim-speed',value:'@actor.attributes.speed.total'}],
  featRules:[{key:'CreatureSize',value:'large'}],landSpeed:25,classSlug:'wizard',level:5});
 assert.equal(side.proficiencies.reflex,2);assert.equal(side.proficiencies.fortitude,2);
 assert.equal(side.weaponProficiencies.martial,3);
 assert.equal(side.proficiencies.heavy,2);assert.equal(side.proficiencies['heavy-armor'],2);
 assert.equal(side.speeds.get('swim'),25);assert.equal(side.size,'lg');
 assert.equal(side.spellcasting.maxSlotRank,3);
});
test('PREQ-PRJ-2 rules with a predicate, a lower value or a formula are ignored; today is never lowered',()=>{
 const side=projectSide(today,{classRules:[rule('system.saves.will.rank',3,{predicate:['feature:x']}),rule('system.saves.fortitude.rank',1),{key:'BaseSpeed',selector:'fly-speed',value:'floor(@actor.level/2)'}],landSpeed:25});
 assert.equal(side.proficiencies.will,1);assert.equal(side.proficiencies.fortitude,2);assert.equal(side.speeds.size,0);
});
test('PREQ-PRJ-3 a non-caster gets no slot rank; a caster never loses a higher slot rank',()=>{
 assert.equal(projectSide({...today,spellcasting:{hasClassSpellcasting:false}},{classSlug:'wizard',level:9}).spellcasting,undefined);
 assert.equal(projectSide({...today,spellcasting:{hasClassSpellcasting:true,maxSlotRank:9}},{classSlug:'wizard',level:5}).spellcasting.maxSlotRank,9);
});
test('PREQ-PRJ-4 prefetch reads features between today and the level, plus planned feats; a missing document makes it incomplete',async()=>{
 const docs={a:{system:{rules:[rule('system.saves.will.rank',2)]}},b:{system:{rules:[rule('system.saves.will.rank',3)]}}};
 const actor={class:{slug:'fighter',system:{items:{x:{level:3,uuid:'a'},y:{level:7,uuid:'b'},z:{level:1,uuid:'old'},w:{level:9,uuid:'late'}}}},system:{attributes:{speed:{total:25}}}};
 const rows=[{planned:true,level:5,eligibility:'met',doc:{system:{rules:[{key:'CreatureSize',value:'lg'}]}}},{planned:true,level:5,eligibility:'blocked',doc:{system:{rules:[{key:'CreatureSize',value:'huge'}]}}},{planned:true,level:9,eligibility:'met',doc:{system:{rules:[]}}}];
 const got=await prefetchProjection(actor,7,2,rows,{resolve:async u=>docs[u]});
 assert.equal(got.classRules.length,2);assert.equal(got.featRules.length,1);assert.equal(got.complete,true);assert.equal(got.landSpeed,25);
 const miss=await prefetchProjection(actor,7,2,[],{resolve:async u=>u==='b'?null:docs[u]});assert.equal(miss.complete,false);
 assert.equal(await prefetchProjection(actor,2,2,[],{resolve:async()=>null}),null);
});
test('PREQ-PRJ-5 buildBounds: future level carries the projected lower bound; the upper bound only when complete and nothing is unnamed',()=>{
 const actor={class:{slug:'wizard'},items:{contents:[]},system:{saves:{fortitude:{rank:1},reflex:{rank:1},will:{rank:2}},perception:{rank:1}}};
 const projection={classRules:[rule('system.saves.fortitude.rank',2)],featRules:[],complete:true,landSpeed:25,classSlug:'wizard'};
 const b=buildBounds(actor,5,2,[],{projection,project:projectSide});
 assert.equal(b.kind,'future');assert.equal(b.lo.proficiencies.fortitude,2);assert.equal(b.projected,b.lo);
 assert.equal(buildBounds(actor,5,2,[],{projection,project:projectSide,unmodeled:true}).projected,null);
 assert.equal(buildBounds(actor,5,2,[],{projection:{...projection,complete:false},project:projectSide}).projected,null);
 assert.equal(buildBounds(actor,5,2,[]).projected,undefined);
});
