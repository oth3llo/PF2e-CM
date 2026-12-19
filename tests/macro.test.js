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

test("M3-S2-MACRO-1 the level-up macro is created once and not put on the hotbar", async () => {
  const { ensureLevelUpMacro } = await load();
  await ensureLevelUpMacro();
  await ensureLevelUpMacro();
  assert.equal(created.length, 1);
  assert.deepEqual(assigned, []);
});

test("M3-S2-MACRO-3 a macro the GM deleted is not created again", async () => {
  store.set("macroCreated", true);
  const { ensureLevelUpMacro } = await load();
  await ensureLevelUpMacro();
  assert.equal(created.length, 0);
  assert.deepEqual(assigned, []);
});

test("M3-S2-MACRO-4 0.3.4 placed the macro on the hotbar: it is taken off once, the macro itself stays", async () => {
  store.set("macroCreated", true);
  const macro = { id: "old", getFlag: () => true };
  globalThis.game.macros.push(macro);
  hotbar = { 1: "mine", 3: "old" };
  flags.set("hotbarPlaced", true);
  const removed = [];
  globalThis.game.user.assignHotbarMacro = async (m, slot) => { removed.push([m, slot]); delete hotbar[slot]; };
  globalThis.game.user.unsetFlag = async (_m, k) => flags.delete(k);
  const { ensureLevelUpMacro } = await load();
  await ensureLevelUpMacro();
  assert.deepEqual(removed, [[null, 3]]);
  assert.deepEqual(hotbar, { 1: "mine" });
  assert.equal(flags.has("hotbarPlaced"), false);
  assert.equal(created.length, 0);
});

test("M3-S2-MACRO-5 a user the module never placed it for keeps their hotbar", async () => {
  store.set("macroCreated", true);
  globalThis.game.macros.push({ id: "old", getFlag: () => true });
  hotbar = { 2: "old" };
  const removed = [];
  globalThis.game.user.assignHotbarMacro = async (m, slot) => removed.push(slot);
  const { ensureLevelUpMacro } = await load();
  await ensureLevelUpMacro();
  assert.deepEqual(removed, []);
});
