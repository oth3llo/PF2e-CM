import test from "node:test";
import assert from "node:assert/strict";
import { writtenValues, undoDrift, levelDropFeatures, levelUndoVerdict, previousToUpdate, loweredTarget, slotLevelOf, UNDO_REASON } from "../scripts/core/level-undo.js";
import { MISSING } from "../scripts/core/commit-plan.js";

const entry = (over = {}) => ({
  at: 1_000_000, levelSet: true,
  feats: [{ key: "classFeat", uuid: "u1", name: "Brutaler Angriff", itemId: "F1" }],
  skillIncreases: [{ skill: "athletics", toRank: 3 }], boosts: ["str", "dex"], intBonusSkills: [], intBonusLanguages: ["elven"],
  undo: { version: 1, createdItemIds: ["F1", "C1"], previous: { "system.skills.athletics.rank": 2, "system.build.attributes.boosts.5": ["con"], "system.details.languages.value": ["common"] }, loreRanks: [], grantedBy: {}, hp: 90, parts: {} },
  ...over,
});
const goodNow = () => ({
  values: { "system.skills.athletics.rank": 3, "system.build.attributes.boosts.5": ["con", "str", "dex"], "system.details.languages.value": ["elven", "common"] },
  loreRanks: {}, itemIds: new Set(["F1", "C1", "X"]), pointers: {}, slots: null,
});
const views = () => [
  { id: "F1", name: "Brutaler Angriff", type: "feat", category: "class", level: 4, grantedBy: null, itemGrants: [], sourceId: "u1" },
  { id: "C1", name: "Waffenlegende", type: "feat", category: "classfeature", level: 5, grantedBy: null, itemGrants: [], sourceId: "cf" },
  { id: "X", name: "Alt", type: "feat", category: "class", level: 2, grantedBy: null, itemGrants: [], sourceId: "old", slotLevel: 2 },
];
const ctx = (over = {}) => ({ level: 5, actualLevel: 5, entry: entry(), views: views(), now: goodNow(), markerOpen: false, variant: {}, classItemUuids: new Set(["cf"]), ...over });

test("LUN-01 writtenValues derives the exact values the sync wrote", () => {
  const { expected, unknown } = writtenValues(entry(), entry().undo);
  assert.equal(expected["system.skills.athletics.rank"], 3);
  assert.deepEqual(expected["system.build.attributes.boosts.5"], ["con", "str", "dex"]);
  assert.deepEqual(unknown, []);
  assert.deepEqual(writtenValues(entry(), { previous: { "system.something": 1 } }).unknown, ["system.something"]);
});

test("LUN-02 a clean top level is accepted and deletes the created items plus PF2e's class features", () => {
  const v = levelUndoVerdict(ctx());
  assert.deepEqual(v.reasons, []);
  assert.equal(v.ok, true);
  assert.deepEqual([...v.deleteIds].sort(), ["C1", "F1"]);
});

test("LUN-03 not the top level, no entry, no undo, revised, marker, variant: each refuses", () => {
  assert.ok(levelUndoVerdict(ctx({ level: 4 })).reasons.some((r) => r.code === UNDO_REASON.LEVEL_NOT_TOP));
  assert.ok(levelUndoVerdict(ctx({ entry: null })).reasons.some((r) => r.code === UNDO_REASON.NO_ENTRY));
  assert.ok(levelUndoVerdict(ctx({ entry: entry({ undo: undefined }) })).reasons.some((r) => r.code === UNDO_REASON.NO_UNDO));
  assert.ok(levelUndoVerdict(ctx({ entry: entry({ revisions: [{ removed: "a" }] }) })).reasons.some((r) => r.code === UNDO_REASON.REVISED));
  assert.ok(levelUndoVerdict(ctx({ markerOpen: true })).reasons.some((r) => r.code === UNDO_REASON.MARKER_OPEN));
  assert.ok(levelUndoVerdict(ctx({ variant: { gradualBoosts: true } })).reasons.some((r) => r.code === UNDO_REASON.VARIANT));
});

test("LUN-04 drift: a changed rank, a hand added boost, a missing feat each make the undo unclean", () => {
  const rank = goodNow(); rank.values["system.skills.athletics.rank"] = 4;
  assert.ok(levelUndoVerdict(ctx({ now: rank })).reasons.some((r) => r.code === UNDO_REASON.DRIFT));
  const boost = goodNow(); boost.values["system.build.attributes.boosts.5"] = ["con", "str", "dex", "int"];
  assert.ok(levelUndoVerdict(ctx({ now: boost })).reasons.some((r) => r.code === UNDO_REASON.DRIFT));
  const gone = goodNow(); gone.itemIds = new Set(["C1", "X"]);
  assert.ok(undoDrift({ entry: entry(), undo: entry().undo, now: { ...gone, doomedIds: new Set() } }).some((d) => d.what === "item-missing"));
});

test("LUN-05 languages compare as sets, lore ranks must have risen by the step", () => {
  const e = entry({ undo: { ...entry().undo, loreRanks: [{ id: "L1", rank: 1 }] }, skillIncreases: [{ skill: "athletics", toRank: 3 }] });
  const now = goodNow(); now.loreRanks = { L1: 2 }; now.itemIds.add("L1");
  assert.deepEqual(undoDrift({ entry: e, undo: e.undo, now: { ...now, doomedIds: new Set() } }), []);
  now.loreRanks = { L1: 1 };
  assert.equal(undoDrift({ entry: e, undo: e.undo, now: { ...now, doomedIds: new Set() } })[0].what, "lore-differs");
});

test("LUN-06 hand made items in a slot of this level, or a class feature PF2e would delete that is foreign, refuse", () => {
  const manual = [...views(), { id: "H", name: "Von Hand", type: "feat", category: "class", level: 4, grantedBy: null, itemGrants: [], slotLevel: 5 }];
  assert.ok(levelUndoVerdict(ctx({ views: manual })).reasons.some((r) => r.code === UNDO_REASON.MANUAL && r.items.includes("Von Hand")));
  const foreign = [...views(), { id: "Z", name: "Fremdes Merkmal", type: "feat", category: "classfeature", level: 5, grantedBy: null, itemGrants: [], sourceId: "other" }];
  assert.ok(levelUndoVerdict(ctx({ views: foreign })).reasons.some((r) => r.code === UNDO_REASON.MANUAL && r.items.includes("Fremdes Merkmal")));
  assert.deepEqual(levelDropFeatures(foreign, 4).sort(), ["C1", "Z"]);
});

test("LUN-07 a cascade child older than the step and a restrict finding refuse", () => {
  const oldChild = views();
  oldChild[0].itemGrants = [{ id: "K", onDelete: "cascade" }];
  oldChild.push({ id: "K", name: "Altes Kind", type: "feat", category: "class", level: 1, grantedBy: { id: "F1", onDelete: "cascade" }, itemGrants: [], sourceId: "k", createdTime: 1 });
  assert.ok(levelUndoVerdict(ctx({ views: oldChild })).reasons.some((r) => r.code === UNDO_REASON.OLDER));
  const restrict = views();
  restrict[0].itemGrants = [{ id: "K", onDelete: "restrict" }];
  restrict.push({ id: "K", name: "Kind", type: "feat", category: "class", level: 1, grantedBy: { id: "F1", onDelete: "restrict" }, itemGrants: [], sourceId: "k" });
  assert.ok(levelUndoVerdict(ctx({ views: restrict })).reasons.some((r) => r.code === "restrict"));
});

test("LUN-08 previousToUpdate removes a path the sheet never had, writes the rest back", () => {
  assert.deepEqual(previousToUpdate({ "system.skills.stealth.rank": MISSING, "system.skills.athletics.rank": 2 }), { "system.skills.stealth.-=rank": null, "system.skills.athletics.rank": 2 });
});

test("LUN-09 loweredTarget: per character sets N-1, group mode keeps everyone else at the group level", () => {
  const group = { mode: "group", groupLevel: 6, perActor: {} };
  const out = loweredTarget(group, { groupUuids: ["A", "B", "C"], uuid: "B", level: 5 });
  assert.equal(out.mode, "character");
  assert.deepEqual(out.perActor, { A: 6, B: 5, C: 6 });
  const per = loweredTarget({ mode: "character", groupLevel: null, perActor: { A: 6, B: 6 } }, { groupUuids: ["A", "B"], uuid: "B", level: 5 });
  assert.deepEqual(per.perActor, { A: 6, B: 5 });
});

test("LUN-10 slotLevelOf", () => {
  assert.equal(slotLevelOf("class-4"), 4);
  assert.equal(slotLevelOf("skill-10"), 10);
  assert.equal(slotLevelOf("xyz"), null);
  assert.equal(slotLevelOf(null), null);
});

test("LUN-11 an old item the step re-pointed to a created item is not deleted with it", () => {
  const e = entry({ undo: { ...entry().undo, grantedBy: { K: { id: "OLD", onDelete: "detach" } } } });
  const v = [...views(), { id: "OLD", name: "Alter Granter", type: "feat", category: "class", level: 1, grantedBy: null, itemGrants: [{ id: "K", onDelete: "detach" }], sourceId: "o" },
    { id: "K", name: "Kind", type: "feat", category: "class", level: 1, grantedBy: { id: "F1", onDelete: "cascade" }, itemGrants: [], sourceId: "k", createdTime: 1 }];
  v[0].itemGrants = [{ id: "K", onDelete: "cascade" }];
  const now = goodNow(); now.itemIds.add("K"); now.itemIds.add("OLD"); now.pointers = { K: "F1" };
  const out = levelUndoVerdict(ctx({ entry: e, views: v, now }));
  assert.ok(!out.deleteIds.includes("K"), "re-pointed child stays");
  assert.deepEqual(out.reasons, []);
});
