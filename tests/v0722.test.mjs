import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {advancement,saveInitialSkills,saveCreationItem} from '../src-v0726/advancement.mjs';
import {initialSkillBudget,replayAbilityChoices} from '../src-v0726/historical-state.mjs';
import {skillChoiceSpecs,specAllows,choicesComplete,skillRulesCovered,grantRanksAt,countSkillChoiceSets} from '../src-v0726/feat-choices.mjs';
import {grantInfo,prerequisiteContext,reviewPrerequisites} from '../src-v0726/leveler-adapter.mjs';
import {saveChoice,saveSkillChoice,readPlan,levelSlots} from '../src-v0726/planner.mjs';
const keys=['str','dex','con','int','wis','cha'];
const empty=()=>({boosts:{},skills:{},creation:{items:{},boosts:{},skills:null},retraining:{}});
// Rules exactly as in PF2e 8.7.2, packs/pf2e/feats/skill/level-1/skill-training.json
const skillTraining=()=>({id:'skilltr',_id:'skilltr',name:'Skill Training',type:'feat',slug:'skill-training',system:{slug:'skill-training',category:'skill',level:{value:1},traits:{value:['general','skill'],rarity:'common'},maxTakable:1,prerequisites:{value:[]},rules:[{choices:{config:'skills',predicate:['skill:{choice|value}:rank:0']},flag:'skill',key:'ChoiceSet',prompt:'PF2E.SpecificRule.Prompt.Skill'},{key:'ActiveEffectLike',mode:'upgrade',path:'system.skills.{item|flags.system.rulesSelections.skill}.rank',value:1}]}});
function fixture(level=1,intBoost=true){
 const flags=new Map();const user={getFlag:(_,key)=>flags.get(key),setFlag:async(_,key,value)=>flags.set(key,structuredClone(value))};
 const a={id:'a',type:'character',isOwner:true,level,system:{details:{level:{value:level}},build:{attributes:{manual:false,apex:null,boosts:{ancestry:['str','dex'],background:['str','con'],class:'str',1:['str','con','wis',intBoost?'int':'cha']},flaws:{ancestry:[]}}},abilities:{}},class:{slug:'fighter',system:{classFeatLevels:{value:[1,2]},skillFeatLevels:{value:[2]},generalFeatLevels:{value:[3]},ancestryFeatLevels:{value:[1]},skillIncreaseLevels:{value:[3]},trainedSkills:{value:['athletics'],additional:3},items:{},rules:[]}},ancestry:{slug:'human',system:{rules:[]}},background:{slug:'warrior',system:{trainedSkills:{value:['crafting']},rules:[]}},skills:{athletics:{rank:1},crafting:{rank:1},society:{rank:0},stealth:{rank:0},acrobatics:{rank:1}},items:{contents:[]}};
 globalThis.game={user,packs:new Map(),pf2e:{settings:{variants:{gab:false}}}};
 const raw=replayAbilityChoices(a,empty(),level).raw;a.system.abilities=Object.fromEntries(keys.map(k=>[k,{mod:Math.trunc(raw[k]),base:Math.trunc(raw[k])}]));return {a,user,flags};
}
test('S1 initial skill limit = class skills + Int modifier at level 1, fixed skills apart',()=>{
 const {a}=fixture();const b=initialSkillBudget(a,empty());
 assert.deepEqual({int:b.int,additional:b.additional,choices:b.choices,limit:b.limit,known:b.known},{int:1,additional:3,choices:0,limit:4,known:true});
 assert.deepEqual([...b.fixed].sort(),['athletics','crafting']);
});
test('S2 limit follows the Int modifier of the draft, not of the sheet today',()=>{
 const {a}=fixture(5,false);const b=initialSkillBudget(a,empty());assert.equal(b.int,0);assert.equal(b.limit,3);
 const p=empty();p.boosts[1]=['str','con','wis','int'];assert.equal(initialSkillBudget(a,p).limit,4);
});
test('S3 limit unknown when level-1 choices are incomplete: no limit is invented',()=>{
 const {a}=fixture();delete a.system.build.attributes.boosts[1];const b=initialSkillBudget(a,empty());assert.equal(b.known,false);assert.equal(b.limit,null);
});
test('S4 own skill choices of background or heritage raise the limit',()=>{
 const {a}=fixture();a.background.system.rules=[{key:'ChoiceSet',flag:'bgskill',choices:[{value:'society'},{value:'stealth'}]}];
 assert.equal(initialSkillBudget(a,empty()).choices,1);assert.equal(initialSkillBudget(a,empty()).limit,5);
 assert.equal(countSkillChoiceSets([{key:'ChoiceSet',flag:'x',choices:{config:'weaponGroups'}}]),0);
});
test('S5 draft class item carries its own additional skills and choices',async()=>{
 const {a,user}=fixture();
 await saveCreationItem(a,'class',{id:'c1',type:'class',name:'Rogue',slug:'rogue',system:{slug:'rogue',trainedSkills:{value:['stealth'],additional:7},rules:[],keyAbility:{value:['dex']}}},'pf2e.classes',user);
 const b=initialSkillBudget(a,advancement(a,user));assert.equal(b.additional,7);assert.deepEqual(b.fixed.includes('stealth'),true);
});
test('S6 saving initial skills refuses fixed skills and growth above the limit, but allows shrinking',async()=>{
 const {a,user}=fixture();const b=initialSkillBudget(a,empty());
 await assert.rejects(()=>saveInitialSkills(a,['athletics'],user,b),/Invalid skill selection/);
 await saveInitialSkills(a,['society','stealth','acrobatics'],user,{...b,limit:3});
 await assert.rejects(()=>saveInitialSkills(a,['society','stealth','acrobatics','crafting'],user,{...b,limit:3,fixed:[]}),/Too many/);
 await saveInitialSkills(a,['society','stealth'],user,{...b,limit:1,fixed:[]});
 assert.deepEqual(advancement(a,user).creation.skills,['society','stealth']);
});
test('F1 Skill Training: one skill choice with rank 0 condition and rank 1 grant',()=>{
 const specs=skillChoiceSpecs(skillTraining());assert.equal(specs.length,1);
 assert.deepEqual(specs[0],{flag:'skill',allowed:null,eq:0,unchecked:false,rank:1});
 assert.equal(specAllows(specs[0],'society',{society:0}),true);assert.equal(specAllows(specs[0],'athletics',{athletics:1}),false);
 assert.equal(specAllows(specs[0],'lore',{}),false);assert.equal(specAllows(specs[0],'athletics',null),true);
});
test('F2 skill rank grant is only certain after the skill is chosen',()=>{
 const doc=skillTraining();assert.equal(grantInfo(doc).skills,true);assert.equal(grantInfo(doc,{}).skills,true);
 assert.equal(grantInfo(doc,{skill:'society'}).skills,false);assert.equal(grantInfo(doc,{skill:'notaskill'}).skills,true);
 doc.system.rules.push({key:'ActiveEffectLike',mode:'upgrade',path:'system.proficiencies.attacks.martial.rank',value:1});assert.equal(grantInfo(doc,{skill:'society'}).skills,true);
});
test('F3 list-type skill choices with per-skill predicates and gte conditions',()=>{
 const doc={system:{rules:[{key:'ChoiceSet',flag:'s',choices:[{value:'arcana',predicate:['skill:arcana:rank:0']},{value:'nature',predicate:['skill:nature:rank:0']}]}]}};
 const [s]=skillChoiceSpecs(doc);assert.deepEqual([s.allowed,s.eq,s.unchecked],[['arcana','nature'],0,false]);
 const m=skillChoiceSpecs({system:{rules:[{key:'ChoiceSet',flag:'m',choices:{config:'skills',predicate:[{gte:['skill:{choice|value}:rank',2]}]}}]}})[0];
 assert.equal(specAllows(m,'arcana',{arcana:2}),true);assert.equal(specAllows(m,'arcana',{arcana:1}),false);
 const odd=skillChoiceSpecs({system:{rules:[{key:'ChoiceSet',flag:'o',choices:{config:'skills',predicate:[{or:['a','b']}]}}]}})[0];assert.equal(odd.unchecked,true);assert.equal(specAllows(odd,'arcana',{arcana:3}),true);
 assert.deepEqual(skillChoiceSpecs({system:{rules:[{key:'ChoiceSet',flag:'x',predicate:['deity'],choices:{config:'skills'}}]}}),[]);
 assert.deepEqual(skillChoiceSpecs({system:{rules:[{key:'ChoiceSet',flag:'w',choices:{config:'weaponGroups'}}]}}),[]);
});
test('F4 granted ranks apply per level, a grant that no longer fits is skipped',()=>{
 const spec=skillChoiceSpecs(skillTraining())[0];
 const e=(slot,level,skill)=>({slot,level,skillSpecs:[spec],choices:{skill}});
 assert.equal(grantRanksAt({society:0},[e('a',2,'society')],2).society,1);
 assert.equal(grantRanksAt({society:0},[e('a',2,'society')],3).society,0);
 const twice=[e('a',2,'society'),e('b',4,'society')];assert.equal(grantRanksAt(grantRanksAt({society:0},twice,2),twice,4).society,1);
 assert.equal(grantRanksAt({society:0},[e('a',2,'society')],2,x=>x.slot==='a').society,0);
 assert.equal(grantRanksAt({athletics:2},[e('a',2,'athletics')],2).athletics,2);
 assert.equal(choicesComplete([spec],{skill:'society'}),true);assert.equal(choicesComplete([spec],{}),false);
});
test('F4b Skill Training at level 2 plus increase of the same skill at level 3 gives expert, not trained',async()=>{
 const {a,user}=fixture(1);const slot=levelSlots(a,2).find(s=>s.kind==='skill');assert.ok(slot);
 await saveChoice(a,slot,skillTraining(),'pf2e.feats',user);await saveSkillChoice(a,slot.key,'skill','society',{society:0},user);
 const plan=readPlan(a,user);
 const draft=advancement(a,user);draft.skills[3]=['society'];
 const at=l=>prerequisiteContext(a,l,{plan,adv:draft,user}).state.skills.society;
 assert.deepEqual([at(2),at(3)],[1,2]);
 // an increase on the same level as the feat builds on the granted rank
 const same=levelSlots(a,3).find(s=>s.kind==='general');const other=skillTraining();other.id=other._id='other';other.slug=other.system.slug='natural-x';await saveChoice(a,same,other,'pf2e.feats',user);await saveSkillChoice(a,same.key,'skill','stealth',{stealth:0},user);
 assert.equal(prerequisiteContext(a,3,{plan:readPlan(a,user),adv:draft,user}).state.skills.society,2);
});
test('F5 planning Skill Training stores specs, the skill choice enters the prerequisite state',async()=>{
 const {a,user}=fixture(1);const slot=levelSlots(a,3).find(s=>s.kind==='general');assert.ok(slot);
 const doc=skillTraining();
 await saveChoice(a,slot,doc,'pf2e.feats',user);
 let entry=readPlan(a,user)[0];assert.equal(entry.skillSpecs.length,1);assert.deepEqual(entry.choices,{});
 await assert.rejects(()=>saveSkillChoice(a,slot.key,'skill','athletics',{athletics:1},user),/Invalid skill choice/);
 await assert.rejects(()=>saveSkillChoice(a,slot.key,'skill','lore',null,user),/Invalid skill choice/);
 await assert.rejects(()=>saveSkillChoice(a,slot.key,'nope','society',{society:0},user),/Invalid skill choice/);
 await saveSkillChoice(a,slot.key,'skill','society',{society:0},user);
 entry=readPlan(a,user)[0];assert.deepEqual(entry.choices,{skill:'society'});
 const entries=readPlan(a,user);
 const before=prerequisiteContext(a,2,{plan:entries,user}),after=prerequisiteContext(a,3,{plan:entries,user});
 assert.equal(before.state.skills.society,0);assert.equal(after.state.skills.society,1);
 const skipped=prerequisiteContext(a,3,{plan:entries,user,excludeSlot:slot.key});assert.equal(skipped.state.skills.society,0);
 await saveSkillChoice(a,slot.key,'skill',null,null,user);assert.deepEqual(readPlan(a,user)[0].choices,{});
});
const packDir=process.env.PF2E_PACK_DIR;
test('F6 real pack: Skill Training and Natural Skill are detected (needs PF2E_PACK_DIR)',{skip:!packDir||!existsSync(`${packDir}/skill/level-1/skill-training.json`)},()=>{
 const doc=JSON.parse(readFileSync(`${packDir}/skill/level-1/skill-training.json`,'utf8'));
 assert.equal(skillChoiceSpecs(doc).length,1);assert.equal(skillChoiceSpecs(doc)[0].rank,1);
});

const catFall=(req='trained in Acrobatics')=>({id:'cf',_id:'cf',name:'Cat Fall',type:'feat',slug:'cat-fall',system:{slug:'cat-fall',category:'skill',level:{value:1},traits:{value:['general','skill']},prerequisites:{value:[{value:req}]},rules:[]}});
test('B1 starting skill draft counts as trained for a prerequisite at an earlier level (history), not "rank unknown"',async()=>{
 const {a,user}=fixture(5);a.skills.acrobatics.rank=0;
 await saveInitialSkills(a,['acrobatics'],user);
 const r=reviewPrerequisites(catFall(),prerequisiteContext(a,2,{user}));
 assert.equal(r.checks[0].status,'met');
 // not chosen: stays unknown (cause history), never invented
 const r2=reviewPrerequisites(catFall('trained in Stealth'),prerequisiteContext(a,2,{user}));assert.equal(r2.checks[0].status,'unknown');
 // expert is not proven by a starting skill, and below level 3 nothing on the sheet can make a skill Expert
 assert.equal(reviewPrerequisites(catFall('expert in Acrobatics'),prerequisiteContext(a,2,{user})).checks[0].status,'unmet');
});
test('B2 starting skill draft also counts for a future level',async()=>{
 const {a,user}=fixture(1);a.skills.acrobatics.rank=0;
 await saveInitialSkills(a,['acrobatics'],user);
 assert.equal(reviewPrerequisites(catFall(),prerequisiteContext(a,2,{user})).checks[0].status,'met');
});
