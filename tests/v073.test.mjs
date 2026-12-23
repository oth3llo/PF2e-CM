import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {accessVerdict,parseGrantList,slugOf} from '../src-v0721/access.mjs';
import {skillBounds,boundsFor} from '../src-v0721/skill-interval.mjs';
import {setEnglishPrerequisites,clearEnglishPrerequisites,englishPrerequisiteView,englishPrerequisitesInfo} from '../src-v0721/english-prerequisites.mjs';
import {prerequisiteContext,reviewPrerequisites} from '../src-v0721/leveler-adapter.mjs';
import {replayAbilityChoices} from '../src-v0721/historical-state.mjs';
const keys=['str','dex','con','int','wis','cha'];
const empty=()=>({boosts:{},skills:{},creation:{items:{},boosts:{},skills:null},retraining:{}});
const table=JSON.parse(readFileSync(new URL('../src-v0721/prerequisites-en.json',import.meta.url)));
function actor(level,skills,{increase=[3,5,7,9,11],rules=[]}={}){
 const flags=new Map(),user={getFlag:(_,k)=>flags.get(k),setFlag:async(_,k,v)=>flags.set(k,structuredClone(v))};
 const a={id:'a',type:'character',isOwner:true,level,system:{details:{level:{value:level}},build:{attributes:{manual:false,apex:null,boosts:{ancestry:['str','dex'],background:['str','con'],class:'str',1:['str','con','wis','int'],5:['str','dex','con','wis'],10:['str','dex','con','int']},flaws:{ancestry:[]}}},abilities:{}},class:{slug:'fighter',system:{classFeatLevels:{value:[1,2]},skillIncreaseLevels:{value:increase},trainedSkills:{value:['athletics'],additional:3},items:{}}},ancestry:{slug:'human',system:{}},background:{slug:'warrior',system:{trainedSkills:{value:['crafting']}}},skills,items:{contents:rules.map((r,i)=>({id:'i'+i,type:'feat',system:{level:{taken:9},rules:[r]}}))},update(){throw Error('actor write');}};
 globalThis.game={user,packs:new Map(),i18n:{lang:'en'},pf2e:{settings:{variants:{gab:false}}}};
 const raw=replayAbilityChoices(a,empty(),level).raw;a.system.abilities=Object.fromEntries(keys.map(k=>[k,{mod:Math.trunc(raw[k]),base:Math.trunc(raw[k])}]));return a;
}
const feat=(id,req,rarity='common',slug=id)=>({id,_id:id,name:id,type:'feat',slug,system:{slug,category:'skill',level:{value:2,taken:null},traits:{value:['general','skill'],rarity},prerequisites:{value:req.map(value=>({value}))},rules:[]}});

test('V073-ACC-1 common feats are open; uncommon, rare and unique need a GM grant',()=>{
 const none={slugs:new Set(),uncommon:false};
 assert.deepEqual(accessVerdict(feat('a',[],'common'),none),{granted:true,reason:'common',rarity:'common'});
 for(const r of ['uncommon','rare','unique'])assert.equal(accessVerdict(feat('a',[],r),none).granted,false);
});
test('V073-ACC-2 world list and uncommon switch grant access, uncommon switch does not open rare',()=>{
 const table={slugs:parseGrantList('foo-bar,\nbaz'),uncommon:true};
 assert.equal(accessVerdict(feat('x',[],'uncommon'),table).granted,true);
 assert.equal(accessVerdict(feat('x',[],'rare'),table).granted,false);
 assert.equal(accessVerdict(feat('foo-bar',[],'rare'),table).granted,true);
 assert.equal(accessVerdict(feat('baz',[],'unique'),table).granted,true);
 assert.equal(accessVerdict({name:'Zerstörungsschlag/Smashing Strike',system:{traits:{rarity:'rare'}}},{slugs:parseGrantList('smashing-strike'),uncommon:false}).granted,true);
 assert.equal(slugOf({system:{slug:' Foo '}}),'foo');
});
test('V073-SKI-1 skill bounds: upper bound capped by level and rank, lower bound only from fixed training and unaccounted later sources',()=>{
 assert.deepEqual(skillBounds({rank:3,level:3}),{lo:2,hi:2});
 assert.deepEqual(skillBounds({rank:3,level:8,laterIncreases:1}),{lo:2,hi:3});
 assert.deepEqual(skillBounds({rank:1,level:3,fixedTrained:true,laterIncreases:5}),{lo:1,hi:1});
 assert.deepEqual(skillBounds({rank:3,level:3,unmodelledLater:true}),{lo:0,hi:2});
 assert.equal(skillBounds({rank:undefined,level:3}),null);
});
test('V073-SKI-2 historic skill requirement: proven unmet only by the upper bound, proven met only by the lower bound, else unknown',()=>{
 const a=actor(10,{athletics:{rank:1},crafting:{rank:1},society:{rank:2},arcana:{rank:0}},{increase:[]});
 const expert=reviewPrerequisites(feat('e',['expert in Athletics']),prerequisiteContext(a,3));
 assert.equal(expert.checks[0].status,'unmet');assert.equal(expert.eligibility,'blocked');
 const fixed=reviewPrerequisites(feat('t',['trained in Crafting']),prerequisiteContext(a,3));
 assert.equal(fixed.checks[0].status,'met');assert.equal(fixed.eligibility,'met');
 const open=reviewPrerequisites(feat('o',['trained in Society']),prerequisiteContext(a,3));
 assert.equal(open.checks[0].status,'unknown');assert.equal(open.checks[0].cause,'history');
 const none=reviewPrerequisites(feat('n',['trained in Arcana']),prerequisiteContext(a,3));
 assert.equal(none.checks[0].status,'unmet');
});
test('V073-SKI-3 a later rank-granting rule or a historical draft removes the lower bound; today never stands in for the past',()=>{
 const a=actor(10,{athletics:{rank:1},crafting:{rank:1}},{increase:[],rules:[{key:'ChoiceSet'}]});
 assert.equal(boundsFor(a,3,10,{fixedTrained:new Set(['crafting'])}).lo.crafting,1);
 assert.equal(boundsFor(a,3,10,{}).lo.athletics,0);
 const ctx=prerequisiteContext(a,3);assert.equal(ctx.baseKnown,false);assert.ok(ctx.skillBounds);
 const b=actor(10,{athletics:{rank:1}});b.system.build.attributes.boosts[3]=['str'];
 b.skills.athletics.rank=1;
});
test('V073-SKI-4 current and future levels are unchanged by bounds',()=>{
 const a=actor(10,{athletics:{rank:2}});
 assert.equal(prerequisiteContext(a,10).skillBounds,null);assert.equal(prerequisiteContext(a,12).skillBounds,null);
 assert.equal(reviewPrerequisites(feat('e',['expert in Athletics']),prerequisiteContext(a,10)).checks[0].status,'met');
});
test('V073-EN-1 English table: German prerequisite texts are replaced by the English originals for parsing and mapped back for display',()=>{
 setEnglishPrerequisites({pf2eVersion:'8.7.2',packs:{'pf2e.feats-srd':{abc:['trained in Athletics']}}});
 try{
  game.i18n.lang='de';
  const german={...feat('abc',['Geübt in Athletik']),mpPack:'pf2e.feats-srd'};
  const view=englishPrerequisiteView(german);
  assert.equal(view.english,true);assert.equal(view.feat.system.prerequisites.value[0].value,'trained in Athletics');
  assert.equal(view.display('trained in Athletics'),'Geübt in Athletik');
  const a=actor(10,{athletics:{rank:2}});
  const report=reviewPrerequisites(german,prerequisiteContext(a,10));
  assert.equal(report.checks[0].status,'met');assert.equal(report.checks[0].label,'Geübt in Athletik');
  game.i18n.lang='en';assert.equal(englishPrerequisiteView(german).english,false);
  game.i18n.lang='de';assert.equal(englishPrerequisiteView({...german,mpPack:'other.pack'}).english,false);
  assert.equal(englishPrerequisiteView({...german,flags:{},uuid:'Compendium.pf2e.feats-srd.Item.abc',mpPack:undefined}).english,true);
 }finally{clearEnglishPrerequisites();}
 assert.equal(englishPrerequisitesInfo().count,0);
});
test('V073-EN-2 shipped table matches the PF2e version of the manifest and covers all feats with prerequisites',()=>{
 const manifest=JSON.parse(readFileSync(new URL('../module.json',import.meta.url)));
 assert.equal(table.pf2eVersion,manifest.relationships.systems[0].compatibility.minimum);
 assert.ok(Object.keys(table.packs['pf2e.feats-srd']).length>4000);
 assert.equal(setEnglishPrerequisites(table),Object.keys(table.packs['pf2e.feats-srd']).length);clearEnglishPrerequisites();
});
test('V073-UI-1 slot label keeps the number glued to the first word',()=>{
 const main=readFileSync(new URL('../src-v0721/main.mjs',import.meta.url),'utf8');
 assert.ok(main.includes("`${i+1}.\\u00a0${t('Ability boost')}`"));
 assert.ok(!main.includes("`${t('Ability boosts')} ${i+1}`"));
});

test('V073-EN-3 display falls back to the translated entry when the English and translated texts are structured differently',()=>{
 setEnglishPrerequisites({pf2eVersion:'8.7.2',packs:{'pf2e.feats-srd':{abc:['trained in Athletics','Strength +2']}}});
 try{
  game.i18n.lang='de';
  const german={...feat('abc',['Geübt in Athletik, Alternativtext ohne Struktur','Stärke +2']),mpPack:'pf2e.feats-srd'};
  const view=englishPrerequisiteView(german);
  assert.equal(view.display('Strength +2'),'Stärke +2');
  assert.notEqual(view.display('trained in Athletics'),'trained in Athletics');
 }finally{clearEnglishPrerequisites();}
});

import {whenBabeleReady,babelePending} from '../src-v0721/babele.mjs';
test('V0731-BAB-1 index reads wait for Babele, continue at once without it and never hang',async()=>{
 const g={modules:{get:id=>id==='babele'?{active:true}:null},babele:{initialized:false}};
 assert.equal(babelePending(g),true);
 let fire;const hooks={once:(name,cb)=>{if(name==='babele.ready')fire=cb;}};
 const p=whenBabeleReady({game:g,hooks,timeoutMs:5000});let resolved=false;p.then(()=>resolved=true);
 await new Promise(r=>setTimeout(r,20));assert.equal(resolved,false);fire();assert.equal(await p,true);
 assert.equal(await whenBabeleReady({game:{modules:{get:()=>null}}}),true);
 assert.equal(await whenBabeleReady({game:{modules:{get:()=>({active:true})},babele:{initialized:true}}}),true);
 const slow=await whenBabeleReady({game:g,hooks:{once(){}},timeoutMs:30});assert.equal(slow,false);
});

test('V0731-FUT-1 future level: unmet skill is unmet; with unmodelled planned skill grants it is open with the cause "future"',()=>{
 const a=actor(5,{nature:{rank:0},athletics:{rank:1}});
 const r=reviewPrerequisites(feat('n',['trained in Nature']),prerequisiteContext(a,6));
 assert.equal(r.checks[0].status,'unmet');
 const open=reviewPrerequisites(feat('n',['trained in Nature']),{...prerequisiteContext(a,6),skillGrantsUnknown:true});
 assert.equal(open.checks[0].status,'unknown');assert.equal(open.checks[0].cause,'future');
 const past=reviewPrerequisites(feat('n',['trained in Nature']),prerequisiteContext(actor(10,{nature:{rank:1}}),3));
 assert.notEqual(past.checks[0]?.cause,'future');
});
test('V0731-J11 uncommon feat without further prerequisite: blocked without GM grant, selectable with grant',()=>{
 const u=feat('smashing-strike',[],'uncommon');
 assert.equal(accessVerdict(u,{slugs:new Set(),uncommon:false}).granted,false);
 assert.equal(accessVerdict(u,{slugs:parseGrantList('smashing-strike'),uncommon:false}).granted,true);
 assert.equal(accessVerdict(u,{slugs:new Set(),uncommon:true}).granted,true);
 assert.notEqual(reviewPrerequisites(u,prerequisiteContext(actor(5,{athletics:{rank:1}}),6)).eligibility,'blocked');
});

function withBuild(a){
 a.items={contents:[{type:'lore',name:'Warfare Lore',slug:'warfare-lore',system:{proficient:{value:2}}},{type:'spellcastingEntry',system:{tradition:{value:'arcane'},prepared:{value:'prepared'}}},{type:'spell',name:'Shield',slug:'shield',system:{traits:{value:['force']}}}]};
 Object.assign(a.system,{perception:{rank:2,senses:[{type:'darkvision'}]},saves:{fortitude:{rank:3},reflex:{rank:2},will:{rank:1}},proficiencies:{defenses:{heavy:{rank:1}},attacks:{martial:{rank:2},simple:{rank:2}}},resources:{focus:{max:1}}});
 return a;
}
test('V0740-BUILD-1 build state: proficiencies, lore, senses and spellcasting decide a requirement at the current level',()=>{
 const a=withBuild(actor(5,{athletics:{rank:2}}));
 const st=(t,lvl=5)=>reviewPrerequisites(feat('x',[t]),prerequisiteContext(a,lvl)).checks[0];
 const out={};for(const t of ['Expert in Perception','Master in Fortitude saves','Trained in heavy armor','Expert in martial weapons','Expert in Warfare Lore','Master in Warfare Lore','Darkvision','Focus pool'])out[t]=st(t)?.type+':'+st(t)?.status;
 assert.deepEqual(out,{'Expert in Perception':'proficiency:met','Master in Fortitude saves':'proficiency:met','Trained in heavy armor':'proficiency:met','Expert in martial weapons':'weaponFamilyProficiency:met','Expert in Warfare Lore':'lore:met','Master in Warfare Lore':'lore:unmet',Darkvision:'sense:met','Focus pool':'spellcastingState:met'});
 assert.equal(reviewPrerequisites(feat('x',['Master in Perception']),prerequisiteContext(a,5)).checks[0].status,'unmet');
 assert.equal(reviewPrerequisites(feat('x',['Darkvision']),prerequisiteContext(a,6)).checks[0].status,'met');
 assert.equal(reviewPrerequisites(feat('x',['Master in Perception']),prerequisiteContext(a,6)).checks[0].status,'unknown');
});

import {grantInfo} from '../src-v0721/leveler-adapter.mjs';
test('V0731-GRANT-1 grantInfo: literal GrantItem names a feat, ChoiceSet alone grants nothing, templated GrantItem is unknown',()=>{
 globalThis.fromUuidSync=u=>u==='Compendium.pf2e.feats-srd.Item.abc'?{name:'Horizon Walker Dedication',slug:'horizon-walker-dedication'}:null;
 try{
  const lit=grantInfo({system:{rules:[{key:'GrantItem',uuid:'Compendium.pf2e.feats-srd.Item.abc'}]}});
  assert.equal(lit.unknown,false);assert.ok(lit.slugs.has('horizon-walker-dedication'));
  assert.equal(grantInfo({system:{rules:[{key:'ChoiceSet',choices:[{value:'x'}]}]}}).unknown,false);
  assert.equal(grantInfo({system:{rules:[{key:'GrantItem',uuid:'{item|flags.pf2e.rulesSelections.x}'}]}}).unknown,true);
  assert.equal(grantInfo(null).unknown,true);
  assert.equal(grantInfo({system:{rules:[{key:'ActiveEffectLike',path:'system.skills.stealth.rank',value:1}]}}).skills,true);
 }finally{delete globalThis.fromUuidSync;}
});

test('V0731-ABS-1 a required feat that is not owned is unmet when no planned feat may grant unnamed feats, open otherwise, met when granted',()=>{
 const a=actor(5,{athletics:{rank:2}});const cat=new Set(['horizon-walker-dedication']);
 const f=feat('acc',['Horizon Walker Dedication']);
 const run=extra=>reviewPrerequisites(f,prerequisiteContext(a,8,{catalogue:cat,...extra})).checks[0];
 assert.equal(run({}).status,'unmet');
 assert.equal(run({unmodeledGrants:true}).status,'unknown');
 assert.equal(run({unmodeledGrants:false,grantedFeats:new Set(['horizon-walker-dedication'])}).status,'met');
});

test('V074-ALIAS-1 subclass choices: "enigma muse" is met by the owned class feature "Enigma", unmet without it, own heritage counts as a name',()=>{
 const a=actor(5,{athletics:{rank:2}});
 const f=feat('muse',['enigma muse']);const cat=new Set(['enigma','enigma-muse']);
 const run=ac=>reviewPrerequisites(f,prerequisiteContext(ac,5,{catalogue:cat})).checks[0].status;
 assert.equal(run(a),'unmet');
 const b=actor(5,{athletics:{rank:2}});b.items={contents:[{id:'e',type:'feat',name:'Enigma',slug:'enigma',system:{slug:'enigma',category:'classfeature',level:{taken:1}}}]};
 assert.equal(run(b),'met');
 const c=actor(5,{athletics:{rank:2}});c.heritage={slug:'xyloshi'};
 assert.equal(reviewPrerequisites(feat('x',['Xyloshi']),prerequisiteContext(c,5,{catalogue:new Set(['xyloshi'])})).checks[0].status,'met');
});

test('V074-RETRAIN-1 a retraining draft without skill rules keeps the skill state known, otherwise it stays unknown',()=>{
 const a=actor(5,{athletics:{rank:2}});const adv={...empty(),retraining:{abc:{original:'Old',name:'New',id:'n',pack:'pf2e.feats-srd',level:1}}};
 assert.equal(prerequisiteContext(a,6,{adv}).baseKnown,false);
 const ok=prerequisiteContext(a,6,{adv,retrainingSkillSafe:true});
 assert.equal(ok.baseKnown,true);
 assert.equal(reviewPrerequisites(feat('t',['trained in Athletics']),ok).checks[0].status,'met');
 const adv2={...empty(),retraining:{abc:{level:1}},skills:{2:['stealth']}};
 assert.equal(prerequisiteContext(a,6,{adv:adv2,retrainingSkillSafe:true}).baseKnown,false);
});

test('V074-WEAP-1 "all martial weapons" is read like "martial weapons", unarmored defense matches unarmored',()=>{
 const a=withBuild(actor(5,{athletics:{rank:2}}));a.system.proficiencies.defenses.unarmored={rank:1};
 const st=t=>reviewPrerequisites(feat('x',[t]),prerequisiteContext(a,5)).checks.map(c=>c.status).join(',');
 assert.equal(st('trained in all martial weapons'),'met');
 assert.equal(st('trained in all simple weapons'),'met');
 assert.equal(st('expert in all martial weapons'),'met');
 assert.equal(st('master in all martial weapons'),'unmet');
 assert.equal(st('trained in unarmored defense'),'met');
 const r=reviewPrerequisites(feat('x',['trained in all martial weapons']),prerequisiteContext(a,5));
 assert.equal(r.checks[0].label,'trained in all martial weapons');
});

import {itemNames} from '../src-v0721/item-names.mjs';
test('V074-NAME-1: Babele original name follows the module language',()=>{
 const item={name:'Sippendolch',flags:{babele:{originalName:'Clan Dagger',translated:true}}};
 globalThis.game={i18n:{lang:'en'}};
 assert.equal(itemNames(item).display,'Clan Dagger');
 globalThis.game={i18n:{lang:'de'}};
 assert.equal(itemNames(item).display,'Sippendolch');
});

test('V074-CAST-1 "spellcasting class feature" is decided by a prepared/spontaneous entry; darkvision satisfies low-light vision',()=>{
 const withEntry=actor(5,{athletics:{rank:2}});
 withEntry.items={contents:[{id:'s',type:'spellcastingEntry',name:'Arcane',system:{prepared:{value:'prepared'},tradition:{value:'arcane'}}}]};
 const none=actor(5,{athletics:{rank:2}});
 const run=(ac,text)=>reviewPrerequisites(feat('x',[text]),prerequisiteContext(ac,5,{catalogue:new Set()})).checks[0].status;
 assert.equal(run(withEntry,'spellcasting class feature'),'met');
 assert.equal(run(none,'spellcasting class feature'),'unmet');
 assert.equal(run(withEntry,'You have a spellcasting class feature.'),'met');
 const innate=actor(5,{athletics:{rank:2}});
 innate.items={contents:[{id:'i',type:'spellcastingEntry',name:'Innate',system:{prepared:{value:'innate'}}}]};
 assert.equal(run(innate,'spellcasting class feature'),'unmet');
 const dv=actor(5,{athletics:{rank:2}});dv.system.perception={senses:[{type:'darkvision'}]};
 assert.equal(run(dv,'low-light vision'),'met');
 assert.equal(run(dv,'darkvision'),'met');
 const ll=actor(5,{athletics:{rank:2}});ll.system.perception={senses:[{type:'low-light-vision'}]};
 assert.equal(run(ll,'darkvision'),'unmet');
});

import {translatePackIndex} from '../src-v0721/babele.mjs';
test('V0751-IDX-1 untranslated English index gets "Deutsch / English" names from the translation file; translated indexes stay untouched',async()=>{
 const game={i18n:{lang:'de'},modules:{get:id=>id==='lang-de-pf2e'?{active:true}:null}};
 const realFetch=globalThis.fetch;
 globalThis.fetch=async()=>({ok:true,json:async()=>({entries:{'Aggressive Block':{name:'Aggressiver Block'}}})});
 try{
  const idx=[{name:'Aggressive Block'},{name:'Unknown Feat'}];
  await translatePackIndex({collection:'pf2e.test-a'},idx,game);
  assert.equal(idx[0].name,'Aggressiver Block / Aggressive Block');assert.equal(idx[0].flags.babele.originalName,'Aggressive Block');assert.equal(idx[1].name,'Unknown Feat');
  const done=[{name:'Aggressiver Block / Aggressive Block',flags:{babele:{originalName:'Aggressive Block'}}}];
  await translatePackIndex({collection:'pf2e.test-b'},done,game);assert.equal(done[0].name,'Aggressiver Block / Aggressive Block');
  const reset=[{name:'Aggressive Block',originalName:'Aggressive Block',flags:{babele:{originalName:'Aggressive Block',translated:true}}}];
  await translatePackIndex({collection:'pf2e.test-d'},reset,game);assert.equal(reset[0].name,'Aggressiver Block / Aggressive Block');
  await translatePackIndex({collection:'pf2e.test-d'},reset,game);assert.equal(reset[0].name,'Aggressiver Block / Aggressive Block');
  const en=[{name:'Aggressive Block'}];await translatePackIndex({collection:'pf2e.test-c'},en,{...game,i18n:{lang:'en'}});assert.equal(en[0].name,'Aggressive Block');
 }finally{globalThis.fetch=realFetch;}
});

function fighter(level){
 const a=actor(level,{athletics:{rank:2}});
 const cls={type:'class',name:'Fighter',slug:'fighter',system:{perception:2,savingThrows:{fortitude:2,reflex:2,will:1},defenses:{unarmored:1,light:1,medium:1,heavy:1},attacks:{simple:2,martial:2,advanced:1,unarmed:2}}};
 const rule=(path,value,taken,extra={})=>({type:'feat',name:'F'+path+taken,slug:'f-'+path+taken,system:{category:'classfeature',level:{taken},rules:[{key:'ActiveEffectLike',mode:'upgrade',path,value,...extra}]}});
 a.class=cls;
 a.items={contents:[cls,rule('system.saves.will.rank',2,3),rule('system.proficiencies.attacks.martial.rank',3,7),rule('system.perception.rank',3,13,{predicate:['x']})]};
 return a;
}
test('V077-HIST-1 past proficiencies: model from class item and rules with level.taken, exact when it reproduces today',()=>{
 const a=fighter(8);
 Object.assign(a.system,{perception:{rank:2,senses:[]},saves:{fortitude:{rank:2},reflex:{rank:2},will:{rank:2}},proficiencies:{classDCs:{fighter:{rank:1}},defenses:{unarmored:{rank:1},light:{rank:1},medium:{rank:1},heavy:{rank:1}},attacks:{simple:{rank:2},martial:{rank:3},advanced:{rank:1},unarmed:{rank:2}}}});
 const run=(text,lvl)=>reviewPrerequisites(feat('x',[text]),prerequisiteContext(a,lvl)).checks[0];
 assert.equal(run('Expert in Will saves',3).status,'met');
 assert.equal(run('Expert in Will saves',2).status,'unmet');
 assert.equal(run('Master in martial weapons',7).status,'met');
 assert.equal(run('Master in martial weapons',6).status,'unmet');
 // a rule with a predicate is not trusted: model differs from today, so today is the upper bound and the lower bound proves nothing above the class item
 const b=fighter(8);Object.assign(b.system,{perception:{rank:3,senses:[]},saves:{fortitude:{rank:2},reflex:{rank:2},will:{rank:2}},proficiencies:{classDCs:{fighter:{rank:1}},defenses:{unarmored:{rank:1},light:{rank:1},medium:{rank:1},heavy:{rank:1}},attacks:{simple:{rank:2},martial:{rank:3},advanced:{rank:1},unarmed:{rank:2}}}});
 const c=reviewPrerequisites(feat('x',['Master in Perception']),prerequisiteContext(b,4)).checks[0];
 assert.equal(c.status,'unknown');assert.equal(c.cause,'history');
 assert.equal(reviewPrerequisites(feat('x',['Legendary in Perception']),prerequisiteContext(b,4)).checks[0].status,'unmet');
});
test('V077-HIST-2 future levels: what the character has today is met, the rest stays open as future',()=>{
 const a=withBuild(actor(5,{athletics:{rank:2}}));
 const r=(t)=>reviewPrerequisites(feat('x',[t]),prerequisiteContext(a,9)).checks[0];
 assert.equal(r('Expert in Perception').status,'met');
 const m=r('Master in Perception');assert.equal(m.status,'unknown');assert.equal(m.cause,'future');
});

import {parsePrerequisite} from '../src-v0721/leveler-prerequisites-parsers.mjs';
test('V077-PARSE-1 plain feat names, archetype dedications and companion states parse; narrative lines stay unknown',()=>{
 assert.equal(parsePrerequisite('Werecreature Dedication').type,'feat');
 assert.equal(parsePrerequisite('Ka Stone Ritual').slug,'ka-stone-ritual');
 assert.deepEqual([parsePrerequisite('a familiar').type,parsePrerequisite('a familiar').kind],['companionState','familiar']);
 assert.equal(parsePrerequisite('an animal companion').kind,'animal');
 assert.equal(parsePrerequisite('Nidalese ethnicity').type,'unknown');
 assert.equal(parsePrerequisite('evil alignment').type,'unknown');
});
test('V077-COMP-1 familiar and animal companion decide from the actor, absent causes are named',()=>{
 const a=withBuild(actor(5,{athletics:{rank:2}}));a.familiar={name:'Pip'};
 const run=(ac,t,lvl=5)=>reviewPrerequisites(feat('x',[t]),prerequisiteContext(ac,lvl)).checks[0];
 assert.equal(run(a,'a familiar').status,'met');
 assert.equal(run(a,'an animal companion').status,'unmet');
 const b=withBuild(actor(5,{athletics:{rank:2}}));
 assert.equal(run(b,'a familiar').status,'unmet');
 assert.equal(run(b,'a familiar',9).status,'unknown');
 const missing=reviewPrerequisites(feat('x',['Counterspell']),prerequisiteContext(b,5,{catalogue:new Set(['other'])})).checks[0];
 assert.equal(missing.status,'unknown');assert.equal(missing.cause,'catalogue');
});

test('V0771-LANG-1 prerequisite lines follow the module language: English shows the English text, German the translated one',()=>{
 const f={_id:'x',mpPack:'pf2e.feats-srd',name:'Vertrautenmeister',type:'feat',flags:{babele:{translated:true}},system:{slug:'x',prerequisites:{value:[{value:'Vertrautenmeister-Zugang'}]}},_source:{system:{prerequisites:{value:[{value:'Vertrautenmeister-Zugang'}]}}}};
 setEnglishPrerequisites({packs:{'pf2e.feats-srd':{x:['Familiar Master Dedication']}}});
 try{
  globalThis.game={...(globalThis.game??{}),i18n:{lang:'en'}};
  assert.equal(englishPrerequisiteView(f).display('Familiar Master Dedication'),'Familiar Master Dedication');
  globalThis.game={...globalThis.game,i18n:{lang:'de'}};
  assert.equal(englishPrerequisiteView(f).display('Familiar Master Dedication'),'Vertrautenmeister-Zugang');
 }finally{clearEnglishPrerequisites();}
});

test('V0771-LANG-2 German: every leaf of a list entry shows the translated entry, not the English leaf text',()=>{
 const de='Geübt in Arkane Künste, Naturkunde, Okkultismus oder Religion';
 const f={_id:'y',mpPack:'pf2e.feats-srd',name:'Y',type:'feat',flags:{babele:{translated:true}},system:{slug:'y',prerequisites:{value:[{value:de}]}},_source:{system:{prerequisites:{value:[{value:de}]}}}};
 setEnglishPrerequisites({packs:{'pf2e.feats-srd':{y:['trained in Arcana, Nature, Occultism, or Religion']}}});
 try{
  globalThis.game={...(globalThis.game??{}),i18n:{lang:'de'}};
  const v=englishPrerequisiteView(f);
  for(const leaf of ['trained in Arcana','trained in Nature','trained in Occultism','trained in Religion'])assert.equal(v.display(leaf),de);
 }finally{clearEnglishPrerequisites();}
});
