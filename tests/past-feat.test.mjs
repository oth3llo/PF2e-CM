import test from 'node:test';
import assert from 'node:assert/strict';
import {openPastSlots, validatePastFeat, writePastFeat} from '../src/past-feat.mjs';

const feat = (id, location, extra = {}) => ({id, type: 'feat', system: {location, level: {value: 1}, category: 'class', traits: {value: []}}, ...extra});
function actor(items = [], level = 4) {
  const list = [...items];
  return {
    id: 'a1', type: 'character', isOwner: true, level, flags: {},
    class: {slug: 'wizard', system: {classFeatLevels: {value: [2, 4]}, skillFeatLevels: {value: [2, 4]}, generalFeatLevels: {value: [3]}, ancestryFeatLevels: {value: [1, 5]}}},
    items: {get contents() { return list; }, [Symbol.iterator]() { return list[Symbol.iterator](); }, get size() { return list.length; }, some: f => list.some(f), find: f => list.find(f), map: f => list.map(f), filter: f => list.filter(f)},
    _list: list,
    async createEmbeddedDocuments(_t, data) { for (const d of data) list.push({id: 'n' + list.length, type: d.type, system: d.system}); },
    async deleteEmbeddedDocuments(_t, ids) { for (const id of ids) { const i = list.findIndex(x => x.id === id); if (i >= 0) list.splice(i, 1); } },
  };
}
const classFeat = {type: 'feat', uuid: 'Compendium.x.Item.y', system: {level: {value: 2}, category: 'class', traits: {value: ['wizard']}}, toObject() { return {type: 'feat', system: {...this.system}, _id: 'zz'}; }};
const slot = {key: '4:class:0', kind: 'class', level: 4};
const on = () => true, guard = async (_a, _o, fn) => fn();

test('PASTF-1 openPastSlots lists only unfilled slots of past levels', () => {
  const a = actor([feat('f1', 'class-2'), feat('f2', 'skill-2')]);
  assert.deepEqual(openPastSlots(a, 2).map(s => s.key), []);
  assert.deepEqual(openPastSlots(a, 4).map(s => s.kind).sort(), ['class', 'skill']);
  assert.deepEqual(openPastSlots(a, 5), []);
});

test('PASTF-2 validatePastFeat blocks feats that do not fit the slot', () => {
  const a = actor();
  assert.equal(validatePastFeat(a, slot, {type: 'feat', system: {level: {value: 1}, category: 'skill', traits: {value: []}}}).state, 'blocked');
  assert.equal(validatePastFeat(a, slot, classFeat).state, 'review');
});

test('PASTF-3 writePastFeat writes location and taken level and respects the switch', async () => {
  const a = actor();
  await assert.rejects(writePastFeat(a, slot, classFeat, {guard, enabled: () => false}), /switched off/);
  assert.equal(a._list.length, 0);
  await writePastFeat(a, slot, classFeat, {guard, enabled: on, ask: async () => null});
  assert.equal(a._list.length, 1);
  assert.equal(a._list[0].system.location, 'class-4');
  assert.equal(a._list[0].system.level.taken, 4);
  await assert.rejects(writePastFeat(a, slot, classFeat, {guard, enabled: on}), /no longer free/);
});

test('PASTF-4 a failed backup writes nothing', async () => {
  const a = actor();
  const failing = async () => { throw Error('Backup failed, nothing was written.'); };
  await assert.rejects(writePastFeat(a, slot, classFeat, {guard: failing, enabled: on}), /Backup failed/);
  assert.equal(a._list.length, 0);
});
