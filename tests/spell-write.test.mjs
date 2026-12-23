import {test} from 'node:test';import assert from 'node:assert/strict';
import {prepareSpellStep,verifySpellWrites,revertSpellWrites} from '../src/spell-write.mjs';
import {planSlotChange,slotUpdate,slotRestore,SLOT_REASON} from '../src/spell-slots.mjs';
const entry=(id,type,trad,slots={},flexible=false)=>({id,type:'spellcastingEntry',_source:{system:{prepared:{value:type,flexible},tradition:{value:trad},slots}},system:{prepared:{value:type}}});
function actor({cls='sorcerer',level=2,entries=[entry('E1','spontaneous','arcane',{slot1:{max:4,value:3}})],items=[],plan=[]}={}){
 const all=[...entries,...items].map((i,n)=>({id:i.id??'x'+n,...i}));
 const store={'spells-A1':plan};
 return {id:'A1',type:'character',isOwner:true,level,class:{slug:cls,system:{slug:cls,publication:{remaster:true}}},items:{contents:all,get:id=>all.find(i=>i.id===id)},
  user:{getFlag:(i,k)=>store[k],setFlag:async()=>{}}};
}
const sp=(name,rank,extra={})=>({name,type:'spell',system:{slug:name.toLowerCase().replace(/\W+/g,'-'),level:{value:rank},traits:{value:[],traditions:['arcane']},location:{value:null}},...extra});
const planEntry=(key,group,slotRank,name,rank=slotRank,cantrip=false)=>({key,level:3,group,slotRank,spellRank:rank,cantrip,pack:'pf2e.spells-srd',id:name.replace(/\W/g,''),slug:name.toLowerCase().replace(/\W+/g,'-'),name,classKey:'sorcerer'});
const load=async e=>sp(e.name,e.spellRank);
const ids=()=>{let n=0;return()=>'ID'+(++n);};

test('Z-C Zauberer 2 auf 3: Plätze Rang 2 von 0 auf 3 angehoben, Rang 1 bleibt',async()=>{
 const a=actor({plan:[planEntry('3:rank-2:0','rank-2',2,'Mirror Image'),planEntry('3:rank-2:1','rank-2',2,'Invisibility'),planEntry('3:rank-2:2','rank-2',2,'Darkness')]});
 const r=await prepareSpellStep(a,3,{user:a.user,load,makeId:ids()});
 assert.equal(r.status,'ok');assert.equal(r.creates.length,3);assert.deepEqual(r.creates.map(c=>c._id),['ID1','ID2','ID3']);
 assert.equal(r.creates[0].system.location.value,'E1');
 assert.deepEqual(r.itemUpdates[0],{_id:'E1','system.slots.slot2.max':3,'system.slots.slot2.value':3});
 assert.deepEqual(r.journal.createdSpells,['ID1','ID2','ID3']);assert.equal(r.journal.spellSlots.entryId,'E1');
 assert.deepEqual(revertSpellWrites(r.journal),{itemUpdates:[{_id:'E1','system.slots.slot2.max':0,'system.slots.slot2.value':0}],deleteIds:['ID1','ID2','ID3']});});
test('Z-C offene Zauberwahl blockiert, nichts wird angelegt',async()=>{
 const a=actor({plan:[planEntry('3:rank-2:0','rank-2',2,'Mirror Image')]});
 const r=await prepareSpellStep(a,3,{user:a.user,load,makeId:ids()});assert.equal(r.status,'blocked');assert.equal(r.reason,'spells-open');assert.equal(r.creates.length,0);});
test('Z-C Zauber niedrigeren Ranges im höheren Platz bekommt heightenedLevel (Spontan)',async()=>{
 const a=actor({level:2,plan:[{...planEntry('3:rank-2:0','rank-2',2,'Magic Missile',1),level:3},planEntry('3:rank-2:1','rank-2',2,'Invisibility'),planEntry('3:rank-2:2','rank-2',2,'Darkness')]});
 const r=await prepareSpellStep(a,3,{user:a.user,load,makeId:ids()});assert.equal(r.creates[0].system.location.heightenedLevel,2);assert.equal(r.creates[1].system.location.heightenedLevel,undefined);});
test('Z-C Zauberbuch (Magier): Zauber in den vorbereitenden Eintrag, kein heightenedLevel',async()=>{
 const a=actor({cls:'wizard',level:4,entries:[entry('B','prepared','arcane',{slot1:{max:3,value:3},slot2:{max:3,value:3}})],plan:[
  {...planEntry('5:book:0','book',2,'Fly',3),level:5,classKey:'wizard'},{...planEntry('5:book:1','book',1,'Shield',1),level:5,classKey:'wizard'}]});
 const r=await prepareSpellStep(a,5,{user:a.user,load,makeId:ids()});
 assert.equal(r.status,'ok');assert.equal(r.creates.length,2);assert.equal(r.creates[0].system.location.heightenedLevel,undefined);assert.equal(r.itemUpdates[0]['system.slots.slot3.max'],2);});
test('Z-C Klasse mit ungeprüfter Tabelle: Plätze nur gemeldet, Zauber trotzdem',async()=>{
 const a=actor({cls:'magus',level:4,entries:[entry('B','prepared','arcane',{})],plan:[{...planEntry('5:book:0','book',1,'Shield'),level:5,classKey:'magus'},{...planEntry('5:book:1','book',1,'Fly',3),level:5,classKey:'magus'}]});
 const r=await prepareSpellStep(a,5,{user:a.user,load,makeId:ids()});assert.equal(r.notes[0].code,SLOT_REASON.UNTRUSTED);assert.equal(r.itemUpdates.length,0);assert.equal(r.creates.length,2);});
test('Z-C zwei passende Einträge: Zauber werden nicht geschrieben',async()=>{
 const a=actor({entries:[entry('E1','spontaneous','arcane'),entry('E2','spontaneous','arcane')],plan:[planEntry('3:rank-2:0','rank-2',2,'A'),planEntry('3:rank-2:1','rank-2',2,'B'),planEntry('3:rank-2:2','rank-2',2,'C')]});
 const r=await prepareSpellStep(a,3,{user:a.user,load,makeId:ids()});assert.equal(r.status,'blocked');assert.equal(r.reason,SLOT_REASON.ENTRY_AMBIGUOUS);});
test('Z-C Kämpfer und Kleriker ohne Wahl: nichts außer Plätzen',async()=>{
 const f=actor({cls:'fighter',entries:[]});assert.equal((await prepareSpellStep(f,3,{user:f.user})).status,'none');
 const c=actor({cls:'cleric',level:2,entries:[entry('C','prepared','divine',{slot1:{max:3,value:2}})]});
 const r=await prepareSpellStep(c,3,{user:c.user});assert.equal(r.status,'ok');assert.equal(r.creates.length,0);assert.equal(r.itemUpdates[0]['system.slots.slot2.max'],2);});
test('Z-C Bogen über der Tabelle wird nicht abgesenkt, Hand-Wert wird gemeldet',()=>{
 const r=planSlotChange({classSlug:'sorcerer',level:3,entries:[{id:'E',preparedType:'spontaneous',tradition:'arcane',slots:{slot1:{max:6,value:6},slot2:{max:0,value:0}}}]});
 assert.equal(r.writes.length,1);assert.equal(r.warnings[0].code,'slot-above');});
test('Z-C Talent, das Plätze umformt, sperrt das Plätze-Schreiben',()=>{
 const r=planSlotChange({classSlug:'wizard',level:3,entries:[{id:'E',preparedType:'prepared',tradition:'arcane',slots:{}}],featSlugs:['spell-blending']});assert.equal(r.skip,SLOT_REASON.BLOCKED);});
test('Z-C Nachprüfung findet fehlende Zauber und falsche Plätze',async()=>{
 const a=actor({plan:[planEntry('3:rank-2:0','rank-2',2,'A'),planEntry('3:rank-2:1','rank-2',2,'B'),planEntry('3:rank-2:2','rank-2',2,'C')]});
 const r=await prepareSpellStep(a,3,{user:a.user,load,makeId:ids()});
 const bad=verifySpellWrites(a,r);assert.equal(bad.ok,false);assert.ok(bad.problems.some(p=>p.startsWith('spell-missing')));assert.ok(bad.problems.includes('slot2-max'));
 for(const c of r.creates)a.items.contents.push({id:c._id,type:'spell',_source:c});
 const e=a.items.get('E1');e._source.system.slots.slot2={max:3,value:3};
 assert.deepEqual(verifySpellWrites(a,r),{ok:true,problems:[]},JSON.stringify(verifySpellWrites(a,r)));
 e._source.system.slots.slot1={max:9,value:9};assert.ok(verifySpellWrites(a,r).problems.includes('slot1-changed'));});
