import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dependsOnReplaced,prerequisiteContext,reviewPrerequisites} from '../src/leveler-adapter.mjs';
import {replayAbilityChoices} from '../src/historical-state.mjs';
const mk=(id,name,category,extra={})=>({id,_id:id,name,type:'feat',slug:name.toLowerCase().replace(/ /g,'-'),system:{slug:name.toLowerCase().replace(/ /g,'-'),category,level:{value:1,taken:1},traits:{value:[]},rules:[]},...extra});
function fixture(){
 const flags=new Map();const user={getFlag:(_,k)=>flags.get(k),setFlag:async(_,k,v)=>flags.set(k,structuredClone(v))};
 const feats=[mk('f1','Power Attack','class'),mk('f2','Cat Fall','skill'),mk('f3','Dwarven Weapon Familiarity','ancestry'),mk('f4','Shield Block','general',{flags:{pf2e:{grantedBy:{id:'cls'}}}})];
 const a={id:'a',type:'character',isOwner:true,level:3,system:{details:{level:{value:3}},build:{attributes:{manual:false,apex:null,boosts:{ancestry:['str','dex'],background:['str','con'],class:'str',1:['str','con','wis','int']},flaws:{ancestry:[]}}},abilities:{}},class:{id:'cls',slug:'fighter',system:{classFeatLevels:{value:[1,2]},skillIncreaseLevels:{value:[3]},trainedSkills:{value:[],additional:3},items:{}}},ancestry:{id:'anc',slug:'dwarf',system:{}},heritage:{id:'her',slug:'rock',system:{}},background:{id:'bg',slug:'warrior',system:{}},skills:{athletics:{rank:1}},items:{contents:feats,get:id=>feats.find(f=>f.id===id)}};
 globalThis.game={user,packs:new Map(),pf2e:{settings:{variants:{gab:false}}}};
 const raw=replayAbilityChoices(a,{boosts:{},skills:{},creation:{items:{},boosts:{},skills:null},retraining:{}},3).raw;a.system.abilities=Object.fromEntries(['str','dex','con','int','wis','cha'].map(k=>[k,{mod:Math.trunc(raw[k]),base:Math.trunc(raw[k])}]));
 return {a,user,flags,feats};
}
test('C4a a class draft doubts class feats and what the class granted, not skill feats',()=>{
 const {a,feats}=fixture();const d={class:{slug:'wizard'}};
 assert.equal(dependsOnReplaced(a,feats[0],d),true);assert.equal(dependsOnReplaced(a,feats[3],d),true);
 assert.equal(dependsOnReplaced(a,feats[1],d),false);assert.equal(dependsOnReplaced(a,feats[2],d),false);
 assert.equal(dependsOnReplaced(a,feats[2],{ancestry:{slug:'elf'}}),true);assert.equal(dependsOnReplaced(a,feats[0],{ancestry:{slug:'elf'}}),false);
 assert.equal(dependsOnReplaced(a,feats[0],{}),false);
});
const need=(name)=>({id:'x',_id:'x',name:'X',type:'feat',slug:'x',system:{slug:'x',category:'skill',level:{value:2},traits:{value:['general','skill']},prerequisites:{value:[{value:name}]},rules:[]}});
test('C4b with an ancestry draft a prerequisite on a skill feat stays met, one on an ancestry feat is unknown',async()=>{
 const {a,user}=fixture();
 const {saveCreationItem}=await import('../src/advancement.mjs');
 await saveCreationItem(a,'ancestry',{id:'e1',type:'ancestry',name:'Elf',slug:'elf',system:{slug:'elf',boosts:{},flaws:{},trainedSkills:{value:[]}}},'pf2e.ancestries',user);
 const ctx=prerequisiteContext(a,4,{user});
 assert.equal(reviewPrerequisites(need('Cat Fall'),ctx).checks[0].status,'met');
 assert.equal(reviewPrerequisites(need('Dwarven Weapon Familiarity'),ctx).checks[0].status,'unknown');
});
test('C4c without a draft nothing changes: a missing feat that the catalogue knows is "unmet"-capable and a present feat is met',()=>{
 const {a,user}=fixture();const ctx=prerequisiteContext(a,4,{user});
 assert.equal(reviewPrerequisites(need('Power Attack'),ctx).checks[0].status,'met');
});
test('C5 feats without a valid level.taken are listed apart, feats with one are not',async()=>{
 const {featsWithoutLevel}=await import('../src/planner.mjs');
 const {a,feats}=fixture();feats[1].system.level.taken=null;feats[2].system.level.taken=0;feats[3].system.level.taken=21;
 assert.deepEqual(featsWithoutLevel(a).map(f=>f.id),['f2','f3','f4']);
 feats[1].system.level.taken=2;assert.deepEqual(featsWithoutLevel(a).map(f=>f.id),['f3','f4']);
});
