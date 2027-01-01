import test from 'node:test';
import assert from 'node:assert/strict';
import {archetypeGate, artifactName} from '../src/archetype-gate.mjs';

const feat = (traits, extra = {}) => ({type: 'feat', system: {traits: {value: traits}, prerequisites: {value: []}, description: {value: ''}, ...extra}});
const owned = (items = [], dedications = 0) => ({items, dedications});

test('ARCG-1 artifact archetype feat needs the named item', () => {
  const f = feat(['archetype', 'artifact'], {description: {value: '<p>You draw the <em>Ursine Avenger Hood</em> over your head</p>'}});
  assert.equal(artifactName(f.system.description.value), 'Ursine Avenger Hood');
  assert.equal(archetypeGate(f, owned()).state, 'blocked');
  assert.equal(archetypeGate(f, owned([{names: ['Ursine Avenger Hood'], traits: ['artifact']}])).state, 'met');
});

test('ARCG-2 list row without description only asks for any artifact', () => {
  const f = feat(['archetype', 'artifact']);
  assert.equal(archetypeGate(f, owned()).state, 'blocked');
  assert.equal(archetypeGate(f, owned([{names: ['x'], traits: ['artifact']}])), null);
});

test('ARCG-3 other archetype feats without prerequisite need a dedication', () => {
  const f = feat(['archetype']);
  assert.equal(archetypeGate(f, owned()).state, 'blocked');
  assert.equal(archetypeGate(f, owned([], 1)), null);
});

test('ARCG-4 dedication feats, plain feats and feats with prerequisites are not handled', () => {
  assert.equal(archetypeGate(feat(['archetype', 'dedication']), owned()), null);
  assert.equal(archetypeGate(feat(['general']), owned()), null);
  assert.equal(archetypeGate(feat(['archetype'], {prerequisites: {value: [{value: 'x'}]}}), owned()), null);
});
