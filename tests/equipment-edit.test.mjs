import test from 'node:test';
import assert from 'node:assert/strict';
import {planMaterial} from '../src/equipment.mjs';

const weapon = {type: 'weapon', _source: {system: {damage: {dice: 1, die: 'd8', damageType: 'slashing'}, bonusDamage: {value: 0}, splashDamage: {value: 0}, range: null, reload: {value: null}, runes: {potency: 0, striking: 0, property: []}, material: {type: null, grade: null}}}};

test('EDIT-3 material grade is limited per material', () => {
  const grades = {orichalcum: ['high']};
  assert.throws(() => planMaterial(weapon, {type: 'orichalcum', grade: 'standard'}, {types: ['orichalcum'], grades}));
  assert.deepEqual(planMaterial(weapon, {type: 'orichalcum', grade: 'high'}, {types: ['orichalcum'], grades}), {'system.material.type': 'orichalcum', 'system.material.grade': 'high'});
  assert.deepEqual(planMaterial(weapon, {type: 'silver', grade: 'low'}, {types: ['silver'], grades}), {'system.material.type': 'silver', 'system.material.grade': 'low'});
});
