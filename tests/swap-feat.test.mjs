import test from 'node:test';
import assert from 'node:assert/strict';
import {slotOf, removalSet, checkSwap, swapFeat, dropDraft} from '../src/swap-feat.mjs';
import {removeRetraining, advancement} from '../src/advancement.mjs';

const feat = (id, location, extra = {}) => ({id, name: id, type: 'feat', system: {location, level: {value: 2, taken: Number(location.split('-')[1])}, category: location.split('-')[0], traits: {value: ['wizard']}, slug: id}, flags: {pf2e: {}}, ...extra});
function actor(items = [], {hp = {max: 30, value: 30}, level = 4} = {}) {
  const list = [...items];
  const log = [];
  const a = {
    id: 'a1', type: 'character', isOwner: true, level, flags: {},
    system: {attributes: {hp: {...hp}}},
    class: {slug: 'wizard', system: {classFeatLevels: {value: [2, 4]}, skillFeatLevels: {value: [2, 4]}, generalFeatLevels: {value: [3]}, ancestryFeatLevels: {value: [1, 5]}}},
    items: {get contents() { return list; }, [Symbol.iterator]() { return list[Symbol.iterator](); }, get size() { return list.length; }, some: f => list.some(f), find: f => list.find(f), map: f => list.map(f), filter: f => list.filter(f), get: id => list.find(x => x.id === id)},
    _list: list, _log: log, hooks: {create: null, restrict: false},
    async createEmbeddedDocuments(_t, data) {
      log.push('create');
      for (const d of data) {
        const n = {id: 'n' + list.length, name: d.name ?? 'new', type: d.type, system: d.system, flags: {pf2e: {}}};
        list.push(n);
        a.hooks.create?.(n, list);
      }
    },
    async deleteEmbeddedDocuments(_t, ids) {
      log.push('delete');
      for (const id of ids) {
        if (a.hooks.restrict && id === 'o') continue; const i = list.findIndex(x => x.id === id); if (i >= 0) list.splice(i, 1); }
    },
    async updateEmbeddedDocuments(_t, ups) { log.push('upd'); for (const u of ups) { const i = list.find(x => x.id === u._id); if (i) i.flags.pf2e.grantedBy = u['flags.pf2e.grantedBy']; } },
    async update(u) { const v = u['system.attributes.hp.value']; if (v !== undefined) a.system.attributes.hp.value = v; },
  };
  return a;
}
const newFeat = (over = {}) => ({type: 'feat', name: 'neu', id: 'X', uuid: 'Compendium.x.Item.X', system: {level: {value: 2}, category: 'class', traits: {value: ['wizard']}, slug: 'neu'}, toObject() { return {type: 'feat', name: 'neu', system: {...this.system}, _id: 'zz'}; }, ...over});
const engine = (before = [], after = []) => {
  let n = 0;
  return {grantInfo: () => ({unknown: false, skills: false, slugs: new Set()}), inspectPlanPrerequisites: async () => (n++ === 0 ? before : after)};
};
const on = () => true, guard = async (_a, _o, fn) => fn(), ask = async () => null;
const ok = {state: 'ok', reasons: [], warnings: [], removes: ['o']};
globalThis.game = {user: {getFlag: () => undefined, update: async () => {}}, settings: {get: () => true}};

test('SWAP-1 slotOf reads kind and level from the location, rejects unsupported ones', () => {
  const a = actor([feat('o', 'class-2'), feat('b', 'bonus-2'), feat('g', 'class-3')]);
  assert.equal(slotOf(a, a._list[0]).kind, 'class');
  assert.equal(slotOf(a, a._list[1]), null);
  assert.equal(slotOf(a, a._list[2]), null); // taken does not match
});

test('SWAP-2 removalSet lists granted children and refuses granted or restricted feats', () => {
  const o = feat('o', 'class-2'), c = feat('c', 'o', {flags: {pf2e: {grantedBy: {id: 'o'}}}}), gc = feat('gc', 'o', {flags: {pf2e: {grantedBy: {id: 'c'}}}});
  const a = actor([o, c, gc]);
  assert.deepEqual(removalSet(a, 'o').ids, ['o', 'c', 'gc']);
  const g = actor([feat('o', 'class-2', {flags: {pf2e: {grantedBy: {id: 'x'}}}})]);
  assert.ok(removalSet(g, 'o').problem);
  const r = actor([feat('o', 'class-2', {flags: {pf2e: {itemGrants: {k: {id: 'z', onDelete: 'restrict'}}}}})]);
  assert.ok(removalSet(r, 'o').problem);
  const phys = actor([feat('o', 'class-2'), {id: 'w', type: 'weapon', name: 'w', system: {}, flags: {pf2e: {grantedBy: {id: 'o'}}}}]);
  assert.ok(removalSet(phys, 'o').problem);
});

test('SWAP-3 swap keeps location and taken level, creates before deleting, respects the switch', async () => {
  const a = actor([feat('o', 'class-2')]);
  await assert.rejects(swapFeat(a, 'o', newFeat(), 'p', {guard, enabled: () => false, confirmed: ok, check: async () => ok}), /switched off/);
  assert.deepEqual(a._log, []);
  await swapFeat(a, 'o', newFeat(), 'p', {guard, enabled: on, ask, confirmed: ok, check: async () => ok});
  assert.deepEqual(a._log, ['create', 'delete']);
  assert.equal(a._list.length, 1);
  assert.equal(a._list[0].system.location, 'class-2');
  assert.equal(a._list[0].system.level.taken, 2);
});

test('SWAP-4 no confirmation or a changed situation writes nothing', async () => {
  const a = actor([feat('o', 'class-2')]);
  await assert.rejects(swapFeat(a, 'o', newFeat(), 'p', {guard, enabled: on, ask, confirmed: null, check: async () => ok}), /Check the swap again/);
  const warn = {...ok, warnings: [{key: 'x'}]};
  await assert.rejects(swapFeat(a, 'o', newFeat(), 'p', {guard, enabled: on, ask, confirmed: ok, check: async () => warn}), /Check the swap again/);
  const blocked = {...ok, state: 'blocked', reasons: [{key: 'The new feat does not fit this slot.'}]};
  await assert.rejects(swapFeat(a, 'o', newFeat(), 'p', {guard, enabled: on, ask, confirmed: ok, check: async () => blocked}), /does not fit/);
  assert.deepEqual(a._log, []);
});

test('SWAP-5 a failed backup writes nothing', async () => {
  const a = actor([feat('o', 'class-2')]);
  const failing = async () => { throw Error('Backup failed, nothing was written.'); };
  await assert.rejects(swapFeat(a, 'o', newFeat(), 'p', {guard: failing, enabled: on, ask, confirmed: ok, check: async () => ok}), /Backup failed/);
  assert.deepEqual(a._log, []);
});

test('SWAP-6 a silent delete failure (restrict) rolls the new items back and keeps the old feat', async () => {
  const a = actor([feat('o', 'class-2')]);
  a.hooks.restrict = true;
  await assert.rejects(swapFeat(a, 'o', newFeat(), 'p', {guard, enabled: on, ask, confirmed: ok, check: async () => ok}), /Operation failed/);
  assert.deepEqual(a._list.map(i => i.id), ['o']);
});

test('SWAP-7 a failure while creating leaves only the old feat, and grantedBy of existing items is restored first', async () => {
  const other = feat('p', 'general-3', {flags: {pf2e: {grantedBy: null}}});
  const a = actor([feat('o', 'class-2'), other]);
  a.hooks.create = () => { other.flags.pf2e.grantedBy = {id: 'n2'}; throw Error('Operation failed.'); };
  await assert.rejects(swapFeat(a, 'o', newFeat(), 'p', {guard, enabled: on, ask, confirmed: ok, check: async () => ok}), /Operation failed/);
  assert.deepEqual(a._list.map(i => i.id).sort(), ['o', 'p']);
  assert.equal(other.flags.pf2e.grantedBy, null);
  assert.ok(a._log.indexOf('upd') < a._log.lastIndexOf('delete'));
});

test('SWAP-8 granted children are deleted exactly as confirmed; an unexpected set is refused', async () => {
  const o = feat('o', 'class-2'), c = feat('c', 'o', {flags: {pf2e: {grantedBy: {id: 'o'}}}});
  const a = actor([o, c]);
  await swapFeat(a, 'o', newFeat(), 'p', {guard, enabled: on, ask, confirmed: {...ok, removes: ['o', 'c']}, check: async () => ({...ok, removes: ['o', 'c']})});
  assert.deepEqual(a._list.map(i => i.id), ['n2']);
  const b = actor([feat('o', 'class-2'), feat('c', 'o', {flags: {pf2e: {grantedBy: {id: 'o'}}}})]);
  await assert.rejects(swapFeat(b, 'o', newFeat(), 'p', {guard, enabled: on, ask, confirmed: ok, check: async () => ok}), /Check the swap again/);
  assert.equal(b._list.length, 2);
});

test('SWAP-9 hit points: no free healing, damage taken during the dialogs stays', async () => {
  const a = actor([feat('o', 'class-2')], {hp: {max: 30, value: 20}});
  a.hooks.create = () => { a.system.attributes.hp.max = 38; a.system.attributes.hp.value = 28; };
  const deleteOrig = a.deleteEmbeddedDocuments.bind(a);
  a.deleteEmbeddedDocuments = async (t, ids) => { await deleteOrig(t, ids); a.system.attributes.hp.max = 30; a.system.attributes.hp.value = Math.min(28, 30); };
  await swapFeat(a, 'o', newFeat(), 'p', {guard, enabled: on, ask, confirmed: ok, check: async () => ok});
  assert.equal(a.system.attributes.hp.value, 20);
});

test('SWAP-10 checkSwap blocks a feat that does not fit, a duplicate and a granted feat', async () => {
  const a = actor([feat('o', 'class-2'), feat('d', 'class-4', {slug: 'neu', system: {...feat('d', 'class-4').system, slug: 'neu'}})]);
  const skill = newFeat({system: {level: {value: 1}, category: 'skill', traits: {value: []}, slug: 's'}});
  assert.equal((await checkSwap(a, 'o', skill, 'p', {engine: engine()})).state, 'blocked');
  assert.equal((await checkSwap(a, 'o', newFeat(), 'p', {engine: engine()})).state, 'blocked');
  const g = actor([feat('o', 'class-2', {flags: {pf2e: {grantedBy: {id: 'x'}}}})]);
  assert.equal((await checkSwap(g, 'o', newFeat(), 'p', {engine: engine()})).state, 'blocked');
});

test('SWAP-11 dependent feats that newly break block the swap, unknown ones warn, already blocked ones are not blamed', async () => {
  const a = actor([feat('o', 'class-2'), feat('q', 'class-4')]);
  const row = (key, e, extra = {}) => ({key, name: key, report: {eligibility: e}, ...extra});
  const broken = engine([row('o', 'met'), row('q', 'met')], [row('o', 'met'), row('q', 'blocked')]);
  const r1 = await checkSwap(a, 'o', newFeat(), 'p', {engine: broken});
  assert.equal(r1.state, 'blocked');
  assert.match(r1.reasons[0].vars.names, /q/);
  const fuzzy = engine([row('o', 'met'), row('q', 'met')], [row('o', 'met'), row('q', 'unknown')]);
  assert.equal((await checkSwap(a, 'o', newFeat(), 'p', {engine: fuzzy})).state, 'review');
  const already = engine([row('o', 'met'), row('q', 'blocked')], [row('o', 'met'), row('q', 'blocked')]);
  assert.equal((await checkSwap(a, 'o', newFeat(), 'p', {engine: already})).state, 'ok');
  const newBlocked = engine([row('o', 'met')], [row('o', 'blocked')]);
  assert.equal((await checkSwap(a, 'o', newFeat(), 'p', {engine: newBlocked})).state, 'blocked');
  const fails = {grantInfo: () => ({unknown: false, skills: false}), inspectPlanPrerequisites: async () => { throw Error('x'); }};
  assert.equal((await checkSwap(a, 'o', newFeat(), 'p', {engine: fails})).state, 'blocked');
});

test('SWAP-12 a retraining draft is removed with "-=" and a draft of a missing item is ignored', async () => {
  const a = actor([feat('o', 'class-2')]);
  const updates = [];
  const user = {getFlag: () => ({retraining: {o: {name: 'x'}, gone: {name: 'y'}}}), update: async u => { updates.push(u); }};
  assert.deepEqual(Object.keys(advancement(a, user).retraining), ['o']);
  await removeRetraining(a, 'o', user);
  assert.deepEqual(updates, [{'flags.pf2e-mobile-player.advancement-a1.retraining.-=o': null}]);
  await dropDraft(a, 'o', user);
  assert.equal(updates.length, 2);
});

test('SWAP-14 children deleted but the set is incomplete: no automatic repair, asks for the backup', async () => {
  const a = actor([feat('o', 'class-2'), feat('k', 'general-3')]);
  a.deleteEmbeddedDocuments = async (_t, ids) => { a._list.splice(0, a._list.length, ...a._list.filter(i => i.id !== 'o' && i.id !== 'k')); };
  await assert.rejects(swapFeat(a, 'o', newFeat(), 'p', {guard, enabled: on, ask, confirmed: ok, check: async () => ok}), /Written partially/);
});

test('SWAP-13 two swaps at once: the second one is refused', async () => {
  const a = actor([feat('o', 'class-2')]);
  let release;
  let first = true;
  const slow = async () => { if (first) { first = false; await new Promise(r => { release = r; }); } return ok; };
  const p1 = swapFeat(a, 'o', newFeat(), 'p', {guard, enabled: on, ask, confirmed: ok, check: slow});
  await new Promise(r => setTimeout(r, 0));
  await assert.rejects(swapFeat(a, 'o', newFeat(), 'p', {guard, enabled: on, ask, confirmed: ok, check: async () => ok}), /still running/);
  release(); await p1;
});
