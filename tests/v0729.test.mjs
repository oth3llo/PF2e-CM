import test from 'node:test';
import assert from 'node:assert/strict';
import {optionChoiceSpecs,optionsComplete,skillChoiceSpecs} from '../src/feat-choices.mjs';
import {openChoiceSets} from '../src/levelup-check.mjs';

const mr={system:{rules:[{choices:[{label:'PF2E.TraitCold',value:'cold'},{label:'PF2E.TraitSonic',value:'sonic'}],flag:'featMagicalResistance',key:'ChoiceSet',prompt:'P'}]}};
test('O1 list ChoiceSet becomes an option spec',()=>{
 const s=optionChoiceSpecs(mr);
 assert.equal(s.length,1);assert.equal(s[0].flag,'featMagicalResistance');assert.deepEqual(s[0].options.map(o=>o.value),['cold','sonic']);
});
test('O2 skill ChoiceSets and predicate sets are not option specs',()=>{
 const skill={system:{rules:[{key:'ChoiceSet',flag:'skill',choices:{config:'skills'}}]}};
 assert.equal(optionChoiceSpecs(skill).length,0);assert.equal(skillChoiceSpecs(skill).length,1);
 assert.equal(optionChoiceSpecs({system:{rules:[{key:'ChoiceSet',flag:'x',predicate:['a'],choices:[{value:'a',label:'a'}]}]}}).length,0);
 assert.equal(optionChoiceSpecs({system:{rules:[{key:'ChoiceSet',flag:'x',choices:{itemType:'feat'}}]}}).length,0);
});
test('O3 saves config and rollOption fallback',()=>{
 const s=optionChoiceSpecs({system:{rules:[{key:'ChoiceSet',choices:{config:'saves'},rollOption:'ro'}]}});
 assert.equal(s[0].flag,'ro');assert.equal(s[0].options.length,3);
});
test('O4 completeness needs a valid value',()=>{
 const s=optionChoiceSpecs(mr);
 assert.equal(optionsComplete(s,{}),false);assert.equal(optionsComplete(s,{featMagicalResistance:'fire'}),false);assert.equal(optionsComplete(s,{featMagicalResistance:'cold'}),true);
});
test('O5 level-up check treats a chosen option as covered',()=>{
 const s=optionChoiceSpecs(mr);
 assert.equal(openChoiceSets(mr,{optionSpecs:s,choices:{}}).length,1);
 assert.equal(openChoiceSets(mr,{optionSpecs:s,choices:{featMagicalResistance:'cold'}}).length,0);
});
import {specOptions} from '../src/feat-choices.mjs';
const awt={system:{rules:[{choices:{config:'weaponGroups'},flag:'group',key:'ChoiceSet',prompt:'P'},{key:'MartialProficiency'}]}};
test('O6 weapon group config list (Advanced Weapon Training)',()=>{
 const s=optionChoiceSpecs(awt);
 assert.equal(s.length,1);assert.equal(s[0].config,'weaponGroups');
 const cfg={weaponGroups:{sword:'PF2E.WeaponGroupSword',axe:'PF2E.WeaponGroupAxe'}};
 assert.deepEqual(specOptions(s[0],cfg).map(o=>o.value),['sword','axe']);
 assert.deepEqual(specOptions(s[0],null),[]);
 assert.equal(optionsComplete(s,{}),false);assert.equal(optionsComplete(s,{group:'sword'}),true);
 assert.equal(openChoiceSets(awt,{optionSpecs:s,choices:{group:'sword'}}).length,0);
 assert.equal(openChoiceSets(awt,{optionSpecs:s,choices:{}}).length,1);
});
test('O7 predicate config list is not read',()=>{
 assert.equal(optionChoiceSpecs({system:{rules:[{key:'ChoiceSet',flag:'g',choices:{config:'weaponGroups',predicate:['x']}}]}}).length,0);
});
