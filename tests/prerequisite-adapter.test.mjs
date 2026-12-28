import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {accessVerdict,parseGrantList,slugOf} from '../src/access.mjs';
import {skillBounds,boundsFor} from '../src/skill-interval.mjs';
import {setEnglishPrerequisites,clearEnglishPrerequisites,englishPrerequisiteView,englishPrerequisitesInfo} from '../src/english-prerequisites.mjs';
import {prerequisiteContext,reviewPrerequisites} from '../src/leveler-adapter.mjs';
import {replayAbilityChoices} from '../src/historical-state.mjs';
const keys=['str','dex','con','int','wis','cha'];
const empty=()=>({boosts:{},skills:{},creation:{items:{},boosts:{},skills:null},retraining:{}});
function actor(level,skills,{increase=[3,5,7,9,11],rules=[]}={}){
 const flags=new Map(),user={getFlag:(_,k)=>flags.get(k),setFlag:async(_,k,v)=>flags.set(k,structuredClone(v))};
 const a={id:'a',type:'character',isOwner:true,level,system:{details:{level:{value:level}},build:{attributes:{manual:false,apex:null,boosts:{ancestry:['str','dex'],background:['str','con'],class:'str',1:['str','con','wis','int'],5:['str','dex','con','wis'],10:['str','dex','con','int']},flaws:{ancestry:[]}}},abilities:{}},class:{slug:'fighter',system:{classFeatLevels:{value:[1,2]},skillIncreaseLevels:{value:increase},trainedSkills:{value:['athletics'],additional:3},items:{}}},ancestry:{slug:'human',system:{}},background:{slug:'warrior',system:{trainedSkills:{value:['crafting']}}},skills,items:{contents:rules.map((r,i)=>({id:'i'+i,type:'feat',system:{level:{taken:9},rules:[r]}}))},update(){throw Error('actor write');}};
 globalThis.game={user,packs:new Map(),i18n:{lang:'en'},pf2e:{settings:{variants:{gab:false}}}};
 const raw=replayAbilityChoices(a,empty(),level).raw;a.system.abilities=Object.fromEntries(keys.map(k=>[k,{mod:Math.trunc(raw[k]),base:Math.trunc(raw[k])}]));return a;
}
const feat=(id,req,rarity='common',slug=id)=>({id,_id:id,name:id,type:'feat',slug,system:{slug,category:'skill',level:{value:2,taken:null},traits:{value:['general','skill'],rarity},prerequisites:{value:req.map(value=>({value}))},rules:[]}});

function withBuild(a){
 a.items={contents:[{type:'lore',name:'Warfare Lore',slug:'warfare-lore',system:{proficient:{value:2}}},{type:'spellcastingEntry',system:{tradition:{value:'arcane'},prepared:{value:'prepared'}}},{type:'spell',name:'Shield',slug:'shield',system:{traits:{value:['force']}}}]};
 Object.assign(a.system,{perception:{rank:2,senses:[{type:'darkvision'}]},saves:{fortitude:{rank:3},reflex:{rank:2},will:{rank:1}},proficiencies:{defenses:{heavy:{rank:1}},attacks:{martial:{rank:2},simple:{rank:2}}},resources:{focus:{max:1}}});
 return a;
}

const setup=()=>{const a=withBuild(actor(5,{athletics:{rank:2}}));
 Object.assign(a.system,{details:{...a.system.details,languages:{value:['common','elven','dwarven']}},movement:{speeds:{land:{value:25},swim:{value:20}}},traits:{size:{value:'med'}}});
 a.system.proficiencies.attacks.unarmed={rank:1};a.items.contents.push({type:'spellcastingEntry',system:{tradition:{value:'arcane'},prepared:{value:'prepared'},slots:{slot1:{max:3},slot2:{max:3},slot3:{max:2}}}},{type:'feat',system:{traits:{value:['stance']}}},{type:'feat',system:{traits:{value:['stance']}}});return a;};
const check=(a,t,lvl)=>{const c=reviewPrerequisites(feat('x',[t]),prerequisiteContext(a,lvl)).checks[0];return c.status+(c.cause?'/'+c.cause:'');};

test('PREQ-ADP-1 own phrasings are decided through the adapter at the current level, not "?"',()=>{
 const a=setup();
 const expect={'You speak at least three languages.':'met','You speak at least four languages.':'unmet','You have a swim Speed':'met','You have a fly Speed':'unmet',"You don't have a swim Speed.":'unmet',
  'Medium or Small size':'met','Tiny size':'unmet','can cast 3rd rank spells':'met','can cast 4th rank spells':'unmet','expert in any kind of weapon':'met','master proficiency in a weapon':'unmet',
  'expert in at least one saving throw':'met','at least two stances':'met','at least three stances':'unmet'};
 for(const [t,v] of Object.entries(expect))assert.equal(check(a,t,5),v,t);
});
test('PREQ-ADP-2 planned level without a projection: what is met today stays met, what is not met stays unknown (never refuted)',()=>{
 const a=setup();
 assert.equal(check(a,'You speak at least three languages.',6),'met');
 assert.match(check(a,'You speak at least four languages.',6),/^unknown/);
 assert.equal(check(a,'You have a swim Speed',6),'met');
 assert.match(check(a,'You have a fly Speed',6),/^unknown/);
 assert.match(check(a,'can cast 4th rank spells',6),/^unknown/);
});

test('PREQ-ADP-3 planned level with a complete projection: refuted when the projected state says no, met when it says yes',()=>{
 const a=setup();
 const projection={classRules:[{key:'ActiveEffectLike',mode:'upgrade',path:'system.proficiencies.attacks.martial.rank',value:3},{key:'BaseSpeed',selector:'fly-speed',value:30}],featRules:[],complete:true,landSpeed:25,classSlug:'wizard'};
 const ctx=(opts={})=>prerequisiteContext(a,8,{projection,...opts});
 const st=(t,opts)=>{const c=reviewPrerequisites(feat('x',[t]),ctx(opts)).checks[0];return c.status;};
 assert.equal(st('master proficiency in a weapon'),'met');
 // weapon ranks are proven by the projection but never refuted by it (measured: category ranks come out one low)
 assert.equal(st('legendary proficiency in a weapon'),'unknown');
 assert.equal(st('expert in at least one saving throw'),'met');
 assert.equal(st('legendary proficiency in at least one saving throw'),'unmet');
 assert.equal(st('fly Speed of at least 20 feet'),'met');
 assert.equal(st('fly Speed of at least 40 feet'),'unmet');
 assert.equal(st('can cast 4th rank spells'),'met');
 assert.equal(st('can cast 9th rank spells'),'unmet');
 // a plan that grants unnamed things cannot refute
 assert.equal(st('master proficiency in a weapon',{unmodeledGrants:true}),'met');
 // not modelled types never refute
 assert.equal(st('Trained in Warfare Lore'),'met');
 assert.equal(st('Master in Warfare Lore'),'unknown');
});
