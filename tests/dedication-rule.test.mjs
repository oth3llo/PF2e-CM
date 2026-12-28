import {test} from 'node:test';
import assert from 'node:assert/strict';
import {archetypeInfo,dedicationVerdict,dedicationProgress} from '../src/dedication.mjs';
import {ancestryFeatAllowed,ancestryTraits,creatureTraitsOf} from '../src/ancestry-access.mjs';
import {prerequisiteContext,reviewPrerequisites} from '../src/leveler-adapter.mjs';
import {candidateMatches} from '../src/planner.mjs';

const feat=(slug,traits,prereq=[],taken=null)=>({id:slug,_id:slug,type:'feat',name:slug,slug,system:{slug,category:'class',level:{value:2,taken},traits:{value:traits,rarity:'common'},prerequisites:{value:prereq.map(value=>({value}))},rules:[]}});
const ded=(slug)=>feat(slug,['archetype','dedication','multiclass']);
const sub=(slug,req)=>feat(slug,['archetype','multiclass'],[req]);
const info=(f,level=null)=>archetypeInfo(f,{level});

test('DED-1 first dedication is free, a second needs two feats of the first',()=>{
 assert.equal(dedicationVerdict(info(ded('wizard-dedication')),[]).status,'met');
 const priors=[info(ded('fighter-dedication'))];
 assert.equal(dedicationVerdict(info(ded('wizard-dedication')),priors).status,'unmet');
 priors.push(info(sub('basic-maneuver','Fighter Dedication')));
 assert.equal(dedicationVerdict(info(ded('wizard-dedication')),priors).status,'unmet');
 priors.push(info(sub('fighter-resiliency','Fighter Dedication')));
 assert.equal(dedicationVerdict(info(ded('wizard-dedication')),priors).status,'met');
});
test('DED-2 a feat that names another feat of the archetype counts for that archetype',()=>{
 const priors=[info(ded('fighter-dedication')),info(sub('basic-maneuver','Fighter Dedication')),info(sub('advanced-maneuver','Basic Maneuver'))];
 assert.equal(dedicationProgress(priors).counts.get('fighter-dedication'),2);
 assert.equal(dedicationVerdict(info(ded('rogue-dedication')),priors).status,'met');
});
test('DED-3 feats of a second archetype do not complete the first',()=>{
 const priors=[info(ded('fighter-dedication')),info(sub('a','Fighter Dedication')),info(ded('wizard-dedication')),info(sub('b','Wizard Dedication')),info(sub('c','Wizard Dedication'))];
 const v=dedicationVerdict(info(ded('rogue-dedication')),priors);
 assert.equal(v.status,'unmet');assert.deepEqual(v.open,['fighter-dedication']);
});
test('DED-4 archetype feats without a prerequisite name count only while one dedication exists, and an unreadable prior only softens the verdict',()=>{
 const loose=[info(feat('unfettering-strike',['archetype'])),info(feat('snow-step',['archetype']))];
 assert.equal(dedicationVerdict(info(ded('b-dedication')),[info(ded('a-dedication')),...loose]).status,'met');
 assert.equal(dedicationVerdict(info(ded('c-dedication')),[info(ded('a-dedication')),info(ded('b-dedication')),...loose]).status,'unknown');
 assert.equal(dedicationVerdict(info(ded('b-dedication')),[info(ded('a-dedication'))],{unreadable:true}).status,'unknown');
});
test('DED-5 Cavalier Dedication is the one exception, a plain feat is not affected',()=>{
 assert.equal(dedicationVerdict(info(ded('b-dedication')),[info(ded('cavalier-dedication'))]).status,'met');
 assert.equal(dedicationVerdict(info(feat('x',['archetype'])),[info(ded('a-dedication'))]).applies,false);
});

function actorWith(items,level=6){
 const flags=new Map(),user={getFlag:(_,k)=>flags.get(k),setFlag:async()=>{}};
 globalThis.game={user,packs:new Map(),i18n:{lang:'en',localize:k=>k},pf2e:{settings:{variants:{gab:false}}},settings:{get:()=>undefined}};
 return {id:'a',type:'character',isOwner:true,level,system:{details:{level:{value:level}},abilities:{},skills:{},build:{attributes:{boosts:{}}}},skills:{},items:{contents:items,get:id=>items.find(i=>i.id===id)},class:{slug:'rogue',system:{slug:'rogue'}}};
}
test('DED-6 adapter: a dedication is blocked, an unknown prior makes it unknown, the setting turns the rule off',()=>{
 const own=[feat('fighter-dedication',['archetype','dedication','multiclass'],[],2)];
 const a=actorWith(own);
 const candidate=ded('wizard-dedication');
 let report=reviewPrerequisites(candidate,prerequisiteContext(a,6,{plannedArch:new Map()}));
 assert.equal(report.eligibility,'blocked');
 assert.ok(report.checks.some(c=>c.type==='dedicationRule'&&c.status==='unmet'));
 own.push(feat('basic-maneuver',['archetype','multiclass'],['Fighter Dedication'],4),feat('fighter-resiliency',['archetype','multiclass'],['Fighter Dedication'],6));
 report=reviewPrerequisites(candidate,prerequisiteContext(a,6,{plannedArch:new Map()}));
 assert.notEqual(report.eligibility,'blocked');
 own.pop();own.pop();
 globalThis.game.settings.get=(id,k)=>k==='dedicationRule'?false:undefined;
 report=reviewPrerequisites(candidate,prerequisiteContext(a,6,{plannedArch:new Map()}));
 assert.ok(!report.checks.some(c=>c.type==='dedicationRule'));
});
test('DED-7 adapter: a planned feat without information on file makes the verdict unknown, never a false no',()=>{
 const a=actorWith([feat('fighter-dedication',['archetype','dedication','multiclass'],[],2)],3);
 a.class.system={slug:'rogue',classFeatLevels:{value:[4]}};
 const flagsPlan=[{slot:'4:class:0',level:4,kind:'class',pack:'p',id:'x1',identity:'basic-maneuver',name:'Basic Maneuver',classKey:'rogue'}];
 globalThis.game.user.getFlag=(_,k)=>k.startsWith('plan-')?flagsPlan:undefined;
 const report=reviewPrerequisites(ded('wizard-dedication'),prerequisiteContext(a,6,{plannedArch:new Map()}));
 assert.equal(report.eligibility,'unknown');
});

const config={ancestryTraits:{dwarf:'Dwarf',elf:'Elf',human:'Human'},creatureTraits:{humanoid:'Humanoid',fire:'Fire'},spellTraits:{fire:'Fire'}};
const anc=(slug,traits)=>({type:'ancestry',slug,system:{slug,traits:{value:traits}}});
const aFeat=(slug,traits)=>({type:'feat',slug,system:{slug,category:'ancestry',level:{value:1},traits:{value:traits}}});
const dwarf=()=>({ancestry:anc('dwarf',['humanoid','dwarf']),heritage:{type:'heritage',slug:'ancient-blooded-dwarf',system:{slug:'ancient-blooded-dwarf',traits:{value:['dwarf']}}},items:{contents:[]},system:{traits:{value:['dwarf','humanoid']}}});
test('ANC-1 an ancestry slot takes feats of the own ancestry and feats without a creature trait, not of another ancestry',()=>{
 const a=dwarf();
 assert.equal(ancestryFeatAllowed(a,aFeat('rock-runner',['dwarf']),{config}),true);
 assert.equal(ancestryFeatAllowed(a,aFeat('elven-instincts',['elf']),{config}),false);
 assert.equal(ancestryFeatAllowed(a,aFeat('generic',[]),{config}),true);
 assert.equal(ancestryFeatAllowed(a,aFeat('burn',['fire']),{config}),true,'a spell trait is not a creature trait');
});
test('ANC-2 adopted ancestry and mixed ancestry open another ancestry, heritage alias half-elf opens elf',()=>{
 const a=dwarf();a.items.contents.push({type:'feat',slug:'adopted-ancestry',flags:{pf2e:{rulesSelections:{adoptedAncestry:'elf'}}},system:{slug:'adopted-ancestry'}});
 assert.equal(ancestryFeatAllowed(a,aFeat('elven-instincts',['elf']),{config}),true);
 const h={ancestry:anc('human',['humanoid','human']),heritage:{type:'heritage',slug:'half-elf',system:{slug:'half-elf',traits:{value:[]}}},items:{contents:[]},system:{traits:{value:[]}}};
 assert.equal(ancestryFeatAllowed(h,aFeat('elven-instincts',['elf']),{config}),true);
});
test('ANC-3 without ancestry data, without a trait catalogue or with the setting off nothing is filtered',()=>{
 assert.equal(ancestryFeatAllowed({items:{contents:[]}},aFeat('x',['elf']),{config}),true);
 assert.equal(ancestryFeatAllowed(dwarf(),aFeat('x',['elf']),{config:{}}),true);
 assert.equal(ancestryFeatAllowed(dwarf(),aFeat('x',['elf']),{config,enabled:false}),true);
 assert.equal(creatureTraitsOf(aFeat('x',['elf']),{}),null);
});
test('ANC-4 the planner slot uses the filter',()=>{
 globalThis.CONFIG={PF2E:config};globalThis.game={settings:{get:()=>undefined}};
 const slot={kind:'ancestry',level:1,key:'1:ancestry:0'};
 assert.equal(candidateMatches(dwarf(),slot,aFeat('rock-runner',['dwarf'])),true);
 assert.equal(candidateMatches(dwarf(),slot,aFeat('elven-instincts',['elf'])),false);
 delete globalThis.CONFIG;
});
test('DED-8 class features and granted feats without level.taken do not make the verdict unknown',()=>{
 const own=[feat('fighter-dedication',['archetype','dedication','multiclass'],[],2),{...feat('shield-block',['general'],[],null)},{...feat('spellcasting',['wizard'],[],null),system:{...feat('x',[]).system,category:'classfeature',traits:{value:['wizard']},level:{value:1,taken:null}}}];
 const report=reviewPrerequisites(ded('wizard-dedication'),prerequisiteContext(actorWith(own),6,{plannedArch:new Map()}));
 assert.equal(report.eligibility,'blocked');
});
