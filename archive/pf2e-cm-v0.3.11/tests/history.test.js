import { test, before } from "node:test";
import assert from "node:assert/strict";
import { ClassRegistry } from "../scripts/core/leveler/classes/registry.js";
import { ALCHEMIST } from "../scripts/core/leveler/classes/alchemist.js";
import { committedLevel, featLevel } from "../scripts/core/history.js";

before(() => {
  ClassRegistry.clear();
  ClassRegistry.register(ALCHEMIST);
});

const view = {
  feats: [
    { id: "a", name: "Natural Ambition", location: "ancestry-1", levelTaken: 1 },
    { id: "c", name: "Quick Bomber", location: "class-4", levelTaken: 4 },
    { id: "s", name: "Cat Fall", location: "skill-4", levelTaken: 4 },
    { id: "b", name: "Bonus Feat", location: null, levelTaken: 4 },
    { id: "g", name: "Granted Feat", location: null, levelTaken: 4, granted: true },
  ],
  boosts: { 1: ["str", "dex", "con", "int"], 5: ["str", "dex", "con", "wis"] },
};

test("M1: a reached level shows the feats of its slots and bonus feats, not granted ones", () => {
  const four = committedLevel(ALCHEMIST, 4, view);
  const byType = Object.fromEntries(four.choices.map((c) => [c.type, c.selection?.name ?? null]));
  assert.equal(byType.classFeat, "Quick Bomber");
  assert.equal(byType.skillFeat, "Cat Fall");
  assert.deepEqual(four.extraFeats.map((f) => f.name), ["Bonus Feat"]);
  assert.ok(four.choices.every((c) => c.committed));
});

test("M1: boosts come from the sheet, skill increases have no per-level history", () => {
  const five = committedLevel(ALCHEMIST, 5, view);
  assert.deepEqual(five.choices.find((c) => c.type === "abilityBoosts").selection, ["str", "dex", "con", "wis"]);
  const increase = five.choices.find((c) => c.type === "skillIncrease");
  assert.equal(increase.selection, null);
  assert.equal(increase.unknownHistory, true);
});

test("M1: level 1 lists the creation boosts and the ancestry feat", () => {
  const one = committedLevel(ALCHEMIST, 1, view);
  assert.deepEqual(one.choices[0].selection, ["str", "dex", "con", "int"]);
  assert.equal(one.choices.find((c) => c.type === "ancestryFeat")?.selection?.name, "Natural Ambition");
});

test("M1: feat level comes from the slot, else from the level taken", () => {
  assert.equal(featLevel({ location: "general-3" }), 3);
  assert.equal(featLevel({ location: null, levelTaken: 7 }), 7);
  assert.equal(featLevel({ location: null }), null);
});
