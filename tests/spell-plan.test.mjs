import {test} from 'node:test';import assert from 'node:assert/strict';
import {spellFacts,levelNeeds,levelSlotsFor,spellVerdict,spellContext,saveSpell,removeSpell,readSpellPlan,levelSpellState} from '../src/spell-plan.mjs';
const sc=(type,tradition)=>({type:'spellcastingEntry',system:{prepared:{value:type},tradition:{value:tradition}}});
function actor({cls='sorcerer',level=2,items=[],flags={}}={}){
 const store={...flags};
 const user={getFlag:(id,k)=>store[k],setFlag:async(id,k,v)=>{store[k]=structuredClone(v);}};
 const a={id:'A1',type:'character',isOwner:true,level,class:{slug:cls,system:{slug:cls,publication:{remaster:true}}},items:{contents:items.map((i,n)=>({id:'i'+n,...i}))}};
 return {a,user,store};
}
const spell=(name,rank,{cantrip=false,trad=['arcane'],cat='spell',rarity='common',traits=[]}={})=>({id:name.replace(/\W/g,''),name,type:'spell',system:{slug:name.toLowerCase().replace(/\W+/g,'-'),level:{value:rank},category:{value:cat},traits:{value:[...(cantrip?['cantrip']:[]),...traits],traditions:trad,rarity}}});
const open=()=>({granted:true});
test('Z-B Fakten: Zauberer liest Tradition und bekannte Zauber vom Spontan-Eintrag',()=>{
 const {a}=actor({items:[sc('spontaneous','arcane'),sc('prepared','divine'),{type:'spell',system:{slug:'fireball'}}]});
 const f=spellFacts(a);assert.equal(f.kind,'repertoire');assert.deepEqual([...f.traditions],['arcane']);assert.ok(f.known.has('fireball'));assert.equal(f.entryCount,1);});
test('Z-B Fakten: Magier nimmt den vorbereitenden Eintrag, Unterklasse mit Auswahl wird erkannt',()=>{
 const {a}=actor({cls:'wizard',items:[sc('prepared','arcane'),sc('spontaneous','occult')]});assert.equal(spellFacts(a).kind,'spellbook');assert.deepEqual([...spellFacts(a).traditions],['arcane']);
 const b=actor({cls:'sorcerer',items:[sc('spontaneous','primal'),{type:'feat',system:{slug:'bloodline-elemental'},flags:{pf2e:{rulesSelections:{elementalBloodline:'air'}}}}]}).a;
 assert.equal(spellFacts(b).subclass?.slug,'bloodline-elemental');});
test('Z-B Talente im Plan (Cantrip Expansion) erhöhen den Bedarf des Magiers',()=>{
 const {a}=actor({cls:'wizard',level:2,items:[sc('prepared','arcane')]});
 assert.equal(levelNeeds(a,3,{feats:[]}).total,2);assert.equal(levelNeeds(a,3,{feats:[{level:3,identity:'cantrip-expansion'}]}).total,4);});
test('Z-B Verdikt: Tradition, Rang, Zaubertrick-Platz, Bekanntes, Seltenheit',()=>{
 const ctx={slot:{group:'rank-2',groupRank:2,cantrip:false},traditions:new Set(['arcane']),known:new Set(['shield']),maxRank:2};
 assert.equal(spellVerdict(spell('Mirror Image',2),ctx,open).state,'met');
 assert.equal(spellVerdict(spell('Heal',2,{trad:['divine']}),ctx,open).reason,'Spell is not on the tradition list.');
 assert.equal(spellVerdict(spell('Fireball',3),ctx,open).state,'blocked');
 assert.equal(spellVerdict(spell('Magic Missile',1),ctx,open).state,'met','niedrigerer Rang darf einen höheren Platz füllen');
 assert.equal(spellVerdict(spell('Shield',1,{cantrip:true}),ctx,open).reason,'This slot takes a ranked spell.');
 assert.equal(spellVerdict(spell('Bless',1,{trad:['arcane']}),{...ctx,known:new Set(['bless'])},open).reason,'Spell already known or planned.');
 assert.equal(spellVerdict(spell('Ritual X',2,{cat:'ritual'}),ctx,open).state,'blocked');
 assert.equal(spellVerdict(spell('Focus Y',2,{traits:['focus']}),ctx,open).state,'blocked');
 assert.equal(spellVerdict(spell('Rare Z',2,{rarity:'rare'}),ctx,()=>({granted:false,rarity:'rare'})).reason,'Access by GM required: {rarity}.');
 assert.equal(spellVerdict(spell('X',2),{...ctx,traditions:new Set()},open).state,'blocked');});
test('Z-B Zaubertrick-Platz nimmt nur Zaubertricks',()=>{
 const ctx={slot:{group:'cantrip',groupRank:0,cantrip:true},traditions:new Set(['arcane']),known:new Set(),maxRank:3};
 assert.equal(spellVerdict(spell('Shield',1,{cantrip:true}),ctx,open).state,'met');assert.equal(spellVerdict(spell('Bless',1),ctx,open).reason,'This slot takes a cantrip.');});
test('Z-B Speichern prüft den Platz, schreibt nur ins Benutzer-Flag und trennt Stufen',async()=>{
 const {a,user,store}=actor({items:[sc('spontaneous','arcane')]});
 const needs=levelNeeds(a,3),slots=levelSlotsFor(needs,[],3).slots;assert.equal(slots.length,3);assert.equal(slots[0].group,'rank-2');
 await saveSpell(a,slots[0],spell('Mirror Image',2),'pf2e.spells-srd',user);
 const saved=readSpellPlan(a,user);assert.equal(saved.length,1);assert.equal(saved[0].slotRank,2);assert.deepEqual(Object.keys(store),['spells-A1']);
 await assert.rejects(saveSpell(a,slots[1],spell('Mirror Image',2),'pf2e.spells-srd',user),/already known/);
 await assert.rejects(saveSpell(a,slots[1],spell('Heal',2,{trad:['divine']}),'pf2e.spells-srd',user),/tradition/);
 await assert.rejects(saveSpell(a,{...slots[0],level:2,key:'2:rank-1:0'},spell('Shield',1),'pf2e.spells-srd',user),/Slot unavailable/);
 const st=levelSpellState(a,3,readSpellPlan(a,user));assert.equal(st.progress.open,2);
 await removeSpell(a,slots[0].key,user);assert.equal(readSpellPlan(a,user).length,0);});
test('Z-B Stufe unter oder gleich der aktuellen wird nicht geplant',async()=>{
 const {a,user}=actor({level:3,items:[sc('spontaneous','arcane')]});
 await assert.rejects(saveSpell(a,{key:'3:rank-2:0',level:3,group:'rank-2',groupRank:2,cantrip:false},spell('Mirror Image',2),'p',user),/Slot unavailable/);});
test('Z-B nicht eigener Charakter und fremde Ids werden abgelehnt',async()=>{
 const {a,user}=actor({items:[sc('spontaneous','arcane')]});a.isOwner=false;assert.throws(()=>readSpellPlan(a,user),/not editable/);});
test('Z-B Überschuss und Waisen: Wahl ohne Platz bleibt sichtbar',()=>{
 const {a}=actor({items:[sc('spontaneous','arcane')]});
 const {orphans}=levelSlotsFor(levelNeeds(a,2),[{key:'2:rank-1:7',level:2,group:'rank-1',slotRank:1}],2);assert.equal(orphans.length,1);});
