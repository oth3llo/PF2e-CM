import { describe, test, it, beforeEach, afterEach, beforeAll, afterAll, expect, jest } from './_harness.js';
// PF2e-CM: first three tests only; the FeatPicker tests belong to Leveler's UI (scripts/ui), not ported.
import { FEAT_INDEX_FIELDS, invalidateCache, loadFeats } from '../../scripts/core/leveler/feats/feat-cache.js';

const PACK_KEY = 'pf2e.feats-srd';

function indexEntry(id, name, system) {
  return { _id: id, name, type: 'feat', img: `icons/${id}.svg`, system: { slug: name.toLowerCase().replace(/\s+/g, '-'), ...system } };
}

describe('feat cache reads compendium indexes', () => {
  const originalFromUuid = globalThis.fromUuid;
  let pack;
  let index;

  beforeEach(() => {
    invalidateCache();
    localStorage.clear();
    game.items = [];
    globalThis._testSettings = { 'pf2e-leveler': { customCompendiums: { feats: [] } } };

    index = [
      indexEntry('toughness', 'Toughness', {
        category: 'general',
        level: { value: 1 },
        traits: { value: [], rarity: 'common' },
        description: { value: '<p>Your body is hardy.</p>' },
      }),
      indexEntry('cat-fall', 'Cat Fall', {
        category: 'skill',
        level: { value: 1 },
        traits: { value: [], rarity: 'common' },
        prerequisites: { value: [{ value: 'trained in Acrobatics' }] },
      }),
      indexEntry('acrobat-dedication', 'Acrobat Dedication', {
        category: 'archetype',
        level: { value: 2 },
        traits: { value: ['dedication'], rarity: 'uncommon' },
        description: { value: '<p>Additional Feats: 4th Cat Fall</p>', gm: '' },
      }),
      indexEntry('ancestral-lineage', 'Ancestral Lineage', {
        category: 'ancestry',
        level: { value: 1 },
        traits: { value: ['human', 'lineage'], rarity: 'common' },
        maxTakable: 3,
      }),
      indexEntry('additional-lore', 'Additional Lore', {
        category: 'skill',
        level: { value: 1 },
        traits: { value: ['general', 'skill'], rarity: 'common' },
        maxTakable: null,
      }),
      indexEntry('ancestry-feature', 'Darkvision', { category: 'ancestryfeature', traits: { value: [] } }),
    ];
    pack = {
      collection: PACK_KEY,
      metadata: { packageName: 'pf2e' },
      getIndex: jest.fn(async () => index),
      getDocuments: jest.fn(async () => {
        throw new Error('feat cache must not build every document');
      }),
    };
    game.packs.get = jest.fn((key) => (key === PACK_KEY ? pack : null));
  });

  afterEach(() => {
    globalThis.fromUuid = originalFromUuid;
  });

  test('loads feats from the index with every field the filters read, never building documents', async () => {
    const feats = await loadFeats();

    expect(pack.getDocuments).not.toHaveBeenCalled();
    const { fields } = pack.getIndex.mock.calls[0][0];
    expect(fields).toEqual(expect.arrayContaining([
      'system.description.value',
      'system.description.gm',
      'system.traits',
      'system.level.value',
      'system.category',
      'system.prerequisites.value',
      'system.maxTakable',
      'system.onlyLevel1',
      'system.publication',
      'system.slug',
    ]));
    expect(fields).toEqual(expect.arrayContaining(FEAT_INDEX_FIELDS));

    expect(feats.map((feat) => feat.name)).toEqual([
      'Toughness',
      'Cat Fall',
      'Acrobat Dedication',
      'Ancestral Lineage',
      'Additional Lore',
    ]);
    expect(feats[2]).toMatchObject({
      uuid: `Compendium.${PACK_KEY}.Item.acrobat-dedication`,
      id: 'acrobat-dedication',
      slug: 'acrobat-dedication',
      sourcePack: PACK_KEY,
      sourcePackage: 'pf2e',
      system: { description: { value: '<p>Additional Feats: 4th Cat Fall</p>' } },
    });
  });

  test('applies the schema defaults and trait adjustments the prepared feat document had', async () => {
    const feats = await loadFeats();
    const byName = new Map(feats.map((feat) => [feat.name, feat]));

    // No maxTakable in pack source means the schema default of 1.
    expect(byName.get('Toughness').system.maxTakable).toBe(1);
    expect(byName.get('Toughness').system.traits.value).toEqual(['general']);
    expect(byName.get('Cat Fall').system.traits.value).toEqual(['skill', 'general']);
    expect(byName.get('Acrobat Dedication').system).toMatchObject({
      category: 'class',
      traits: { value: ['dedication', 'archetype'], rarity: 'uncommon' },
    });
    expect(byName.get('Ancestral Lineage').system).toMatchObject({ onlyLevel1: true, maxTakable: 1 });
    expect(byName.get('Additional Lore').system.maxTakable).toBeNull();
    expect(byName.get('Additional Lore').system.prerequisites.value).toEqual([]);
  });

  test('leaves the shared pack index untouched', async () => {
    const feats = await loadFeats();
    feats[0].system.traits.value.push('fortune');

    expect(index[0].system.traits.value).toEqual([]);
    expect(index[0].system.maxTakable).toBeUndefined();
    expect(index[2].system.category).toBe('archetype');
    expect(index[0].sourcePack).toBeUndefined();
  });
});
