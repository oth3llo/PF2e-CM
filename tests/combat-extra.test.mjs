import {test} from 'node:test';
import assert from 'node:assert/strict';
import {isStanceEffect,isStanceAction,selfEffectRows,effectRows,useSelfEffect,removeEffect,stepEffect,restBlocker,restForTheNight,refocus,canRefocus,prepCandidates,prepareSlot,canPrepare,effectSource,isListCaster,isBookCaster,canAddFromList,listCandidates,addListSpellAndPrepare} from '../src/combat-extra.mjs';

const eff=(id,name,o={})=>({id,type:'effect',name,slug:o.slug,img:'',system:{traits:{value:o.traits??[]},badge:o.badge??null,duration:o.duration,expired:!!o.expired},sourceId:o.src??null,fromAura:!!o.aura,isIdentified:o.identified!==false,toObject(){return {name,type:'effect',system:{traits:{value:[]},rules:[]}};}});
function fakeActor({effects=[],items=[]}={}){
  const a={id:'a1',uuid:'Actor.a1',type:'character',isOwner:true,calls:[],effects:[...effects],items:new Map(),
    getActiveTokens:()=>[]};
  const sync=()=>{a.itemTypes={effect:a.effects,action:items.filter(i=>i.type==='action'),feat:items.filter(i=>i.type==='feat')};a.items=new Map([...a.effects,...items].map(i=>[i.id,i]));a.items.get=function(k){return Map.prototype.get.call(this,k);};};
  a.createEmbeddedDocuments=async(_t,src)=>{a.calls.push(['create',src]);const made=src.map((s,i)=>eff('n'+(a.effects.length+i),s.name,{src:globalThis._src,slug:s.name&&('stance-'+s.name.toLowerCase())}));a.effects.push(...made);sync();return made;};
  a.deleteEmbeddedDocuments=async(_t,ids)=>{a.calls.push(['delete',ids]);a.effects=a.effects.filter(e=>!ids.includes(e.id));sync();};
  a.system={attributes:{hp:{value:10,max:10},dying:{value:0,max:4},wounded:{value:0,max:3},doomed:{value:0}},resources:{focus:{value:1,max:3}}};
  a.update=async u=>{a.calls.push(['update',u]);};
  sync();return a;
}
const action=(id,name,o={})=>({id,type:o.type??'action',name,img:'',uuid:'Item.'+id,system:{traits:{value:o.traits??[]},selfEffect:o.ref?{uuid:o.ref,name}:null,frequency:o.freq},getOriginData:()=>({rollOptions:[]}),update:async function(u){this.updated=u;}});
const owner=a=>a;

test('CMBX-1 stance recognised by trait or by slug, other effects are not stances',()=>{
  assert.equal(isStanceEffect(eff('1','Stance: Tiger',{slug:'stance-tiger'})),true);
  assert.equal(isStanceEffect(eff('2','Effect: Channeler',{traits:['stance'],slug:'effect-channeler'})),true);
  assert.equal(isStanceEffect(eff('3','Rage',{slug:'effect-rage'})),false);
  assert.equal(isStanceAction(action('x','Tiger Stance',{traits:['stance']})),true);
});
test('CMBX-2 effect rows hide unidentified effects, mark auras and counters',()=>{
  const a=fakeActor({effects:[eff('1','A',{badge:{type:'counter',value:2,min:1,max:3}}),eff('2','B',{aura:true}),eff('3','Secret',{identified:false})]});
  const rows=effectRows(a);
  assert.deepEqual(rows.map(r=>r.name),['A','B']);
  assert.equal(rows[0].counter.value,2);assert.equal(rows[1].fromAura,true);
});
test('CMBX-3 self effect rows list stances first and know when the effect is active',()=>{
  const a=fakeActor({effects:[eff('e1','Stance: Tiger',{src:'U.tiger'})],items:[action('b','Rage',{ref:'U.rage'}),action('c','Tiger Stance',{traits:['stance'],ref:'U.tiger'}),action('d','Plain')]});
  const rows=selfEffectRows(a);
  assert.deepEqual(rows.map(r=>r.name),['Tiger Stance','Rage']);
  assert.equal(rows[0].activeId,'e1');assert.equal(rows[1].activeId,null);
});
test('CMBX-4 effect source carries origin, target and only valid traits',()=>{
  const actor={uuid:'Actor.a'},item=action('i','X',{traits:['stance','fire']});
  const src=effectSource({toObject:()=>({_id:'zz',name:'E',system:{rules:[]}})},item,actor,{uuid:'Tok.1'},{stance:1});
  assert.equal(src._id,null);assert.equal(src.system.context.origin.item,'Item.i');assert.equal(src.system.context.target.token,'Tok.1');assert.deepEqual(src.system.traits.value,['stance']);
});
test('CMBX-5 entering a stance creates the new effect first, then removes the old stance (not auras)',async()=>{
  const old=eff('old','Stance: Crane',{slug:'stance-crane'}),aura=eff('au','Stance: Aura',{slug:'stance-aura',aura:true});
  const a=fakeActor({effects:[old,aura],items:[action('c','Tiger Stance',{traits:['stance'],ref:'U.tiger'})]});
  globalThis._src='U.tiger';globalThis.fromUuid=async()=>eff('src','Stance: Tiger');
  const r=await useSelfEffect(a,'c');
  assert.deepEqual(a.calls.map(c=>c[0]),['create','delete']);
  assert.deepEqual(a.calls[1][1],['old']);
  assert.deepEqual(r.replaced,['Stance: Crane']);
  assert.ok(a.effects.some(e=>e.id==='au'));
});
test('CMBX-6 an effect that is already active is not created twice; unreadable source throws',async()=>{
  const a=fakeActor({effects:[eff('e','Stance: Tiger',{src:'U.tiger'})],items:[action('c','Tiger Stance',{traits:['stance'],ref:'U.tiger'})]});
  await assert.rejects(()=>useSelfEffect(a,'c'),/already active/);
  const b=fakeActor({items:[action('c','Tiger Stance',{traits:['stance'],ref:'U.tiger'})]});
  globalThis.fromUuid=async()=>{throw Error('denied');};
  await assert.rejects(()=>useSelfEffect(b,'c'),/cannot be read/);
  assert.equal(b.calls.length,0);
});
test('CMBX-7 non-stance effects use up frequency and refuse at 0 uses; stances keep the old stance when creation fails',async()=>{
  globalThis._src='U.rage';globalThis.fromUuid=async()=>eff('src','Rage');
  const it=action('r','Rage',{ref:'U.rage',freq:{value:1,max:1}});
  const a=fakeActor({items:[it]});
  await useSelfEffect(a,'r');
  assert.deepEqual(it.updated,{'system.frequency.value':0});
  const spent=action('s','Rage 2',{ref:'U.rage2',freq:{value:0,max:1}});
  await assert.rejects(()=>useSelfEffect(fakeActor({items:[spent]}),'s'),/No uses left/);
  const old=eff('old','Stance: Crane',{slug:'stance-crane'});
  const b=fakeActor({effects:[old],items:[action('c','Tiger Stance',{traits:['stance'],ref:'U.tiger'})]});
  globalThis.fromUuid=async()=>eff('src','Stance: Tiger');
  b.createEmbeddedDocuments=async()=>[];
  await assert.rejects(()=>useSelfEffect(b,'c'),/could not be applied/);
  assert.ok(b.effects.some(e=>e.id==='old'));
});
test('CMBX-8 removing refuses aura effects; counter never goes below its minimum',async()=>{
  const au=eff('au','Aura',{aura:true});
  const a=fakeActor({effects:[au]});
  await assert.rejects(()=>removeEffect(a,'au'),/cannot be removed/);
  const c=eff('c','Counter',{badge:{type:'counter',value:1,min:1,max:3}});c.decrease=async()=>{throw Error('must not run');};
  const b=fakeActor({effects:[c]});
  await assert.rejects(()=>stepEffect(b,'c',-1),/minimum/);
  let up=0;const d=eff('d','Counter',{badge:{type:'counter',value:3,min:1,max:3}});d.increase=async()=>{up++;};
  await assert.rejects(()=>stepEffect(fakeActor({effects:[d]}),'d',1),/maximum/);
  assert.equal(up,0);
});
test('CMBX-9 rest is blocked while dying or in a started encounter and runs through the guard otherwise',async()=>{
  const a=fakeActor();
  const combat={started:true,combatants:[{actorId:'a1',isDefeated:false}]};
  assert.equal(restBlocker(a,combat),'combat');
  assert.equal(restBlocker(a,{started:false,combatants:[{actorId:'a1'}]}),null);
  a.system.attributes.dying.value=1;assert.equal(restBlocker(a,null),'dying');a.system.attributes.dying.value=0;
  let called=0,guarded=0;
  globalThis.game={pf2e:{actions:{restForTheNight:async o=>{called++;assert.equal(o.skipDialog,true);assert.equal(o.actors,a);}}}};
  await restForTheNight(a,{combat:null,guard:async(act,o,fn)=>{guarded++;assert.equal(o.risk,'risky');return fn();}});
  assert.deepEqual([called,guarded],[1,1]);
  await assert.rejects(()=>restForTheNight(a,{combat,guard:async(_a,_o,fn)=>fn()}),/during an encounter/);
});
test('CMBX-10 a failed rest resets local data and reports a partial write; a failed backup writes nothing',async()=>{
  const a=fakeActor();let reset=0;a.reset=()=>{reset++;};
  globalThis.game={pf2e:{actions:{restForTheNight:async()=>{throw Error('boom');}}}};
  await assert.rejects(()=>restForTheNight(a,{combat:null,guard:async(_a,_o,fn)=>fn()}),/partly written/);
  assert.equal(reset,1);
  let ran=0;globalThis.game.pf2e.actions.restForTheNight=async()=>{ran++;};
  await assert.rejects(()=>restForTheNight(a,{combat:null,guard:async()=>{throw Error('Backup failed, nothing was written.');}}),/Backup failed/);
  assert.equal(ran,0);
});
test('CMBX-11 refocus gives one point, never above the maximum',async()=>{
  const a=fakeActor();
  await refocus(a);
  assert.deepEqual(a.calls.at(-1),['update',{'system.resources.focus.value':2}]);
  a.system.resources.focus.value=3;assert.equal(canRefocus(a),false);
  await assert.rejects(()=>refocus(a),/No focus point/);
});
function prepActor({slots,spells}){
  const a=fakeActor();
  const entry={isPrepared:true,isFlexible:false,system:{slots:{slot0:{prepared:[{id:null}]},slot2:{prepared:slots}}}};
  const col=new Map(spells.map(s=>[s.id,s]));
  col.entry=entry;
  col.prepareSpell=async(spell,groupId,i)=>{a.calls.push(['prep',spell?.id??null,groupId,i]);const key=groupId==='cantrips'?0:groupId;entry.system.slots[`slot${key}`].prepared[i]={id:spell?.id??null};return col;};
  a.spellcasting={collections:new Map([['e1',col]])};
  return {a,entry};
}
const sp=(id,baseRank,cantrip=false)=>({id,type:'spell',name:id,baseRank,isCantrip:cantrip});
test('CMBX-12 preparation candidates: cantrips only in cantrip slots, rank N takes ranks up to N',()=>{
  const list={0:[{spell:sp('c0',1,true)}],1:[{spell:sp('s1',1)}],2:[{spell:sp('s2',2)}],3:[{spell:sp('s3',3)}]};
  assert.deepEqual(prepCandidates(list,'cantrips').map(s=>s.id),['c0']);
  assert.deepEqual(prepCandidates(list,2).map(s=>s.id),['s1','s2']);
  assert.deepEqual(prepCandidates(list,0),[]);
});
test('CMBX-13 prepareSlot checks entry, slot, expected id, spell and rank, and verifies the result',async()=>{
  const {a}=prepActor({slots:[{id:null},{id:'s2'}],spells:[sp('s1',1),sp('s2',2),sp('s3',3),sp('c0',1,true)]});
  await prepareSlot(a,'e1',2,0,'s1',null);
  assert.deepEqual(a.calls.at(-1),['prep','s1',2,0]);
  await assert.rejects(()=>prepareSlot(a,'e1',2,0,'s2',null),/slot changed in the meantime/);
  await assert.rejects(()=>prepareSlot(a,'e1',2,1,'s3','s2'),/does not fit/);
  await assert.rejects(()=>prepareSlot(a,'e1',2,1,'c0','s2'),/does not fit/);
  await assert.rejects(()=>prepareSlot(a,'e1',2,5,'s1',null),/unavailable/);
  await assert.rejects(()=>prepareSlot(a,'e1',2,1,'nope','s2'),/unavailable/);
  await assert.rejects(()=>prepareSlot(a,'e1',0,0,'s1',null),/unavailable/);
  await prepareSlot(a,'e1',2,1,null,'s2');
  assert.deepEqual(a.calls.at(-1),['prep',null,2,1]);
  await prepareSlot(a,'e1','cantrips',0,'c0',null);
});
test('CMBX-14 flexible, focus and unknown entries are not prepared here; a silent failure is reported',async()=>{
  const {a,entry}=prepActor({slots:[{id:null}],spells:[sp('s1',1)]});
  entry.isFlexible=true;
  await assert.rejects(()=>prepareSlot(a,'e1',2,0,'s1',null),/cannot be prepared/);
  entry.isFlexible=false;assert.equal(canPrepare(entry),true);
  await assert.rejects(()=>prepareSlot(a,'zz',2,0,'s1',null),/cannot be prepared/);
  a.spellcasting.collections.get('e1').prepareSpell=async()=>null;
  await assert.rejects(()=>prepareSlot(a,'e1',2,0,'s1',null),/failed/);
});

test('CMBX-15 a stance without the stance trait is recognised by its effect slug and replaces the old stance',async()=>{
  const old=eff('old','Stance: Crane',{slug:'stance-crane'});
  const a=fakeActor({effects:[old],items:[action('c','Stonestrike Stance',{ref:'U.stone'})]});
  globalThis._src='U.stone';globalThis.fromUuid=async()=>eff('src','Stance: Stonestrike',{slug:'stance-stonestrike'});
  const r=await useSelfEffect(a,'c');
  assert.deepEqual(r.replaced,['Stance: Crane']);
});

const row=(name,rank,{traits=[],trads=['divine'],uuid,category}={})=>({type:'spell',name,uuid:uuid??'Compendium.pf2e.spells-srd.Item.'+name,system:{level:{value:rank},category,traits:{value:traits,traditions:trads}}});
test('ATP-1 list casters (cleric, druid) offer the whole tradition list: cantrips vs rank, focus, rituals and duplicates are left out',()=>{
  const rows=[row('Bless',1),row('Heal',1),row('Harm',1,{trads:['divine']}),row('Fireball',3,{trads:['arcane']}),row('Light',1,{traits:['cantrip']}),row('Forbidding Ward',1,{traits:['cantrip','focus']}),row('Rite',4,{category:'ritual'}),row('Spiritual Weapon',2),row('Mind Blank',8)];
  const names=g=>listCandidates(rows,{tradition:'divine',groupId:g}).map(r=>r.name);
  assert.deepEqual(names('cantrips'),['Light']);
  assert.deepEqual(names(1),['Bless','Harm','Heal']);
  assert.deepEqual(names(2),['Bless','Harm','Heal','Spiritual Weapon']);
  assert.deepEqual(listCandidates(rows,{tradition:'divine',groupId:1,query:'hea'}).map(r=>r.name),['Heal']);
  assert.deepEqual(listCandidates(rows,{tradition:'divine',groupId:1,have:new Set([rows[0].uuid])}).map(r=>r.name),['Harm','Heal']);
  assert.deepEqual(listCandidates(rows,{tradition:null,groupId:1}),[]);
  assert.deepEqual(listCandidates(rows,{tradition:'divine',groupId:0}),[]);
});
function listActor(slug='cleric'){
  const {a,entry}=prepActor({slots:[{id:null},{id:null}],spells:[]});
  a.class={slug};entry.tradition='divine';entry.system.tradition={value:'divine'};
  const col=a.spellcasting.collections.get('e1');
  col.addSpell=async(doc,{groupId})=>{a.calls.push(['add',doc.uuid,groupId]);const made={id:'n1',type:'spell',sourceId:doc.uuid,baseRank:doc.baseRank,isCantrip:doc.isCantrip};col.set('n1',made);return made;};
  return {a,entry,col};
}
const doc=(name,baseRank,o={})=>({type:'spell',uuid:'Compendium.pf2e.spells-srd.Item.'+name,baseRank,isCantrip:!!o.cantrip,isFocusSpell:!!o.focus,isRitual:false,system:{traits:{traditions:o.trads??['divine']}}});
test('ATP-2 only cleric and druid count as list casters, the spellbook classes keep the old rule',()=>{
  const {a,entry}=listActor();
  assert.equal(isListCaster(a,entry),true);
  a.class={slug:'druid'};assert.equal(isListCaster(a,entry),false,'druid with a divine entry (archetype) is not a list caster');
  const t0=entry.tradition;entry.tradition='primal';assert.equal(isListCaster(a,entry),true);entry.tradition=t0;
  a.class={slug:'animist'};assert.equal(isListCaster(a,entry),true,'animist prepares from the divine list');
  a.class={slug:'wizard'};assert.equal(isListCaster(a,entry),false);
  a.class={slug:'cleric'};entry.isFlexible=true;assert.equal(isListCaster(a,entry),false);
});
test('ATP-3 adding from the list puts the spell into the entry once, then prepares the slot',async()=>{
  const {a,col}=listActor();
  await addListSpellAndPrepare(a,'e1',2,0,doc('Bless',1),null);
  assert.deepEqual(a.calls.filter(c=>c[0]==='add'),[['add','Compendium.pf2e.spells-srd.Item.Bless',2]]);
  assert.deepEqual(a.calls.at(-1),['prep','n1',2,0]);
  await addListSpellAndPrepare(a,'e1',2,1,doc('Bless',1),null);
  assert.equal(a.calls.filter(c=>c[0]==='add').length,1);
  assert.deepEqual(a.calls.at(-1),['prep','n1',2,1]);
  assert.equal(col.size,1);
});
test('ATP-4 adding from the list refuses wrong tradition, focus spells, rank and slot mismatches, and spellbook classes',async()=>{
  const {a}=listActor();
  await assert.rejects(()=>addListSpellAndPrepare(a,'e1',1,0,doc('Fireball',3,{trads:['arcane']}),null),/does not fit/);
  await assert.rejects(()=>addListSpellAndPrepare(a,'e1',1,0,doc('Heal',3),null),/does not fit/);
  await assert.rejects(()=>addListSpellAndPrepare(a,'e1',1,0,doc('Light',1,{cantrip:true}),null),/does not fit/);
  await assert.rejects(()=>addListSpellAndPrepare(a,'e1',1,0,doc('Ward',1,{focus:true}),null),/unavailable/);
  assert.equal(a.calls.filter(c=>c[0]==='add').length,0);
  a.class={slug:'fighter'};
  await assert.rejects(()=>addListSpellAndPrepare(a,'e1',1,0,doc('Bless',1),null),/cannot be prepared/);
});
test('AUD-B05 spellbook classes (wizard, witch, magus) can add a learned spell to the book and prepare it; others cannot',async()=>{
  const {a,entry}=listActor('wizard');
  entry.tradition='arcane';entry.system.tradition={value:'arcane'};
  assert.equal(isBookCaster(a,entry),true);assert.equal(canAddFromList(a,entry),true);assert.equal(isListCaster(a,entry),false);
  await addListSpellAndPrepare(a,'e1',2,0,doc('Magic Missile',1,{trads:['arcane']}),null);
  assert.deepEqual(a.calls.filter(c=>c[0]==='add'),[['add','Compendium.pf2e.spells-srd.Item.Magic Missile',2]]);
  await assert.rejects(()=>addListSpellAndPrepare(a,'e1',2,1,doc('Bless',1),null),/does not fit/,'wrong tradition still refused');
  a.class={slug:'witch'};entry.tradition='occult';entry.system.tradition={value:'occult'};assert.equal(isBookCaster(a,entry),true);
  entry.isFlexible=true;assert.equal(isBookCaster(a,entry),false);entry.isFlexible=false;
  a.class={slug:'fighter'};assert.equal(canAddFromList(a,entry),false);
});
