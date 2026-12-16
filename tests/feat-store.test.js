import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { setRuntimeRoot } from "../scripts/core/leveler/context.js";
import { invalidateCache, getCachedFeats, exportCompendiumFeats, setCachedCompendiumFeats } from "../scripts/core/leveler/feats/feat-cache.js";
import { loadFeatsCached, currentCatalogKey } from "../scripts/foundry/feat-store.js";

// Minimal IndexedDB: one database, one store, callbacks on the next tick.
/** Like Foundry's Collection: a Map whose iterator yields values, not [key, value] pairs. */
class FoundryCollection extends Map {
  *[Symbol.iterator]() {
    yield* this.values();
  }
}

function fakeIndexedDB({ failOpen = false } = {}) {
  const data = new Map();
  const later = (fn) => setTimeout(fn, 0);
  return {
    data,
    open() {
      const request = { result: null };
      later(() => {
        if (failOpen) return request.onerror?.();
        const db = {
          objectStoreNames: { contains: () => true },
          createObjectStore() {},
          close() {},
          transaction() {
            const tx = {
              objectStore: () => ({
                get(key) {
                  const r = { result: data.get(key) };
                  later(() => r.onsuccess?.());
                  return r;
                },
                put(value, key) {
                  data.set(key, structuredClone(value));
                  later(() => tx.oncomplete?.());
                },
              }),
            };
            return tx;
          },
        };
        request.result = db;
        request.onupgradeneeded?.();
        request.onsuccess?.();
      });
      return request;
    },
  };
}

const entry = (id, name) => ({
  _id: id, type: "feat", name, img: "x.webp",
  system: { slug: name.toLowerCase(), level: { value: 1 }, traits: { value: ["fighter"], rarity: "common" }, category: "class",
    prerequisites: { value: [] }, description: { value: "<p>Text</p>" }, publication: { title: "Core" } },
});

function makeGame(sizeOf = () => 2, items = []) {
  const pack = {
    collection: "t.feats", documentName: "Item", metadata: { packageName: "t", id: "t.feats" },
    index: { get size() { return sizeOf(); }, values: () => [entry("a", "Alpha"), entry("b", "Beta")].values() },
    getIndex: async () => [entry("a", "Alpha"), entry("b", "Beta")],
  };
  const packs = new Map([["t.feats", pack]]);
  return {
    user: { isGM: true }, world: { id: "w1", title: "W" }, system: { id: "pf2e", version: "8.7.2" },
    i18n: { lang: "de" }, packs, items,
    modules: new FoundryCollection([["pf2e-cm", { active: true, version: "0.1.12" }]]),
  };
}

let originalIDB;
const logs = [];
const originalInfo = console.info;
const originalWarn = console.warn;
beforeEach(() => {
  originalIDB = globalThis.indexedDB;
  logs.length = 0;
  console.info = (...a) => logs.push(a.join(" "));
  console.warn = (...a) => logs.push(a.join(" "));
  invalidateCache();
});
afterEach(() => {
  globalThis.indexedDB = originalIDB;
  console.info = originalInfo;
  console.warn = originalWarn;
  delete globalThis.game;
  setRuntimeRoot({});
  invalidateCache();
});

function setup(game, idb) {
  globalThis.game = game;
  setRuntimeRoot(globalThis);
  globalThis.indexedDB = idb;
}

test("L4b cache: miss loads and stores, second session hits without reading the compendium", async () => {
  const idb = fakeIndexedDB();
  setup(makeGame(), idb);
  const first = await loadFeatsCached();
  assert.deepEqual(first.map((f) => f.name).sort(), ["Alpha", "Beta"]);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(idb.data.get("feats").feats.length, 2);
  assert.ok(logs.some((l) => l.includes("miss")), logs.join("\n"));

  invalidateCache();
  const game = makeGame();
  game.packs.get("t.feats").getIndex = async () => { throw new Error("must not be read"); };
  setup(game, idb);
  const second = await loadFeatsCached();
  assert.deepEqual(second.map((f) => f.name).sort(), ["Alpha", "Beta"]);
  assert.equal(second[0].system.description.value, "<p>Text</p>");
  assert.equal(second[0].sourcePack, "t.feats");
  assert.ok(logs.some((l) => l.includes("hit")), logs.join("\n"));
  assert.equal(getCachedFeats().length, 2);
});

test("L4b cache: another key (index size) is a miss and overwrites the single entry", async () => {
  const idb = fakeIndexedDB();
  setup(makeGame(() => 2), idb);
  await loadFeatsCached();
  await new Promise((r) => setTimeout(r, 20));
  const oldKey = idb.data.get("feats").key;
  invalidateCache();
  setup(makeGame(() => 3), idb);
  await loadFeatsCached();
  await new Promise((r) => setTimeout(r, 20));
  assert.notEqual(idb.data.get("feats").key, oldKey);
  assert.equal(idb.data.size, 1);
});

test("L4b cache: IndexedDB errors never stop the load", async () => {
  setup(makeGame(), fakeIndexedDB({ failOpen: true }));
  const feats = await loadFeatsCached();
  assert.equal(feats.length, 2);
  assert.ok(logs.some((l) => l.includes("not readable")), logs.join("\n"));
  await new Promise((r) => setTimeout(r, 20));
  invalidateCache();
  setup(makeGame(), undefined);
  assert.equal((await loadFeatsCached()).length, 2);
});

test("L4b Foundry test 0.1.12: Babele without game.babele.initialized still gets a key; translating the index changes it", () => {
  const game = makeGame();
  game.modules.set("babele", { active: true, version: "1" });
  setup(game, fakeIndexedDB());
  const before = currentCatalogKey();
  assert.equal(typeof before, "string");
  const pack = game.packs.get("t.feats");
  pack.index.values = () => [entry("a", "Alpha (de)"), entry("b", "Beta (de)")].values();
  assert.notEqual(currentCatalogKey(), before);
});

test("L4b Foundry test 0.1.12: a catalog whose names differ from the index is not saved", async () => {
  const idb = fakeIndexedDB();
  const game = makeGame();
  // Index already translated, catalog still English (loaded before Babele finished).
  game.packs.get("t.feats").index.values = () => [entry("a", "Alpha (de)"), entry("b", "Beta (de)")].values();
  setup(game, idb);
  await loadFeatsCached();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(idb.data.size, 0);
  assert.ok(logs.some((l) => l.includes("not saved")), logs.join("\n"));
});

test("L4b cache: world feats are never stored, class instances are reduced to clonable data", () => {
  class Doc {
    constructor() {
      this.uuid = "Compendium.t.feats.Item.d"; this.name = "Doc"; this.type = "feat"; this.sourcePack = "t.feats";
      this.system = { level: { value: 3 }, traits: { value: [], rarity: "common" }, prerequisites: { value: [] }, description: { value: "d" }, junk: () => 1 };
      this.flags = { babele: { originalName: "Doc" }, other: () => 2 };
      this.method = () => 3;
    }
  }
  const world = { uuid: "Item.w", name: "W", type: "feat", sourcePack: null, system: {} };
  const out = exportCompendiumFeats([new Doc(), world, { uuid: "u", sourcePack: "t.feats", name: "Plain", system: {} }]);
  assert.equal(out.length, 2);
  assert.doesNotThrow(() => structuredClone(out));
  assert.equal(out[0].system.description.value, "d");
  assert.equal(out[0].system.junk, undefined);
  assert.equal(out[0].flags.babele.originalName, "Doc");
  assert.equal(typeof setCachedCompendiumFeats, "function");
});

test("L4b cache: GM and player get different keys", () => {
  const gm = makeGame();
  setup(gm, fakeIndexedDB());
  const gmKey = currentCatalogKey();
  const player = makeGame();
  player.user.isGM = false;
  globalThis.game = player;
  const playerKey = currentCatalogKey();
  assert.equal(typeof playerKey, "string");
  assert.notEqual(playerKey, gmKey);
});

test("L4b cache: a world compendium with feats disables the cache, one without feats does not", async () => {
  const idb = fakeIndexedDB();
  const game = makeGame();
  game.packs.set("world.f", {
    collection: "world.f", documentName: "Item", metadata: { packageType: "world", id: "world.f" },
    index: { size: 1, values: () => [entry("w", "Mine")].values() },
    getIndex: async () => [entry("w", "Mine")],
  });
  setup(game, idb);
  assert.equal(currentCatalogKey(), null);
  await loadFeatsCached();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(idb.data.size, 0);

  const game2 = makeGame();
  game2.packs.set("world.e", {
    collection: "world.e", documentName: "Item", metadata: { packageType: "world", id: "world.e" },
    index: { size: 1, values: () => [{ _id: "x", type: "weapon", name: "Sword" }].values() },
  });
  setup(game2, idb);
  assert.equal(typeof currentCatalogKey(), "string");
});

test("L4b Foundry test 0.1.12: with Babele on a German client a load without babele.ready is not kept", async () => {
  const store = await import("../scripts/foundry/feat-store.js?nobabele");
  const idb = fakeIndexedDB();
  const game = makeGame();
  game.modules.set("babele", { active: true, version: "1" });
  setup(game, idb);
  await store.loadFeatsCached({ babeleWaitMs: 10 });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(idb.data.size, 0, "not kept before babele.ready");
  assert.ok(logs.some((l) => l.includes("babele.ready not seen")), logs.join("\n"));
  assert.ok(logs.some((l) => l.includes("Babele had not finished")), logs.join("\n"));
});

test("L4b Foundry test 16.12. (0.2.0): a load started before babele.ready waits, is saved translated and hits next time", async () => {
  const store = await import("../scripts/foundry/feat-store.js?babele");
  const idb = fakeIndexedDB();
  let translated = false;
  const names = () => (translated ? ["Alfa", "Beta-DE"] : ["Alpha", "Beta"]);
  const game = makeGame();
  game.modules.set("babele", { active: true, version: "1" });
  const pack = game.packs.get("t.feats");
  pack.index.values = () => [entry("a", names()[0]), entry("b", names()[1])].values();
  pack.getIndex = async () => [entry("a", names()[0]), entry("b", names()[1])];
  setup(game, idb);
  const loading = store.loadFeatsCached();
  await new Promise((r) => setTimeout(r, 10));
  translated = true; // Babele translates the index, then fires babele.ready
  store.markBabeleReady();
  const feats = await loading;
  assert.deepEqual(feats.map((f) => f.name).sort(), ["Alfa", "Beta-DE"]);
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(idb.data.size, 1, logs.join("\n"));

  invalidateCache();
  pack.getIndex = async () => { throw new Error("must not be read"); };
  setup(game, idb);
  const again = await store.loadFeatsCached();
  assert.equal(again.length, 2);
  assert.ok(logs.some((l) => l.includes("hit")), logs.join("\n"));
});
