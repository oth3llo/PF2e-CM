import test from 'node:test';
import assert from 'node:assert/strict';
import {planFields, planMaterial} from '../src/equipment.mjs';

const weapon = {type: 'weapon', _source: {system: {damage: {dice: 1, die: 'd8', damageType: 'slashing'}, bonusDamage: {value: 0}, splashDamage: {value: 0}, range: null, reload: {value: null}, runes: {potency: 0, striking: 0, property: []}, material: {type: null, grade: null}}}};

test('EDIT-1 planFields writes only changed, valid fields', () => {
  const u = planFields(weapon, {damageDice: '2', damageDie: 'd8', damageType: 'fire', bonusDamage: '0', range: ''}, {enums: {damageType: ['slashing', 'fire']}});
  assert.deepEqual(u, {'system.damage.dice': 2, 'system.damage.damageType': 'fire'});
});
test('EDIT-2 planFields rejects invalid values', () => {
  assert.throws(() => planFields(weapon, {damageDie: 'd7'}));
  assert.throws(() => planFields(weapon, {damageDice: '-1'}));
  assert.throws(() => planFields(weapon, {damageType: 'bogus'}, {enums: {damageType: ['fire']}}));
  assert.throws(() => planFields({type: 'equipment'}, {x: 1}));
});
test('EDIT-3 material grade is limited per material', () => {
  const grades = {orichalcum: ['high']};
  assert.throws(() => planMaterial(weapon, {type: 'orichalcum', grade: 'standard'}, {types: ['orichalcum'], grades}));
  assert.deepEqual(planMaterial(weapon, {type: 'orichalcum', grade: 'high'}, {types: ['orichalcum'], grades}), {'system.material.type': 'orichalcum', 'system.material.grade': 'high'});
  assert.deepEqual(planMaterial(weapon, {type: 'silver', grade: 'low'}, {types: ['silver'], grades}), {'system.material.type': 'silver', 'system.material.grade': 'low'});
});
