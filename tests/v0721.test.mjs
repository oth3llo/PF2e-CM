import {test} from 'node:test';
import assert from 'node:assert/strict';
import {advancement,hasHistoricalDrafts} from '../src-v0720/advancement.mjs';
import {inspectPlanPrerequisites} from '../src-v0720/leveler-adapter.mjs';
const mkUser=(init={})=>{const flags=new Map(Object.entries(init));return {flags,getFlag:(_,k)=>flags.get(k),setFlag:async(_,k,v)=>flags.set(k,structuredClone(v))};};
function actor(level=10){return {id:'a',type:'character',isOwner:true,level,system:{details:{level:{value:level}},build:{attributes:{manual:false,boosts:{ancestry:['str','dex'],background:['str','con'],class:'str',1:['str','con','wis','int'],5:['str','dex','con','wis'],10:['str','dex','con','int']},flaws:{ancestry:[]}}},abilities:{}},class:{slug:'fighter',system:{classFeatLevels:{value:[1,2,4,6,8,10,12,14,16,18,20]},skillIncreaseLevels:{value:[3,5,7,9,11,13,15,17,19]},trainedSkills:{value:['athletics'],additional:3},items:{}}},skills:{athletics:{rank:2}},items:{contents:[],get:()=>undefined}};}
const feat={id:'f1',_id:'f1',name:'Test Feat',type:'feat',slug:'test-feat',system:{slug:'test-feat',category:'class',level:{value:2,taken:null},traits:{value:['fighter'],rarity:'common'},maxTakable:1,prerequisites:{value:[]},rules:[]}};
const pack={visible:true,documentName:'Item',collection:'pf2e.feats',getIndex:async()=>new Map([['f1',feat]]),getDocument:async()=>feat};
test('0.7.21-1 prerequisite review reads the plan of the named user, not the GM client user',async()=>{
 const a=actor(10),gm=mkUser(),player=mkUser({'plan-a':[{slot:'12:class:0',level:12,kind:'class',pack:'pf2e.feats',id:'f1',identity:'test-feat',classKey:'fighter',name:'Test Feat',state:'review'}]});
 globalThis.game={user:gm,packs:new Map([['pf2e.feats',pack]]),pf2e:{settings:{variants:{}}}};
 const own=await inspectPlanPrerequisites(a);const forPlayer=await inspectPlanPrerequisites(a,null,player);
 assert.equal(own.filter(r=>r.planned).length,0);
 assert.equal(forPlayer.filter(r=>r.planned).length,1);
});
test('0.7.21-2 boost draft equal to the sheet is a leftover, not a historical change; a differing or future draft stays',()=>{
 const a=actor(10),user=mkUser({'advancement-a':{boosts:{5:['str','dex','con','wis'],10:['str','dex','con','cha'],15:['str','dex','con','int']}}});
 globalThis.game={user,pf2e:{settings:{variants:{}}}};
 const p=advancement(a,user);
 assert.equal(p.boosts[5],undefined);
 assert.deepEqual(p.boosts[10],['str','dex','con','cha']);
 assert.deepEqual(p.boosts[15],['str','dex','con','int']);
 assert.equal(hasHistoricalDrafts(a,p),true);
 user.flags.set('advancement-a',{boosts:{5:['wis','con','dex','str'],15:['str','dex','con','int']}});
 assert.equal(hasHistoricalDrafts(a,advancement(a,user)),false);
});
test('0.7.21-3 unknown or inferred source keeps the draft',()=>{
 const a=actor(10);delete a.system.build.attributes.boosts[5];
 const user=mkUser({'advancement-a':{boosts:{5:['str','dex','con','wis']}}});globalThis.game={user,pf2e:{settings:{variants:{}}}};
 assert.deepEqual(advancement(a,user).boosts[5],['str','dex','con','wis']);
});
