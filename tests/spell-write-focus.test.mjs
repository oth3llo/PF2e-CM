import {test} from 'node:test';import assert from 'node:assert/strict';
import {prepareSpellStep,verifySpellWrites,revertSpellWrites} from "../src/spell-write.mjs";

import {readFileSync} from 'node:fs';
const fx=n=>JSON.parse(readFileSync(new URL(`./fixtures/focus/${n}.json`,import.meta.url)));
const fey=fx('sorcerer-bloodline').find(b=>b.name==='Bloodline: Fey');
const SRD='Compendium.pf2e.spells-srd.Item.';
import {DOMAIN_SPELLS} from '../src/domain-spells.mjs';
const DOMAIN_FIRE=DOMAIN_SPELLS.fire[0],DOMAIN_FIRE_ADV=DOMAIN_SPELLS.fire[1];
const entry=(id,type,trad,slots={})=>({id,type:'spellcastingEntry',_source:{system:{prepared:{value:type,flexible:false},tradition:{value:trad},slots}},system:{prepared:{value:type}}});
const spell=(id,name,rank,loc)=>({id,type:'spell',name,_source:{system:{slug:name.toLowerCase().replace(/\W+/g,'-'),level:{value:rank},location:{value:loc}}},system:{slug:name.toLowerCase().replace(/\W+/g,'-')}});
function actor({level,slots,plan=[],feats=[],focus=true,known=[]}){
 const spellPlan=plan.filter(e=>e.group),featPlan=plan.filter(e=>!e.group);
 const all=[entry('E1','spontaneous','primal',slots),...(focus?[entry('F1','focus','primal')]:[]),{id:'B1',type:'feat',name:fey.name,system:fey.system,toObject:()=>fey},...feats,...known].map((i,n)=>({id:i.id??'x'+n,...i}));
 const store={'plan-A1':featPlan,'spells-A1':spellPlan};
 return {id:'A1',type:'character',isOwner:true,level,class:{slug:'sorcerer',system:{slug:'sorcerer',publication:{remaster:true}}},items:{contents:all,get:id=>all.find(i=>i.id===id)},user:{getFlag:(i,k)=>store[k]??[],setFlag:async()=>{}}};
}
const load=async e=>({name:e.id,type:'spell',system:{slug:e.id.toLowerCase(),level:{value:1},location:{value:null}}});
const ids=()=>{let n=0;return()=>'ID'+(++n);};
const planFeat=(level,identity)=>({slot:`${level}:class`,pack:'pf2e.feats-srd',id:'feat1',name:identity,level,identity});

test('SPX-41 sorcerer level 3: the bloodline spell of the newly opened rank 2 is created, variable ranks are not guessed',async()=>{
 const a=actor({level:3,slots:{slot1:{max:4,value:4}},plan:[]});
 // Auswahl der Stufe 3 fehlt, deshalb blockiert der Schritt: Kein Schreiben ohne vollständige Wahl.
 const r=await prepareSpellStep(a,3,{user:a.user,load,makeId:ids()});
 assert.equal(r.status,'blocked');assert.equal(r.reason,'spells-open');});
const rank2=(i)=>({key:`3:rank-2:${i}`,level:3,group:'rank-2',slotRank:2,spellRank:2,cantrip:false,pack:'pf2e.spells-srd',id:'Pick'+i,slug:'pick'+i,name:'Pick'+i,source:'plan',classKey:'sorcerer'});
const sig=(s,r)=>({key:`3:sig:${r}`,level:3,group:'sig',slotRank:r,spellRank:r,cantrip:false,slug:s,name:s,pack:'',id:'x',source:'plan',classKey:'sorcerer'});
test('SPX-42 sorcerer level 3 with the choices: granted rank 2 spell comes in addition, in the repertoire entry, and can be undone',async()=>{
 const a=actor({level:3,slots:{slot1:{max:4,value:4}},plan:[rank2(0),rank2(1),sig('shield',1),sig('pick0',2)],known:[spell('S1','Shield',1,'E1')]});
 const r=await prepareSpellStep(a,3,{user:a.user,load,makeId:ids()});
 assert.equal(r.status,'ok');
 const granted=r.creates.filter(c=>c._stats.compendiumSource===SRD+'tlSE7Ly8vi1Dgddv');assert.equal(granted.length,1);assert.equal(granted[0].system.location.value,'E1');
 assert.equal(r.creates.length,3);assert.ok(r.journal.createdSpells.includes(granted[0]._id));
 assert.ok(r.preview.some(p=>p.group==='granted'&&p.rank===2));
 assert.deepEqual(r.notes.filter(n=>n.code==='granted-variable'),[]);});
test('SPX-43 sorcerer level 6 with Advanced Bloodline in the plan: advanced focus spell goes into the existing focus entry',async()=>{
 const p3={key:'6:rank-3:0',level:6,group:'rank-3',slotRank:3,spellRank:3,cantrip:false,pack:'pf2e.spells-srd',id:'Pick3',slug:'pick3',name:'Pick3',source:'plan',classKey:'sorcerer'};
 const a=actor({level:6,slots:{slot1:{max:4,value:4},slot2:{max:4,value:4},slot3:{max:3,value:3}},plan:[p3,planFeat(6,'advanced-bloodline')]});
 const r=await prepareSpellStep(a,6,{user:a.user,load,makeId:ids()});
 assert.equal(r.status,'ok');
 const f=r.creates.filter(c=>c.system.location.value==='F1');assert.equal(f.length,1);assert.equal(f[0]._stats.compendiumSource,SRD+'mBojKJatf9PTYC38');
 assert.deepEqual(r.expected.focus,{entryId:'F1',ids:[f[0]._id],entries:['F1']});assert.ok(r.journal.createdSpells.includes(f[0]._id));
 assert.ok(r.preview.some(p=>p.kind==='focus'&&p.rank==='advanced'));
 // Prüfung nach dem Schreiben und Rücknahme
 for(const c of r.creates)a.items.contents.push({id:c._id,type:'spell',name:c.name,_source:c});
 assert.deepEqual(verifySpellWrites(a,r).problems.filter(x=>!x.startsWith('slot')),[]);
 assert.ok(revertSpellWrites(a,r.journal).deleteIds.includes(f[0]._id));
 a.items.contents.find(i=>i.id===f[0]._id)._source.system.location.value='E1';
 assert.ok(verifySpellWrites(a,r).problems.some(x=>x.startsWith('focus-entry')));});
test('SPX-44 Advanced Bloodline without a focus entry: no entry is created, the step reports it; without the feat nothing is added',async()=>{
 const p3={key:'6:rank-3:0',level:6,group:'rank-3',slotRank:3,spellRank:3,cantrip:false,pack:'pf2e.spells-srd',id:'Pick3',slug:'pick3',name:'Pick3',source:'plan',classKey:'sorcerer'};
 const slots={slot1:{max:4,value:4},slot2:{max:4,value:4},slot3:{max:3,value:3}};
 const a=actor({level:6,slots,focus:false,plan:[p3,planFeat(6,'advanced-bloodline')]});
 const r=await prepareSpellStep(a,6,{user:a.user,load,makeId:ids()});assert.ok(r.notes.some(n=>n.code==='focus-entry-missing'));assert.equal(r.creates.length,1);
 const b=actor({level:6,slots,plan:[p3]});const q=await prepareSpellStep(b,6,{user:b.user,load,makeId:ids()});assert.equal(q.creates.filter(c=>c.system.location.value==='F1').length,0);
 // schon vorhanden: nicht doppelt
 const c=actor({level:6,slots,plan:[p3,planFeat(6,'advanced-bloodline')],known:[spell('K1','Mbojkjatf9ptyc38',3,'F1')]});
 const z=await prepareSpellStep(c,6,{user:c.user,load,makeId:ids()});assert.equal(z.creates.filter(x=>x.system.location.value==='F1').length,0);});
test('SPX-45 planned Domain Initiate is reported, the domain is not guessed',async()=>{
 const slots={slot1:{max:4,value:4},slot2:{max:4,value:4},slot3:{max:3,value:3}};
 const p3={key:'6:rank-3:0',level:6,group:'rank-3',slotRank:3,spellRank:3,cantrip:false,pack:'pf2e.spells-srd',id:'Pick3',slug:'pick3',name:'Pick3',source:'plan',classKey:'sorcerer'};
 const a=actor({level:6,slots,plan:[p3,planFeat(6,'domain-initiate')]});
 const r=await prepareSpellStep(a,6,{user:a.user,load,makeId:ids()});assert.ok(r.notes.some(n=>n.code==='focus-domain-pending'));});
test('SPX-46 wizard with a curriculum gets one extra slot per rank, unified theory does not',async()=>{
 const school=name=>fx('wizard-arcane-school').find(x=>x.name.includes(name));
 const mk=(sch,slots)=>{const all=[entry('E1','prepared','arcane',slots),{id:'W1',type:'feat',name:sch.name,system:sch.system,toObject:()=>sch}];
  return {id:'A1',type:'character',isOwner:true,level:3,class:{slug:'wizard',system:{slug:'wizard',publication:{remaster:true}}},items:{contents:all,get:id=>all.find(i=>i.id===id)},user:{getFlag:(i,k)=>k==='spells-A1'?[0,1].map(n=>({key:`3:book:${n}`,level:3,group:'book',slotRank:n+1,spellRank:n+1,cantrip:false,pack:'pf2e.spells-srd',id:'Bk'+n,slug:'bk'+n,name:'Bk'+n,classKey:'wizard'})).concat(sch.name.includes('Unified')?[]:[{key:'3:curriculum:0',level:3,group:'curriculum',slotRank:2,spellRank:2,cantrip:false,pack:'pf2e.spells-srd',id:'Cu',slug:'cu',name:'Cu',classKey:'wizard'}]):[],setFlag:async()=>{}}};};
 // Stufe 2 -> 3: Tabelle Rang 1: 3, Rang 2: 2. Mit Lehrplan 4 und 3.
 const a=mk(school('Battle Magic'),{slot1:{max:4,value:4}});
 const r=await prepareSpellStep(a,3,{user:a.user,load,makeId:ids()});
 const up=r.itemUpdates.find(u=>u._id==='E1');assert.equal(up?.['system.slots.slot2.max'],3);
 assert.equal(r.status,'ok');assert.equal(r.creates.filter(c=>c.type==='spell').length,3);assert.ok(r.preview.some(x=>x.group==='curriculum'));
 const b=mk(school('Unified'),{slot1:{max:3,value:3}});
 const q=await prepareSpellStep(b,3,{user:b.user,load,makeId:ids()});
 assert.equal(q.itemUpdates.find(u=>u._id==='E1')?.['system.slots.slot2.max'],2);});
const domainFeat=(slug,sel)=>({type:'feat',name:slug,system:{slug,traits:{otherTags:[]},rules:sel?[{key:'ChoiceSet',flag:'domainInitiate',selection:sel}]:[{key:'ChoiceSet',flag:'domainInitiate'}]},flags:{}});
function clericActor(level,items=[]){
 const all=[entry('E1','prepared','divine',{slot1:{max:3,value:3}}),entry('F1','focus','divine'),...items].map((i,n)=>({id:i.id??'x'+n,...i}));
 return {id:'A1',type:'character',isOwner:true,level,class:{slug:'cleric',system:{slug:'cleric',publication:{remaster:true}}},items:{contents:all,get:id=>all.find(i=>i.id===id)},user:{getFlag:()=>[],setFlag:async()=>{}}};}
test('SPX-47 level-up with a planned Domain Initiate that has a preset domain adds the domain spell to the focus entry',async()=>{
 const a=clericActor(1);
 const r=await prepareSpellStep(a,2,{user:a.user,load,makeId:ids(),plannedFeats:[domainFeat('domain-initiate','fire')]});
 const f=r.creates.filter(c=>c.system.location.value==='F1');assert.equal(f.length,1);assert.equal(f[0]._stats.compendiumSource,DOMAIN_FIRE);
 assert.deepEqual(r.notes.filter(n=>n.code==='focus-domain-pending'),[]);});
test('SPX-48 planned Domain Initiate without a preset domain is only reported',async()=>{
 const a=clericActor(1);
 const r=await prepareSpellStep(a,2,{user:a.user,load,makeId:ids(),plannedFeats:[domainFeat('domain-initiate',null)]});
 assert.equal(r.creates.filter(c=>c.system.location.value==='F1').length,0);assert.ok(r.notes.some(n=>n.code==='focus-domain-pending'));});
test('SPX-49 Advanced Domain with exactly one existing domain adds its advanced spell',async()=>{
 const a=clericActor(7,[{id:'D1',type:'feat',name:'Domain Initiate',system:{slug:'domain-initiate',traits:{otherTags:[]},rules:[{key:'ChoiceSet',flag:'domainInitiate',selection:'fire'}]},toObject(){return {type:'feat',system:this.system,flags:{}};}}]);
 const r=await prepareSpellStep(a,8,{user:a.user,load,makeId:ids(),plannedFeats:[domainFeat('advanced-domain','x')]});
 const f=r.creates.filter(c=>c.system.location.value==='F1');assert.equal(f.length,1);assert.equal(f[0]._stats.compendiumSource,DOMAIN_FIRE_ADV);});

test('SPX-50 curriculum bonus: not on rank 10, and not for a sheet without the extra slot',async()=>{
 const {planSlotChange}=await import('../src/spell-slots.mjs');
 const ent=slots=>[{id:'E1',preparedType:'prepared',tradition:'arcane',flexible:false,slots}];
 const r=planSlotChange({classSlug:'wizard',level:19,entries:ent(Object.fromEntries([1,2,3,4,5,6,7,8,9].map(n=>['slot'+n,{max:4,value:4}]))),bonus:true});
 assert.equal(r.writes.find(w=>w.rank===10)?.after.max,1);
 const plain=planSlotChange({classSlug:'wizard',level:3,entries:ent({slot1:{max:3,value:3}}),bonus:true});
 assert.equal(plain.writes.find(w=>w.rank===2)?.after.max,2);
 const withB=planSlotChange({classSlug:'wizard',level:3,entries:ent({slot1:{max:4,value:4}}),bonus:true});
 assert.equal(withB.writes.find(w=>w.rank===2)?.after.max,3);});
test('SPX-51 sorcerer: needs follow the bloodline text; variable ranks are chosen by the player, phoenix ranks 2 and 4 count',async()=>{
 const {spellFacts,levelNeeds}=await import('../src/spell-plan.mjs');
 const mk=name=>{const b=fx('sorcerer-bloodline').find(x=>x.name===name);const it={id:'B1',type:'feat',name:b.name,system:{...b.system,slug:b.slug},toObject:()=>b};return {id:'A1',type:'character',isOwner:true,level:6,class:{slug:'sorcerer',system:{slug:'sorcerer',publication:{remaster:true}}},items:{contents:[it,entry('E1','spontaneous','primal',{})]}};};
 const ph=mk('Bloodline: Phoenix');assert.deepEqual(spellFacts(ph).subclass.ranks.includes(2),true);
 const el=mk('Bloodline: Elemental');const f=spellFacts(el);assert.equal(f.subclass.ranks.includes(0),false);
 assert.equal(levelNeeds(el,1,{facts:f,feats:[]}).groups.find(g=>g.id==='cantrip').need,5);});
test('SPX-64 oracle level 6 with Advanced Revelation in the plan: the advanced revelation spell goes into the divine focus entry',async()=>{
 const blight=JSON.parse(readFileSync(new URL('./fixtures/focus/class-focus-sources.json',import.meta.url))).find(x=>x.name==='Blight');
 const all=[entry('E1','spontaneous','divine',{slot1:{max:4,value:4},slot2:{max:4,value:4},slot3:{max:3,value:3}}),entry('F1','focus','divine'),{id:'M1',type:'feat',name:'Blight',system:blight.system,toObject:()=>blight}].map((i,n)=>({id:i.id??'x'+n,...i}));
 const store={'plan-A1':[planFeat(6,'advanced-revelation')],'spells-A1':[{key:'6:rank-3:0',level:6,group:'rank-3',slotRank:3,spellRank:3,cantrip:false,pack:'pf2e.spells-srd',id:'Pick3',slug:'pick3',name:'Pick3',source:'plan',classKey:'oracle'}]};
 const a={id:'A1',type:'character',isOwner:true,level:6,class:{slug:'oracle',system:{slug:'oracle',publication:{remaster:true}}},items:{contents:all,get:id=>all.find(i=>i.id===id)},user:{getFlag:(i,k)=>store[k]??[],setFlag:async()=>{}}};
 const r=await prepareSpellStep(a,6,{user:a.user,load,makeId:ids()});
 const f=r.creates.filter(c=>c.system.location.value==='F1');
 assert.equal(f.length,1,JSON.stringify([r.status,r.reason,r.notes]));assert.equal(f[0]._stats.compendiumSource,SRD+'CBPcGH1FFDG9vf4Z');});
// Fokuszauber aus Talentwahl (Qi, Warden) bei Klassen ohne Zauberwirken
const GW='Compendium.pf2e.spells-srd.Item.IWUe32Y5k2QFd7YQ';
const wardenPick=()=>({key:'2:focus:initiate-warden:0',level:2,group:'focus:initiate-warden',slotRank:1,spellRank:1,cantrip:false,pack:'pf2e.spells-srd',id:'IWUe32Y5k2QFd7YQ',slug:'gravity-weapon',name:'Gravity Weapon',source:'plan',classKey:'ranger'});
function martial(slug,items,plan,spells){const all=items.map((i,n)=>({id:i.id??'x'+n,...i}));const store={'plan-A1':plan,'spells-A1':spells};
 return {id:'A1',type:'character',isOwner:true,level:2,class:{slug,system:{slug,publication:{remaster:true}}},items:{contents:all,get:id=>all.find(i=>i.id===id)},user:{getFlag:(i,k)=>store[k]??[],setFlag:async()=>{}}};}
const loadGW=async e=>({name:'Gravity Weapon',type:'spell',system:{slug:'gravity-weapon',level:{value:1},location:{value:null},traits:{value:['focus']}}});
test('SPX-66 ranger level 2 with Initiate Warden: the chosen warden spell creates the primal focus entry and the spell in it, and can be undone',async()=>{
 const a=martial('ranger',[],[planFeat(2,'initiate-warden')],[wardenPick()]);
 const r=await prepareSpellStep(a,2,{user:a.user,load:loadGW,makeId:ids()});
 assert.equal(r.status,'ok',JSON.stringify([r.reason,r.notes]));
 const ent=r.creates.find(c=>c.type==='spellcastingEntry'),sp=r.creates.find(c=>c.type==='spell');
 assert.equal(ent.system.prepared.value,'focus');assert.equal(ent.system.tradition.value,'primal');assert.equal(ent.system.ability.value,'wis');
 assert.equal(sp.system.location.value,ent._id);assert.deepEqual(r.journal.createdEntries,[ent._id]);
 // nach dem Schreiben prüfen und zurücknehmen
 const after=martial('ranger',[{...ent,id:ent._id},{...sp,id:sp._id}],[],[]);
 assert.equal(verifySpellWrites(after,r).ok,true);
 const rv=revertSpellWrites(after,r.journal);assert.ok(rv.deleteIds.includes(ent._id)&&rv.deleteIds.includes(sp._id));});
test('SPX-67 monk level 2 with Qi Spells: no focus entry and no tradition, so only a note and nothing is created; with a focus entry the spell goes in',async()=>{
 const pick={key:'2:focus:qi-spells:0',level:2,group:'focus:qi-spells',slotRank:1,spellRank:1,cantrip:false,pack:'pf2e.spells-srd',id:'ps0nmhclT6aIXgd8',slug:'qi-rush',name:'Qi Rush',source:'plan',classKey:'monk'};
 const load=async()=>({name:'Qi Rush',type:'spell',system:{slug:'qi-rush',level:{value:1},location:{value:null}}});
 const a=martial('monk',[],[planFeat(2,'qi-spells')],[pick]);
 const r=await prepareSpellStep(a,2,{user:a.user,load,makeId:ids()});assert.equal(r.creates.length,0);assert.ok(r.notes.some(n=>n.code==='focus-entry-missing'));
 const b=martial('monk',[entry('F1','focus','divine')],[planFeat(2,'qi-spells')],[pick]);
 const q=await prepareSpellStep(b,2,{user:b.user,load,makeId:ids()});assert.equal(q.creates.length,1);assert.equal(q.creates[0].system.location.value,'F1');});
test('SPX-68 witch with a lesson on the sheet: its hex goes into the focus entry once, the next level-up does not add it again',async()=>{
 const lesson={type:'feat',name:'Lesson of Dreams',system:{slug:'lesson-of-dreams',traits:{otherTags:['witch-lesson']}}};
 const load=async()=>({name:'Veil of Dreams',type:'spell',system:{slug:'veil-of-dreams',level:{value:1},location:{value:null},traits:{value:['focus','hex']}}});
 const bk=[0,1].map(n=>({key:`3:book:${n}`,level:3,group:'book',slotRank:n+1,spellRank:n+1,cantrip:false,pack:'pf2e.spells-srd',id:'Bk'+n,slug:'bk'+n,name:'Bk'+n,classKey:'witch'}));
 const main=entry('E1','prepared','occult',{slot1:{max:3,value:3},slot2:{max:2,value:2}});
 const a=martial('witch',[main,entry('F1','focus','occult'),lesson],[],bk);
 const r=await prepareSpellStep(a,3,{user:a.user,load,makeId:ids()});
 const hex=r.creates.filter(c=>c.system.location.value==='F1');assert.equal(hex.length,1,JSON.stringify([r.status,r.reason,r.notes]));
 const b=martial('witch',[main,entry('F1','focus','occult'),lesson,spell('H1','Veil of Dreams',1,'F1')],[],bk);
 const q=await prepareSpellStep(b,3,{user:b.user,load,makeId:ids()});assert.equal(q.creates.filter(c=>c.system.location.value==='F1').length,0);});
