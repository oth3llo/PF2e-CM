import {test} from 'node:test';
import assert from 'node:assert/strict';
import {enforcePrerequisites,passesRules} from '../src/prerequisite-policy.mjs';

test('PREQ-POL-1 default is enforcing, only an explicit false switches it off, a broken settings object falls back to on',()=>{
 assert.equal(enforcePrerequisites({get:()=>undefined}),true);
 assert.equal(enforcePrerequisites({get:()=>true}),true);
 assert.equal(enforcePrerequisites({get:()=>false}),false);
 assert.equal(enforcePrerequisites({get(){throw Error('not registered');}}),true);
 assert.equal(enforcePrerequisites(undefined),true);
});
test('PREQ-POL-2 enforced: a clear no blocks, met and unreadable pass; not enforced: everything passes; missing data never passes',()=>{
 assert.deepEqual(['met','unknown','blocked'].map(v=>passesRules(v,true)),[true,true,false]);
 assert.deepEqual(['met','unknown','blocked'].map(v=>passesRules(v,false)),[true,true,true]);
 assert.equal(passesRules(undefined,false),false);
 assert.equal(passesRules('missing',false),false);
});
