/**
 * Change of a reached level (R5) against stand-ins for actor, items and hooks. Proves the order of the
 * writes, the refusals before anything is written and the way back; whether PF2e behaves like the
 * stand-ins is for the test world (plan Erreichte-Stufen-aendern-plan.md, R0b).
 */
import { test, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";

const settings = new Map();
const docs = new Map();
const hooks = new Map();
let actor;
let calls;
let behaviour;
let idCounter;

class Collection extends Map {
  [Symbol.iterator]() {
    return this.values();
  }
}

const mkItem = (id, name, extra = {}) => {
  const source = { _id: id, name, type: "feat", _stats: { compendiumSource: `C.${name}` }, flags: extra.flags ?? {}, system: { location: extra.location ?? null, rules: extra.rules ?? [], level: { value: 1 } } };
  return { id, name, type: "feat", flags: source.flags, _stats: source._stats, _source: source, system: source.system };
};

function makeActor() {
  const a = {
    id: "a1",
    uuid: "Actor.a1",
    type: "character",
    isOwner: true,
    flags: { "pf2e-cm": {} },
    _source: { system: { skills: { athletics: { rank: 1 } }, build: { attributes: { boosts: {} } }, details: { languages: { value: [] } }, attributes: { hp: { value: 50 } } } },
    system: { level: { value: 5 }, details: { level: { value: 5 } }, build: { attributes: {} }, skills: { athletics: { rank: 1 } } },
    items: new Collection(),
    getFlag(scope, key) {
      return this.flags[scope]?.[key];
    },
    async setFlag(scope, key, value) {
      calls.push(["setFlag", key, value?.phase ?? null]);
      this.flags[scope][key] = structuredClone(value);
    },
    async update(changes) {
      calls.push(["update", structuredClone(changes)]);
      for (const [path, value] of Object.entries(changes)) {
        if (path.startsWith("flags.pf2e-cm.")) this.flags["pf2e-cm"][path.split(".").pop()] = value;
        if (path === "system.attributes.hp.value") this._source.system.attributes.hp.value = value;
      }
    },
    async createEmbeddedDocuments(_t, sources) {
      calls.push(["create", sources.map((s) => s.name)]);
      if (behaviour.failCreate) throw new Error("create refused");
      return sources.map((s) => {
        const item = mkItem(s._id, s.name);
        Object.assign(item, { _source: s, system: s.system, flags: s.flags ?? {}, _stats: s._stats });
        this.items.set(item.id, item);
        return item;
      });
    },
    async deleteEmbeddedDocuments(_t, ids) {
      calls.push(["delete", [...ids]]);
      if (behaviour.failDelete && !behaviour.failedOnce) {
        behaviour.failedOnce = true;
        throw new Error("delete refused");
      }
      for (const id of ids) this.items.delete(id);
    },
    async updateEmbeddedDocuments(_t, updates) {
      calls.push(["updateItems", structuredClone(updates)]);
      for (const u of updates) {
        const item = this.items.get(u._id);
        if (!item) continue;
        item._source.flags = item.flags = { ...item.flags, pf2e: { ...(item.flags.pf2e ?? {}) } };
        if (u["flags.pf2e.grantedBy"]) item.flags.pf2e.grantedBy = structuredClone(u["flags.pf2e.grantedBy"]);
        if ("flags.pf2e.-=grantedBy" in u) delete item.flags.pf2e.grantedBy;
      }
    },
  };
  a.items.set("old", mkItem("old", "Power Attack", { location: "class-4" }));
  a.items.set("other", mkItem("other", "Toughness", { location: "general-3" }));
  return a;
}

const featDoc = (uuid, name) => ({ uuid, system: { rules: [] }, toObject: () => structuredClone({ name, type: "feat", _stats: { compendiumSource: uuid }, flags: {}, system: { rules: [], level: { value: 1 } } }) });

before(() => {
  globalThis.foundry = { utils: { randomID: () => `rid${++idCounter}`, deepClone: (v) => structuredClone(v) } };
  globalThis.Hooks = { on: (name, fn) => fn, off() {} };
  globalThis.game = {
    user: { id: "gm", name: "SL", isGM: true },
    time: { serverTime: 1_000_000 },
    actors: { get: () => actor },
    users: { activeGM: { isSelf: true } },
    settings: { get: (_m, key) => settings.get(key), set: async (_m, key, value) => settings.set(key, structuredClone(value)) },
  };
  globalThis.fromUuid = async (uuid) => docs.get(uuid) ?? null;
});
after(() => {
  for (const key of ["foundry", "Hooks", "game", "fromUuid"]) delete globalThis[key];
});

const ledgerWith = (levels) => ({ "Actor.a1": { levels: Object.fromEntries(levels.map((l) => [l, { levelSet: true, feats: l === 4 ? [{ key: "classFeats", uuid: "C.Power Attack", name: "Power Attack", itemId: "old" }] : [], skillIncreases: [] }])) } });

beforeEach(async () => {
  actor = makeActor();
  calls = [];
  behaviour = {};
  idCounter = 0;
  docs.clear();
  docs.set("C.Sudden Charge", featDoc("C.Sudden Charge", "Sudden Charge"));
  settings.set("commitInModule", true);
  settings.set("reachedEdits", true);
  settings.set("syncLedger", ledgerWith([2, 3, 4, 5]));
  const { resetFeatChoices } = await import("../scripts/foundry/feat-choices.js");
  resetFeatChoices();
});

const swap = (extra = {}) => ({ kind: "featSwap", level: 4, oldItemId: "old", newFeat: { uuid: "C.Sudden Charge", key: "classFeats", name: "Sudden Charge", choiceSelections: {} }, ...extra });
const load = () => import("../scripts/foundry/revision.js");

test("REV-10 swap: marker with journal, new feat created first, old deleted last, ledger updated, marker cleared", async () => {
  const result = await (await load()).applyRevision(actor, swap());
  assert.equal(result.ok, true, JSON.stringify(result.reasons));
  assert.deepEqual(calls.map((c) => c[0] === "setFlag" ? `setFlag:${c[2]}` : c[0]), ["setFlag:RA", "create", "setFlag:RB1", "setFlag:RB4", "delete", "setFlag:RC", "update"]);
  const created = actor.items.get(result.newItemId);
  assert.equal(created._source.system.location, "class-4", "same slot as the old feat");
  assert.equal(created._source.system.level.taken, 4);
  assert.equal(actor.items.has("old"), false);
  assert.equal(actor.items.has("other"), true);
  const entry = settings.get("syncLedger")["Actor.a1"].levels["4"];
  assert.deepEqual(entry.feats.map((f) => f.itemId), [result.newItemId]);
  assert.equal(entry.revisions.length, 1);
  assert.equal(actor.flags["pf2e-cm"].pendingRevision, null);
});

test("REV-10 remove: only deletes, ledger drops the entry's feat", async () => {
  const result = await (await load()).applyRevision(actor, { kind: "featRemove", level: 4, oldItemId: "old", newFeat: null });
  assert.equal(result.ok, true, JSON.stringify(result.reasons));
  assert.equal(calls.some((c) => c[0] === "create"), false);
  assert.deepEqual(settings.get("syncLedger")["Actor.a1"].levels["4"].feats, []);
});

test("REV-11 refused before anything is written: settings off, ledger gap, wrong slot, open marker, unknown feat", async () => {
  const { applyRevision } = await load();
    settings.set("reachedEdits", false);
  assert.deepEqual((await applyRevision(actor, swap())).reasons, ["commit-disabled"]);
  settings.set("reachedEdits", true);
  settings.set("syncLedger", ledgerWith([5]));
  assert.ok((await applyRevision(actor, swap())).reasons.includes("ledger-gap"));
  settings.set("syncLedger", ledgerWith([2, 3, 4, 5]));
  assert.ok((await applyRevision(actor, swap({ level: 3 }))).reasons.includes("slot-mismatch"), "old feat sits in class-4, not level 3");
  actor.flags["pf2e-cm"].pendingRevision = { startedAt: 1 };
  assert.ok((await applyRevision(actor, swap())).reasons.includes("marker-open"));
  actor.flags["pf2e-cm"].pendingRevision = null;
  docs.delete("C.Sudden Charge");
  const missing = await applyRevision(actor, swap());
  assert.equal(missing.ok, false);
  assert.equal(calls.length, 0, "no write in any refusal");
});

test("REV-12 a failing create rolls back: marker cleared, old feat untouched", async () => {
  behaviour.failCreate = true;
  const result = await (await load()).applyRevision(actor, swap());
  assert.equal(result.ok, false);
  assert.equal(result.rolledBack, true);
  assert.equal(actor.items.has("old"), true);
  assert.equal(actor.flags["pf2e-cm"].pendingRevision, null);
});

test("REV-12 a failing delete (RB4) restores the old feat and removes the new one", async () => {
  behaviour.failDelete = true;
  const result = await (await load()).applyRevision(actor, swap());
  assert.equal(result.ok, false);
  assert.equal(result.rolledBack, true);
  assert.equal(actor.items.has("old"), true);
  assert.deepEqual([...actor.items.keys()].sort(), ["old", "other"], "the created feat is gone again");
  assert.equal(actor.flags["pf2e-cm"].pendingRevision, null);
});

test("REV-13 a child both feats grant stays when PF2e re-pointed it to the new feat", async () => {
  actor.items.get("old")._source.flags = actor.items.get("old").flags = { pf2e: { itemGrants: { k: { id: "kid", onDelete: "detach" } } } };
  actor.items.set("kid", mkItem("kid", "Stance", { flags: { pf2e: { grantedBy: { id: "old", onDelete: "cascade" } } } }));
  // the new feat grants the same child, PF2e re-points it on create (allowDuplicate false)
  const originalCreate = actor.createEmbeddedDocuments.bind(actor);
  actor.createEmbeddedDocuments = async (t, sources) => {
    const made = await originalCreate(t, sources);
    const kid = actor.items.get("kid");
    kid._source.flags = kid.flags = { pf2e: { grantedBy: { id: made[0].id, onDelete: "cascade" } } };
    return made;
  };
  const result = await (await load()).applyRevision(actor, swap());
  assert.equal(result.ok, true, JSON.stringify(result.reasons));
  assert.equal(actor.items.has("kid"), true, "re-pointed child is not deleted with the old feat");
  assert.deepEqual(result.deleted, ["old"]);
});

test("REV-14 the sync does not start while a revision marker stands", async () => {
  actor.flags["pf2e-cm"].pendingRevision = { startedAt: 1 };
  actor.level = 5;
  const { applyLevelStep } = await import("../scripts/foundry/commit.js");
  const result = await applyLevelStep(actor, { level: 6, decisions: {} });
  assert.deepEqual(result.reasons, ["operation-pending"]);
});

test("REV-15 not the active GM: refused, nothing written", async () => {
  game.users.activeGM = { isSelf: false };
  const result = await (await load()).applyRevision(actor, swap());
  game.users.activeGM = { isSelf: true };
  assert.deepEqual(result.reasons, ["not-active-gm"]);
  assert.equal(calls.length, 0);
});

test("REV-16 delete went through but the call threw: restore re-creates the old feat once, no duplicate of a detached child", async () => {
  // old feat grants a child with detach: the child stays when the feat goes (and loses grantedBy)
  const old = actor.items.get("old");
  old._source.flags = old.flags = { pf2e: { itemGrants: { k: { id: "kid", onDelete: "detach" } } } };
  const kid = mkItem("kid", "Stance", { flags: { pf2e: { grantedBy: { id: "old", onDelete: "detach" } } } });
  actor.items.set("kid", kid);
  const realDelete = actor.deleteEmbeddedDocuments.bind(actor);
  let thrown = false;
  actor.deleteEmbeddedDocuments = async (t, ids) => {
    await realDelete(t, ids);
    if (!thrown && ids.includes("old")) {
      thrown = true;
      kid._source.flags = kid.flags = {};
      throw new Error("connection lost after delete");
    }
  };
  // re-creating the parent makes PF2e grant the child again (allowDuplicate defaults to true)
  const realCreate = actor.createEmbeddedDocuments.bind(actor);
  actor.createEmbeddedDocuments = async (t, sources, o) => {
    const made = await realCreate(t, sources, o);
    if (sources.some((s) => s._id === "old")) actor.items.set("kidCopy", mkItem("kidCopy", "Stance", { flags: { pf2e: { grantedBy: { id: "old", onDelete: "detach" } } } }));
    return made;
  };
  const result = await (await load()).applyRevision(actor, swap());
  assert.equal(result.ok, false);
  assert.equal(result.rolledBack, true, JSON.stringify(result));
  assert.deepEqual([...actor.items.keys()].sort(), ["kid", "old", "other"], "old back with its id, copy and created feat gone");
  assert.deepEqual(actor.items.get("kid")._source.flags.pf2e.grantedBy, { id: "old", onDelete: "detach" }, "grantedBy given back");
  assert.equal(actor.flags["pf2e-cm"].pendingRevision, null);
});

test("REV-17 a dialog while the restore re-creates items leaves the marker standing", async () => {
  actor.deleteEmbeddedDocuments = async (_t, ids) => {
    for (const id of ids) actor.items.delete(id);
    throw new Error("lost");
  };
  globalThis.Hooks = { on: (name, fn) => { if (name === "renderPickAThingPrompt") globalThis.__guard = fn; return fn; }, off() {} };
  const realCreate = actor.createEmbeddedDocuments.bind(actor);
  actor.createEmbeddedDocuments = async (t, sources, o) => {
    const made = await realCreate(t, sources, o);
    if (sources.some((s) => s._id === "old") && globalThis.__guard) globalThis.__guard({ constructor: { name: "PickAThingPrompt" }, item: { name: "Stance" }, close: async () => {} });
    return made;
  };
  const result = await (await load()).applyRevision(actor, swap());
  globalThis.Hooks = { on: (name, fn) => fn, off() {} };
  assert.equal(result.ok, false);
  assert.equal(result.rolledBack, false);
  assert.ok(actor.flags["pf2e-cm"].pendingRevision, "marker kept so the GM decides");
});

test("REV-18 ledger write fails in phase RC: sheet is changed, marker stays, the way back finishes instead of undoing", async () => {
  const realSet = game.settings.set;
  game.settings.set = async () => { throw new Error("settings refused"); };
  const { applyRevision, restoreRevision } = await load();
  const result = await applyRevision(actor, swap());
  game.settings.set = realSet;
  assert.equal(result.ok, false);
  assert.deepEqual(result.reasons, ["ledger-failed"]);
  assert.equal(result.levelChanged, true);
  const marker = actor.flags["pf2e-cm"].pendingRevision;
  assert.equal(marker.phase, "RC");
  assert.equal(await restoreRevision(actor, marker), true);
  assert.equal(actor.items.has("old"), false, "finished, not undone");
  assert.equal(actor.flags["pf2e-cm"].pendingRevision, null);
  assert.equal(settings.get("syncLedger")["Actor.a1"].levels["4"].feats[0].itemId, marker.createdItemIds[0]);
});
