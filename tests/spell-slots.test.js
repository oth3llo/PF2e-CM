import { test } from "node:test";
import assert from "node:assert/strict";
import { SORCERER } from "../scripts/core/leveler/classes/sorcerer.js";
import { WIZARD } from "../scripts/core/leveler/classes/wizard.js";
import { FIGHTER } from "../scripts/core/leveler/classes/fighter.js";
import { findSlotEntry, planSlotChange, slotUpdate, slotSnapshot, slotUndoPart, slotRestore, verifySlots, SLOT_REASON } from "../scripts/core/spell-slots.js";

const slots = (o) => Object.fromEntries(Object.entries(o).map(([k, [max, value]]) => [`slot${k}`, { max, value }]));
const entry = (id, preparedType, tradition, s = {}) => ({ id, preparedType, tradition, slots: slots(s) });

test("SLT-01: only the class's own entry counts; focus entries and doubles do not", () => {
  const wizard = entry("w", "prepared", "arcane");
  assert.equal(findSlotEntry([wizard, entry("f", "focus", "arcane")], WIZARD).entry.id, "w");
  assert.equal(findSlotEntry([entry("f", "focus", "arcane")], WIZARD).reason, SLOT_REASON.ENTRY_MISSING);
  assert.equal(findSlotEntry([wizard, entry("w2", "prepared", "arcane")], WIZARD).reason, SLOT_REASON.ENTRY_AMBIGUOUS);
  assert.equal(findSlotEntry([entry("w3", "prepared", "divine")], WIZARD).reason, SLOT_REASON.ENTRY_MISSING, "wrong tradition");
  assert.equal(findSlotEntry([wizard], FIGHTER).reason, SLOT_REASON.NO_CLASS);
  assert.equal(findSlotEntry([entry("s", "spontaneous", "primal")], SORCERER).entry.id, "s", "bloodline: any tradition");
});

test("SLT-02: a new rank is written as table difference, value follows max", () => {
  // wizard 2 -> 3: rank 1 stays 3, rank 2 appears (0 -> 2)
  const plan = planSlotChange({ classDef: WIZARD, level: 3, entries: [entry("w", "prepared", "arcane", { 1: [3, 1], 2: [0, 0] })] });
  assert.equal(plan.entryId, "w");
  assert.deepEqual(plan.writes.map((w) => [w.key, w.before.max, w.after.max, w.after.value]), [["slot2", 0, 2, 2]]);
  assert.deepEqual(slotUpdate("w", plan.writes), { _id: "w", "system.slots.slot2.max": 2, "system.slots.slot2.value": 2 });
});

test("SLT-03: spent slots are not refilled", () => {
  // sorcerer 3 -> 4: rank 2 3 -> 4
  const plan = planSlotChange({ classDef: SORCERER, level: 4, entries: [entry("s", "spontaneous", "arcane", { 1: [4, 4], 2: [3, 1] })] });
  assert.deepEqual(plan.writes.map((w) => [w.key, w.after.max, w.after.value]), [["slot2", 4, 2]]);
});

test("SLT-04: a hand-set slot count leaves the whole slot part out", () => {
  // wizard 2 -> 3, but the sheet holds rank 2 = 1 (table before: 0)
  const plan = planSlotChange({ classDef: WIZARD, level: 3, entries: [entry("w", "prepared", "arcane", { 1: [3, 3], 2: [1, 1] })] });
  assert.equal(plan.skip, SLOT_REASON.DEVIATES);
  assert.deepEqual(plan.ranks, [2]);
});

test("SLT-05: unchanged ranks are never touched, a deviation there is only a warning", () => {
  const plan = planSlotChange({ classDef: WIZARD, level: 3, entries: [entry("w", "prepared", "arcane", { 1: [2, 2], 2: [0, 0] })] });
  assert.deepEqual(plan.writes.map((w) => w.key), ["slot2"]);
  assert.deepEqual(plan.warnings, [{ rank: 1, code: "slot-deviates" }]);
});

test("SLT-06: a level without table change, a level 1 and a class without entry need no entry", () => {
  const flat = { slug: "x", spellcasting: { type: "prepared", tradition: "arcane", slots: { 1: { cantrips: 5, 1: 2 }, 2: { cantrips: 5, 1: 2 } } } };
  assert.deepEqual(planSlotChange({ classDef: flat, level: 2, entries: [] }).writes, []);
  assert.deepEqual(planSlotChange({ classDef: SORCERER, level: 1, entries: [] }).writes, []);
  assert.equal(planSlotChange({ classDef: SORCERER, level: 3, entries: [] }).skip, SLOT_REASON.ENTRY_MISSING);
  assert.equal(planSlotChange({ classDef: FIGHTER, level: 3, entries: [] }).skip, SLOT_REASON.NO_CLASS);
});

test("SLT-07: shrinking tables (bounded casting) lower max and cap value", () => {
  const bounded = { slug: "magus", spellcasting: { type: "prepared", tradition: "arcane", slots: { 4: { cantrips: 5, 1: 2, 2: 2 }, 5: { cantrips: 5, 2: 2, 3: 2 } } } };
  const plan = planSlotChange({ classDef: bounded, level: 5, entries: [entry("m", "prepared", "arcane", { 1: [2, 2], 2: [2, 2], 3: [0, 0] })] });
  assert.deepEqual(plan.writes.map((w) => [w.key, w.after.max, w.after.value]), [["slot1", 0, 0], ["slot3", 2, 2]]);
});

test("SLT-08: snapshot, undo part and restore carry the old values", () => {
  const plan = planSlotChange({ classDef: SORCERER, level: 4, entries: [entry("s", "spontaneous", "arcane", { 1: [4, 4], 2: [3, 1] })] });
  assert.deepEqual(slotSnapshot("s", plan.writes), { entryId: "s", before: { slot2: { max: 3, value: 1 } } });
  assert.deepEqual(slotUndoPart("s", plan.writes), { v: 1, entryId: "s", before: { slot2: { max: 3, value: 1 } }, after: { slot2: { max: 4 } } });
  assert.deepEqual(slotRestore(slotSnapshot("s", plan.writes)), { _id: "s", "system.slots.slot2.max": 3, "system.slots.slot2.value": 1 });
  assert.equal(slotRestore({ entryId: "s", before: {} }), null);
});

test("SLT-09: verification finds a wrong value, a changed other rank and a changed entry", () => {
  const before = entry("s", "spontaneous", "arcane", { 1: [4, 4], 2: [3, 1] });
  const plan = planSlotChange({ classDef: SORCERER, level: 4, entries: [before] });
  const good = entry("s", "spontaneous", "arcane", { 1: [4, 4], 2: [4, 2] });
  assert.equal(verifySlots({ classDef: SORCERER, entryId: "s", writes: plan.writes, entries: [good], allBefore: before.slots }).ok, true);
  const wrong = entry("s", "spontaneous", "arcane", { 1: [4, 3], 2: [4, 1] });
  assert.deepEqual(verifySlots({ classDef: SORCERER, entryId: "s", writes: plan.writes, entries: [wrong], allBefore: before.slots }).problems.sort(), ["slot1-changed", "slot2-value"]);
  assert.equal(verifySlots({ classDef: SORCERER, entryId: "s", writes: plan.writes, entries: [], allBefore: before.slots }).problems[0], SLOT_REASON.ENTRY_MISSING);
});
