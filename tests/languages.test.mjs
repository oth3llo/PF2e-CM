import {test} from 'node:test';
import assert from 'node:assert/strict';
import {languageOptions,languagePicksProblem,knownLanguages,plannedLanguages} from '../src/languages.mjs';
const rar={common:new Set(['taldane','elven','dwarven']),uncommon:['aklo','sylvan'],rare:['abyssal'],unavailable:['sylvan']};
test('LANG-1 options: common and uncommon only, minus known, planned and unavailable, sorted by label',()=>{
 const o=languageOptions({rarities:rar,labels:{elven:'Elfisch',aklo:'Aklo',dwarven:'Zwergisch',taldane:'Taldane'},known:['taldane'],planned:['dwarven']});
 assert.deepEqual(o.map(x=>x.value),['aklo','elven']);
});
test('LANG-2 a language chosen on this level stays selectable (keep)',()=>{
 const o=languageOptions({rarities:rar,known:[],planned:['elven'],keep:['elven']});assert.ok(o.some(x=>x.value==='elven'));
});
test('LANG-3 picks: open, invalid and valid',()=>{
 const options=languageOptions({rarities:rar});
 assert.equal(languagePicksProblem({picks:[],owed:1,options}),'languages-open');
 assert.equal(languagePicksProblem({picks:['elven'],owed:1,options}),null);
 assert.equal(languagePicksProblem({picks:['abyssal'],owed:1,options}),'languages-invalid');
 assert.equal(languagePicksProblem({picks:['elven'],owed:1,options,known:['elven']}),'languages-invalid');
 assert.equal(languagePicksProblem({picks:['elven','aklo'],owed:1,options}),'languages-invalid');
 assert.equal(languagePicksProblem({picks:['elven'],owed:1,options,others:['elven']}),'languages-invalid');
});
test('LANG-4 helpers read source data defensively',()=>{
 assert.deepEqual(knownLanguages({_source:{system:{details:{languages:{value:['a',3]}}}}}),['a']);
 assert.deepEqual(knownLanguages({}),[]);
 assert.deepEqual(plannedLanguages({intLanguages:{3:['a'],5:['b']}},5),['a']);
});
