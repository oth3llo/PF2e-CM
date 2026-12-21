import { runtimeRoot, moduleSetting } from '../context.js';
import { MODULE_ID } from '../constants.js';
import { warn } from '../utils/logger.js';
import {
  discoverCompendiumsByCategory,
  getCompendiumKeysForCategory,
} from '../compendiums/catalog.js';
import {
  getAllowedCompendiumKeysForCurrentUser,
  isRarityAllowedForCurrentUser,
} from '../access/player-content.js';
import { loadPackEntries, resolvePackDocument } from '../compendiums/pack-entries.js';

// Every system field the feat filters, prerequisite checks, content guidance and the picker
// template read off a cached feat. Rules, choice sets and grants are read from the full document,
// which the picker resolves once a feat is chosen (resolveFeatDocument).
export const FEAT_INDEX_FIELDS = [
  'system.level.value',
  'system.traits',
  'system.category',
  'system.onlyLevel1',
  'system.maxTakable',
  'system.prerequisites.value',
  'system.publication',
  'system.description.value',
  'system.description.gm',
];

// Source annotations a chosen feat keeps once it is resolved to its document.
const FEAT_ENTRY_ANNOTATIONS = ['sourcePack', 'sourcePackage', 'sourcePackageLabel', 'publicationTitle'];

let cachedFeats = null;
const indexEntries = new WeakSet();
const RAW_FEAT_DISCOVERY_STORAGE_KEY = `${MODULE_ID}.raw-feat-pack-discovery`;

export async function loadFeats() {
  if (cachedFeats) return cachedFeats;

  const keys = await getAdditionalCompendiumKeys();
  const [featGroups, worldFeats] = await Promise.all([
    Promise.all(keys.map((key) => loadCompendiumFeats(key))),
    loadWorldFeats(),
  ]);
  const allFeats = dedupeByUuid([...featGroups.flat(), ...worldFeats]);

  cachedFeats = allFeats;
  return cachedFeats;
}

async function getAdditionalCompendiumKeys() {
  const configuredKeys = Array.isArray(moduleSetting('customCompendiums')?.feats)
    ? moduleSetting('customCompendiums').feats
    : [];
  const baseKeys = getCompendiumKeysForCategory('feats');
  // Added for this module: Foundry already holds every compendium's index (with the document
  // type) in memory. Leveler's discovery below fetches a fresh index of every pack in the
  // world, one after another, which took many seconds on a phone (Foundry test 0.1.9).
  const loadedKeys = configuredKeys.length > 0 ? null : featPackKeysFromLoadedIndex();
  if (loadedKeys) return filterAllowedFeatCompendiumKeys([...new Set([...baseKeys, ...loadedKeys])]);
  const discovered = await discoverCompendiumsByCategory().catch(() => null);
  const officialDiscoveredKeys = (discovered?.feats ?? [])
    .filter((pack) => pack?.packageName === runtimeRoot().game?.system?.id)
    .map((pack) => pack.key)
    .filter(Boolean);
  const rawDiscoveredKeys = await discoverRawFeatPackKeys();
  if (configuredKeys.length > 0) {
    // Once the GM picks feat packs, only the system's own packs are added on top of that choice.
    const systemPrefix = `${runtimeRoot().game?.system?.id}.`;
    const officialRawKeys = rawDiscoveredKeys.filter((key) => key.startsWith(systemPrefix));
    return filterAllowedFeatCompendiumKeys([
      ...new Set([...baseKeys, ...officialDiscoveredKeys, ...officialRawKeys]),
    ]);
  }

  const discoveredKeys = (discovered?.feats ?? []).map((pack) => pack.key).filter(Boolean);
  return filterAllowedFeatCompendiumKeys([
    ...new Set([...baseKeys, ...officialDiscoveredKeys, ...discoveredKeys, ...rawDiscoveredKeys]),
  ]);
}

function filterAllowedFeatCompendiumKeys(keys) {
  return getAllowedCompendiumKeysForCurrentUser('feats', [], keys);
}

const FEATURE_PACK_KEYS = new Set(['pf2e.classfeatures', 'pf2e.ancestryfeatures']);

// Item packs whose in-memory index lists a feat; null when no item pack has an index in memory
// (then Leveler's discovery runs).
function featPackKeysFromLoadedIndex() {
  const keys = [];
  let indexed = 0;
  for (const pack of getAllPacks()) {
    if (!isItemPack(pack)) continue;
    const key = pack.collection ?? pack.metadata?.id ?? '';
    const index = pack.index;
    if (!key || !index || (index.size ?? index.length ?? 0) === 0) continue;
    indexed += 1;
    // Class and ancestry features are feats too, but never offered; skip their big packs.
    if (FEATURE_PACK_KEYS.has(key)) continue;
    for (const entry of index.values?.() ?? index) {
      if (isFeatIndexEntry(entry)) {
        keys.push(key);
        break;
      }
    }
  }
  return indexed > 0 ? keys : null;
}

async function discoverRawFeatPackKeys() {
  const packs = getAllPacks();
  const cachedKeys = getStoredRawFeatPackKeys(packs);
  if (cachedKeys) return cachedKeys;
  const keys = [];
  for (const pack of packs) {
    if (!isItemPack(pack)) continue;
    const key = pack.collection ?? pack.metadata?.id ?? '';
    if (!key) continue;
    const index = await getPackIndex(pack).catch(() => []);
    if (index.some((entry) => isFeatIndexEntry(entry))) keys.push(key);
  }
  storeRawFeatPackKeys(packs, keys);
  return keys;
}

function getStoredRawFeatPackKeys(packs) {
  const storage = getStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(RAW_FEAT_DISCOVERY_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.signature !== buildRawFeatPackSignature(packs)) return null;
    return Array.isArray(parsed.keys)
      ? parsed.keys.filter((key) => typeof key === 'string' && key.length > 0)
      : null;
  } catch {
    return null;
  }
}

function storeRawFeatPackKeys(packs, keys) {
  const storage = getStorage();
  if (!storage) return;
  try {
    storage.setItem(
      RAW_FEAT_DISCOVERY_STORAGE_KEY,
      JSON.stringify({
        signature: buildRawFeatPackSignature(packs),
        keys,
      }),
    );
  } catch {
    // Ignore storage failures; cache discovery can always fall back to a fresh scan.
  }
}

function buildRawFeatPackSignature(packs) {
  return packs
    .filter((pack) => isItemPack(pack))
    .map(
      (pack) =>
        `${pack.collection ?? pack.metadata?.id ?? ''}:${pack.metadata?.packageName ?? pack.metadata?.package ?? ''}`,
    )
    .sort()
    .join('|');
}

function getStorage() {
  if (typeof runtimeRoot()?.localStorage?.getItem === 'function') return runtimeRoot().localStorage;
  return null;
}

async function getPackIndex(pack) {
  if (!pack) return [];
  if (typeof pack.getIndex === 'function') {
    const index = await pack.getIndex({ fields: ['type', 'system.category'] }).catch(() => null);
    if (index) return Array.from(index);
  }
  return Array.from(pack.index ?? []);
}

function getAllPacks() {
  if (!runtimeRoot().game?.packs) return [];
  if (typeof runtimeRoot().game?.packs.values === 'function') return [...runtimeRoot().game?.packs.values()];
  if (Array.isArray(runtimeRoot().game?.packs.contents)) return [...runtimeRoot().game?.packs.contents];
  if (Array.isArray(runtimeRoot().game?.packs)) return [...runtimeRoot().game?.packs];
  return [];
}

function isItemPack(pack) {
  return (
    pack?.documentName === 'Item' ||
    pack?.metadata?.type === 'Item' ||
    pack?.metadata?.documentName === 'Item'
  );
}

function isFeatIndexEntry(entry) {
  return isEligibleFeatDocument(entry);
}

function isEligibleFeatDocument(item) {
  const type = String(item?.type ?? item?.system?.type ?? '').toLowerCase();
  const rawCategory = item?.system?.category ?? item?.category;
  const category = String(
    (typeof rawCategory === 'object' && rawCategory !== null ? rawCategory.value : rawCategory) ??
      '',
  ).toLowerCase();
  return (
    type === 'feat' &&
    !['classfeature', 'class-feature', 'ancestryfeature', 'ancestry-feature'].includes(category)
  );
}

async function loadCompendiumFeats(key) {
  const compendium = runtimeRoot().game?.packs.get(key);
  if (!compendium) {
    warn(`Compendium not found: ${key}`);
    return [];
  }
  try {
    // loadPackEntries falls back to real documents for a pack without an index api.
    const fromIndex = typeof compendium.getIndex === 'function';
    const entries = await loadPackEntries(compendium, FEAT_INDEX_FIELDS);
    const sourcePackage = compendium.metadata?.packageName ?? compendium.metadata?.package ?? '';
    const sourcePackageLabel = getSourceOwnerLabel(sourcePackage);
    const feats = entries
      .map((entry) => (fromIndex ? prepareFeatIndexEntry(entry) : entry))
      .filter((item) => {
        const category = String(
          item.system.category?.value ?? item.system.category ?? '',
        ).toLowerCase();
        return (
          item.type === 'feat' &&
          !['classfeature', 'class-feature', 'ancestryfeature', 'ancestry-feature'].includes(
            category,
          )
        );
      })
      .filter((item) => isRarityAllowedForCurrentUser(item.system?.traits?.rarity ?? 'common'))
      .map((item) => {
        item.sourcePack = key;
        item.sourcePackage = sourcePackage || key;
        item.sourcePackageLabel = sourcePackageLabel || key;
        if (fromIndex) indexEntries.add(item);
        return item;
      });
    return feats;
  } catch (err) {
    warn(`Failed to load compendium ${key}: ${err.message}`);
    return [];
  }
}

// Index data is raw pack source: no schema defaults (most feats have no maxTakable, meaning 1)
// and none of FeatPF2e#prepareBaseData's trait/category adjustments. Rebuild what the filters
// read so an entry matches what the prepared document reported. The nested system objects belong
// to pack.index, so they are copied rather than mutated.
function prepareFeatIndexEntry(entry) {
  const source = entry.system ?? {};
  const traits = {
    ...source.traits,
    value: [...(source.traits?.value ?? [])],
    rarity: source.traits?.rarity ?? 'common',
    otherTags: [...(source.traits?.otherTags ?? [])],
  };
  const system = {
    ...source,
    level: { ...source.level, value: source.level?.value ?? 1 },
    traits,
    category: source.category ?? 'bonus',
    onlyLevel1: source.onlyLevel1 ?? false,
    maxTakable: source.maxTakable === undefined ? 1 : source.maxTakable,
    prerequisites: { ...source.prerequisites, value: source.prerequisites?.value ?? [] },
  };

  const value = traits.value;
  if (system.category === 'general' && !value.includes('general')) value.push('general');
  if (system.category === 'skill') {
    if (!value.includes('skill')) value.push('skill');
    if (!value.includes('general') && !value.includes('archetype')) value.push('general');
  }
  if (value.includes('dedication')) {
    system.category = 'class';
    if (!value.includes('archetype')) value.push('archetype');
  }
  if (value.includes('lineage')) system.onlyLevel1 = true;
  if (system.onlyLevel1) system.maxTakable = 1;

  return { ...entry, system };
}

// Cached compendium feats are index entries. Code that stores or applies a chosen feat reads its
// rules, choice sets and grants, so the picker hands it the full document instead.
export async function resolveFeatDocument(feat) {
  if (!indexEntries.has(feat)) return feat;
  const document = await resolvePackDocument(feat);
  if (!document || document === feat) return feat;
  for (const key of FEAT_ENTRY_ANNOTATIONS) {
    if (feat[key] !== undefined) document[key] = feat[key];
  }
  return document;
}

function loadWorldFeats() {
  const sourcePackage = 'world';
  const sourcePackageLabel = getWorldSourceLabel();

  return getAllWorldItems()
    .filter((item) => isEligibleFeatDocument(item))
    .filter((item) => isRarityAllowedForCurrentUser(item.system?.traits?.rarity ?? 'common'))
    .map((item) => {
      item.sourcePack = item.sourcePack ?? null;
      item.sourcePackage = item.sourcePackage ?? sourcePackage;
      item.sourcePackageLabel = item.sourcePackageLabel ?? sourcePackageLabel;
      return item;
    });
}

function dedupeByUuid(items) {
  const seen = new Set();
  return items.filter((item) => {
    const uuid = item?.uuid ?? item?.id ?? null;
    if (!uuid || seen.has(uuid)) return false;
    seen.add(uuid);
    return true;
  });
}

export function getCachedFeats() {
  return cachedFeats ?? [];
}

/** PF2e-CM: test seam replacing Leveler's jest.mock of this module (node:test has no stable module mocks). */
export function setCachedFeatsForTests(feats) {
  cachedFeats = feats;
}

// PF2e-CM: persistent catalog cache. Only compendium feats are stored: world feats change without
// any pack changing, so they are always read fresh and added on top when the cache is restored.
const STORED_FIELDS = ['uuid', 'id', '_id', 'name', 'slug', 'img', 'type', 'sourceId', 'sourcePack', 'sourcePackage', 'sourcePackageLabel', 'publicationTitle'];
const INDEX_MARK = '__indexed';

// Structured-cloneable copy of a feat: plain index entries as they are, anything else (documents,
// class instances) reduced to the fields the filters and the picker read.
function cloneFeat(feat) {
  if (Object.getPrototypeOf(feat) === Object.prototype) {
    try {
      return structuredClone(feat);
    } catch {
      // fall through to the reduced copy
    }
  }
  const out = {};
  for (const key of STORED_FIELDS) if (feat[key] !== undefined) out[key] = feat[key];
  const system = feat.system ?? {};
  out.system = {};
  for (const field of FEAT_INDEX_FIELDS) {
    const path = field.replace(/^system\./, '').split('.');
    let source = system;
    for (const part of path) source = source?.[part];
    if (source === undefined) continue;
    let target = out.system;
    for (const part of path.slice(0, -1)) target = target[part] ??= {};
    target[path.at(-1)] = source;
  }
  if (system.slug !== undefined) out.system.slug = system.slug;
  if (feat.flags?.babele) out.flags = { babele: feat.flags.babele };
  return structuredClone(out);
}

/** Cloneable copies of the compendium feats of a loaded list, for the persistent cache. */
export function exportCompendiumFeats(feats) {
  const out = [];
  for (const feat of feats ?? []) {
    if (typeof feat?.sourcePack !== 'string' || !feat.sourcePack) continue;
    try {
      const copy = cloneFeat(feat);
      if (indexEntries.has(feat)) copy[INDEX_MARK] = true;
      out.push(copy);
    } catch (err) {
      warn(`Feat ${feat.uuid} not cacheable: ${err.message}`);
    }
  }
  return out;
}

/**
 * Use a list from exportCompendiumFeats as the loaded catalog: loadFeats returns it (plus the
 * world's own feats, read fresh) without touching the compendiums. Returns the catalog.
 */
export function setCachedCompendiumFeats(stored) {
  const restored = (stored ?? []).map((feat) => {
    const indexed = feat[INDEX_MARK] === true;
    const { [INDEX_MARK]: _mark, ...rest } = feat;
    if (indexed) indexEntries.add(rest);
    return rest;
  });
  cachedFeats = dedupeByUuid([...restored, ...loadWorldFeats()]);
  return cachedFeats;
}

export function invalidateCache() {
  cachedFeats = null;
}

function getAllWorldItems() {
  if (!runtimeRoot().game?.items) return [];
  if (Array.isArray(runtimeRoot().game?.items)) return [...runtimeRoot().game?.items];
  if (Array.isArray(runtimeRoot().game?.items.contents)) return [...runtimeRoot().game?.items.contents];
  if (typeof runtimeRoot().game?.items.filter === 'function') return runtimeRoot().game?.items.filter(() => true);
  return Array.from(runtimeRoot().game?.items);
}

function getSourceOwnerLabel(packageKey) {
  if (!packageKey) return '';
  if (runtimeRoot().game?.system?.id === packageKey)
    return compactSourceOwnerLabel(runtimeRoot().game?.system.title ?? packageKey);
  return compactSourceOwnerLabel(runtimeRoot().game?.modules?.get?.(packageKey)?.title ?? packageKey);
}

function getWorldSourceLabel() {
  return compactSourceOwnerLabel(runtimeRoot().game?.world?.title ?? 'World');
}

function compactSourceOwnerLabel(label) {
  let text = String(label ?? '').trim();
  if (!text) return '';
  if (/^pathfinder second edition$/i.test(text)) return 'PF2E';
  text = text.replace(/\s+for\s+Pathfinder\s+2e\s+by\s+Roll\s+For\s+Combat$/i, '');
  text = text.replace(/\s+by\s+Roll\s+For\s+Combat$/i, '');
  return text;
}
