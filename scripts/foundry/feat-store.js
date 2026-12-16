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
  // Babele translates the compendium names after "ready". game.babele.initialized does not
  // exist in Jules' Babele (Foundry test 0.1.12), so instead a sample of feat names from the
  // in-memory index goes into the key: before and after translation the keys differ.
  const packs = [];
  for (const pack of g.packs.values?.() ?? []) {
    if (pack?.documentName !== "Item") continue;
    // World compendiums change without their index size changing; never cache a catalog with
    // their feats (catalogKey returns null for a pack marked world).
    const world = pack.metadata?.packageType === "world" && hasFeatEntry(pack.index);
    packs.push({ key: pack.collection ?? pack.metadata?.id, size: pack.index?.size, world });
  }
  const sample = nameSample();
  const modules = [];
  // game.modules is a Foundry Collection: iterating it yields the modules, not [id, module] pairs.
  for (const [id, mod] of g.modules?.entries?.() ?? []) if (mod?.active) modules.push(`${id}@${mod.version ?? ""}`);
  return catalogKey({
    worldId: g.world.id,
    systemVersion: g.system?.version,
    moduleVersion: g.modules?.get?.(MODULE_ID)?.version,
    lang: g.i18n?.lang,
    packs,
    modules,
    names: sample.map(([id, name]) => `${id}=${name}`).join("|"),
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

/** Up to 10 [id, name] pairs per feat pack from the in-memory index. */
export function nameSample() {
  const out = [];
  for (const pack of globalThis.game?.packs?.values?.() ?? []) {
    if (pack?.documentName !== "Item") continue;
    let n = 0;
    for (const entry of pack.index?.values?.() ?? []) {
      if (entry?.type !== "feat") continue;
      out.push([`Compendium.${pack.collection}.Item.${entry._id}`, entry.name]);
      if (++n >= 10) break;
    }
  }
  return out;
}

/**
 * The loaded catalog matches the sampled names: at least one sampled feat is in it and none
 * has another name there (e.g. Babele translated the index but not yet the catalog).
 */
export function catalogMatchesSample(feats, sample) {
  const names = new Map(feats.map((feat) => [String(feat?.uuid ?? ""), feat?.name]));
  let compared = 0;
  for (const [id, name] of sample) {
    const loaded = names.get(id);
    if (loaded === undefined) continue;
    if (loaded !== name) return false;
    compared += 1;
  }
  return compared > 0;
}

/** First sampled feat whose catalog name differs, as "index name / catalog name", for the log. */
function sampleMismatch(feats, sample) {
  const names = new Map(feats.map((feat) => [String(feat?.uuid ?? ""), feat?.name]));
  for (const [id, name] of sample) {
    const loaded = names.get(id);
    if (loaded !== undefined && loaded !== name) return `${name} / ${loaded}`;
  }
  return sample.some(([id]) => names.has(id)) ? "" : "no sampled feat in the catalog";
}

// Babele: hooked at module load (main.js), so it is not missed when it fires before "ready".
let babeleReadySeen = false;
let resolveBabeleReady;
const babeleReady = new Promise((resolve) => (resolveBabeleReady = resolve));
export function markBabeleReady() {
  babeleReadySeen = true;
  resolveBabeleReady();
  log("babele.ready seen");
}

/** How long a load waits for "babele.ready" before it goes on without the cache. */
export const BABELE_WAIT_MS = 30_000;

/**
 * Foundry test 16.12.2026 (0.2.0): the load started before "babele.ready", so key and name
 * sample came from the untranslated index and no longer matched once Babele had translated
 * it; the catalog was never saved and the next start missed again. With Babele on a
 * non-English client the cache therefore waits for "babele.ready" (the load runs in the
 * background, the picker shows its loading note meanwhile).
 */
async function untilTranslated(waitMs) {
  if (!needsTranslation() || babeleReadySeen) return true;
  let timer;
  const timeout = new Promise((resolve) => (timer = setTimeout(() => resolve(false), waitMs)));
  const ok = await Promise.race([babeleReady.then(() => true), timeout]);
  clearTimeout(timer);
  return ok;
}

/** Babele active on a non-English client: a catalog may only be kept once translated. */
function needsTranslation() {
  const g = globalThis.game;
  return Boolean(g?.modules?.get?.("babele")?.active) && !String(g?.i18n?.lang ?? "en").startsWith("en");
}

const hasBabeleFlags = (feats) => feats.some((feat) => feat?.flags?.babele);

async function save(feats, { translated }) {
  try {
    if (!translated && !hasBabeleFlags(feats)) {
      log("not saved: Babele had not finished when loading started");
      return;
    }
    // Key and sample as they are now, after the load: the catalog must match the index of
    // this moment, whatever it looked like when loading started.
    const key = currentCatalogKey();
    if (!key) {
      log("not saved: no key");
      return;
    }
    const sample = nameSample();
    if (!catalogMatchesSample(feats, sample)) {
      const differing = sampleMismatch(feats, sample);
      log(`not saved: names differ from the compendium index${differing ? ` (${differing})` : ""}`);
      return;
    }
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
export async function loadFeatsCached({ babeleWaitMs = BABELE_WAIT_MS } = {}) {
  if (getCachedFeats().length || !globalThis.indexedDB) return loadFeats();
  if (!(await untilTranslated(babeleWaitMs))) log("babele.ready not seen, loading without waiting");
  if (getCachedFeats().length) return getCachedFeats();
  let key = null;
  try {
    key = currentCatalogKey();
  } catch (err) {
    console.warn(`${MODULE_ID} | feat catalog cache key failed`, err);
  }
  if (!key) return loadFeats();
  const started = Date.now();
  const translated = !needsTranslation() || babeleReadySeen;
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
  log(`loaded ${feats.length} feats in ${Date.now() - started} ms`);
  save(feats, { translated });
  return feats;
}
