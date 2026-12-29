import {test} from 'node:test';
import assert from 'node:assert/strict';
import {addPlan,checkAdd,MATURE} from '../src/companion-add.mjs';
const rowM={kind:'mature',state:'missing'};
const rowI={kind:'incredible',state:'missing',choices:['nimble-animal-companion','savage-animal-companion','indomitable-animal-companion']};
test('CADD-1 Mature fehlt: Schaltfläche; vorhanden oder andere Zeilenart: keine',()=>{
 assert.deepEqual(addPlan(rowM,new Set()).options,[MATURE]);
 assert.equal(addPlan({...rowM,state:'ok'},new Set()),null);
 assert.equal(addPlan({kind:'level',state:'missing'},new Set()),null);
 assert.equal(addPlan({kind:'feature',state:'missing'},new Set()),null);
});
test('CADD-2 Nimble/Savage/Indomitable erst nach Mature',()=>{
 const p=addPlan(rowI,new Set());assert.equal(p.blocked,'needs-mature');
 assert.equal(checkAdd(p,'savage-animal-companion',new Set()).reason,'needs-mature');
 const q=addPlan(rowI,new Set([MATURE]));assert.equal(q.blocked,undefined);
 assert.equal(checkAdd(q,'savage-animal-companion',new Set([MATURE])).ok,true);
});
test('CADD-3 nur erlaubte Slugs, keine zweite Variante',()=>{
 const q=addPlan(rowI,new Set([MATURE]));
 assert.equal(checkAdd(q,'bully',new Set([MATURE])).reason,'slug');
 assert.equal(checkAdd(q,'nimble-animal-companion',new Set([MATURE,'savage-animal-companion'])).reason,'present');
 assert.equal(checkAdd(addPlan(rowM,new Set([MATURE])),MATURE,new Set([MATURE])).reason,'present');
});

import {specializationPlan,SPECIALIZED} from '../src/companion-add.mjs';
const specs=['ambusher','bully','tracker'];
test('CADD-4 Spezialisierung: erste über Zeile specialized, weitere erst nach dem Talent',()=>{
 const first=specializationPlan({kind:'specialized',state:'missing'},new Set([MATURE]),specs);
 assert.equal(first.mode,'first');assert.deepEqual(first.options,specs);
 assert.equal(checkAdd(first,'bully',new Set([MATURE])).ok,true);
 assert.equal(specializationPlan({kind:'specialization',state:'missing'},new Set([MATURE]),specs),null);
 const more=specializationPlan({kind:'specialization',state:'missing'},new Set([MATURE,SPECIALIZED,'bully']),specs);
 assert.equal(more.mode,'more');assert.deepEqual(more.options,['ambusher','tracker']);
 assert.equal(checkAdd(more,'bully',new Set([MATURE,SPECIALIZED,'bully'])).reason,'slug');
 assert.equal(specializationPlan({kind:'specialized',state:'ok'},new Set(),specs),null);
});
test('CADD-5 Spezialisierung ohne Mature ist gesperrt',()=>{
 const p=specializationPlan({kind:'specialized',state:'missing'},new Set(),specs);
 assert.equal(p.blocked,'needs-mature');assert.equal(checkAdd(p,'bully',new Set()).reason,'needs-mature');
});

import {evolutionPlan,evolutionSpecs,evolutionSelections} from '../src/companion-add.mjs';
import {companionDevRows} from '../src/companion-dev.mjs';
const evRow=slug=>({kind:'evolution',state:'missing',slug});
test('CADD-5 Entwicklungstalent: fehlt -> Schaltfläche; vorhanden, ok oder ohne Gegenstück -> keine',()=>{
 assert.deepEqual(evolutionPlan(evRow('glider-form-cc'),new Set()).options,['glider-form-cc']);
 assert.equal(evolutionPlan({...evRow('glider-form-cc'),state:'ok'},new Set()),null);
 assert.equal(evolutionPlan({kind:'evolution',state:'none',master:'x'},new Set()),null);
 assert.equal(evolutionPlan(evRow('glider-form-cc'),new Set(['glider-form-cc'])),null);
 assert.equal(evolutionPlan(evRow('bully'),new Set()),null);
});
test('CADD-6 Voraussetzung auf dem Eidolon: Blood Frenzy braucht Bloodletting Claws',()=>{
 assert.equal(evolutionPlan(evRow('blood-frenzy-cc'),new Set()).blocked,'needs-prereq');
 assert.equal(evolutionPlan(evRow('blood-frenzy-cc'),new Set(['bloodletting-claws-cc'])).blocked,undefined);
});
const dmg={key:'ChoiceSet',flag:'damageChoice',choices:[{label:'A',value:'acid'},{label:'F',value:'fire'}]};
const str={key:'ChoiceSet',flag:'strike',choices:{attacks:true}};
test('CADD-7 Wahlen: Schadensart aus der Liste, Angriff aus den Angriffen des Eidolons',()=>{
 const specs=evolutionSpecs({system:{rules:[dmg,str]}},[{key:'jaws',label:'Jaws'}]);
 assert.deepEqual(specs.map(s=>s.flag),['damageChoice','strike']);
 assert.deepEqual(evolutionSelections(specs,{damageChoice:'fire',strike:'jaws'}),{ok:true,selections:{damageChoice:'fire',strike:'jaws'}});
 assert.equal(evolutionSelections(specs,{damageChoice:'fire'}).reason,'missing');
 assert.equal(evolutionSelections(specs,{damageChoice:'lava',strike:'jaws'}).reason,'invalid');
 assert.throws(()=>evolutionSpecs({system:{rules:[str]}},[]));
 assert.throws(()=>evolutionSpecs({system:{rules:[{key:'ChoiceSet',flag:'other',choices:['a']}]}},[]));
 assert.deepEqual(evolutionSpecs({system:{rules:[{key:'FlatModifier'}]}}),[]);
});
test('CADD-8 Dual Energy Heart: andere Schadensart als Energy Heart',()=>{
 const specs=evolutionSpecs({system:{rules:[dmg]}});
 assert.equal(evolutionSelections(specs,{damageChoice:'fire'},{slug:'dual-energy-heart-cc',taken:'fire'}).reason,'invalid');
 assert.equal(evolutionSelections(specs,{damageChoice:'acid'},{slug:'dual-energy-heart-cc',taken:'fire'}).ok,true);
});
import {EVOLUTION_COUNTERPART} from '../src/companion-dev.mjs';
test('CADD-9 Nimble Form: Gegenstück heißt nimble-form (ohne -cc)',()=>{
 assert.equal(EVOLUTION_COUNTERPART['nimble-form'],'nimble-form');
 assert.equal(EVOLUTION_COUNTERPART['glider-form'],'glider-form-cc');
});
