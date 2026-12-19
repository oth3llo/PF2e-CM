import { test, before } from "node:test";
import assert from "node:assert/strict";
import { ClassRegistry } from "../scripts/core/leveler/classes/registry.js";
import { SORCERER } from "../scripts/core/leveler/classes/sorcerer.js";
import { WIZARD } from "../scripts/core/leveler/classes/wizard.js";
import { FIGHTER } from "../scripts/core/leveler/classes/fighter.js";
import { DRUID } from "../scripts/core/leveler/classes/druid.js";
import { createPlan, addLevelSpell } from "../scripts/core/leveler/plan/plan-model.js";
import { getSpellSelectionNeeds, validateLevel } from "../scripts/core/leveler/plan/plan-validator.js";

before(() => {
  ClassRegistry.clear();
  for (const c of [SORCERER, WIZARD, FIGHTER, DRUID]) ClassRegistry.register(c);
});

const kinds = (needs) => needs.map((n) => `${n.kind}:${n.planned}/${n.required}`);

test("SPL-01: classes without spell choices at level-up report null", () => {
  assert.equal(getSpellSelectionNeeds({}, 3, FIGHTER), null);
  assert.equal(getSpellSelectionNeeds({}, 3, DRUID), null, "prepared without spellbook picks nothing");
});

test("SPL-02: sorcerer gaining a new slot needs one repertoire spell, a planned one closes the need", () => {
  const plan = createPlan("sorcerer");
  const open = getSpellSelectionNeeds(plan.levels[4] ?? {}, 4, SORCERER, null, plan);
  assert.equal(open[0].kind, "repertoire");
  assert.equal(open[0].required, 1);
  assert.equal(open[0].missing, 1);
  addLevelSpell(plan, 4, { uuid: "Compendium.pf2e.spells-srd.Item.x", name: "X", rank: 2 });
  const done = getSpellSelectionNeeds(plan.levels[4], 4, SORCERER, null, plan);
  assert.equal(done[0].missing, 0);
});

test("SPL-03: wizard needs two spellbook spells per level", () => {
  const plan = createPlan("wizard");
  const needs = getSpellSelectionNeeds(plan.levels[2] ?? {}, 2, WIZARD, null, plan);
  assert.deepEqual(kinds(needs).slice(0, 1), ["spellbook:0/2"]);
  addLevelSpell(plan, 2, { uuid: "a", name: "A", rank: 1 });
  addLevelSpell(plan, 2, { uuid: "b", name: "B", rank: 1 });
  assert.ok(getSpellSelectionNeeds(plan.levels[2], 2, WIZARD, null, plan).every((n) => n.missing === 0));
});

test("SPL-04: the validator message still comes from the first open need", () => {
  const plan = createPlan("sorcerer");
  const result = validateLevel(plan, SORCERER, 4);
  assert.ok(result.issues.some((i) => i.message === "1 spell(s) not yet selected"));
});

test("SPL-05: spellNeedsByLevel lists only levels above the actor's with spell choices", async () => {
  const { spellNeedsByLevel } = await import("../scripts/core/plan-leveler.js");
  const plan = createPlan("sorcerer");
  const byLevel = spellNeedsByLevel(plan, 3);
  assert.ok(!byLevel[3], "level 3 is already reached");
  assert.equal(byLevel[4][0].kind, "repertoire");
  addLevelSpell(plan, 4, { uuid: "u", name: "U", rank: 2 });
  assert.equal(spellNeedsByLevel(plan, 3)[4][0].planned, 1);
  assert.deepEqual(spellNeedsByLevel(createPlan("fighter"), 3), {});
});
