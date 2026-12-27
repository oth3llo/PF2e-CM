import test from 'node:test';import assert from 'node:assert/strict';
import {ancestryWithoutItems,abilityWithPreselect,initialUuidOf,hasEidolonType,eidolonSpecs,resolvePicks,withSelections,ancestryForExistingClass,stepOrder,nativeClass,keyOf,optionsOf,OWNER} from '../src/eidolon-choices.mjs';
const cs=(flag,choices,extra={})=>({key:'ChoiceSet',flag,choices,...extra});
const KAS=[{label:'PF2E.AbilityStr',value:{dexCap:3,item:2,type:'strength',str:4,dex:2}},{label:'PF2E.AbilityDex',value:{dexCap:4,item:1,type:'dexterity',str:2,dex:4}}];
const cls={name:'Eidolon',system:{rules:[cs('eidolonKAS',KAS,{predicate:[{not:'eidolon-type'}]}),{key:'GrantItem',uuid:'U.primary'},{key:'GrantItem',uuid:'U.secondary'}]}};
const primary={name:'Primary Attack',system:{rules:[cs('primaryStrike',['1d8-variable','1d6-fatal']),cs('primaryTraitsD8',['disarm','shove'],{predicate:['primary-strike:1d8-variable']}),cs('primaryStrikeDamage',['bludgeoning','piercing'])]}};
const secondary={name:'Secondary Attack',system:{rules:[cs('secondaryStrikeDamage',['bludgeoning','piercing'])]}};
const aberrant={name:'Aberrant Eidolon',system:{rules:[cs('companionSize',['med','sm']),{key:'GrantItem',uuid:'U.class'}]}};
const elemental={name:'Elemental Eidolon',system:{rules:[cs('eidolonType',[{value:'U.heritage1'},{value:'U.heritage2'}]),{key:'RollOption',option:'eidolon-type'},{key:'GrantItem',uuid:'U.class',allowDuplicate:false}]}};
const swarm={name:'Swarm Eidolon',system:{rules:[cs('eidolonType',[{value:'U.s1'},{value:'U.s2'}]),{key:'GrantItem',uuid:'U.class'}]}};
const dragon={name:'Dragon Eidolon',system:{rules:[cs('dragonTradition',[{tradition:'arcane',skill:'arcana'},{tradition:'primal',skill:'nature'}])]}};
const beast={name:'Beast Eidolon',system:{rules:[{key:'GrantItem',uuid:'U.class'}]}};
const specsOf=ancestry=>eidolonSpecs({ancestry,cls,primary,secondary});
const flags=s=>s.map(x=>x.flag);
test('EID-1 Wahlen je Typ: Größe, Typ, Tradition, keine für Beast; Schlüsselattribut außer bei Elemental/Swarm',()=>{
 assert.deepEqual(flags(specsOf(aberrant)),['companionSize','eidolonKAS','primaryStrike','primaryTraitsD8','primaryStrikeDamage','secondaryStrikeDamage']);
 assert.deepEqual(flags(specsOf(beast)),['eidolonKAS','primaryStrike','primaryTraitsD8','primaryStrikeDamage','secondaryStrikeDamage']);
 assert.deepEqual(flags(specsOf(elemental)),['eidolonType','primaryStrike','primaryTraitsD8','primaryStrikeDamage','secondaryStrikeDamage']);
 assert.equal(flags(specsOf(dragon))[0],'dragonTradition');
 assert.equal(nativeClass(specsOf(elemental)),true);assert.equal(nativeClass(specsOf(aberrant)),false);});
test('EID-2 Optionsschlüssel: Text, Attribut-Objekt, Tradition, UUID',()=>{
 assert.deepEqual(optionsOf(cs('x',KAS)).map(o=>o.key),['strength','dexterity']);
 assert.deepEqual(specsOf(dragon)[0].options.map(o=>o.key),['arcane','primal']);
 assert.deepEqual(specsOf(elemental)[0].options.map(o=>o.key),['U.heritage1','U.heritage2']);
 assert.equal(keyOf({tradition:'occult'}),'occult');assert.equal(optionsOf(cs('x','query')),null);assert.equal(optionsOf(cs('x',['a','a'])),null);});
test('EID-3 Nicht lesbare ChoiceSets und unbekannte Abstammungs-Wahlen werfen',()=>{
 assert.throws(()=>eidolonSpecs({ancestry:{system:{rules:[cs('surprise',['a'])]}},cls,primary,secondary}),/Unknown/);
 assert.throws(()=>eidolonSpecs({ancestry:aberrant,cls,primary:{system:{rules:[cs('primaryStrike',{ownedItems:true})]}},secondary}),/Unsupported/);});
const good={companionSize:'sm',eidolonKAS:'dexterity',primaryStrike:'1d8-variable',primaryTraitsD8:'shove',primaryStrikeDamage:'slashing'.replace('slashing','piercing'),secondaryStrikeDamage:'bludgeoning'};
test('EID-4 resolvePicks löst Schlüssel zu Werten aus der Quelle auf',()=>{
 const r=resolvePicks(specsOf(aberrant),good);assert.equal(r.ok,true);
 assert.deepEqual(r.selections[OWNER.CLASS].eidolonKAS,KAS[1].value);
 assert.equal(r.selections[OWNER.ANCESTRY].companionSize,'sm');assert.equal(r.selections[OWNER.PRIMARY].primaryTraitsD8,'shove');});
test('EID-5 Merkmal nur bei d8: bei anderer Form verboten, bei d8 Pflicht',()=>{
 const noTrait={...good,primaryStrike:'1d6-fatal'};assert.equal(resolvePicks(specsOf(aberrant),noTrait).reason,'unknown');
 delete noTrait.primaryTraitsD8;const ok=resolvePicks(specsOf(aberrant),noTrait);assert.equal(ok.ok,true);assert.equal(ok.selections[OWNER.PRIMARY].primaryTraitsD8,undefined);
 const miss={...good};delete miss.primaryTraitsD8;assert.equal(resolvePicks(specsOf(aberrant),miss).reason,'missing');});
test('EID-6 Fehlende, fremde und ungültige Wahlen werden abgelehnt',()=>{
 const s=specsOf(aberrant);
 assert.equal(resolvePicks(s,{...good,companionSize:'huge'}).reason,'invalid');
 assert.equal(resolvePicks(s,{...good,extra:'x'}).reason,'unknown');
 const m={...good};delete m.eidolonKAS;assert.equal(resolvePicks(s,m).reason,'missing');
 assert.equal(resolvePicks(s,{...good,eidolonKAS:{type:'dexterity'}}).reason,'format');
 assert.equal(resolvePicks(s,null).reason,'format');
 assert.equal(resolvePicks(specsOf(elemental),{...good,eidolonKAS:'dexterity'}).reason,'unknown');});
test('EID-7 withSelections trägt selection ein, ohne die Quelle zu ändern; fehlendes Flag wirft',()=>{
 const out=withSelections(primary,{primaryStrike:'1d6-fatal'});
 assert.equal(out.system.rules[0].selection,'1d6-fatal');assert.equal(primary.system.rules[0].selection,undefined);
 assert.throws(()=>withSelections(primary,{nope:1}),/not found/);});
test('EID-8 ancestryForExistingClass setzt allowDuplicate:false auf den Klassen-Grant, sonst wirft es',()=>{
 const out=ancestryForExistingClass(aberrant,'U.class');assert.equal(out.system.rules[1].allowDuplicate,false);assert.equal(aberrant.system.rules[1].allowDuplicate,undefined);
 assert.throws(()=>ancestryForExistingClass(aberrant,'U.other'),/grant/);});
test('EID-9 Reihenfolge: Waffen, Klasse, Abstammung; bei Elemental/Swarm ohne eigene Klasse',()=>{
 assert.deepEqual(stepOrder(specsOf(aberrant)),['primary','secondary','class','ancestry']);
 assert.deepEqual(stepOrder(specsOf(elemental)),['primary','secondary','ancestry']);});

const breath={name:'Dragon Breath',system:{rules:[cs('breathDamage',[{label:'a',value:'acid'},{label:'f',value:'force',predicate:['self:trait:arcane']},{label:'m',value:'mental',predicate:['self:trait:occult']}]),cs('shape',[{label:'c',value:'cone'},{label:'l',value:'line'}])]}};
const core={name:'Elemental Core',system:{rules:[cs('element',[{label:'x',value:'air'},{label:'w',value:'wood'}]),cs('newTrait',[{label:'p',value:'plant'},{label:'e',value:'eidolon'}],{predicate:['elemental-core:wood']})]}};
const ability={name:'Eidolon Ability',system:{rules:[{key:'GrantItem',uuid:'{actor|flags.system.eidolon-features.initial}'}]}};
test('EID-10 Schwarm hat kein eidolon-type: Schlüsselattribut wird abgefragt, Klasse zuerst',()=>{
 assert.equal(hasEidolonType(swarm),false);assert.equal(hasEidolonType(elemental),true);
 const sp=specsOf(swarm);assert.equal(flags(sp)[1],'eidolonKAS');assert.deepEqual(stepOrder(sp),['primary','secondary','class','ancestry']);});
test('EID-11 Startmerkmal: Drache (Atemwaffe nach Tradition), Elementar (Element, Pflanzenmerkmal nur bei Holz)',()=>{
 const d=eidolonSpecs({ancestry:dragon,cls,primary,secondary,initial:breath});
 assert.deepEqual(flags(d).filter(f=>f==='breathDamage'||f==='shape'),['breathDamage','shape']);
 assert.deepEqual(stepOrder(d,'ability'),['primary','secondary','class','ancestry','ability']);
 const base={dragonTradition:'arcane',eidolonKAS:'strength',primaryStrike:'1d6-fatal',primaryStrikeDamage:'piercing',secondaryStrikeDamage:'piercing',shape:'cone'};
 assert.equal(resolvePicks(d,{...base,breathDamage:'force'}).ok,true);
 assert.equal(resolvePicks(d,{...base,breathDamage:'mental'}).reason,'invalid');
 assert.equal(resolvePicks(d,{...base,dragonTradition:'primal',breathDamage:'force'}).reason,'invalid');
 assert.equal(resolvePicks(d,{...base,breathDamage:'acid'}).selections.initial.breathDamage,'acid');
 const e=eidolonSpecs({ancestry:elemental,cls,primary,secondary,initial:core});
 assert.deepEqual(stepOrder(e,'direct'),['primary','secondary','initial','ancestry']);
 const pk={eidolonType:'U.heritage1',primaryStrike:'1d6-fatal',primaryStrikeDamage:'piercing',secondaryStrikeDamage:'piercing'};
 assert.equal(resolvePicks(e,{...pk,element:'air'}).ok,true);assert.equal(resolvePicks(e,{...pk,element:'air',newTrait:'plant'}).reason,'unknown');
 assert.equal(resolvePicks(e,{...pk,element:'wood'}).reason,'missing');assert.equal(resolvePicks(e,{...pk,element:'wood',newTrait:'plant'}).ok,true);
 assert.throws(()=>eidolonSpecs({ancestry:elemental,cls,primary,secondary,initial:{system:{rules:[cs('other',['a'])]}}}),/Unknown initial/);});
test('EID-12 Eidolon Ability bekommt preselectChoices (nur Texte), Original bleibt unverändert',()=>{
 const out=abilityWithPreselect(ability,{element:'air'});assert.deepEqual(out.system.rules[0].preselectChoices,{element:'air'});assert.equal(ability.system.rules[0].preselectChoices,undefined);
 assert.throws(()=>abilityWithPreselect(ability,{x:{a:1}}),/text/);assert.throws(()=>abilityWithPreselect({system:{rules:[]}},{}),/initial/);
 assert.equal(initialUuidOf({system:{rules:[{key:'ActiveEffectLike',path:'flags.system.eidolon-features',value:{initial:'U.i'}}]}}),'U.i');});
test('EID-13 Eintrag aus system.items der Abstammung entfernen, Original unverändert',()=>{
 const a={system:{items:{a:{uuid:'U.x',level:1},b:{uuid:'U.y',level:3}}}};const out=ancestryWithoutItems(a,['U.x']);
 assert.deepEqual(Object.keys(out.system.items),['b']);assert.deepEqual(Object.keys(a.system.items),['a','b']);});
