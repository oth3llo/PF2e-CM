import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sheetFacts,diffFacts,sheetAnomalies,buildOverview,SCHEMA,ID} from '../src/gm-overview.mjs';

const item = (type, slug, system = {}, name = slug) => ({type, name, system: {slug, ...system}});
function actor(over = {}) {
  const src = {
    system: {details: {level: {value: 4}, languages: {value: ['elven', 'common']}}, build: {attributes: {boosts: {1: ['str', 'dex'], 5: []}}},
      skills: {athletics: {rank: 2}, stealth: {rank: 0}}},
    items: [item('class', 'fighter'), item('ancestry', 'elf'), item('feat', 'power-attack', {location: 'class-2', level: {taken: 2}}),
      item('lore', 'x', {proficient: {value: 1}}, 'Warfare Lore'),
      item('spellcastingEntry', 'x', {tradition: {value: 'arcane'}, prepared: {value: 'prepared'}, slots: {slot1: {max: 2}, slot0: {max: 5}}}, 'Arcane')],
    flags: {}, ...over};
  return {id: 'a1', name: 'Ayla', _source: src};
}

test('GMO-1 facts are flat, sorted and leave out untrained skills', () => {
  const f = sheetFacts(actor(), {plan: {'5:class': 'Sudden Charge'}});
  assert.equal(f.level, '4'); assert.equal(f.class, 'fighter'); assert.equal(f['rank.athletics'], '2');
  assert.equal(f['rank.stealth'], undefined); assert.equal(f.languages, 'common,elven');
  assert.equal(f['feat.power-attack'], 'class-2|2'); assert.equal(f['lore.Warfare Lore'], '1');
  assert.equal(f['spellentry.Arcane'], 'arcane/prepared/5,2'); assert.equal(f['plan.5:class'], 'Sudden Charge');
});
test('GMO-2 duplicate feat slugs stay distinct', () => {
  const a = actor(); a._source.items.push(item('feat', 'power-attack', {location: 'x'}));
  const f = sheetFacts(a); assert.ok(f['feat.power-attack#2']);
});
test('GMO-3 diff names added, removed and changed facts', () => {
  const d = diffFacts({level: '4', 'rank.athletics': '1', 'feat.a': 'x'}, {level: '5', 'rank.athletics': '1', 'feat.b': 'y'});
  assert.deepEqual(d.map(c => [c.key, c.from, c.to]), [['feat.a', 'x', undefined], ['feat.b', undefined, 'y'], ['level', '4', '5']]);
  assert.deepEqual(diffFacts({a: ''}, {}), []);
});
test('GMO-4 first run stores silently and shows nothing', () => {
  const o = buildOverview({actors: [actor()], seen: {}, now: 1});
  assert.equal(o.hasContent, false); assert.equal(o.next.a1.v, SCHEMA); assert.ok(o.next.a1.facts.level);
});
test('GMO-5 later run shows the changes since the stored state', () => {
  const first = buildOverview({actors: [actor()], now: 1});
  const changed = actor(); changed._source.system.details.level.value = 5; changed._source.system.skills.stealth.rank = 1;
  const o = buildOverview({actors: [changed], seen: first.next, now: 2});
  assert.equal(o.hasContent, true);
  assert.deepEqual(o.entries[0].changes.map(c => c.key), ['level', 'rank.stealth']);
  const again = buildOverview({actors: [changed], seen: o.next});
  assert.equal(again.hasContent, false);
});
test('GMO-6 an old schema counts as a first run', () => {
  const o = buildOverview({actors: [actor()], seen: {a1: {v: 0, facts: {level: '1'}}}});
  assert.equal(o.hasContent, false);
});
test('GMO-7 open level-up marker is an anomaly even on the first run', () => {
  const a = actor(); a._source.flags[ID] = {levelup: {step: 'A'}};
  const o = buildOverview({actors: [a]});
  assert.equal(o.hasContent, true); assert.deepEqual(o.entries[0].anomalies.map(x => x.code), ['marker-open']);
});
test('GMO-8 sheet differing from the last module write is reported', () => {
  const a = actor(); a._source.flags[ID] = {ledger: [{changes: [{path: 'system.skills.athletics.rank', after: 2}, {path: 'system.skills.stealth.rank', after: 1}]}]};
  const an = sheetAnomalies(a);
  assert.equal(an[0].code, 'ledger-base-differs'); assert.equal(an[0].count, 1);
});
test('GMO-9 level above the target level is reported, never lowered', () => {
  assert.deepEqual(sheetAnomalies(actor(), {target: {mode: 'group', groupLevel: 3}}).map(x => x.code), ['above-target']);
  assert.deepEqual(sheetAnomalies(actor(), {target: {mode: 'group', groupLevel: 6}}), []);
  assert.deepEqual(sheetAnomalies(actor(), {target: {mode: 'character', perActor: {a1: 2}}}).map(x => x.code), ['above-target']);
});
test('GMO-10 a changed PF2e version adds one note', () => {
  const first = buildOverview({actors: [actor(), {...actor(), id: 'a2'}], sys: '8.7.2'});
  const o = buildOverview({actors: [actor(), {...actor(), id: 'a2'}], seen: first.next, sys: '8.8.0'});
  assert.equal(o.notes.length, 1); assert.equal(o.notes[0].to, '8.8.0'); assert.equal(o.hasContent, true);
});
test('GMO-11 deleted characters drop out of the stored state', () => {
  const first = buildOverview({actors: [actor(), {...actor(), id: 'a2'}]});
  assert.deepEqual(Object.keys(buildOverview({actors: [actor()], seen: first.next}).next), ['a1']);
});
