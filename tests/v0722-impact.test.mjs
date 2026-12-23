import {test} from 'node:test';
import assert from 'node:assert/strict';
import {draftImpact} from '../src-v0726/advancement.mjs';
import {prerequisiteContext,reviewPrerequisites} from '../src-v0726/leveler-adapter.mjs';
import {replayAbilityChoices} from '../src-v0726/historical-state.mjs';
const keys=['str','dex','con','int','wis','cha'];
const empty=()=>({boosts:{},skills:{},creation:{items:{},boosts:{},skills:null},retraining:{}});
function actor(level=6){
 const a={id:'a',type:'character',isOwner:true,level,system:{details:{level:{value:level}},build:{attributes:{manual:false,apex:null,boosts:{ancestry:['str','dex'],background:['str','con'],class:'str',1:['str','con','wis','dex'],5:['str','dex','con','wis']},flaws:{ancestry:[]}}},abilities:{},details:{languages:{value:['common']}}},class:{slug:'fighter',system:{classFeatLevels:{value:[1,2,4,6]},skillIncreaseLevels:{value:[3,5,7]},trainedSkills:{value:['athletics'],additional:3},items:{}}},skills:{athletics:{rank:2},stealth:{rank:1}},items:{contents:[]}};
 globalThis.game={user:{getFlag:()=>undefined,setFlag:async()=>{}},packs:new Map(),i18n:{lang:'en'},pf2e:{settings:{variants:{gab:false}}}};
 const raw=replayAbilityChoices(a,empty(),level).raw;a.system.abilities=Object.fromEntries(keys.map(k=>[k,{mod:Math.trunc(raw[k]),base:Math.trunc(raw[k])}]));return a;
}
const feat=req=>({id:'f',_id:'f',name:'f',type:'feat',slug:'f',system:{slug:'f',category:'skill',level:{value:2,taken:null},traits:{value:['general','skill'],rarity:'common'},prerequisites:{value:req.map(value=>({value}))},rules:[]}});
const none={attributes:false,skills:false,languages:false,proficiencies:false,feats:false,any:false};
test('0.7.22-IMP-1 no draft puts nothing in doubt',()=>{assert.deepEqual(draftImpact(actor(),empty()),none);});
test('0.7.22-IMP-2 a past Constitution boost draft changes attributes only, skills and proficiencies stay known',()=>{
 const a=actor(),p=empty();p.boosts[5]=['str','dex','wis','cha'];
 assert.deepEqual(draftImpact(a,p),{...none,attributes:true,any:true});
 const ctx=prerequisiteContext(a,7,{adv:p});
 assert.equal(ctx.baseKnown,false);assert.equal(ctx.known.skills,true);assert.equal(ctx.known.attributes,false);
 assert.equal(reviewPrerequisites(feat(['expert in Athletics']),ctx).checks[0].status,'met');
});
test('0.7.22-IMP-3 a past boost draft that adds or removes Intelligence puts skills and languages in doubt',()=>{
 const a=actor(),p=empty();p.boosts[5]=['str','dex','con','int'];
 const i=draftImpact(a,p);assert.equal(i.skills,true);assert.equal(i.languages,true);assert.equal(i.proficiencies,false);
 const ctx=prerequisiteContext(a,7,{adv:p});assert.equal(ctx.known.skills,false);assert.equal(reviewPrerequisites(feat(['expert in Athletics']),ctx).checks[0].status,'unknown');
});
test('0.7.22-IMP-4 skill drafts (increases, initial skills) change skills only',()=>{
 const a=actor(),p=empty();p.skills[3]=['stealth'];assert.deepEqual(draftImpact(a,p),{...none,skills:true,any:true});
 const q=empty();q.creation.skills=['stealth'];assert.deepEqual(draftImpact(a,q),{...none,skills:true,any:true});
 const ctx=prerequisiteContext(a,7,{adv:q});assert.equal(ctx.known.attributes,true);assert.equal(ctx.known.proficiencies,true);assert.equal(ctx.known.skills,false);
});
test('0.7.22-IMP-5 a future skill draft is not a historical change',()=>{const a=actor(),p=empty();p.skills[7]=['stealth'];p.boosts[10]=['str','dex','con','wis'];assert.deepEqual(draftImpact(a,p),none);});
test('0.7.22-IMP-6 a class draft puts proficiencies, skills and feats in doubt; a retraining draft only when it is not proven safe',()=>{
 const a=actor(),p=empty();p.creation.items.class={slug:'rogue'};const i=draftImpact(a,p);assert.equal(i.proficiencies,true);assert.equal(i.skills,true);assert.equal(i.feats,true);
 const r=empty();r.retraining={x:{level:1}};
 assert.equal(draftImpact(a,r).skills,true);
 assert.deepEqual(draftImpact(a,r,{retrainingSkillSafe:true}),{...none,feats:true,any:true});
});
test('0.7.22-IMP-7 a drafted ancestry or background changes attributes, skills and languages but not class proficiencies',()=>{
 const a=actor(),p=empty();p.creation.items.background={slug:'x'};const i=draftImpact(a,p);assert.equal(i.attributes,true);assert.equal(i.skills,true);assert.equal(i.languages,true);assert.equal(i.proficiencies,false);
});
