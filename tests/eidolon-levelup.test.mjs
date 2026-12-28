import test from 'node:test';import assert from 'node:assert/strict';
import {featureKind,targetLevel,choiceSteps,checkPick,checkPicks,complete,selectionsFor,sourceWithPick,stepKey} from '../src/eidolon-levelup.mjs';
const boostSrc=()=>({name:'Eidolon Ability Boosts (5th)',system:{rules:['One','Two','Three','Four'].flatMap(n=>[
 {key:'ChoiceSet',flag:`abilityBoost${n}`,choices:['Str','Dex','Con','Int','Wis','Cha'].map(a=>({label:`PF2E.Ability${a}`,value:`Compendium.x.Item.${a}`}))},
 {key:'GrantItem',uuid:`{item|flags.system.rulesSelections.abilityBoost${n}}`}])}});
const incSrc=()=>({system:{rules:[{key:'ChoiceSet',flag:'abilityIncrease',choices:[{value:'str'}]},{key:'GrantItem',uuid:'x'}]}});
const none={system:{rules:[{key:'GrantItem',uuid:'x'}]}};
test('EL-1 Merkmalsart nach ChoiceSets',()=>{
 assert.equal(featureKind(boostSrc()),'boosts');assert.equal(featureKind(incSrc()),'increase');assert.equal(featureKind(none),null);
 assert.throws(()=>featureKind({system:{rules:[{key:'ChoiceSet',flag:'other',choices:[]}]}}));});
test('EL-2 Zielstufe: Beschwörer, höchstens 20, nur nach oben',()=>{
 assert.equal(targetLevel(7,1),7);assert.equal(targetLevel(25,1),20);assert.equal(targetLevel(5,5),null);assert.equal(targetLevel(3,5),null);assert.equal(targetLevel(null,1),null);});
const items=[{level:5,uuid:'b5',name:'B5'},{level:7,uuid:'s',name:'Sym'},{level:10,uuid:'b10'},{level:17,uuid:'t'},{level:15,uuid:'b15'}];
const kinds={b5:'boosts',b10:'boosts',b15:'boosts',t:'increase'};
test('EL-3 Schritte zwischen den Stufen, sortiert, ohne Merkmale ohne Wahl',()=>{
 assert.deepEqual(choiceSteps(items,1,7,u=>kinds[u]??null).map(s=>s.uuid),['b5']);
 assert.deepEqual(choiceSteps(items,5,17,u=>kinds[u]??null).map(s=>s.uuid),['b10','b15','t']);
 assert.deepEqual(choiceSteps(items,17,20,u=>kinds[u]??null),[]);});
test('EL-4 Wahlen prüfen: vier verschiedene Attribute, ein Attribut',()=>{
 const b={kind:'boosts',level:5},t={kind:'increase',level:17};
 assert.equal(checkPick(b,['str','dex','con','int']).ok,true);
 assert.equal(checkPick(b,['str','str','con','int']).reason,'duplicate');
 assert.equal(checkPick(b,['str','dex','con']).reason,'invalid');
 assert.equal(checkPick(b,['str','dex','con','xyz']).reason,'invalid');
 assert.equal(checkPick(b,undefined).reason,'missing');
 assert.equal(checkPick(t,'wis').ok,true);assert.equal(checkPick(t,'abc').reason,'invalid');assert.equal(checkPick(t,undefined).reason,'missing');
 assert.equal(complete([b,t],{[stepKey(b)]:['str','dex','con','int'],[stepKey(t)]:'cha'}),true);
 assert.deepEqual(checkPicks([b,t],{[stepKey(b)]:['str','dex','con','int']}),{ok:false,reason:'missing',key:'increase-17'});});
test('EL-5 Auswahlwerte: Boost-UUIDs je Attribut, Attribut-Text bei Transcendence',()=>{
 assert.deepEqual(selectionsFor(boostSrc(),'boosts',['wis','str','cha','dex']),{abilityBoostOne:'Compendium.x.Item.Wis',abilityBoostTwo:'Compendium.x.Item.Str',abilityBoostThree:'Compendium.x.Item.Cha',abilityBoostFour:'Compendium.x.Item.Dex'});
 assert.deepEqual(selectionsFor(incSrc(),'increase','int'),{abilityIncrease:'int'});
 assert.throws(()=>selectionsFor({system:{rules:boostSrc().system.rules.slice(0,2)}},'boosts',['str','dex','con','int']));});
test('EL-6 Quelle mit Wahlen: selection gesetzt, Original unverändert',()=>{
 const src=boostSrc();const out=sourceWithPick(src,'boosts',['str','dex','con','int']);
 assert.equal(out.system.rules[0].selection,'Compendium.x.Item.Str');assert.equal(src.system.rules[0].selection,undefined);
 assert.equal(sourceWithPick(incSrc(),'increase','dex').system.rules[0].selection,'dex');});
