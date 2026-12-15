import { test } from "node:test";
import assert from "node:assert/strict";
import { catalogKey, hashText } from "../scripts/core/catalog-key.js";

const base = {
  worldId: "w1", systemVersion: "8.7.2", moduleVersion: "0.1.12", lang: "de",
  packs: [{ key: "pf2e.feats-srd", size: 1500 }, { key: "pf2e.equipment-srd", size: 3000 }],
  settings: "{}", modules: ["babele@2.0", "pf2e-cm@0.1.12"],
};

test("L4b catalogKey: same input gives the same key, pack and module order does not matter", () => {
  const key = catalogKey(base);
  assert.equal(typeof key, "string");
  assert.equal(catalogKey({ ...base, packs: [...base.packs].reverse(), modules: [...base.modules].reverse() }), key);
});

test("L4b catalogKey: every ingredient changes the key", () => {
  const key = catalogKey(base);
  const changed = [
    { worldId: "w2" },
    { systemVersion: "8.7.3" },
    { moduleVersion: "0.1.13" },
    { lang: "en" },
    { packs: [{ key: "pf2e.feats-srd", size: 1501 }, base.packs[1]] },
    { packs: [...base.packs, { key: "mod.feats", size: 5 }] },
    { settings: '{"rare":true}' },
    { modules: [...base.modules, "extra@1"] },
  ];
  for (const change of changed) assert.notEqual(catalogKey({ ...base, ...change }), key, JSON.stringify(change));
});

test("L4b catalogKey: no key without a world, without packs or with a broken index size", () => {
  assert.equal(catalogKey({ ...base, worldId: "" }), null);
  assert.equal(catalogKey({ ...base, packs: [] }), null);
  assert.equal(catalogKey({ ...base, packs: [{ key: "a", size: undefined }] }), null);
  assert.equal(catalogKey({ ...base, packs: [{ key: "", size: 1 }] }), null);
  assert.equal(catalogKey(), null);
});

test("L4b hashText: stable and different for different texts", () => {
  assert.equal(hashText("abc"), hashText("abc"));
  assert.notEqual(hashText("abc"), hashText("abd"));
});

test("L4b catalogKey: a world compendium with feats means no cache", () => {
  assert.equal(catalogKey({ ...base, packs: [...base.packs, { key: "world.myfeats", size: 3, world: true }] }), null);
  assert.equal(typeof catalogKey({ ...base, packs: [...base.packs, { key: "world.other", size: 0, world: false }] }), "string");
});
