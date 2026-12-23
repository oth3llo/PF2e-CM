import {test} from 'node:test';
import assert from 'node:assert/strict';
import {suggestFromSheet,acceptSuggestion} from '../src/plan-suggestion.mjs';
import {replayAbilityChoices,exactSkillRanks} from '../src/historical-state.mjs';
const keys=['str','dex','con','int','wis','cha'];
const SK=['athletics','stealth','acrobatics','arcana','society','nature','medicine','survival'];
const empty=()=>({boosts:{},skills:{},creation:{items:{},boosts:{},skills:null},retraining:{}});
function actor(level,ranks,{inc=[3,5,7],extra=[]}={}){
 const a={id:'a',type:'character',isOwner:true,level,system:{details:{level:{value:level}},build:{attributes:{manual:false,apex:null,boosts:{ancestry:['str','dex'],background:['str','con'],class:'str',1:['str','con','wis','dex'],5:['str','dex','con','wis']},flaws:{ancestry:[]}}},abilities:{}},
  class:{slug:'fighter',system:{slug:'fighter',classFeatLevels:{value:[1,2,4]},skillIncreaseLevels:{value:inc},trainedSkills:{value:['athletics'],additional:3},items:{}}},
  skills:Object.fromEntries(SK.map(k=>[k,{rank:ranks[k]??0}])),items:{contents:[...extra]}};
 const store={};globalThis.game={user:{getFlag:(m,k)=>store[k],setFlag:async(m,k,v)=>{store[k]=JSON.parse(JSON.stringify(v));}},packs:new Map(),i18n:{lang:'en'},pf2e:{settings:{variants:{gab:false}}}};
 const raw=replayAbilityChoices(a,empty(),level).raw;a.system.abilities=Object.fromEntries(keys.map(k=>[k,{mod:Math.trunc(raw[k]),base:Math.trunc(raw[k])}]));a.store=store;return a;}
const classGrant={id:'c',type:'class',name:'c',system:{rules:[{key:'ActiveEffectLike',path:'system.skills.athletics.rank',value:1,mode:'upgrade',predicate:[]}],level:{value:1,taken:null}},flags:{system:{rulesSelections:{}}}};
test('0.7.27-SUG-1 ranks of an existing sheet split into starting skills and increases that replay to the same ranks',()=>{
 const a=actor(5,{athletics:2,acrobatics:2,stealth:1,medicine:1},{extra:[classGrant]});
 const s=suggestFromSheet(a,empty());assert.equal(s.ok,true,JSON.stringify(s));
 assert.equal(s.initial.length+s.openInitial,s.limit);
 const inc=Object.values(s.skills).flat().sort();assert.deepEqual(inc,['acrobatics','athletics']);
 // Mit voll besetzter Startliste muss exactSkillRanks genau die Bogenränge liefern.
 const p=empty();p.creation.skills=[...s.initial];p.skills=s.skills;
 while(p.creation.skills.length<s.limit)p.creation.skills.push(SK.find(k=>!p.creation.skills.includes(k)&&a.skills[k].rank===0));
 const r=exactSkillRanks(a,p,5,{live:5});
 assert.ok(r);for(const k of SK)assert.equal(r[k],a.skills[k].rank,k);
});
test('0.7.27-SUG-2 an existing plan or a draft is never overwritten, unexplained ranks are refused',()=>{
 const a=actor(5,{athletics:2,acrobatics:2,stealth:1},{extra:[classGrant]});
 const p=empty();p.creation.skills=['stealth'];assert.equal(suggestFromSheet(a,p).reason,'exists');
 const d=empty();d.retraining={x:{a:1}};assert.equal(suggestFromSheet(a,d).reason,'draft');
 const b=actor(3,{athletics:3,acrobatics:3,stealth:3,medicine:3},{inc:[3],extra:[classGrant]});assert.equal(suggestFromSheet(b,empty()).ok,false);
});
test('0.7.27-SUG-3 open slots stay open: fewer ranks than slots leave increases unfilled',()=>{
 const a=actor(5,{athletics:2,stealth:1},{extra:[classGrant]});
 const s=suggestFromSheet(a,empty());assert.equal(s.ok,true);
 assert.deepEqual(Object.values(s.skills).flat(),['athletics']);assert.equal(s.openIncreases.reduce((n,x)=>n+x.count,0),1);
});
test('0.7.27-SUG-4 accepting stores only the plan flag and never touches the actor',async()=>{
 const a=actor(5,{athletics:2,acrobatics:2,stealth:1,medicine:1},{extra:[classGrant]});a.update=()=>{throw Error('write');};
 const before=JSON.stringify(a.skills);const s=await acceptSuggestion(a,empty());
 assert.equal(JSON.stringify(a.skills),before);const flag=a.store['advancement-a'];assert.deepEqual(flag.creation.skills,s.initial);
 assert.deepEqual(Object.fromEntries(Object.entries(flag.skills).filter(([,v])=>v?.length)),s.skills);
});
function intActor(ranks){
 const a=actor(5,ranks,{extra:[classGrant]});a.system.build.attributes.boosts[5]=['str','dex','con','int'];
 const raw=replayAbilityChoices(a,empty(),5).raw;a.system.abilities=Object.fromEntries(keys.map(k=>[k,{mod:Math.trunc(raw[k]),base:Math.trunc(raw[k])}]));return a;
}
test('0.7.27-INT-1 an Intelligence boost after level 1 owes one skill: the suggestion explains the extra trained skill with it',async()=>{
 const {intSkillOwed}=await import('../src/historical-state.mjs');
 const a=intActor({athletics:2,acrobatics:2,stealth:1,medicine:1,society:1});
 assert.equal(intSkillOwed(a,empty(),5),1);assert.equal(intSkillOwed(a,empty(),4),0);assert.equal(intSkillOwed(a,empty(),1),null);
 const s=suggestFromSheet(a,empty());assert.equal(s.ok,true,JSON.stringify(s));
 assert.equal(Object.values(s.intSkills).flat().length,1);assert.equal(s.openInt.length,0);
 const p=empty();p.creation.skills=[...s.initial];p.skills=s.skills;p.intSkills=s.intSkills;
 const r=exactSkillRanks(a,p,5,{live:5});assert.ok(r,'plan with Int pick is exact');for(const k of SK)assert.equal(r[k],a.skills[k].rank,k);
 // without the pick the plan is not exact (it owes one skill)
 const q={...p,intSkills:{}};assert.equal(exactSkillRanks(a,q,5,{live:5}),null);
});
test('0.7.27-INT-2 an owed Intelligence skill that the sheet does not show stays open, nothing is invented',()=>{
 const a=intActor({athletics:2,acrobatics:2,stealth:1,medicine:1});
 const s=suggestFromSheet(a,empty());assert.equal(s.ok,true,JSON.stringify(s));
 assert.deepEqual(s.openInt,[{level:5,count:1}]);assert.equal(Object.values(s.intSkills).flat().length,0);
});
test('0.7.27-INT-3 accepting stores the Intelligence picks in the plan flag only',async()=>{
 const a=intActor({athletics:2,acrobatics:2,stealth:1,medicine:1,society:1});a.update=()=>{throw Error('write');};
 const s=await acceptSuggestion(a,empty());const flag=a.store['advancement-a'];
 assert.deepEqual(flag.intSkills,s.intSkills);assert.equal(flag.intSkills[5].length,1);
});
test('0.7.27-INT-4 saveIntSkills refuses more picks than owed, duplicates and foreign skills',async()=>{
 const {saveIntSkills}=await import('../src/advancement.mjs');
 const a=intActor({athletics:2});
 await assert.rejects(()=>saveIntSkills(a,5,['arcana','society'],1),/Invalid/);await assert.rejects(()=>saveIntSkills(a,5,['nope'],1),/Invalid/);await assert.rejects(()=>saveIntSkills(a,1,['arcana'],1),/Invalid/);
 await saveIntSkills(a,5,['arcana'],1);assert.deepEqual(a.store['advancement-a'].intSkills,{5:['arcana']});
});
