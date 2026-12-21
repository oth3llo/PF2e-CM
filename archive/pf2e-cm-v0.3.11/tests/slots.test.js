import { test } from "node:test";
import assert from "node:assert/strict";
import { choiceSlotsForLevel, SLOT_TYPE } from "../scripts/core/slots.js";

// Defaults of the PF2e 8.7.2 class data model.
const standard = {
  ancestryFeatLevels: { value: [1, 5, 9, 13, 17] },
  classFeatLevels: { value: [1, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20] },
  generalFeatLevels: { value: [3, 7, 11, 15, 19] },
  skillFeatLevels: { value: [2, 4, 6, 8, 10, 12, 14, 16, 18, 20] },
  skillIncreaseLevels: { value: [3, 5, 7, 9, 11, 13, 15, 17, 19] },
};
const types = (level, cls = standard) => choiceSlotsForLevel(cls, level).map((s) => s.type);

test("RULE-001 slots for typical levels follow the class lists", () => {
  assert.deepEqual(types(2), [SLOT_TYPE.CLASS_FEAT, SLOT_TYPE.SKILL_FEAT]);
  assert.deepEqual(types(3), [SLOT_TYPE.GENERAL_FEAT, SLOT_TYPE.SKILL_INCREASE]);
  assert.deepEqual(types(5), [SLOT_TYPE.ANCESTRY_FEAT, SLOT_TYPE.SKILL_INCREASE, SLOT_TYPE.ATTRIBUTE_BOOSTS]);
  assert.deepEqual(types(20), [SLOT_TYPE.CLASS_FEAT, SLOT_TYPE.SKILL_FEAT, SLOT_TYPE.ATTRIBUTE_BOOSTS]);
});

test("RULE-001 slot ids match PF2e feat slot ids and boosts carry their count", () => {
  const slots = choiceSlotsForLevel(standard, 10);
  assert.deepEqual(slots.map((s) => s.id), ["class-10", "skill-10", "boosts-10"]);
  assert.equal(slots.find((s) => s.type === SLOT_TYPE.ATTRIBUTE_BOOSTS).count, 4);
});

test("RULE-001 class with different lists (e.g. extra skill increases) is read, not assumed", () => {
  const rogueLike = { ...standard, skillFeatLevels: { value: [1, 2, 3, 4] }, skillIncreaseLevels: [2, 3] };
  assert.deepEqual(types(2, rogueLike), [SLOT_TYPE.CLASS_FEAT, SLOT_TYPE.SKILL_FEAT, SLOT_TYPE.SKILL_INCREASE]);
});

test("RULE-001 no class: null instead of guessing; invalid level throws", () => {
  assert.equal(choiceSlotsForLevel(null, 2), null);
  assert.throws(() => choiceSlotsForLevel(standard, 0), RangeError);
  assert.deepEqual(choiceSlotsForLevel({}, 2), []);
});
