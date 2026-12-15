import { MODULE_ID } from "../core/constants.js";
import { catalogKey } from "../core/catalog-key.js";
import { loadFeats, getCachedFeats, exportCompendiumFeats, setCachedCompendiumFeats } from "../core/leveler/feats/feat-cache.js";
import { getAllowedRaritiesForCurrentUser, getPlayerCompendiumRestrictions } from "../core/leveler/access/player-content.js";
import { moduleSetting } from "../core/leveler/context.js";

/**
 * Persistent cache of the feat catalog in IndexedDB (L4b). Building the catalog takes seconds
 * on a phone; the finished list is kept per browser, one entry, replaced when the key (see
 * core/catalog-key.js) changes. Every failure (private mode, quota, no IndexedDB) is logged
 * and ignored: the catalog then loads as before.
 */

const DB_NAME = "pf2e-cm";
const STORE = "catalog";
const ENTRY = "feats";
const TIMEOUT_MS = 4000;

const log = (message) => console.info(`${MODULE_ID} | feat catalog cache: ${message}`);

function withTimeout(promise, ms = TIMEOUT_MS) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`IndexedDB did not answer within ${ms} ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = globalThis.indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed"));
    request.onblocked = () => reject(new Error("IndexedDB open blocked"));
  });
}

async function readEntry() {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(STORE, "readonly").objectStore(STORE).get(ENTRY);
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => reject(request.error ?? new Error("IndexedDB read failed"));
    });
  } finally {
    db.close();
  }
}

async function writeEntry(record) {
  const db = await openDatabase();
  try {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(record, ENTRY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("IndexedDB write failed"));
      tx.onabort = () => reject(tx.error ?? new Error("IndexedDB write aborted"));
    });
  } finally {
    db.close();
  }
}

function hasFeatEntry(index) {
  for (const entry of index?.values?.() ?? index ?? []) if (entry?.type === "feat") return true;
  return false;
}

/** Key for the current world state, or null when no cache may be used right now. */
export function currentCatalogKey() {
  const g = globalThis.game;
  if (!g?.packs || !g.world?.id) return null;
  // Babele translates the compendium indexes after "ready"; a catalog built before that has
  // untranslated names and must not be kept for later sessions.
  if (g.modules?.get?.("babele")?.active && !g.babele?.initialized) return null;
  const packs = [];
  for (const pack of g.packs.values?.() ?? []) {
    if (pack?.documentName !== "Item") continue;
    // World compendiums change without their index size changing; never cache a catalog with
    // their feats (catalogKey returns null for a pack marked world).
    const world = pack.metadata?.packageType === "world" && hasFeatEntry(pack.index);
    packs.push({ key: pack.collection ?? pack.metadata?.id, size: pack.index?.size, world });
  }
  const modules = [];
  for (const [id, mod] of g.modules ?? []) if (mod?.active) modules.push(`${id}@${mod.version ?? ""}`);
  return catalogKey({
    worldId: g.world.id,
    systemVersion: g.system?.version,
    moduleVersion: g.modules?.get?.(MODULE_ID)?.version,
    lang: g.i18n?.lang,
    packs,
    modules,
    // What the current user may see: rarity and compendium restrictions change the list.
    settings: JSON.stringify({
      rarities: [...getAllowedRaritiesForCurrentUser()].sort(),
      restrictions: getPlayerCompendiumRestrictions(),
      custom: moduleSetting("customCompendiums"),
      // GM and players see different catalogs (restrictions apply to players only).
      gm: Boolean(g.user?.isGM),
    }),
  });
}

async function save(key, feats) {
  try {
    const stored = exportCompendiumFeats(feats);
    if (!stored.length) return;
    await withTimeout(writeEntry({ key, savedAt: Date.now(), feats: stored }));
    log(`saved ${stored.length} feats`);
  } catch (err) {
    console.warn(`${MODULE_ID} | feat catalog cache not saved`, err);
  }
}

/**
 * Drop-in for loadFeats: restores the catalog from IndexedDB when the key matches, otherwise
 * loads it as usual and stores it in the background. Never throws because of the cache.
 */
export async function loadFeatsCached() {
  if (getCachedFeats().length || !globalThis.indexedDB) return loadFeats();
  let key = null;
  try {
    key = currentCatalogKey();
  } catch (err) {
    console.warn(`${MODULE_ID} | feat catalog cache key failed`, err);
  }
  if (!key) return loadFeats();
  const started = Date.now();
  try {
    const record = await withTimeout(readEntry());
    if (record?.key === key && Array.isArray(record.feats) && record.feats.length) {
      const feats = setCachedCompendiumFeats(record.feats);
      log(`hit, ${feats.length} feats in ${Date.now() - started} ms`);
      return feats;
    }
    log(record ? "miss (key changed)" : "miss (empty)");
  } catch (err) {
    console.warn(`${MODULE_ID} | feat catalog cache not readable`, err);
  }
  const feats = await loadFeats();
  save(key, feats);
  return feats;
}
