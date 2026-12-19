/**
 * One level step of the GM's sync (M3 S2, built on the L5 commit) against stand-ins for actor, items and hooks. Proves the order of the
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
  plan = planFor({ classFeats: [{ uuid: "Compendium.a", name: "Power Attack" }], skillIncreases: [{ skill: "athletics", toRank: 1 }] });
  const { resetFeatChoices } = await import("../scripts/foundry/feat-choices.js");
  resetFeatChoices();
});

const load = () => import("../scripts/foundry/commit.js");
// The sync passes the decisions of the next level; ADR-003 replaced the player's approved commit.
const run = async () => {
  const decisions = plan?.levels?.[String(actor.level + 1)]?.decisions ?? {};
  return (await load()).applyLevelStep(actor, { level: actor.level + 1, decisions, plannedLevels: { [actor.level + 1]: decisions } });
};
const reachedTwo = (result) => {
  assert.equal(result.ok, true, JSON.stringify(result.reasons ?? result.error?.message));
  assert.equal(result.toLevel, 2);
};

test("L5-20 full commit: A, B1 with ids in the marker, B2, marker null", async () => {
  const result = await run();
  reachedTwo(result);
  assert.deepEqual(result.createdIds, { "Compendium.a": "rid1" });
  // R1: what taking the level back needs travels with the result (the marker is cleared in B2).
  assert.equal(result.undo.version, 1);
  assert.deepEqual(result.undo.createdItemIds, ["rid1"]);
  assert.deepEqual(result.undo.previous, { "system.skills.athletics.rank": 0 });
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
  assert.deepEqual(actor.flags["pf2e-cm"].appliedOperations, [calls[0][2].operationId]);
  assert.equal(actor.flags["pf2e-cm"].pendingOperation, null);
  assert.equal(hooks.get("renderPickAThingPrompt")?.length ?? 0, 0, "hooks removed");
});

test("M3-S2 (replaces L5-21) a prompt during B1 is closed and the whole level rolled back; no second attempt without the feat", async () => {
  plan = planFor({ classFeats: [{ uuid: "Compendium.a", name: "Power Attack" }], skillIncreases: [{ skill: "athletics", toRank: 1 }] });
  behaviour.promptFor = "Power Attack";
  const result = await run();
  assert.deepEqual([result.ok, result.reasons, result.items, result.rolledBack], [false, ["choice-prompt"], ["Power Attack"], true]);
  assert.ok(calls.some((c) => c[0] === "closePrompt"));
  assert.equal(calls.filter((c) => c[0] === "create").length, 1, "created once, not again without the feat");
  assert.equal(actor.items.size, 0);
  assert.equal(actor.level, 1, "level not set");
  assert.equal(actor._source.system.skills.athletics.rank, 0, "nothing of the level arrived");
  assert.equal(actor.flags["pf2e-cm"].pendingOperation, null);
  const { cachedFeatChoices } = await import("../scripts/foundry/feat-choices.js");
  assert.equal(cachedFeatChoices("Compendium.a").mode, "desktop");
});

test("M3-S2 (replaces L5-22) a ChoiceSet PF2e had to ignore rolls the level back", async () => {
  plan = planFor({ skillFeats: [{ uuid: "Compendium.assurance", name: "Assurance", choiceSelections: { 0: { flag: "skill", value: "athletics", label: "Athletik" } } }] });
  behaviour.ignoreRules = true;
  const result = await run();
  assert.deepEqual([result.ok, result.reasons, result.rolledBack], [false, ["choice-prompt"], true]);
  assert.equal(actor.items.size, 0);
  assert.equal(actor.level, 1);
});

test("M3-S2 (replaces L5-23) a planned feat that cannot be read stops the level before step A", async () => {
  const { inspectFeatChoices } = await import("../scripts/foundry/feat-choices.js");
  await inspectFeatChoices(actor, "Compendium.a");
  docs.delete("Compendium.a");
  const result = await run();
  assert.deepEqual([result.ok, result.reasons, result.items, result.notReady], [false, ["item-missing"], ["Power Attack"], true]);
  assert.deepEqual(calls, [], "nothing written, not even the marker");
});

test("M3-S2-RANK-7 a skill increase that jumps a rank stops the level before step A", async () => {
  plan = planFor({ skillIncreases: [{ skill: "athletics", toRank: 3 }] });
  const result = await run();
  assert.deepEqual([result.ok, result.reasons, result.notReady], [false, ["skill-rank-mismatch"], true]);
  assert.deepEqual(calls, [], "nothing written, not even the marker");
  assert.equal(actor.level, 1);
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

  // Page reloaded later: the marker is old enough, the way back works now. Only a GM clears it (ADR-003).
  delete globalThis.PF2ECM_FAIL_AFTER_B1;
  game.user.isGM = true;
  behaviour.failDelete = false;
  assert.equal(await abortOperation("Actor.a1"), false, "not while the operation may still run");
  clock += 60_000;
  assert.equal(operationState(actor).state, "recovery-required");
  assert.equal(await abortOperation("Actor.a1"), true);
  assert.equal(actor.items.size, 0);
  assert.equal(actor._source.system.skills.athletics.rank, 0);
  assert.equal(actor.level, 1);
  assert.equal(actor.flags["pf2e-cm"].pendingOperation, null);
  delete game.user.isGM;
});

test("M3-S2 (replaces L5-27) a level without decisions goes the same way with an empty snapshot", async () => {
  plan = planFor({ classFeats: [], skillIncreases: [] });
  let result = await run();
  reachedTwo(result);
  assert.deepEqual(calls.map((c) => c[0]), ["setFlag", "setFlag", "setFlag", "update"]);
  assert.deepEqual(calls[0][2].snapshot.update, {});
  assert.equal(actor.level, 2);
  // And with no plan stored at all.
  plan = null;
  actor = makeActor();
  calls = [];
  result = await run();
  reachedTwo(result);
  assert.equal(calls.filter((c) => c[0] === "create").length, 0);
});

test("M3-S2 (replaces L5-28) a planned feat with a missing choice stops the level before step A", async () => {
  plan = planFor({ skillFeats: [{ uuid: "Compendium.assurance", name: "Assurance", choiceSelections: {} }] });
  const result = await run();
  assert.deepEqual([result.ok, result.reasons, result.items], [false, ["choices-missing"], ["Assurance"]]);
  assert.deepEqual(calls, []);
});

test("M3-S2 (replaces L5-29) a planned feat that needs the desktop stops the level; with its choice it goes through", async () => {
  docs.set("Compendium.owned", featDoc("Compendium.owned", "Pick Owned", [{ key: "ChoiceSet", choices: { ownedItems: true, types: ["weapon"] } }]));
  plan = planFor({ generalFeats: [{ uuid: "Compendium.owned", name: "Pick Owned" }] });
  let result = await run();
  assert.deepEqual([result.ok, result.reasons], [false, ["choice-desktop"]]);
  assert.deepEqual(calls, []);

  plan = planFor({ skillFeats: [{ uuid: "Compendium.assurance", name: "Assurance", choiceSelections: { 0: { flag: "skill", value: "athletics", label: "Athletik" } } }] });
  result = await run();
  reachedTwo(result);
  const item = [...actor.items][0];
  assert.equal(item._source.system.rules[0].selection, "athletics");
  assert.equal(item._source.flags.pf2e.rulesSelections.skill, "athletics");
  assert.equal(item._source.system.location, "skill-2");
});

test("M3-S2 a step for the wrong level or while a marker is open writes nothing", async () => {
  const { applyLevelStep } = await load();
  assert.deepEqual((await applyLevelStep(actor, { level: 3, decisions: {} })).reasons, ["level-mismatch"]);
  actor.flags["pf2e-cm"].pendingOperation = { operationId: "x", fromLevel: 1, toLevel: 2, startedAt: clock };
  assert.deepEqual((await applyLevelStep(actor, { level: 2, decisions: {} })).reasons, ["operation-pending"]);
  settings.set("commitInModule", false);
  actor.flags["pf2e-cm"].pendingOperation = null;
  assert.deepEqual((await applyLevelStep(actor, { level: 2, decisions: {} })).reasons, ["commit-disabled"]);
  assert.deepEqual(calls, []);
});

test("L5-30 manual attributes with a planned boost are refused before step A", async () => {
  actor.system.build.attributes.manual = true;
  plan = planFor({ abilityBoosts: ["str"] });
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
  actor.system.build.attributes = {};
  delete actor._source.system.skills.society;
  const result = await run();
  reachedTwo(result);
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

// ---------------------------------------------------------------- M3 S2: the GM's sync over several levels

async function asActiveGM(fn) {
  const playerUser = game.user;
  const previous = { user: game.user, users: game.users, CONST: globalThis.CONST };
  globalThis.CONST = { DOCUMENT_OWNERSHIP_LEVELS: { OWNER: 3 } };
  actor.name = "Valeros";
  actor.testUserPermission = (u) => u.id === "p1";
  game.user = { id: "gm", name: "SL", isGM: true, getFlag: () => null };
  game.users = Object.assign([{ ...playerUser, name: "Spielerin", isGM: false }], { activeGM: { isSelf: true } });
  settings.set("syncLedger", {});
  settings.set("levelLedger", {});
  game.settings.set = async (_m, key, value) => settings.set(key, value);
  // The plan's own verdict stands in for Leveler's check (class rules are tested elsewhere).
  const sync = await import("../scripts/foundry/sync.js");
  sync.setPlanCheckForTests((_actor, p) => ({ classDef: { slug: "fighter" }, plan: p }));
  try {
    return await fn();
  } finally {
    sync.setPlanCheckForTests(null);
    Object.assign(game, { user: previous.user, users: previous.users });
    globalThis.CONST = previous.CONST;
    delete game.settings.set;
  }
}

const twoLevels = (two, three, { state3 = "valid" } = {}) => ({
  schema: 1,
  baseLevel: 1,
  updatedAt: 1,
  levels: {
    2: { decisions: two, state: "valid", stale: false, revision: 1 },
    3: { decisions: three, state: state3, stale: false, revision: 1 },
  },
});

test("M3-S2 sync: two levels in a row, ledger and trusted level written", async () => {
  docs.set("Compendium.b", featDoc("Compendium.b", "Second"));
  plan = twoLevels(
    { classFeats: [{ uuid: "Compendium.a", name: "Power Attack" }] },
    { skillFeats: [{ uuid: "Compendium.b", name: "Second" }], skillIncreases: [{ skill: "athletics", toRank: 1 }] },
  );
  const { syncActor } = await import("../scripts/foundry/sync.js");
  const { syncReport } = await import("../scripts/core/sync-ledger.js");
  const raw = await asActiveGM(() => syncActor(actor, 3));
  assert.equal(actor.level, 3);
  assert.deepEqual([raw.fromLevel, raw.reached, raw.failedAt, raw.user], [1, 3, null, "Spielerin"]);
  const ledger = settings.get("syncLedger")["Actor.a1"].levels;
  assert.deepEqual(ledger[2].feats.map((f) => f.name), ["Power Attack"]);
  assert.deepEqual(ledger[3].feats.map((f) => f.name), ["Second"]);
  assert.deepEqual(ledger[3].skillIncreases, [{ skill: "athletics", toRank: 1 }]);
  assert.equal(settings.get("levelLedger")["Actor.a1"], 3);
  const report = syncReport(raw);
  assert.deepEqual(report.levels.map((l) => [l.level, l.feats, l.skipped]), [[2, ["Power Attack"], []], [3, ["Second"], []]]);
});

test("M3-S2 sync: a failure in level 3 rolls back level 3 only; level 2 stays", async () => {
  plan = twoLevels({ classFeats: [{ uuid: "Compendium.a", name: "Power Attack" }] }, { skillIncreases: [{ skill: "athletics", toRank: 1 }] });
  const original = actor.update.bind(actor);
  actor.update = async (changes) => {
    if (changes["system.details.level.value"] === 3) throw new Error("server refused");
    return original(changes);
  };
  const { syncActor } = await import("../scripts/foundry/sync.js");
  const raw = await asActiveGM(() => syncActor(actor, 3));
  assert.equal(actor.level, 2);
  assert.deepEqual([raw.reached, raw.failedAt], [2, 3]);
  assert.equal(actor.items.size, 1, "the feat of level 2 stays");
  assert.equal(actor._source.system.skills.athletics.rank, 0, "level 3 rolled back");
  assert.equal(actor.flags["pf2e-cm"].pendingOperation, null);
  assert.deepEqual(Object.keys(settings.get("syncLedger")["Actor.a1"].levels), ["2"]);
});

test("M3-S2 sync (Jules 18.12.): a level that is not ready (invalid) is not written; the sync ends below it", async () => {
  plan = twoLevels({ classFeats: [{ uuid: "Compendium.a", name: "Power Attack" }] }, { skillIncreases: [{ skill: "athletics", toRank: 1 }] }, { state3: "invalid" });
  const { syncActor } = await import("../scripts/foundry/sync.js");
  const raw = await asActiveGM(() => syncActor(actor, 3));
  assert.equal(actor.level, 2);
  assert.deepEqual([raw.reached, raw.failedAt, raw.reasons, raw.stoppedBefore], [2, 3, ["level-invalid"], true]);
  assert.equal(actor._source.system.skills.athletics.rank, 0, "nothing of level 3 written");
});

test("M3-S2 sync: only the active GM writes", async () => {
  plan = twoLevels({}, {});
  const { syncActor } = await import("../scripts/foundry/sync.js");
  const raw = await syncActor(actor, 3);
  assert.deepEqual(raw.reasons, ["not-active-gm"]);
  assert.deepEqual(calls, []);
});

test("M3-S2 sync (review): without a verdict on the plan nothing is written", async () => {
  plan = twoLevels({}, {});
  const sync = await import("../scripts/foundry/sync.js");
  const raw = await asActiveGM(async () => {
    sync.setPlanCheckForTests(() => ({ classDef: null, plan }));
    return sync.syncActor(actor, 3);
  });
  assert.deepEqual(raw.reasons, ["class-unknown"]);
  const thrown = await asActiveGM(async () => {
    sync.setPlanCheckForTests(() => { throw new Error("boom"); });
    return sync.syncActor(actor, 3);
  });
  assert.deepEqual(thrown.reasons, ["plan-check-failed"]);
  assert.deepEqual(calls, []);
});

test("M3-S2 sync (Jules 18.12.): an incomplete level is not written, the ready levels before it are; reason and open choices in the report", async () => {
  plan = twoLevels({ classFeats: [{ uuid: "Compendium.a", name: "Power Attack" }] }, { skillIncreases: [{ skill: "athletics", toRank: 1 }] });
  const sync = await import("../scripts/foundry/sync.js");
  const open = { id: "skillFeat", type: "skillFeat", supported: true, optional: false, selection: null, label: null };
  const raw = await asActiveGM(async () => {
    sync.setPlanCheckForTests((_a, p) => ({
      classDef: { slug: "fighter" },
      plan: p,
      levels: [{ level: 2, state: "valid", choices: [] }, { level: 3, state: "incomplete", choices: [open] }],
    }));
    return sync.syncActor(actor, 3);
  });
  assert.equal(actor.level, 2);
  assert.deepEqual([raw.reached, raw.failedAt, raw.reasons, raw.stoppedBefore], [2, 3, ["level-incomplete"], true]);
  assert.deepEqual(raw.blockedChoices.map((c) => c.type), ["skillFeat"]);
  assert.equal(actor._source.system.skills.athletics.rank, 0, "nothing of level 3 written");
});

test("M3-S2 sync (Jules 18.12.): the first level is not ready, so nothing at all is written", async () => {
  plan = twoLevels({ classFeats: [{ uuid: "Compendium.a", name: "Power Attack" }] }, {});
  const sync = await import("../scripts/foundry/sync.js");
  const raw = await asActiveGM(async () => {
    sync.setPlanCheckForTests((_a, p) => ({ classDef: { slug: "fighter" }, plan: p, levels: [{ level: 2, state: "stale", choices: [] }, { level: 3, state: "valid", choices: [] }] }));
    return sync.syncActor(actor, 3);
  });
  assert.deepEqual([actor.level, raw.reached, raw.reasons], [1, 1, ["level-stale"]]);
  assert.deepEqual(calls, []);
});

// ---------------------------------------------------------------- K1 (0.3.7): choices inside class features

const featureDoc = (uuid, name, rules) => ({
  uuid,
  sourceId: uuid,
  name,
  system: { rules, level: { value: 2 }, category: "classfeature" },
  toObject: () => structuredClone({ name, type: "feat", _stats: { compendiumSource: uuid }, system: { rules, level: { value: 2 }, category: "classfeature" } }),
});

const MASTERY_RULES = [{ key: "ChoiceSet", flag: "fighterWeaponMastery", choices: "weaponGroups" }];

/** An actor whose class grants a Fighter-like pair of features on level 2 (PF2e's createGrantedItems filter is mimicked by the module). */
function withClassFeatures(features, { onSecondCall = null } = {}) {
  let calls2 = 0;
  actor.itemTypes = {
    get feat() {
      return [...actor.items].filter((i) => i.system?.category === "classfeature").map((i) => ({ category: "classfeature", sourceId: i._stats?.compendiumSource }));
    },
  };
  actor.class = {
    system: { items: Object.fromEntries(features.map((f, i) => [`f${i}`, { uuid: f.uuid, name: f.name, level: 2 }])) },
    createGrantedItems: async () => {
      calls2 += 1;
      return calls2 > 1 && onSecondCall ? onSecondCall(features) : features;
    },
  };
  for (const f of features) docs.set(f.uuid, f);
}

const mastery = () => featureDoc("Compendium.mastery", "Fighter Weapon Mastery", MASTERY_RULES);
const plain = () => featureDoc("Compendium.plain", "Shield Block", []);
const stored = (value = "sword") => ({
  classFeatureChoices: { "Compendium.mastery": { uuid: "Compendium.mastery", name: "Fighter Weapon Mastery", choiceSelections: { 0: { flag: "fighterWeaponMastery", value, label: "Schwerter" } }, choices: { fighterWeaponMastery: value } } },
});

async function classFeatureSetup() {
  const mod = await import("../scripts/foundry/class-features.js");
  mod.setChoiceValidatorForTests(async () => true);
  return mod;
}

test("K1-01 a class feature with a choice is created in B1 with the planned selection, together with the other new features; PF2e adds nothing in B2", async () => {
  const mod = await classFeatureSetup();
  try {
    withClassFeatures([mastery(), plain()]);
    plan = planFor(stored());
    const result = await run();
    reachedTwo(result);
    const create = calls.find((c) => c[0] === "create");
    assert.deepEqual(create[1], ["Fighter Weapon Mastery", "Shield Block"]);
    const item = [...actor.items].find((i) => i.name === "Fighter Weapon Mastery");
    assert.equal(item._source.system.rules[0].selection, "sword");
    assert.equal(item._source.flags.pf2e.rulesSelections.fighterWeaponMastery, "sword");
    // The marker named the ids before anything was created.
    assert.equal(create[2].createdItemIds.length, 2);
    assert.equal(actor.level, 2);
  } finally {
    mod.setChoiceValidatorForTests(null);
  }
});

test("K1-02 a class feature whose choice is not planned stops the level before step A", async () => {
  const mod = await classFeatureSetup();
  try {
    withClassFeatures([mastery(), plain()]);
    plan = planFor({});
    const result = await run();
    assert.deepEqual([result.ok, result.reasons, result.items, result.notReady], [false, ["choices-missing"], ["Fighter Weapon Mastery"], true]);
    assert.deepEqual(calls, []);
  } finally {
    mod.setChoiceValidatorForTests(null);
  }
});

test("K1-03 a stored choice PF2e does not offer any more stops the level before step A (choice-stale)", async () => {
  const mod = await classFeatureSetup();
  try {
    mod.setChoiceValidatorForTests(async () => false);
    withClassFeatures([mastery()]);
    plan = planFor(stored("gone"));
    const result = await run();
    assert.deepEqual([result.ok, result.reasons, result.items], [false, ["choice-stale"], ["Fighter Weapon Mastery"]]);
    assert.deepEqual(calls, []);
  } finally {
    mod.setChoiceValidatorForTests(null);
  }
});

test("K1-04 a class feature that only the desktop can answer is left to PF2e; no class feature without choices is touched", async () => {
  const mod = await classFeatureSetup();
  try {
    withClassFeatures([featureDoc("Compendium.owned-cf", "Pick Owned", [{ key: "ChoiceSet", choices: { ownedItems: true, types: ["weapon"] } }]), plain()]);
    plan = planFor({});
    const result = await run();
    reachedTwo(result);
    assert.equal(calls.some((c) => c[0] === "create"), false, "nothing created by the module");
  } finally {
    mod.setChoiceValidatorForTests(null);
  }
});

test("K1-05 PF2e would still add a feature with a choice after B1 (source id differs): the level is rolled back, nothing written", async () => {
  const mod = await classFeatureSetup();
  try {
    withClassFeatures([mastery()], { onSecondCall: () => [featureDoc("Compendium.mastery-other", "Fighter Weapon Mastery", MASTERY_RULES)] });
    docs.set("Compendium.mastery-other", featureDoc("Compendium.mastery-other", "Fighter Weapon Mastery", MASTERY_RULES));
    plan = planFor(stored());
    const result = await run();
    assert.deepEqual([result.ok, result.reasons, result.rolledBack], [false, ["class-features-left"], true]);
    assert.equal(actor.items.size, 0);
    assert.equal(actor.level, 1);
    assert.equal(actor.flags["pf2e-cm"].pendingOperation, null);
  } finally {
    mod.setChoiceValidatorForTests(null);
  }
});

test("K1-06 B2 fails after the module created the class features: they are deleted with the way back", async () => {
  const mod = await classFeatureSetup();
  try {
    globalThis.PF2ECM_FAIL_AFTER_B1 = true;
    withClassFeatures([mastery(), plain()]);
    plan = planFor(stored());
    const result = await run();
    assert.deepEqual([result.ok, result.rolledBack], [false, true]);
    assert.equal(actor.items.size, 0);
    assert.equal(result.classFeatures, undefined, "no stray class features to report");
  } finally {
    mod.setChoiceValidatorForTests(null);
  }
});

test("K1-07 PF2e's own filter in _preUpdate finds the module's class features and adds none again (no duplicate)", async () => {
  const mod = await classFeatureSetup();
  try {
    withClassFeatures([mastery(), plain()]);
    const original = actor.update.bind(actor);
    // PF2e 8.7.2 CharacterPF2e._preUpdate: class features above the old level, not yet on the actor by sourceId.
    actor.update = async (changes) => {
      if ("system.details.level.value" in changes) {
        const granted = await actor.class.createGrantedItems({ level: changes["system.details.level.value"] });
        const missing = granted.filter((f) => f.system.level.value > actor.level && !actor.itemTypes.feat.some((cf) => cf.sourceId === f.sourceId));
        if (missing.length) await actor.createEmbeddedDocuments("Item", missing.map((f) => f.toObject()), { keepId: true });
      }
      return original(changes);
    };
    plan = planFor(stored());
    reachedTwo(await run());
    const creates = calls.filter((c) => c[0] === "create");
    assert.equal(creates.length, 1, "only the module's creation, none from PF2e");
    assert.equal([...actor.items].filter((i) => i.name === "Fighter Weapon Mastery").length, 1);
  } finally {
    mod.setChoiceValidatorForTests(null);
  }
});

test("K1-08 a prompt of a class feature the module created does not mark planned feats as desktop", async () => {
  const { verifyCreated } = await import("../scripts/core/commit-plan.js");
  const feats = [{ uuid: "F", name: "Assurance", choiceSelections: { 0: { value: "athletics" } } }];
  const r = verifyCreated({ feats, created: [{ id: "1", sourceId: "F", rules: [] }, { id: "2", sourceId: "Compendium.mastery", rules: [] }], prompts: ["Fighter Weapon Mastery"], expected: [{ uuid: "Compendium.mastery", name: "Fighter Weapon Mastery" }] });
  assert.deepEqual([r.ok, r.reasons, r.featUuids], [false, ["choice-prompt"], []]);
});
