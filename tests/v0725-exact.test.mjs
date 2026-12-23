import {test} from 'node:test';
import assert from 'node:assert/strict';
import {skillCap,expertGrantsPossible,skillBounds} from '../src-v0725/skill-interval.mjs';
import {staticSkillGrants,exactSkillRanks,replayAbilityChoices} from '../src-v0725/historical-state.mjs';
import {prerequisiteContext,reviewPrerequisites} from '../src-v0725/leveler-adapter.mjs';
const keys=['str','dex','con','int','wis','cha'];
const empty=()=>({boosts:{},skills:{},creation:{items:{},boosts:{},skills:null},retraining:{}});
const SK=['athletics','stealth','acrobatics','arcana','society','nature'];
function actor(level=4,{extraItems=[],classSlug='fighter'}={}){
 const a={id:'a',type:'character',isOwner:true,level,system:{details:{level:{value:level}},build:{attributes:{manual:false,apex:null,boosts:{ancestry:['str','dex'],background:['str','con'],class:'str',1:['str','con','wis','dex'],5:['str','dex','con','wis']},flaws:{ancestry:[]}}},abilities:{}},class:{slug:classSlug,system:{slug:classSlug,classFeatLevels:{value:[1,2,4]},skillIncreaseLevels:{value:[3,5,7]},trainedSkills:{value:['athletics'],additional:3},items:{}}},skills:Object.fromEntries(SK.map(k=>[k,{rank:k==='athletics'?2:0}])),items:{contents:[...extraItems]}};
 globalThis.game={user:{getFlag:()=>undefined,setFlag:async()=>{}},packs:new Map(),i18n:{lang:'en'},pf2e:{settings:{variants:{gab:false}}}};
 const raw=replayAbilityChoices(a,empty(),level).raw;a.system.abilities=Object.fromEntries(keys.map(k=>[k,{mod:Math.trunc(raw[k]),base:Math.trunc(raw[k])}]));return a;
}
const feat=req=>({id:'f',_id:'f',name:'f',type:'feat',slug:'f',system:{slug:'f',category:'skill',level:{value:2,taken:null},traits:{value:['general','skill'],rarity:'common'},prerequisites:{value:req.map(value=>({value}))},rules:[]}});
const grantFeat=(rules,taken=1,category='general')=>({id:'g'+Math.random(),type:'feat',name:'g',system:{category,level:{value:taken,taken},rules},flags:{system:{rulesSelections:{skill:'society'}}}});
const aelike=(path,value,extra={})=>({key:'ActiveEffectLike',path,value,mode:'upgrade',...extra});
test('0.7.25-CAP-1 rank ceiling by level: Expert from 3, Master from 7, Legendary from 15; below 3 only when a feat may grant it',()=>{
 assert.equal(skillCap(1,{expertGrants:false}),1);assert.equal(skillCap(2,{expertGrants:false}),1);assert.equal(skillCap(1),2);
 assert.equal(skillCap(3,{expertGrants:false}),2);assert.equal(skillCap(6,{expertGrants:false}),2);assert.equal(skillCap(7),3);assert.equal(skillCap(15),4);
 assert.equal(skillCap(5,{adept:true}),3);assert.equal(skillCap(4,{adept:true}),2);
 assert.deepEqual(skillBounds({rank:3,level:2,expertGrants:false}),{lo:1,hi:1});
 assert.deepEqual(skillBounds({rank:3,level:2}),{lo:2,hi:2});
});
test('0.7.25-CAP-2 expertGrantsPossible: plain trained upgrades do not count, higher ranks do, items above the level do not',()=>{
 const trained=grantFeat([aelike('system.skills.society.rank',1)]),expert=grantFeat([aelike('system.skills.arcana.rank',2)],2),later=grantFeat([aelike('system.skills.arcana.rank',2)],5);
 assert.equal(expertGrantsPossible([trained],1),false);assert.equal(expertGrantsPossible([expert],1),false);assert.equal(expertGrantsPossible([expert],2),true);assert.equal(expertGrantsPossible([later],3),false);
 assert.equal(expertGrantsPossible([],1,{planned:true}),true);
 assert.equal(expertGrantsPossible([grantFeat([aelike('system.skills.{item|flags.system.rulesSelections.skill}.rank','ternary(gte(@actor.level,5),2,1)')],1)],1),true);
});
test('0.7.25-CAP-3 "expert" before level 3 is unmet, unless a feat on the sheet may grant it',()=>{
 const a=actor(4),b=actor(4,{extraItems:[grantFeat([aelike('system.skills.arcana.rank',2)],2)]});a.skills.arcana.rank=2;b.skills.arcana.rank=2;
 assert.equal(reviewPrerequisites(feat(['expert in Athletics']),prerequisiteContext(a,1)).checks[0].status,'unmet');
 assert.equal(reviewPrerequisites(feat(['expert in Arcana']),prerequisiteContext(a,2)).checks[0].status,'unmet');
 assert.equal(reviewPrerequisites(feat(['expert in Arcana']),prerequisiteContext(b,2)).checks[0].status,'unknown');
 assert.equal(reviewPrerequisites(feat(['expert in Arcana']),prerequisiteContext(b,1)).checks[0].status,'unmet');
});
test('0.7.25-GRANT-1 static grants resolve placeholders and level formulas from the item itself, anything else is unresolved',()=>{
 const a=actor(6,{extraItems:[grantFeat([aelike('system.skills.{item|flags.system.rulesSelections.skill}.rank','ternary(gte(@actor.level,5),2,1)')])]});
 assert.deepEqual(staticSkillGrants(a,6,6),{ranks:{society:2},unresolved:false});assert.deepEqual(staticSkillGrants(a,4,6).ranks,{society:1});
 assert.equal(staticSkillGrants(actor(6,{extraItems:[grantFeat([aelike('system.skills.society.rank',2,{predicate:['x']})])]}),6,6).unresolved,true);
 assert.equal(staticSkillGrants(actor(6,{extraItems:[grantFeat([aelike('system.skills.nope.rank',1)])]}),6,6).unresolved,true);
 const noLevel=grantFeat([aelike('system.skills.society.rank',1)],null);assert.equal(staticSkillGrants(actor(6,{extraItems:[noLevel]}),3,6).unresolved,true);
});
function planned(a,{intAt5=false}={}){const p=empty();p.creation.skills=['stealth','acrobatics','arcana'];p.skills[3]=['athletics'];if(intAt5)p.boosts[5]=['str','dex','con','int'];return p;}
test('0.7.25-EXACT-1 a complete plan makes untrained skills untrained and lets Expert be proven',()=>{
 const a=actor(4),p=planned(a);
 const r=exactSkillRanks(a,p,4);assert.ok(r);assert.equal(r.society,0);assert.equal(r.stealth,1);assert.equal(r.athletics,2);
 const ctx=prerequisiteContext(a,4,{adv:p,plan:[]});
 assert.equal(reviewPrerequisites(feat(['trained in Society']),ctx).checks[0].status,'unmet');
 assert.equal(reviewPrerequisites(feat(['trained in Stealth']),ctx).checks[0].status,'met');
 assert.equal(reviewPrerequisites(feat(['expert in Athletics']),ctx).checks[0].status,'met');
});
test('0.7.25-EXACT-2 a gap stays unknown: missing starting skill, missing increase, Intelligence boost, unresolved rule, planned unknown grants',()=>{
 const a=actor(4);let p=planned(a);p.creation.skills=['stealth','acrobatics'];assert.equal(exactSkillRanks(a,p,4),null);
 p=planned(a);p.skills[3]=[];assert.equal(exactSkillRanks(a,p,4),null);
 p=planned(a,{intAt5:true});assert.equal(exactSkillRanks(a,p,6),null);
 assert.equal(exactSkillRanks(actor(4,{extraItems:[grantFeat([aelike('system.skills.society.rank',2,{predicate:['x']})],1)]}),planned(a),4),null);
 assert.equal(exactSkillRanks(a,planned(a),4,{planned:true}),null);
 const q=planned(a);q.retraining={x:{level:1}};assert.equal(exactSkillRanks(a,q,4),null);
 const ctx=prerequisiteContext(a,6,{adv:planned(a,{intAt5:true}),plan:[]});
 assert.equal(reviewPrerequisites(feat(['trained in Society']),ctx).checks[0].status,'unknown');
});
test('0.7.25-EXACT-3 a rank rule on the sheet is added to the plan, and nothing is written to the actor',()=>{
 const a=actor(4,{extraItems:[grantFeat([aelike('system.skills.{item|flags.system.rulesSelections.skill}.rank',1)],1,'classfeature')]});const snap=JSON.stringify(a);
 const r=exactSkillRanks(a,planned(a),4);assert.equal(r.society,1);assert.equal(JSON.stringify(a),snap);
});
test('0.7.26-GRANT-2 creation items count as level 1, nested ternary and class predicates resolve',()=>{
 const item=(type,rules,extra={})=>({id:'i'+Math.random(),type,name:type,system:{rules,level:{value:1,taken:null}},flags:{system:{rulesSelections:{}}},...extra});
 const a=actor(6,{extraItems:[
  item('heritage',[aelike('system.skills.stealth.rank',1)]),
  item('class',[aelike('system.skills.{item|flags.system.rulesSelections.fighterSkill}.rank',1)],{flags:{system:{rulesSelections:{fighterSkill:'athletics'}}}}),
  {...item('feat',[aelike('system.skills.arcana.rank','ternary(gte(@actor.level,15),4,ternary(gte(@actor.level,7),3,2))')]),system:{category:'class',rules:[aelike('system.skills.arcana.rank','ternary(gte(@actor.level,15),4,ternary(gte(@actor.level,7),3,2))')],level:{value:2,taken:2}}},
  {...item('feat',[]),system:{category:'classfeature',level:{value:1,taken:null},rules:[aelike('system.skills.nature.rank',1,{predicate:['class:fighter']}),aelike('system.skills.society.rank',1,{predicate:['class:wizard']})]}}]});
 a.class.slug='fighter';
 const g=staticSkillGrants(a,6,6);
 assert.equal(g.unresolved,false);assert.equal(g.ranks.stealth,1);assert.equal(g.ranks.athletics,1);assert.equal(g.ranks.arcana,2);assert.equal(g.ranks.nature,1);assert.equal(g.ranks.society,undefined);
 assert.equal(staticSkillGrants(a,8,8).ranks.arcana,3);assert.equal(staticSkillGrants(a,1,6).ranks.arcana,undefined);
 const b=actor(6,{extraItems:[{...item('feat',[]),system:{category:'classfeature',level:{value:1,taken:null},rules:[aelike('system.skills.nature.rank',1,{predicate:['class:fighter','item:foo']})]}}]});
 assert.equal(staticSkillGrants(b,6,6).unresolved,true);
});
