/**
 * Full level commit (L5) against stand-ins for actor, items and hooks. Proves the order of the
 * writes, the dialog guard and the way back; whether PF2e behaves like the stand-ins is
 * SMOKETEST L5-1 ff.
 */
import { test, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";

const settings = new Map();
const docs = new Map();
const hooks = new Map();
let actor;
let calls;
let clock;
let plan;
let behaviour;
let idCounter = 0;

class Collection extends Map {
  [Symbol.iterator]() {
    return this.values();
  }
}

const setProp = (obj, path, value) => {
  const keys = path.split(".");
  let node = obj;
  for (const key of keys.slice(0, -1)) node = node[key] ??= {};
  node[keys.at(-1)] = value;
};

function makeActor() {
  const a = {
    id: "a1",
    uuid: "Actor.a1",
    type: "character",
    level: 1,
    isOwner: true,
    flags: { "pf2e-cm": {} },
    _stats: { modifiedTime: 100 },
    _source: {
      system: {
        skills: { athletics: { rank: 0 }, arcana: { rank: 1 } },
        build: { attributes: { boosts: {} } },
        details: { languages: { value: ["common"] } },
      },
    },
    system: { build: { attributes: {} }, skills: { athletics: { rank: 0 }, arcana: { rank: 1 }, society: { rank: 0 } } },
    items: new Collection(),
    getFlag(scope, key) {
      return this.flags[scope]?.[key];
    },
    async setFlag(scope, key, value) {
      calls.push(["setFlag", key, structuredClone(value)]);
      this.flags[scope][key] = structuredClone(value);
      this._stats.modifiedTime += 1;
    },
    async update(changes) {
      calls.push(["update", structuredClone(changes)]);
      if (behaviour.failActorUpdate) throw new Error("server refused");
      for (const [path, value] of Object.entries(changes)) {
        if (path === "system.details.level.value") this.level = value;
        else if (path.startsWith("flags.pf2e-cm.")) this.flags["pf2e-cm"][path.split(".").pop()] = value;
        else setProp(this._source, path.replace(/^system\./, "system."), structuredClone(value));
      }
      this._stats.modifiedTime += 1;
    },
    async createEmbeddedDocuments(_type, sources, options = {}) {
      calls.push(["create", sources.map((s) => s.name), structuredClone(this.flags["pf2e-cm"].pendingOperation), options]);
      let n = 0;
      const made = sources.map((source) => {
        if (behaviour.throwMidCreate && n++ === 1) throw new Error("connection lost");
        // PF2e ignores a ChoiceSet it could not fill and keeps the item.
        if (behaviour.ignoreRules) for (const rule of source.system.rules ?? []) Object.assign(rule, { selection: null, ignored: true });
        const id = options.keepId ? source._id : `item${this.items.size + 1}`;
        const item = {
          id,
          name: source.name,
          type: source.type,
          flags: source.flags ?? {},
          _stats: source._stats ?? {},
          _source: source,
          system: source.system,
        };
        this.items.set(id, item);
        return item;
      });
      if (behaviour.promptFor) {
        const app = { constructor: { name: "PickAThingPrompt" }, item: { name: behaviour.promptFor }, close: async () => { calls.push(["closePrompt"]); } };
        for (const fn of hooks.get("renderPickAThingPrompt") ?? []) fn(app);
      }
      return made;
    },
    async deleteEmbeddedDocuments(_type, ids) {
      calls.push(["delete", [...ids]]);
      if (behaviour.failDelete) throw new Error("delete refused");
      for (const id of ids) this.items.delete(id);
    },
    async updateEmbeddedDocuments(_type, updates) {
      calls.push(["updateItems", structuredClone(updates)]);
      for (const entry of updates) this.items.get(entry._id)._source.system.proficient.value = entry["system.proficient.value"];
    },
  };
  return a;
}

const featDoc = (uuid, name, rules = []) => ({
  uuid,
  system: { rules },
  toObject: () => structuredClone({ name, type: "feat", _stats: { compendiumSource: uuid }, system: { rules, level: { value: 1 } } }),
});

before(() => {
  globalThis.foundry = {
    utils: {
      randomID: () => `rid${++idCounter}`,
      deepClone: (v) => structuredClone(v),
    },
  };
  globalThis.Hooks = {
    on(name, fn) {
      hooks.set(name, [...(hooks.get(name) ?? []), fn]);
      return fn;
    },
    off(name, fn) {
      hooks.set(name, (hooks.get(name) ?? []).filter((f) => f !== fn));
    },
  };
  globalThis.game = {
    user: { id: "p1", getFlag: (_scope, key) => (key === "plans" && plan ? { a1: JSON.stringify(plan) } : null) },
    time: { get serverTime() { return clock; } },
    actors: { get: () => actor },
    settings: { get: (_m, key) => settings.get(key) },
  };
  globalThis.fromUuid = async (uuid) => (uuid === "Actor.a1" ? actor : docs.get(uuid) ?? null);
});

after(() => {
  for (const key of ["foundry", "Hooks", "game", "fromUuid", "PF2ECM_FAIL_AFTER_B1"]) delete globalThis[key];
});

const planFor = (decisions) => ({ schema: 1, baseLevel: 1, levels: { 2: { decisions, state: "valid", stale: false, revision: 1 } } });

beforeEach(async () => {
  actor = makeActor();
  calls = [];
  clock = 1_000_000;
  behaviour = {};
  idCounter = 0;
  hooks.clear();
  delete globalThis.PF2ECM_FAIL_AFTER_B1;
  docs.clear();
  docs.set("Compendium.a", featDoc("Compendium.a", "Power Attack"));
  docs.set("Compendium.assurance", featDoc("Compendium.assurance", "Assurance", [{ key: "ChoiceSet", flag: "skill", choices: { config: "skills" } }]));
  settings.set("commitInModule", true);
  settings.set("approvals", { "Actor.a1": { toLevel: 2, operationId: "op-1" } });
  plan = planFor({ classFeats: [{ uuid: "Compendium.a", name: "Power Attack" }], skillIncreases: [{ skill: "athletics", toRank: 1 }] });
  const { resetFeatChoices } = await import("../scripts/foundry/feat-choices.js");
  resetFeatChoices();
});

const load = () => import("../scripts/foundry/commit.js");
const run = async () => (await load()).applyApprovedLevel("Actor.a1", { baseRevision: 100, confirmed: true });

test("L5-20 full commit: A, B1 with ids in the marker, B2, marker null", async () => {
  const result = await run();
  assert.deepEqual(result, { ok: true, toLevel: 2 });
  assert.deepEqual(calls.map((c) => (c[0] === "setFlag" ? `setFlag:${c[2]?.phase ?? c[2]}` : c[0])), [
    "setFlag:A",
    "create",
    "setFlag:B1",
    "setFlag:B2",
    "update",
  ]);
  // The marker held the snapshot while the items were created.
  const marker = calls.find((c) => c[0] === "create")[2];
  assert.deepEqual(marker.snapshot.update, { "system.skills.athletics.rank": 0 });
  assert.deepEqual(calls[2][2].createdItemIds, ["rid1"]);
  // The item got its location and level taken.
  const item = actor.items.get("rid1");
  assert.equal(item._source.system.location, "class-2");
  assert.equal(item._source.system.level.taken, 2);
  assert.equal(actor.level, 2);
  assert.equal(actor._source.system.skills.athletics.rank, 1);
  assert.deepEqual(actor.flags["pf2e-cm"].appliedOperations, ["op-1"]);
  assert.equal(actor.flags["pf2e-cm"].pendingOperation, null);
  assert.equal(hooks.get("renderPickAThingPrompt")?.length ?? 0, 0, "hooks removed");
});

test("L5-21 a prompt during B1 is closed, everything is rolled back and the feat becomes desktop", async () => {
  plan = planFor({ classFeats: [{ uuid: "Compendium.a", name: "Power Attack" }], skillIncreases: [{ skill: "athletics", toRank: 1 }] });
  behaviour.promptFor = "Power Attack";
  const result = await run();
  assert.equal(result.ok, false);
  assert.deepEqual(result.reasons, ["choice-prompt"]);
  assert.deepEqual(result.items, ["Power Attack"]);
  assert.equal(result.rolledBack, true);
  assert.ok(calls.some((c) => c[0] === "closePrompt"));
  assert.equal(actor.items.size, 0);
  assert.equal(actor.level, 1);
  assert.equal(actor._source.system.skills.athletics.rank, 0);
  assert.equal(actor.flags["pf2e-cm"].pendingOperation, null);
  assert.equal(actor.flags["pf2e-cm"].appliedOperations, undefined);
  const { cachedFeatChoices } = await import("../scripts/foundry/feat-choices.js");
  assert.equal(cachedFeatChoices("Compendium.a").mode, "desktop");
});

test("L5-22 a ChoiceSet PF2e had to ignore is caught after B1 and rolled back", async () => {
  plan = planFor({ skillFeats: [{ uuid: "Compendium.assurance", name: "Assurance", choiceSelections: { 0: { flag: "skill", value: "athletics", label: "Athletik" } } }] });
  behaviour.ignoreRules = true;
  const result = await run();
  assert.deepEqual([result.ok, result.reasons, result.rolledBack], [false, ["choice-prompt"], true]);
  assert.equal(actor.items.size, 0);
  assert.equal(actor.level, 1);
});

test("L5-23 a planned feat that cannot be read is reported as item-missing, nothing stays", async () => {
  const { inspectFeatChoices } = await import("../scripts/foundry/feat-choices.js");
  await inspectFeatChoices(actor, "Compendium.a");
  docs.delete("Compendium.a");
  const result = await run();
  assert.deepEqual([result.ok, result.reasons, result.items], [false, ["item-missing"], ["Power Attack"]]);
  assert.deepEqual(calls, [], "nothing written, not even the marker");
});

test("L5-24 B2 throws (test switch): items deleted, values restored, marker null", async () => {
  globalThis.PF2ECM_FAIL_AFTER_B1 = true;
  const result = await run();
  assert.equal(result.ok, false);
  assert.equal(result.rolledBack, true);
  assert.equal(actor.items.size, 0);
  assert.equal(actor.level, 1);
  assert.equal(actor.flags["pf2e-cm"].pendingOperation, null);
  assert.equal(actor.flags["pf2e-cm"].appliedOperations, undefined);
});

test("L5-25 actor update fails in B2: new items deleted, Lore rank written back", async () => {
  actor.items.set("lore1", { id: "lore1", name: "Guild Lore", type: "lore", slug: "guild-lore", _source: { system: { proficient: { value: 1 } } }, system: { proficient: { value: 1 } } });
  plan = planFor({ classFeats: [{ uuid: "Compendium.a", name: "Power Attack" }], skillIncreases: [{ skill: "guild-lore", toRank: 2 }, { skill: "athletics", toRank: 1 }] });
  behaviour.failActorUpdate = true;
  // The rollback's own actor update must work: fail only the commit update.
  const original = actor.update.bind(actor);
  actor.update = async (changes) => {
    behaviour.failActorUpdate = "system.details.level.value" in changes;
    return original(changes);
  };
  const result = await run();
  assert.deepEqual([result.ok, result.rolledBack], [false, true]);
  assert.equal(actor.items.has("rid1"), false);
  assert.equal(actor.items.get("lore1")._source.system.proficient.value, 1);
  assert.ok(calls.some((c) => c[0] === "updateItems" && c[1][0]["system.proficient.value"] === 2));
  assert.equal(actor.level, 1);
  assert.equal(actor.flags["pf2e-cm"].pendingOperation, null);
});

test("L5-26 crash recovery: Zurücksetzen undoes the operation from the marker", async () => {
  const { abortOperation, operationState } = await load();
  globalThis.PF2ECM_FAIL_AFTER_B1 = true;
  behaviour.failDelete = true;
  const result = await run();
  assert.deepEqual([result.ok, result.rolledBack], [false, false]);
  assert.ok(actor.flags["pf2e-cm"].pendingOperation, "marker stays when the way back fails");
  assert.deepEqual(actor.flags["pf2e-cm"].pendingOperation.createdItemIds, ["rid1"]);
  assert.equal(actor.items.size, 1);

  // Page reloaded later: the marker is old enough, the way back works now.
  delete globalThis.PF2ECM_FAIL_AFTER_B1;
  behaviour.failDelete = false;
  assert.equal(await abortOperation("Actor.a1"), false, "not while the operation may still run");
  clock += 60_000;
  assert.equal(operationState(actor).state, "recovery-required");
  assert.equal(await abortOperation("Actor.a1"), true);
  assert.equal(actor.items.size, 0);
  assert.equal(actor._source.system.skills.athletics.rank, 0);
  assert.equal(actor.level, 1);
  assert.equal(actor.flags["pf2e-cm"].pendingOperation, null);
});

test("L5-27 plan without decisions for the level: level-only commit as before", async () => {
  plan = planFor({ classFeats: [], skillIncreases: [] });
  const result = await run();
  assert.deepEqual(result, { ok: true, toLevel: 2 });
  assert.deepEqual(calls.map((c) => c[0]), ["setFlag", "update"]);
  assert.equal(calls[0][2].snapshot, undefined);
  assert.equal(actor.level, 2);
  // And with no plan stored at all.
  plan = null;
  actor = makeActor();
  calls = [];
  assert.deepEqual(await run(), { ok: true, toLevel: 2 });
  assert.deepEqual(calls.map((c) => c[0]), ["setFlag", "update"]);
});

test("L5-28 a planned feat with a missing choice is refused before step A, nothing is written", async () => {
  plan = planFor({ skillFeats: [{ uuid: "Compendium.assurance", name: "Assurance", choiceSelections: {} }] });
  const result = await run();
  assert.deepEqual([result.ok, result.reasons, result.items], [false, ["choices-missing"], ["Assurance"]]);
  assert.deepEqual(calls, []);
});

test("L5-29 a planned feat that needs the desktop is refused before step A; with its choice it goes through", async () => {
  docs.set("Compendium.owned", featDoc("Compendium.owned", "Pick Owned", [{ key: "ChoiceSet", choices: { ownedItems: true, types: ["weapon"] } }]));
  plan = planFor({ generalFeats: [{ uuid: "Compendium.owned", name: "Pick Owned" }] });
  let result = await run();
  assert.deepEqual([result.ok, result.reasons], [false, ["choice-desktop"]]);
  assert.deepEqual(calls, []);

  plan = planFor({ skillFeats: [{ uuid: "Compendium.assurance", name: "Assurance", choiceSelections: { 0: { flag: "skill", value: "athletics", label: "Athletik" } } }] });
  result = await run();
  assert.deepEqual(result, { ok: true, toLevel: 2 });
  const item = actor.items.get("rid1");
  assert.equal(item._source.system.rules[0].selection, "athletics");
  assert.equal(item._source.flags.pf2e.rulesSelections.skill, "athletics");
  assert.equal(item._source.system.location, "skill-2");
});

test("L5-30 manual attributes with a planned boost are refused before step A", async () => {
  actor.system.build.attributes.manual = true;
  plan = planFor({ abilityBoosts: ["str"] });
  settings.set("approvals", { "Actor.a1": { toLevel: 2, operationId: "op-1" } });
  const result = await run();
  assert.deepEqual([result.ok, result.reasons], [false, ["manual-attributes"]]);
  assert.deepEqual(calls, []);
});

test("L5-31 prompt guard: closes only classes ending in Prompt, via the fallback hook too, and removes its hooks even on error", async () => {
  const { withPromptGuard } = await import("../scripts/foundry/commit-guard.js");
  const closed = [];
  const prompt = (name, itemName) => ({ constructor: { name }, options: { item: { name: itemName } }, close: async () => closed.push(itemName) });
  const { result, prompts } = await withPromptGuard(async () => {
    for (const fn of hooks.get("renderApplicationV2")) {
      fn(prompt("PickAThingPrompt", "Assurance"));
      fn(prompt("SomeSheet", "Not a prompt"));
    }
    return 42;
  });
  assert.equal(result, 42);
  assert.deepEqual(prompts, ["Assurance"]);
  assert.deepEqual(closed, ["Assurance"]);
  await assert.rejects(withPromptGuard(async () => { throw new Error("boom"); }), /boom/);
  assert.equal(hooks.get("renderPickAThingPrompt").length, 0);
  assert.equal(hooks.get("renderApplicationV2").length, 0);
});

const withGrantFeat = () => {
  docs.set("Compendium.g", featDoc("Compendium.g", "Granter", [{ key: "GrantItem", uuid: "Compendium.old" }]));
  plan = planFor({ classFeats: [{ uuid: "Compendium.g", name: "Granter" }] });
};

test("L5-44 B1: society (not set in the sheet) as Int bonus skill becomes a rank, no Lore item is created", async () => {
  plan = planFor({ intBonusSkills: ["society"] });
  settings.set("approvals", { "Actor.a1": { toLevel: 2, operationId: "op-1" } });
  actor.system.build.attributes = {};
  delete actor._source.system.skills.society;
  const result = await run();
  assert.deepEqual(result, { ok: true, toLevel: 2 });
  assert.equal(actor._source.system.skills.society.rank, 1);
  assert.equal(actor.items.size, 0);
  assert.equal(calls.filter((c) => c[0] === "create").length, 0);
});

test("L5-45 W2: ids are in the A marker before anything is created; a crash in the middle of creating leaves no item behind", async () => {
  docs.set("Compendium.b", featDoc("Compendium.b", "Second"));
  plan = planFor({ classFeats: [{ uuid: "Compendium.a", name: "Power Attack" }, { uuid: "Compendium.b", name: "Second" }] });
  behaviour.throwMidCreate = true;
  const result = await run();
  assert.deepEqual([result.ok, result.rolledBack], [false, true]);
  const create = calls.find((c) => c[0] === "create");
  assert.equal(create[3].keepId, true);
  assert.deepEqual(create[2].createdItemIds, ["rid1", "rid2"]);
  assert.equal(create[2].phase, "A");
  assert.equal(actor.items.size, 0, "the first item that did get created is removed again");
  assert.equal(actor.flags["pf2e-cm"].pendingOperation, null);
});

test("L5-46 W1: an old item PF2e re-pointed to the new feat keeps living and gets its old grantedBy back", async () => {
  withGrantFeat();
  actor.items.set("old1", { id: "old1", name: "Old", type: "feat", flags: { pf2e: { grantedBy: { id: "parent0" } } }, _stats: { compendiumSource: "Compendium.old" }, _source: {}, system: {} });
  actor.items.set("old2", { id: "old2", name: "Old2", type: "feat", flags: {}, _stats: { compendiumSource: "Compendium.old" }, _source: {}, system: {} });
  globalThis.PF2ECM_FAIL_AFTER_B1 = true;
  const create = actor.createEmbeddedDocuments.bind(actor);
  actor.createEmbeddedDocuments = async (...args) => {
    const made = await create(...args);
    // PF2e re-points instead of duplicating.
    actor.items.get("old1").flags.pf2e.grantedBy = { id: made[0].id };
    actor.items.get("old2").flags.pf2e = { grantedBy: { id: made[0].id } };
    return made;
  };
  actor.updateEmbeddedDocuments = async (_t, updates) => {
    calls.push(["updateItems", structuredClone(updates)]);
    for (const u of updates) {
      const item = actor.items.get(u._id);
      if (u["flags.pf2e.grantedBy"]) item.flags.pf2e.grantedBy = u["flags.pf2e.grantedBy"];
      if ("flags.pf2e.-=grantedBy" in u) delete item.flags.pf2e.grantedBy;
    }
  };
  const result = await run();
  assert.equal(result.rolledBack, true);
  assert.deepEqual([...actor.items.keys()].sort(), ["old1", "old2"]);
  assert.deepEqual(actor.items.get("old1").flags.pf2e.grantedBy, { id: "parent0" });
  assert.equal(actor.items.get("old2").flags.pf2e.grantedBy, undefined);
  const order = calls.map((c) => c[0]);
  assert.ok(order.indexOf("updateItems") < order.indexOf("delete"), "re-granted before the delete");
});

test("L5-47 W3: the way back does not write Actor paths; Lore ranks are restored only when B2 was reached", async () => {
  actor.items.set("lore1", { id: "lore1", name: "Guild Lore", type: "lore", slug: "guild-lore", _source: { system: { proficient: { value: 1 } } }, system: { proficient: { value: 1 } } });
  plan = planFor({ skillIncreases: [{ skill: "guild-lore", toRank: 2 }, { skill: "athletics", toRank: 1 }] });
  // Crash right after B1 (phase B1): abort from the marker must not touch the Lore or the skill.
  const original = actor.setFlag.bind(actor);
  actor.setFlag = async (scope, key, value) => {
    if (value?.phase === "B2") throw new Error("lost connection");
    return original(scope, key, value);
  };
  let result = await run();
  assert.equal(result.ok, false);
  assert.equal(calls.filter((c) => c[0] === "updateItems").length, 0, "B1 only: Lore never touched, none restored");
  assert.equal(calls.filter((c) => c[0] === "update" && "system.skills.athletics.rank" in c[1]).length, 0);

  // B2 reached (Lore rank raised, actor update failed): the rank goes back, still no skill path written.
  actor.setFlag = original;
  calls = [];
  actor.flags["pf2e-cm"].pendingOperation = null;
  actor._stats.modifiedTime = 100;
  actor.update = (() => {
    const orig = actor.update.bind(actor);
    return async (changes) => {
      if ("system.details.level.value" in changes) throw new Error("server refused");
      return orig(changes);
    };
  })();
  result = await run();
  assert.equal(result.rolledBack, true, JSON.stringify(result));
  assert.equal(actor.items.get("lore1")._source.system.proficient.value, 1);
  assert.equal(calls.filter((c) => c[0] === "update" && "system.skills.athletics.rank" in c[1]).length, 0, "the refused commit update never arrived, the way back writes none");
});

test("L5-48 K2: hit points changed by a created feat are restored by the way back", async () => {
  actor._source.system.attributes = { hp: { value: 8 } };
  globalThis.PF2ECM_FAIL_AFTER_B1 = true;
  const create = actor.createEmbeddedDocuments.bind(actor);
  actor.createEmbeddedDocuments = async (...args) => {
    const made = await create(...args);
    actor._source.system.attributes.hp.value = 10;
    return made;
  };
  const result = await run();
  assert.equal(result.rolledBack, true);
  assert.equal(actor._source.system.attributes.hp.value, 8);
});

test("L5-49 K3: class features PF2e created before B2 failed are kept and reported", async () => {
  globalThis.PF2ECM_FAIL_AFTER_B1 = true;
  actor.items.set("cf0", { id: "cf0", name: "Old Feature", type: "feat", flags: {}, system: { category: "classfeature" }, _source: {} });
  const original = actor.setFlag.bind(actor);
  actor.setFlag = async (scope, key, value) => {
    await original(scope, key, value);
    if (value?.phase === "B2") actor.items.set("cf1", { id: "cf1", name: "New Feature", type: "feat", flags: {}, system: { category: "classfeature" }, _source: {} });
  };
  const result = await run();
  assert.deepEqual([result.ok, result.rolledBack, result.classFeatures], [false, true, true]);
  assert.ok(actor.items.has("cf1") && actor.items.has("cf0"));
  // Without new class features there is no such hint.
  actor.items.delete("cf1");
  actor.flags["pf2e-cm"].pendingOperation = null;
  actor.setFlag = async (scope, key, value) => original(scope, key, value);
  const plain = await run();
  assert.equal(plain.classFeatures, undefined);
});
