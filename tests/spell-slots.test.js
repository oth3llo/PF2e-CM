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

test("SLT-02: a new rank is raised to the table, value follows max", () => {
  // wizard 2 -> 3: rank 1 stays 3, rank 2 appears (0 -> 2)
  const plan = planSlotChange({ classDef: WIZARD, level: 3, entries: [entry("w", "prepared", "arcane", { 1: [3, 1], 2: [0, 0] })] });
  assert.equal(plan.entryId, "w");
  assert.deepEqual(plan.writes.map((w) => [w.key, w.kind, w.before.max, w.after.max, w.after.value]), [["slot2", "step", 0, 2, 2]]);
  assert.deepEqual(slotUpdate("w", plan.writes), { _id: "w", "system.slots.slot2.max": 2, "system.slots.slot2.value": 2 });
});

test("SLT-03: spent slots are not refilled", () => {
  // sorcerer 3 -> 4: rank 2 3 -> 4
  const plan = planSlotChange({ classDef: SORCERER, level: 4, entries: [entry("s", "spontaneous", "arcane", { 1: [4, 4], 2: [3, 1] })] });
  assert.deepEqual(plan.writes.map((w) => [w.key, w.after.max, w.after.value]), [["slot2", 4, 2]]);
});

test("SLT-04: a sheet below the table is raised to the table (catch-up), also in ranks that do not change", () => {
  // the test world's wizard: level 2, rank 1 max 2 (table level 2: 3); sync 2 -> 3 raises rank 1 and adds rank 2
  const plan = planSlotChange({ classDef: WIZARD, level: 3, entries: [entry("w", "prepared", "arcane", { 1: [2, 2], 2: [0, 0] })] });
  assert.deepEqual(plan.writes.map((w) => [w.key, w.kind, w.before.max, w.after.max, w.after.value]), [["slot1", "catchup", 2, 3, 3], ["slot2", "step", 0, 2, 2]]);
});

test("SLT-05: a sheet above the table is never lowered, only reported", () => {
  const plan = planSlotChange({ classDef: WIZARD, level: 3, entries: [entry("w", "prepared", "arcane", { 1: [4, 4], 2: [0, 0] })] });
  assert.deepEqual(plan.writes.map((w) => w.key), ["slot2"]);
  assert.deepEqual(plan.warnings, [{ rank: 1, code: "slot-above", max: 4, table: 3 }]);
});

test("SLT-06: untrusted classes, blocking feats, flexible entries and entries that do not fit write nothing", () => {
  const flat = { slug: "wizard", spellcasting: { type: "prepared", tradition: "arcane", slots: { 1: { cantrips: 5, 1: 2 }, 2: { cantrips: 5, 1: 2 } } } };
  assert.deepEqual(planSlotChange({ classDef: flat, level: 2, entries: [entry("w", "prepared", "arcane", { 1: [2, 2] })] }).writes, [], "sheet on the table");
  assert.deepEqual(planSlotChange({ classDef: SORCERER, level: 1, entries: [] }).writes, []);
  assert.equal(planSlotChange({ classDef: SORCERER, level: 3, entries: [] }).skip, SLOT_REASON.ENTRY_MISSING);
  assert.equal(planSlotChange({ classDef: FIGHTER, level: 3, entries: [] }).skip, SLOT_REASON.NO_CLASS);
  const magus = { slug: "magus", spellcasting: { type: "prepared", tradition: "arcane", slots: { 4: { 1: 2 }, 5: { 2: 2 } } } };
  assert.equal(planSlotChange({ classDef: magus, level: 5, entries: [entry("m", "prepared", "arcane")] }).skip, SLOT_REASON.UNTRUSTED);
  const s = [entry("s", "spontaneous", "arcane", { 1: [4, 4], 2: [3, 3] })];
  assert.equal(planSlotChange({ classDef: SORCERER, level: 4, entries: s, featSlugs: ["wellspring-magic"] }).skip, SLOT_REASON.BLOCKED);
  assert.equal(planSlotChange({ classDef: SORCERER, level: 4, entries: [{ ...s[0], flexible: true }] }).skip, SLOT_REASON.FLEXIBLE);
});

test("SLT-07: a sheet far below the table (more than two ranks) is a sign of a wrong table: nothing is written", () => {
  const plan = planSlotChange({ classDef: SORCERER, level: 7, entries: [entry("s", "spontaneous", "arcane", { 1: [1, 1], 2: [1, 1], 3: [1, 1], 4: [0, 0] })] });
  assert.equal(plan.skip, SLOT_REASON.DEVIATES);
});

test("SLT-08: snapshot, undo part and restore carry the old values", () => {
  const plan = planSlotChange({ classDef: SORCERER, level: 4, entries: [entry("s", "spontaneous", "arcane", { 1: [4, 4], 2: [3, 1] })] });
  assert.deepEqual(slotSnapshot("s", plan.writes), { entryId: "s", before: { slot2: { max: 3, value: 1 } } });
  assert.deepEqual(slotUndoPart("s", plan.writes), { v: 1, entryId: "s", before: { slot2: { max: 3, value: 1 } }, after: { slot2: { max: 4, kind: "step" } } });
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
