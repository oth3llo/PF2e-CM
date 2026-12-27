import {test} from 'node:test';
import assert from 'node:assert/strict';
import {boostSlots,openPicks,applyPicks,promptInfo,answerPrompt,withChoiceDelegate,changeImpact,writeBuild,CANCEL,markerOf} from '../src/abc-write.mjs';

const ancestry=()=>({type:'ancestry',system:{boosts:{0:{value:['str'],selected:null},1:{value:['dex','con','int'],selected:null},2:{value:['str','dex','con','int','wis','cha'],selected:null}}}});
const cls=()=>({type:'class',system:{keyAbility:{value:['str','dex'],selected:null}}});

test('ABC-01 boost slots: only slots with a real choice, class key ability',()=>{
 assert.deepEqual(boostSlots('ancestry',ancestry()).map(s=>s.key),['boost1','boost2']);
 assert.deepEqual(boostSlots('class',cls()).map(s=>s.key),['key']);
 assert.deepEqual(boostSlots('class',{system:{keyAbility:{value:['int'],selected:'int'}}}),[]);
 assert.deepEqual(boostSlots('heritage',{}),[]);});
test('ABC-02 open picks lists slots without a valid pick',()=>{
 assert.equal(openPicks('ancestry',ancestry(),{boost1:'dex'}).length,1);
 assert.equal(openPicks('ancestry',ancestry(),{boost1:'str'}).length,2);});
test('ABC-03 applyPicks writes selections and leaves the input alone',()=>{
 const src=ancestry();const out=applyPicks('ancestry',src,{boost1:'dex',boost2:'wis'});
 assert.equal(out.system.boosts[1].selected,'dex');assert.equal(out.system.boosts[2].selected,'wis');assert.equal(src.system.boosts[1].selected,null);
 assert.equal(applyPicks('class',cls(),{key:'dex'}).system.keyAbility.selected,'dex');});
test('ABC-04 applyPicks rejects unknown, missing and duplicate boosts',()=>{
 assert.throws(()=>applyPicks('ancestry',ancestry(),{boost1:'wis',boost2:'cha'}));
 assert.throws(()=>applyPicks('ancestry',ancestry(),{boost1:'dex'}));
 assert.throws(()=>applyPicks('ancestry',ancestry(),{boost1:'dex',boost2:'dex'}));
 assert.throws(()=>applyPicks('ancestry',ancestry(),{boost1:'dex',boost2:'str'}),'free boost may not repeat the fixed one');
 assert.throws(()=>applyPicks('class',cls(),{key:'int'}));});

const app=(choices,o={})=>({item:{sourceId:'Compendium.x.Item.1',name:'Wahl'},prompt:'Wähle',choices,allowNoSelection:false,...o});
test('ABC-05 promptInfo copies what the UI needs',()=>{const i=promptInfo(app([{value:{a:1},label:'A'}]));assert.equal(i.sourceId,'Compendium.x.Item.1');assert.deepEqual(i.choices,[{value:{a:1},label:'A',img:null}]);assert.equal(i.dropsOnly,false);});
test('ABC-06 answerPrompt: match by value (object values too), cancel, none, unknown, desktop-only',async()=>{
 const a=app([{value:'x',label:'X'},{value:{k:1},label:'K'}]);
 assert.equal((await answerPrompt(a,async()=>({k:1}))).selection.label,'K');
 assert.equal((await answerPrompt(a,async()=>CANCEL)).reason,'cancel');
 assert.equal((await answerPrompt(a,async()=>null)).aborted,true);
 assert.deepEqual(await answerPrompt(app(a.choices,{allowNoSelection:true}),async()=>null),{selection:null});
 assert.equal((await answerPrompt(a,async()=>'nope')).reason,'invalid');
 assert.equal((await answerPrompt(app([]),async()=>'x')).reason,'desktop');});

function fakeHooks(){const m=new Map();let n=0;return {on(name,fn){const id=++n;m.set(id,[name,fn]);return id;},off(name,id){m.delete(id);},fire(name,a){for(const [nm,fn] of m.values())if(nm===name)fn(a);},count:()=>m.size};}
class FakePrompt{constructor(choices){Object.assign(this,app(choices));this.closed=false;this.element={style:{}};}async close(){this.closed=true;}}
test('ABC-07 delegate answers every prompt, in order, and removes its hooks',async()=>{
 globalThis.Hooks=fakeHooks();const seq=[];
 const p1=new FakePrompt([{value:'a',label:'A'},{value:'b',label:'B'}]),p2=new FakePrompt([{value:1,label:'1'}]);
 const out=await withChoiceDelegate(async i=>{seq.push(i.choices.length);return i.choices[0].value;},async()=>{Hooks.fire('renderPickAThingPrompt',p1);Hooks.fire('renderApplicationV2',p1);Hooks.fire('renderPickAThingPrompt',p2);return 'done';});
 assert.equal(out.result,'done');assert.deepEqual(seq,[2,1]);assert.equal(p1.selection.value,'a');assert.equal(p2.selection.value,1);assert.ok(p1.closed&&p2.closed);assert.equal(p1.element.style.display,'none');assert.equal(Hooks.count(),0);});
test('ABC-08 delegate: cancel closes later prompts without asking and throws',async()=>{
 globalThis.Hooks=fakeHooks();let asked=0;
 const p1=new FakePrompt([{value:'a',label:'A'}]),p2=new FakePrompt([{value:'b',label:'B'}]);
 await assert.rejects(withChoiceDelegate(async()=>{asked++;return CANCEL;},async()=>{Hooks.fire('renderPickAThingPrompt',p1);Hooks.fire('renderPickAThingPrompt',p2);}),e=>e.abc==='cancel');
 assert.equal(asked,1);assert.equal(p2.selection,null);assert.ok(p2.closed);assert.equal(Hooks.count(),0);});
test('ABC-09 delegate: error inside fn still removes hooks',async()=>{
 globalThis.Hooks=fakeHooks();await assert.rejects(withChoiceDelegate(async()=>null,async()=>{throw Error('x');}),/x/);assert.equal(Hooks.count(),0);});

const feat=(name,category,location,extra={})=>({type:'feat',name,system:{category,location},flags:{pf2e:{}},...extra});
test('ABC-10 class change impact: features removed, class feats to review, choices listed',()=>{
 const items=[feat('Wut','classfeature','c1'),feat('Zorn','classfeature','c1',{flags:{pf2e:{grantedBy:{id:'x'}}}}),feat('Angriff','class','class-1'),feat('Schnell','ancestry','ancestry-1'),{type:'spellcastingEntry',name:'Zauber'}];
 const r=changeImpact('class',items,5);
 assert.deepEqual(r.remove,['Wut']);assert.deepEqual(r.review,['Angriff']);assert.ok(r.choose.includes('keyAbility')&&r.choose.includes('spells')&&r.choose.includes('skillIncreases'));
 assert.ok(!changeImpact('class',[],1).choose.includes('skillIncreases'));});
test('ABC-11 ancestry change impact: ancestry features removed, ancestry feats reviewed, heritage listed',()=>{
 const items=[feat('Dunkelsicht','ancestryfeature','a1'),feat('Schnell','ancestry','ancestry-1'),feat('Angriff','class','class-1')];
 const r=changeImpact('ancestry',items,1);assert.deepEqual(r.remove,['Dunkelsicht']);assert.deepEqual(r.review,['Schnell']);assert.ok(r.choose.includes('heritage'));
 assert.deepEqual(changeImpact('background',items).choose,['backgroundBoosts','backgroundSkill']);});

// writeBuild mit nachgebautem Actor
function fakeActor({items=[],hp={max:20,value:12}}={}){
 const a={id:'a1',type:'character',isOwner:true,flags:{},system:{attributes:{hp:{...hp}}},items:Object.defineProperty([...items],'size',{get(){return this.length;}}),_updates:[],_deleted:[]};
 a.update=async(u)=>{a._updates.push(u);if('system.attributes.hp.value'in u)a.system.attributes.hp.value=u['system.attributes.hp.value'];const k='flags.pf2e-mobile-player.abc';if(k in u){a.flags['pf2e-mobile-player']={abc:u[k]};}};
 a.deleteEmbeddedDocuments=async(t,ids)=>{a._deleted.push(...ids);a.items.length=0;};
 return a;}
test('ABC-12 writeBuild rejects bad input and foreign actors',async()=>{
 await assert.rejects(writeBuild({isOwner:false,type:'character'},[{kind:'class'}],{}),/not editable/);
 await assert.rejects(writeBuild(fakeActor(),[],{}),/not valid/);
 await assert.rejects(writeBuild(fakeActor(),[{kind:'feat'}],{}),/not valid/);});
test('ABC-13 writeBuild on a fresh actor: failure deletes created items and clears the marker',async()=>{
 const a=fakeActor({items:[]});
 // addItem braucht Foundry (fromUuid): ohne Global scheitert der Schritt, danach muss aufgeräumt sein.
 globalThis.fromUuid=async()=>{a.items.push({id:'i1',type:'ancestry'});throw Error('boom');};
 await assert.rejects(writeBuild(a,[{kind:'ancestry',uuid:'Compendium.pf2e.ancestries.Item.x',picks:{}}],{ask:async()=>CANCEL}),/boom/);
 assert.deepEqual(a._deleted,['i1']);assert.equal(markerOf(a),null);});
test('ABC-14 writeBuild on an existing actor restores from the snapshot on failure',async()=>{
 const a=fakeActor({items:[{id:'i0',type:'class'}]});let restored=null;
 globalThis.fromUuid=async()=>{throw Error('boom');};
 await assert.rejects(writeBuild(a,[{kind:'class',uuid:'Compendium.pf2e.classes.Item.x',picks:{}}],{ask:async()=>CANCEL,snapshot:async()=>({key:'k1'}),restore:async(act,s)=>{restored=s;}}),/boom/);
 assert.deepEqual(restored,{key:'k1'});assert.deepEqual(a._deleted,[]);assert.equal(markerOf(a),null);});
test('ABC-15 writeBuild refuses while a fresh marker exists, takes over a stale one',async()=>{
 const a=fakeActor({items:[]});a.flags['pf2e-mobile-player']={abc:{id:'m',at:1000}};a._source={flags:a.flags};
 await assert.rejects(writeBuild(a,[{kind:'class',uuid:'x'}],{now:2000}),/already running/);
 globalThis.fromUuid=async()=>{throw Error('boom');};
 await assert.rejects(writeBuild(a,[{kind:'class',uuid:'x'}],{now:1000+11*60_000}),/not valid|boom/);});

import {levelOneSlots,skillBudget,featFits,levelOneFeatData,writeLevelOne} from '../src/abc-write.mjs';
const klass=()=>({system:{ancestryFeatLevels:{value:[1,5]},classFeatLevels:{value:[1,2]},skillFeatLevels:{value:[2]},generalFeatLevels:{value:[3]},trainedSkills:{additional:3}}});
test('L1-01 level one slots come from the class feat levels',()=>{
 assert.deepEqual(levelOneSlots(klass()).map(s=>s.location),['ancestry-1','class-1']);
 const rogue=klass();rogue.system.skillFeatLevels.value=[1,2];assert.deepEqual(levelOneSlots(rogue).map(s=>s.location),['ancestry-1','class-1','skill-1']);
 assert.deepEqual(levelOneSlots({}),[]);});
test('L1-02 skill budget: class plus Intelligence, never negative',()=>{assert.equal(skillBudget(klass(),2),5);assert.equal(skillBudget(klass(),-1),3);assert.equal(skillBudget({},2),2);});
const row=(o={})=>({name:'X',system:{slug:'x',level:{value:1},category:'ancestry',traits:{value:['dwarf'],rarity:'common'},...o}});
test('L1-03 featFits: category, trait, level, rarity, owned',()=>{
 const ctx={ancestrySlug:'dwarf',classSlug:'cleric'};
 assert.equal(featFits('ancestry',row(),ctx),true);
 assert.equal(featFits('ancestry',row({traits:{value:['elf'],rarity:'common'}}),ctx),false);
 assert.equal(featFits('ancestry',row({level:{value:3}}),ctx),false);
 assert.equal(featFits('ancestry',row({traits:{value:['dwarf'],rarity:'uncommon'}}),ctx),false);
 assert.equal(featFits('ancestry',row(),{...ctx,owned:new Set(['x'])}),false);
 assert.equal(featFits('class',row({category:'class',traits:{value:['cleric'],rarity:'common'}}),ctx),true);
 assert.equal(featFits('general',row({category:'skill',traits:{value:[],rarity:'common'}}),ctx),true);
 assert.equal(featFits('skill',row({category:'general',traits:{value:[],rarity:'common'}}),ctx),false);});
test('L1-04 levelOneFeatData sets location and taken level, no id',()=>{const d=levelOneFeatData({_id:'a',system:{level:{value:1}}},'class');assert.equal(d.system.location,'class-1');assert.equal(d.system.level.taken,1);assert.equal(d._id,undefined);});
test('L1-05 writeLevelOne rejects bad skills and feats before touching the actor',async()=>{
 const a=fakeActor({items:[{id:'x',type:'class'}]});a.skills={athletics:{rank:1},stealth:{rank:0}};
 await assert.rejects(writeLevelOne(a,{skills:['athletics']}),/not valid/);
 await assert.rejects(writeLevelOne(a,{skills:['stealth','stealth']}),/not valid/);
 await assert.rejects(writeLevelOne(a,{skills:['lore-x']}),/not valid/);
 await assert.rejects(writeLevelOne(a,{feats:[{kind:'class',uuid:'nope'}]}),/not valid/);
 assert.equal(a._updates.length,0);});
test('L1-06 writeLevelOne: failure restores from snapshot and clears the marker; success writes ranks in one update',async()=>{
 const a=fakeActor({items:[{id:'x',type:'class'}]});a.skills={stealth:{rank:0}};let restored=null;
 globalThis.fromUuid=async()=>{throw Error('boom');};
 await assert.rejects(writeLevelOne(a,{feats:[{kind:'class',uuid:'Compendium.pf2e.feats-srd.Item.1'}],snapshot:async()=>({key:'k'}),restore:async(x,s)=>{restored=s;}}),/boom/);
 assert.deepEqual(restored,{key:'k'});assert.equal(markerOf(a),null);
 const b=fakeActor({items:[{id:'x',type:'class'}]});b.skills={stealth:{rank:0},thievery:{rank:0}};
 const r=await writeLevelOne(b,{skills:['stealth','thievery'],snapshot:async()=>({key:'k2'}),restore:async()=>{},extraUpdate:{'flags.pf2e-mobile-player.created.state':'ready'}});
 assert.equal(r.ok,true);const last=b._updates.at(-1);assert.equal(last['system.skills.stealth.rank'],1);assert.equal(last['system.skills.thievery.rank'],1);assert.equal(last['flags.pf2e-mobile-player.created.state'],'ready');});

test('ABC-16 leftover: items granted by a feature that PF2e removes are reported, not deleted',()=>{
 const items=[{_id:'f1',type:'feat',name:'Clan Dagger',system:{category:'ancestryfeature',location:'a1'},flags:{pf2e:{}}},{_id:'w1',type:'weapon',name:'Clan Dagger',flags:{pf2e:{grantedBy:{id:'f1'}}}},{_id:'w2',type:'weapon',name:'Schwert',flags:{pf2e:{}}}];
 assert.deepEqual(changeImpact('ancestry',items,1).leftover,['Clan Dagger']);
 assert.deepEqual(changeImpact('background',items,1).leftover,[]);});

import {spellSetup,spellFits,entryData,spellItemData} from '../src/abc-write.mjs';
test('SPL-01 spellSetup: bard is spontaneous occult with cantrips and rank 1 spells to choose',()=>{
 const s=spellSetup({classSlug:'bard'});assert.equal(s.kind,'spontaneous');assert.equal(s.tradition,'occult');assert.equal(s.needsTradition,false);assert.equal(s.cantrips,5);assert.equal(s.rank1,2);assert.deepEqual(s.slots,{0:5,1:2});});
test('SPL-02 spellSetup: cleric is prepared, nothing to choose; sorcerer needs a tradition',()=>{
 const c=spellSetup({classSlug:'cleric'});assert.equal(c.kind,'prepared');assert.equal(c.cantrips,0);assert.equal(c.tradition,'divine');
 const so=spellSetup({classSlug:'sorcerer'});assert.equal(so.needsTradition,true);assert.equal(so.tradition,null);assert.equal(spellSetup({classSlug:'sorcerer',tradition:'primal'}).tradition,'primal');assert.equal(spellSetup({classSlug:'sorcerer',tradition:'bogus'}).tradition,null);});
test('SPL-03 spellSetup: no entry for non casters, unknown classes and technomancer',()=>{
 for(const c of ['fighter','technomancer','nonsense'])assert.equal(spellSetup({classSlug:c}),null,c);});
test('SPL-08 spellbook classes: book sizes and prepared slots',()=>{
 const w=spellSetup({classSlug:'wizard'});assert.deepEqual([w.kind,w.tradition,w.cantrips,w.rank1],['prepared','arcane',10,5]);assert.deepEqual(w.slots,{0:5,1:2});
 const m=spellSetup({classSlug:'magus'});assert.deepEqual([m.cantrips,m.rank1],[8,5]);assert.equal(m.slots[1],1);
 const n=spellSetup({classSlug:'necromancer'});assert.deepEqual([n.tradition,n.cantrips,n.rank1,n.mustHave],['occult',8,5,'harm']);
 const wi=spellSetup({classSlug:'witch'});assert.equal(wi.needsTradition,true);assert.deepEqual([wi.cantrips,wi.rank1],[10,5]);});
test('SPL-09 animist gets an empty prepared divine entry, summoner a spontaneous one',()=>{
 const a=spellSetup({classSlug:'animist'});assert.deepEqual([a.kind,a.tradition,a.cantrips,a.rank1],['prepared','divine',0,0]);
 const s=spellSetup({classSlug:'summoner'});assert.deepEqual([s.kind,s.needsTradition,s.cantrips,s.rank1],['spontaneous',true,5,1]);});
const sp=(o={})=>({name:'Zauber',system:{slug:'z',level:{value:1},category:'spell',traits:{value:[],rarity:'common',traditions:['occult']},...o}});
test('SPL-04 spellFits: tradition, cantrip vs rank 1, rarity, category, owned',()=>{
 assert.equal(spellFits(sp(),{tradition:'occult',cantrip:false}),true);
 assert.equal(spellFits(sp(),{tradition:'arcane',cantrip:false}),false);
 assert.equal(spellFits(sp({traits:{value:['cantrip'],rarity:'common',traditions:['occult']},level:{value:1}}),{tradition:'occult',cantrip:true}),true);
 assert.equal(spellFits(sp({traits:{value:['cantrip'],rarity:'common',traditions:['occult']}}),{tradition:'occult',cantrip:false}),false);
 assert.equal(spellFits(sp({level:{value:2}}),{tradition:'occult',cantrip:false}),false);
 assert.equal(spellFits(sp({category:'focus'}),{tradition:'occult',cantrip:false}),false);
 assert.equal(spellFits(sp({traits:{value:[],rarity:'rare',traditions:['occult']}}),{tradition:'occult',cantrip:false}),false);
 assert.equal(spellFits(sp(),{tradition:'occult',cantrip:false,owned:new Set(['z'])}),false);});
test('SPL-05 entryData: spontaneous has no cantrip slot, prepared gets empty prepared lists',()=>{
 const sp1=entryData(spellSetup({classSlug:'bard'}),{name:'Barde Zauber',ability:'cha',id:'e1'});
 assert.deepEqual(Object.keys(sp1.system.slots),['slot1']);assert.equal(sp1.system.prepared.value,'spontaneous');assert.equal(sp1.system.tradition.value,'occult');assert.equal(sp1.system.ability.value,'cha');assert.equal(sp1._id,'e1');
 const pr=entryData(spellSetup({classSlug:'cleric'}),{name:'Kleriker',ability:'wis',id:'e2'});
 assert.deepEqual(Object.keys(pr.system.slots),['slot0','slot1']);assert.equal(pr.system.slots.slot0.prepared.length,5);assert.equal(pr.system.slots.slot1.max,2);});
test('SPL-06 spellItemData points at the entry and drops ownership',()=>{const d=spellItemData({_id:'o',ownership:{a:1},system:{location:{}}},'e1','n1');assert.equal(d._id,'n1');assert.equal(d.system.location.value,'e1');assert.equal(d.ownership,undefined);});
test('SPL-07 writeLevelOne refuses a second entry of the same kind',async()=>{
 const a=fakeActor({items:[{id:'x',type:'class'}]});a.items.push({id:'e',type:'spellcastingEntry',system:{prepared:{value:'spontaneous'}}});
 await assert.rejects(writeLevelOne(a,{spell:{setup:spellSetup({classSlug:'bard'}),uuids:[],name:'X',ability:'cha'},snapshot:async()=>({key:'k'}),restore:async()=>{}}),/not valid/);});

test('SPL-10 spellFits lets a fixed extra spell through outside the tradition',()=>{const h={name:'Harm',system:{slug:'harm',level:{value:1},category:'spell',traits:{value:[],rarity:'common',traditions:['divine']}}};assert.equal(spellFits(h,{tradition:'occult',cantrip:false}),false);assert.equal(spellFits(h,{tradition:'occult',cantrip:false,also:'harm'}),true);});
