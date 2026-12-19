import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

let store, flags, hotbar, created, assigned;

beforeEach(() => {
  store = new Map();
  flags = new Map();
  hotbar = {};
  created = [];
  assigned = [];
  globalThis.Macro = {
    create: async (data) => {
      const macro = { id: `m${created.length + 1}`, ...data, getFlag: () => true };
      created.push(macro);
      globalThis.game.macros.push(macro);
      return macro;
    },
  };
  globalThis.game = {
    macros: [],
    i18n: { localize: (k) => k },
    settings: { get: (_m, k) => store.get(k), set: async (_m, k, v) => store.set(k, v) },
    user: {
      get hotbar() { return hotbar; },
      getFlag: (_m, k) => flags.get(k),
      setFlag: async (_m, k, v) => flags.set(k, v),
      assignHotbarMacro: async (macro, slot) => { hotbar[slot] = macro.id; assigned.push(slot); },
    },
  };
});

const load = () => import("../scripts/foundry/macro.js");

test("M3-S2-MACRO-1 the level-up macro is created once and put on the first free hotbar slot", async () => {
  hotbar = { 1: "x" };
  const { ensureLevelUpMacro } = await load();
  await ensureLevelUpMacro();
  assert.equal(created.length, 1);
  assert.deepEqual(assigned, [2]);
  await ensureLevelUpMacro();
  assert.equal(created.length, 1);
  assert.deepEqual(assigned, [2], "placed only once per user");
});

test("M3-S2-MACRO-2 a macro made by 0.3.3 (setting set, not on the hotbar) is placed once", async () => {
  store.set("macroCreated", true);
  globalThis.game.macros.push({ id: "old", getFlag: () => true });
  const { ensureLevelUpMacro } = await load();
  await ensureLevelUpMacro();
  assert.equal(created.length, 0);
  assert.deepEqual(assigned, [1]);
});

test("M3-S2-MACRO-3 a macro the GM deleted is not created again", async () => {
  store.set("macroCreated", true);
  const { ensureLevelUpMacro } = await load();
  await ensureLevelUpMacro();
  assert.equal(created.length, 0);
  assert.deepEqual(assigned, []);
});
