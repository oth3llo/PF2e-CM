import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkLevelUp,openChoiceSets,hpGainPreview} from '../src/levelup-check.mjs';
import {replayAbilityChoices} from '../src/historical-state.mjs';
const keys=['str','dex','con','int','wis','cha'];
const empty=()=>({boosts:{},skills:{},creation:{items:{},boosts:{},skills:null},retraining:{}});
const SK=['athletics','stealth','acrobatics','arcana'];
function actor(level,{slots={class:[],skill:[],general:[],ancestry:[]},inc=[],hp=10}={}){
 const a={id:'a',type:'character',isOwner:true,level,system:{details:{level:{value:level}},build:{attributes:{manual:false,apex:null,boosts:{ancestry:['str','dex'],background:['str','con'],class:'str',1:['str','con','wis','dex'],5:['str','dex','con','wis']},flaws:{ancestry:[]}}},abilities:{}},
  class:{slug:'fighter',system:{slug:'fighter',hp,classFeatLevels:{value:slots.class},skillFeatLevels:{value:slots.skill},generalFeatLevels:{value:slots.general},ancestryFeatLevels:{value:slots.ancestry},skillIncreaseLevels:{value:inc},trainedSkills:{value:['athletics'],additional:3},items:{}}},
  skills:Object.fromEntries(SK.map(k=>[k,{rank:k==='athletics'?2:0}])),items:{contents:[]},itemTypes:{feat:[]}};
 const raw=replayAbilityChoices(a,empty(),level).raw;a.system.abilities=Object.fromEntries(keys.map(k=>[k,{mod:Math.trunc(raw[k]),base:Math.trunc(raw[k])}]));return a;}
function env(plan,entries=[]){const store={['advancement-a']:plan,['plan-a']:entries};globalThis.game={user:{getFlag:(m,k)=>store[k]},packs:new Map(),i18n:{lang:'en'},pf2e:{settings:{variants:{gab:false}}}};return game.user;}
const target={mode:'group',groupLevel:9};
const LANG={common:['taldane','elven','dwarven'],uncommon:['aklo'],unavailable:['dwarven']};
const deps=(rows=[],doc=null,features=[])=>({inspect:async()=>rows,resolveDoc:async()=>doc,pendingFeatures:async()=>features,languageContext:()=>({rarities:LANG,labels:{}})});
test('0.7.27-LUC-1 nothing to do without an open target level',async()=>{
 env(empty());assert.equal((await checkLevelUp(actor(4),{target:{mode:'group',groupLevel:4},deps:deps()})).status,'none');
 assert.equal((await checkLevelUp(actor(4),{target:{mode:'group',groupLevel:null},deps:deps()})).status,'none');
});
test('0.7.27-LUC-2 a level without choices is ready, with a hit point preview',async()=>{
 const a=actor(3,{hp:10});const user=env(empty());
 const r=await checkLevelUp(a,{user,target,deps:deps()});assert.equal(r.status,'ready');assert.equal(r.level,4);assert.equal(r.preview.hpGain,10+a.system.abilities.con.mod);
});
test('0.7.27-LUC-3 open free boosts block, complete ones pass, an Int boost needs the gained skills',async()=>{
 const a=actor(4);
 let r=await checkLevelUp(a,{user:env(empty()),target,deps:deps()});assert.equal(r.status,'blocked');assert.equal(r.blocked[0].reason,'boosts-open');
 const p=empty();p.boosts[5]=['str','dex','con','wis'];
 r=await checkLevelUp(a,{user:env(p),target,deps:deps()});assert.equal(r.status,'ready');
 const q=empty();q.boosts[5]=['str','dex','con','int'];
 r=await checkLevelUp(a,{user:env(q),target,deps:deps()});assert.equal(r.status,'blocked');assert.equal(r.blocked[0].reason,'intskills-open');assert.equal(r.blocked[0].open,1);
 q.intSkills={5:['stealth']};
 r=await checkLevelUp(a,{user:env(q),target,deps:deps()});assert.equal(r.status,'blocked');assert.equal(r.blocked[0].reason,'languages-open');
 q.intLanguages={5:['elven']};
 r=await checkLevelUp(a,{user:env(q),target,deps:deps()});assert.equal(r.status,'ready');assert.deepEqual(r.preview.intSkills,['stealth']);assert.deepEqual(r.preview.intLanguages,['elven']);assert.equal(r.preview.languages,1);
 q.intLanguages={5:['dwarven']};
 r=await checkLevelUp(a,{user:env(q),target,deps:deps()});assert.equal(r.blocked[0].reason,'languages-invalid','unavailable language');
 q.intLanguages={5:['aklo','elven']};
 r=await checkLevelUp(a,{user:env(q),target,deps:deps()});assert.equal(r.blocked[0].reason,'languages-invalid','too many');
 q.intLanguages={5:['elven']};
 q.intSkills={5:['athletics']};
 r=await checkLevelUp(a,{user:env(q),target,deps:deps()});assert.equal(r.blocked[0].reason,'intskills-invalid','already trained');
 q.intSkills={5:['stealth']};q.skills[5]=['stealth'];
 r=await checkLevelUp(a,{user:env(q),target,deps:deps()});assert.equal(r.blocked.some(b=>b.reason==='intskills-invalid'),true,'not also increased on the same level');
});
test('0.7.27-LUC-4 skill increase: open blocks, chosen passes, over the rank cap blocks',async()=>{
 const a=actor(2,{inc:[3]});
 let r=await checkLevelUp(a,{user:env(empty()),target,deps:deps()});assert.equal(r.blocked[0].reason,'skills-open');
 const p=empty();p.skills[3]=['stealth'];r=await checkLevelUp(a,{user:env(p),target,deps:deps()});assert.equal(r.status,'ready');
 const b=actor(2,{inc:[3]});b.skills.athletics.rank=2;const q=empty();q.skills[3]=['athletics'];
 r=await checkLevelUp(b,{user:env(q),target,deps:deps()});assert.equal(r.blocked[0].reason,'skills-invalid');
});
test('0.7.27-LUC-5 feats: open slot, unmet or unknown prerequisites and open ChoiceSets block; a clean feat passes',async()=>{
 const a=actor(3,{slots:{class:[4],skill:[],general:[],ancestry:[]}});
 let r=await checkLevelUp(a,{user:env(empty()),target,deps:deps()});assert.deepEqual(r.blocked.map(b=>b.reason),['feat-open']);
 const entry={slot:'4:class:0',level:4,pack:'p',id:'x1',name:'Feat X'};
 const user=env(empty(),[entry]);
 const ok=(eligibility)=>deps([{key:'4:class:0',eligibility}],{system:{rules:[]}});
 assert.equal((await checkLevelUp(a,{user,target,deps:ok('met')})).status,'ready');
 assert.equal((await checkLevelUp(a,{user,target,deps:ok('blocked')})).blocked[0].reason,'feat-unmet');
 assert.equal((await checkLevelUp(a,{user,target,deps:ok('unknown')})).blocked[0].reason,'feat-unknown');
 const choice=deps([{key:'4:class:0',eligibility:'met'}],{system:{rules:[{key:'ChoiceSet',flag:'weapon',choices:[]}]}});
 assert.equal((await checkLevelUp(a,{user,target,deps:choice})).blocked[0].reason,'feat-choice');
 const stale=env(empty(),[{...entry,slot:'4:class:7'}]);
 assert.ok((await checkLevelUp(a,{user:stale,target,deps:ok('met')})).blocked.some(b=>b.reason==='feat-stale'));
});
test('0.7.27-LUC-6 class features with an open choice block, those without pass, unreadable ones block',async()=>{
 const a=actor(3);const user=env(empty());
 const plain={name:'Plain',system:{rules:[]}},pick={name:'Pick',system:{rules:[{key:'ChoiceSet',flag:'w',choices:[]}]}},preset={name:'Preset',system:{rules:[{key:'ChoiceSet',flag:'w',selection:'club'}]}};
 assert.equal((await checkLevelUp(a,{user,target,deps:deps([],null,[plain,preset])})).status,'ready');
 const r=await checkLevelUp(a,{user,target,deps:deps([],null,[plain,pick])});assert.deepEqual(r.blocked.map(b=>[b.reason,b.name]),[['class-choice','Pick']]);
 const bad=await checkLevelUp(a,{user,target,deps:{...deps(),pendingFeatures:async()=>{throw Error('x');}}});assert.equal(bad.blocked[0].reason,'class-unreadable');
});
test('0.7.27-LUC-7 the check never writes: plan flags and actor stay as they were',async()=>{
 const a=actor(3);const user=env(empty());let writes=0;user.setFlag=async()=>{writes++;};a.update=()=>{writes++;};
 await checkLevelUp(a,{user,target,deps:deps()});assert.equal(writes,0);
 assert.equal(openChoiceSets({system:{rules:[{key:'ChoiceSet',flag:'s',selection:'x'}]}}).length,0);assert.equal(openChoiceSets({system:{rules:[{key:'ChoiceSet',flag:'s'}]}}).length,1);
});
test('0.14.0-LUC-12 an open feat choice that PF2e can offer is asked live; one that cannot be answered still blocks',async()=>{
 const a=actor(3,{slots:{class:[4],skill:[],general:[],ancestry:[]}});
 const entry={slot:'4:class:0',level:4,pack:'p',id:'x1',name:'Basic Lesson'};
 const user=env(empty(),[entry]);
 const base=deps([{key:'4:class:0',eligibility:'met'}],{system:{rules:[{key:'ChoiceSet',flag:'lesson',choices:{filter:['item:tag:witch-lesson']}}]}});
 const live={...base,classifyFeat:async()=>({mode:'pick'})};
 const r=await checkLevelUp(a,{user,target,deps:live});
 assert.equal(r.status,'ready');assert.deepEqual(r.preview.liveChoices,['Basic Lesson']);
 const desk={...base,classifyFeat:async()=>({mode:'desktop'})};
 assert.equal((await checkLevelUp(a,{user,target,deps:desk})).blocked[0].reason,'feat-choice');
 const broken={...base,classifyFeat:async()=>{throw Error('x');}};
 assert.equal((await checkLevelUp(a,{user,target,deps:broken})).blocked[0].reason,'feat-choice');
});
