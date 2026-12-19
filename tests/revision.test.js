import { test } from "node:test";
import assert from "node:assert/strict";
import { deletionPlan, scanRevision } from "../scripts/core/revision-scan.js";
import { verifyRevision, verifyRestored, revisedEntry } from "../scripts/core/revision-txn.js";
import { ledgerCovers, ranksAfterLevel, ledgerDrift, revisionVerdict } from "../scripts/core/revision-verdict.js";

const item = (id, extra = {}) => ({ id, name: id, type: "feat", sourceId: `C.${id}`, grantedBy: null, itemGrants: [], reevaluate: false, selections: [], ...extra });
const link = (parent, child, onDelete = "cascade", granterSide = "detach") => {
  parent.itemGrants.push({ id: child.id, onDelete: granterSide });
  child.grantedBy = { id: parent.id, onDelete };
};

test("REV-03 deletionPlan: grantees with cascade go, detach children stay and are named", () => {
  const a = item("a"), b = item("b"), c = item("c");
  link(a, b, "cascade");
  link(a, c, "detach");
  const plan = deletionPlan([a, b, c], ["a"]);
  assert.deepEqual(plan.deleteIds.sort(), ["a", "b"]);
  assert.deepEqual(plan.detached, ["c"]);
  assert.deepEqual(plan.restricted, []);
});

test("REV-03 deletionPlan: cascade runs over several steps and upwards from a deleted grantee", () => {
  const a = item("a"), b = item("b"), c = item("c");
  link(a, b, "cascade");
  link(b, c, "cascade");
  assert.deepEqual(deletionPlan([a, b, c], ["a"]).deleteIds.sort(), ["a", "b", "c"]);
  // the granter's entry says the granter goes when this grantee goes
  const g = item("g"), k = item("k");
  link(g, k, "detach", "cascade");
  assert.deepEqual(deletionPlan([g, k], ["k"]).deleteIds.sort(), ["g", "k"]);
});

test("REV-04 restrict: PF2e would keep the item, so the scan reports it and refuses", () => {
  const a = item("a"), b = item("b");
  link(a, b, "restrict");
  const plan = deletionPlan([a, b], ["a"]);
  assert.equal(plan.restricted.length, 1);
  assert.equal(plan.deleteIds.includes("a"), false);
  const scan = scanRevision({ items: [a, b], targetIds: ["a"] });
  assert.equal(scan.ok, false);
  assert.equal(scan.findings[0].code, "restrict");
  // not restricted when the restricting item is deleted too
  assert.equal(deletionPlan([a, b], ["a", "b"]).restricted.length, 0);
});

test("REV-04 scanRevision: spell cascade, re-evaluating grants and references are findings; a plain swap is clean", () => {
  const dedication = item("d"), entry = item("e", { type: "spellcastingEntry" }), other = item("o", { reevaluate: true }), ref = item("r", { selections: ["C.d"] });
  link(dedication, entry, "cascade");
  const codes = (items, targets, extra = {}) => scanRevision({ items, targetIds: targets, ...extra }).findings.map((f) => f.code).sort();
  assert.deepEqual(codes([dedication, entry], ["d"]), ["spell-cascade"]);
  assert.deepEqual(codes([item("x"), other], ["x"]), ["reevaluate-grant"]);
  assert.deepEqual(codes([dedication, ref], ["d"]), ["referenced"]);
  assert.equal(scanRevision({ items: [item("x"), item("y")], targetIds: ["x"] }).ok, true);
});

test("REV-04 shared grant: allowDuplicate false is re-pointed (info), true leaves a duplicate and is refused", () => {
  const old = item("old"), kid = item("kid", { sourceId: "C.shared" });
  link(old, kid, "cascade");
  const scan = (allowDuplicate) => scanRevision({ items: [old, kid], targetIds: ["old"], newGrants: [{ uuid: "C.shared", allowDuplicate }] });
  assert.equal(scan(false).ok, true);
  assert.deepEqual(scan(false).regrant, ["C.shared"]);
  assert.deepEqual(scan(true).findings.map((f) => f.code), ["duplicate-grant"]);
  assert.deepEqual(scan(undefined).findings.map((f) => f.code), ["duplicate-grant"], "PF2e default is true");
});

const led = (levels) => Object.fromEntries(levels.map((l) => [l, { levelSet: true, feats: [], skillIncreases: [] }]));

test("REV-01 ledgerCovers: every level of the range needs an entry that set the level", () => {
  assert.equal(ledgerCovers(led([3, 4, 5]), 3, 5), true);
  assert.equal(ledgerCovers(led([3, 5]), 3, 5), false);
  assert.equal(ledgerCovers({ 3: { levelSet: false } }, 3, 3), false);
  assert.equal(ledgerCovers({}, 6, 5), true, "empty range");
});

test("REV-02 ranksAfterLevel: today's ranks minus the later increases; null with a gap", () => {
  const ledgerLevels = led([3, 4, 5]);
  ledgerLevels[3].skillIncreases = [{ skill: "athletics", toRank: 2 }];
  ledgerLevels[5].skillIncreases = [{ skill: "athletics", toRank: 3 }, { skill: "stealth", toRank: 1 }];
  const currentRanks = { athletics: 3, stealth: 1, arcana: 0 };
  assert.deepEqual(ranksAfterLevel({ currentRanks, ledgerLevels, level: 5, actualLevel: 5 }), currentRanks);
  assert.deepEqual(ranksAfterLevel({ currentRanks, ledgerLevels, level: 4, actualLevel: 5 }), { athletics: 2, stealth: 0, arcana: 0 });
  assert.deepEqual(ranksAfterLevel({ currentRanks, ledgerLevels, level: 2, actualLevel: 5 }), { athletics: 1, stealth: 0, arcana: 0 });
  assert.equal(ranksAfterLevel({ currentRanks, ledgerLevels: led([4, 5]), level: 2, actualLevel: 5 }), null);
});

test("REV-05 ledgerDrift: a recorded feat whose item is gone and a rank below the ledger", () => {
  const ledgerLevels = led([4, 5]);
  ledgerLevels[4].feats = [{ itemId: "i1", name: "Power Attack" }];
  ledgerLevels[5].skillIncreases = [{ skill: "athletics", toRank: 3 }];
  const drift = ledgerDrift({ ledgerLevels, from: 4, to: 5, itemIds: new Set(), currentRanks: { athletics: 2 } });
  assert.deepEqual(drift.map((d) => d.what).sort(), ["item-missing", "rank-below-ledger"]);
  assert.deepEqual(ledgerDrift({ ledgerLevels, from: 4, to: 5, itemIds: new Set(["i1"]), currentRanks: { athletics: 3 } }), []);
});

test("REV-01 revisionVerdict: clean swap passes; gap, variant, marker, drift, scan findings and unsupported kinds refuse", () => {
  const base = { actualLevel: 5, ledgerLevels: led([2, 3, 4, 5]), itemIds: new Set(), currentRanks: {} };
  const swap = { kind: "featSwap", level: 3, rankDependent: true };
  assert.deepEqual(revisionVerdict(swap, base), { ok: true, reasons: [] });
  const codes = (change, ctx) => revisionVerdict(change, { ...base, ...ctx }).reasons.map((r) => r.code);
  assert.deepEqual(codes(swap, { ledgerLevels: led([4, 5]) }), ["ledger-gap"]);
  assert.deepEqual(codes({ ...swap, rankDependent: false }, { ledgerLevels: led([4, 5]) }), [], "rank independent feats need no ledger");
  assert.deepEqual(codes(swap, { variant: { manualAttributes: true, mythic: false } }), ["unsupported-variant"]);
  assert.deepEqual(codes(swap, { markerOpen: true }), ["marker-open"]);
  assert.deepEqual(codes({ ...swap, kind: "boost" }, {}), ["unsupported-kind"]);
  assert.deepEqual(codes({ ...swap, level: 6 }, {}), ["level-unreached"]);
  assert.deepEqual(codes({ ...swap, level: 1 }, {}), ["level-unreached"]);
  assert.deepEqual(codes(swap, { scan: { findings: [{ code: "restrict", items: ["Diverse Mystery"] }] } }), ["restrict"]);
  const drifted = { ...base, ledgerLevels: led([2, 3, 4, 5]) };
  drifted.ledgerLevels[3].feats = [{ itemId: "gone", name: "X" }];
  assert.deepEqual(revisionVerdict(swap, drifted).reasons.map((r) => r.code), ["drift"]);
});

const marker = (over = {}) => ({ createdItemIds: ["n"], journal: { preIds: ["old", "kid", "x"], preSources: ["C.old", "C.kid", "C.x"], expectedGone: ["old"], deleted: [] }, ...over });
const now = (...ids) => ids.map((id) => ({ id, name: id, sourceId: `C.${id}` }));

test("REV-12 verifyRevision: after RB1 nothing may be lost or new; after RB4 exactly the expected items are gone", () => {
  assert.equal(verifyRevision({ marker: marker(), itemsNow: now("old", "kid", "x", "n"), after: "RB1" }).ok, true);
  assert.deepEqual(verifyRevision({ marker: marker(), itemsNow: now("old", "kid", "n"), after: "RB1" }).reasons.map((r) => r.code), ["item-lost"]);
  assert.deepEqual(verifyRevision({ marker: marker(), itemsNow: now("old", "kid", "x", "n", "extra"), after: "RB1" }).reasons.map((r) => r.code), ["item-unexpected"]);
  assert.equal(verifyRevision({ marker: marker(), itemsNow: now("kid", "x", "n"), after: "RB4" }).ok, true);
  assert.deepEqual(verifyRevision({ marker: marker(), itemsNow: now("old", "kid", "x", "n"), after: "RB4" }).reasons.map((r) => r.code), ["item-not-deleted"]);
  assert.deepEqual(verifyRevision({ marker: marker(), itemsNow: now("kid", "n"), after: "RB4" }).reasons.map((r) => r.code), ["item-lost"]);
});

test("REV-12 verifyRestored: by source id and count, missing and surplus both fail; created items are ignored", () => {
  const m = marker();
  assert.equal(verifyRestored({ marker: m, itemsNow: [...now("old", "kid", "x"), ...now("n")] }).ok, true);
  assert.equal(verifyRestored({ marker: m, itemsNow: [{ id: "q", name: "Renamed", sourceId: "C.old" }, ...now("kid", "x")] }).ok, true, "a different id and name is fine");
  assert.deepEqual(verifyRestored({ marker: m, itemsNow: now("kid", "x") }).missing, ["C.old"]);
  assert.deepEqual(verifyRestored({ marker: m, itemsNow: [...now("old", "kid", "x"), { id: "copy", sourceId: "C.kid" }] }).surplus, ["C.kid"]);
});

test("REV-10 revisedEntry: replaces the feat record, logs the change once", () => {
  const entry = { levelSet: true, feats: [{ itemId: "old", uuid: "C.old" }, { itemId: "z", uuid: "C.z" }] };
  const out = revisedEntry(entry, { oldItemId: "old", newFeat: { uuid: "C.new", key: "classFeats", name: "New" }, newItemId: "n", at: 1, by: "SL" });
  assert.deepEqual(out.feats.map((f) => f.itemId), ["z", "n"]);
  assert.equal(out.revisions.length, 1);
  assert.equal(revisedEntry(out, { oldItemId: "old", newFeat: { uuid: "C.new" }, newItemId: "n", at: 2, by: "SL" }).revisions.length, 1, "idempotent");
  assert.deepEqual(entry.feats.map((f) => f.itemId), ["old", "z"], "input not mutated");
  assert.deepEqual(revisedEntry(entry, { oldItemId: "old", newFeat: null, at: 1, by: "SL" }).feats.map((f) => f.itemId), ["z"]);
});
