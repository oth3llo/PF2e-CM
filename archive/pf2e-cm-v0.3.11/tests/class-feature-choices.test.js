import { test } from "node:test";
import assert from "node:assert/strict";
import { classFeatureChoice, storedClassFeature, withClassFeatureChoice, CLASS_FEATURE_KEY } from "../scripts/core/class-feature-choices.js";
import { classifyChoiceRules } from "../scripts/core/feat-choices.js";
import { levelBlocker, firstBlockedLevel } from "../scripts/core/sync-preview.js";

const pick = classifyChoiceRules([{ key: "ChoiceSet", flag: "fighterWeaponMastery", choices: "weaponGroups" }]);
const desktop = classifyChoiceRules([{ key: "ChoiceSet", choices: { ownedItems: true, types: ["weapon"] } }]);
const entry = { uuid: "U", name: "Fighter Weapon Mastery" };
const chosen = storedClassFeature(entry, { 0: { flag: "fighterWeaponMastery", value: "sword", label: "Schwerter" } });

test("K1-C-01 an unplanned class feature with a choice is an open, supported choice", () => {
  const c = classFeatureChoice({ ...entry, classification: pick });
  assert.deepEqual([c.id, c.type, c.supported, c.optional, c.selection, c.label, c.featUuid], ["classFeature:U", "classFeature", true, false, null, "Fighter Weapon Mastery", "U"]);
});

test("K1-C-02 with its choices stored the choice is set; a stored entry missing a choice is marked missing", () => {
  const done = classFeatureChoice({ ...entry, classification: pick, stored: chosen });
  assert.equal(done.choiceMissing, undefined);
  assert.equal(done.selection.choices.fighterWeaponMastery, "sword");
  const partial = classFeatureChoice({ ...entry, classification: pick, stored: storedClassFeature(entry, {}) });
  assert.equal(partial.choiceMissing, true);
});

test("K1-C-03 a desktop-only feature is not supported (PF2e asks the GM) and never blocks the level", () => {
  const c = classFeatureChoice({ ...entry, classification: desktop });
  assert.equal(c.supported, false);
  assert.equal(levelBlocker({ state: "valid", choices: [c] }), null);
});

test("K1-C-04 an open class feature choice blocks its level with level-incomplete; the sync stops below it", () => {
  const open = classFeatureChoice({ ...entry, classification: pick });
  const blocker = levelBlocker({ state: "valid", choices: [open] });
  assert.equal(blocker.code, "level-incomplete");
  assert.deepEqual(blocker.choices.map((c) => c.label), ["Fighter Weapon Mastery"]);
  const levels = [{ level: 5, state: "valid", choices: [open] }];
  assert.equal(firstBlockedLevel(levels, 4, 5).level, 5);
  const set = classFeatureChoice({ ...entry, classification: pick, stored: chosen });
  assert.equal(firstBlockedLevel([{ level: 5, state: "valid", choices: [set] }], 4, 5), null);
});

test("K1-C-05 withClassFeatureChoice sets, replaces and removes an entry without touching the input or other keys", () => {
  const base = { classFeats: [{ uuid: "x" }] };
  const a = withClassFeatureChoice(base, "U", chosen);
  assert.deepEqual(base, { classFeats: [{ uuid: "x" }] });
  assert.equal(a.classFeats.length, 1);
  assert.equal(a[CLASS_FEATURE_KEY].U.choices.fighterWeaponMastery, "sword");
  const b = withClassFeatureChoice(a, "U", null);
  assert.equal(CLASS_FEATURE_KEY in b, false);
  assert.equal(b.classFeats.length, 1);
});
