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
