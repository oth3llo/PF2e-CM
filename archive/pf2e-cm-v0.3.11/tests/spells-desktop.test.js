import { test, before } from "node:test";
import assert from "node:assert/strict";
import { emptyPlan, setDecisions, validatedThroughLevel } from "../scripts/core/plan.js";
import { validateWithLeveler } from "../scripts/core/plan-leveler.js";
import { ClassRegistry } from "../scripts/core/leveler/classes/registry.js";
import { WIZARD } from "../scripts/core/leveler/classes/wizard.js";
import { createPlan, setLevelFeat } from "../scripts/core/leveler/plan/plan-model.js";

// Jules, 16.12.2026: spellcasting classes commit their level; spells are chosen on the desktop afterwards.

before(() => {
  ClassRegistry.clear();
  ClassRegistry.register(WIZARD);
});

const feat = (slug) => ({ uuid: `Compendium.test.${slug}`, name: slug, slug });
const SKILLS = ["acrobatics", "arcana", "athletics", "crafting", "deception", "diplomacy", "intimidation", "medicine",
  "nature", "occultism", "performance", "religion", "society", "stealth", "survival", "thievery"];

function wizardActor(level) {
  return {
    type: "character",
    system: {
      details: { level: { value: level } },
      build: { attributes: { boosts: { 1: [], 5: [], 10: [], 15: [], 20: [] }, flaws: { ancestry: [] } } },
      abilities: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((a) => [a, { mod: 0 }])),
      skills: Object.fromEntries(SKILLS.map((s) => [s, { rank: s === "arcana" ? 1 : 0, value: 0 }])),
    },
    class: { name: "Wizard", slug: "wizard", system: {} },
    ancestry: { name: "Human", slug: "human" },
    heritage: { name: "Versatile Heritage", slug: "versatile-heritage" },
    items: [],
    skills: {},
    getFlag: () => undefined,
  };
}

function wizardLevel2() {
  const lp = createPlan("wizard");
  setLevelFeat(lp, 2, "classFeats", feat("class-2"));
  setLevelFeat(lp, 2, "skillFeats", feat("skill-2"));
  return structuredClone(lp.levels[2]);
}

test("PLAN-SPELLS-01: wizard level 2 with feats but no spells is valid; spells are left for the desktop", () => {
  const plan = setDecisions(emptyPlan(1), 1, 2, wizardLevel2());
  const result = validateWithLeveler(plan, 1, { classSlug: "wizard", actor: wizardActor(1) });
  assert.equal(result.plan.levels["2"].state, "valid");
  assert.equal(validatedThroughLevel(result.plan, 1), 2);
  assert.deepEqual(result.spellsOnDesktop, [2]);
  assert.match(result.validation.levelResults[2].deferredSpells[0].message, /spellbook spell/);
});

test("PLAN-SPELLS-02: missing feats still keep the level incomplete; deferSpells false restores Leveler's check", () => {
  const lp = createPlan("wizard");
  setLevelFeat(lp, 2, "classFeats", feat("class-2"));
  const missingFeat = setDecisions(emptyPlan(1), 1, 2, structuredClone(lp.levels[2]));
  assert.equal(validateWithLeveler(missingFeat, 1, { classSlug: "wizard", actor: wizardActor(1) }).plan.levels["2"].state, "incomplete");
  const plan = setDecisions(emptyPlan(1), 1, 2, wizardLevel2());
  const strict = validateWithLeveler(plan, 1, { classSlug: "wizard", actor: wizardActor(1), options: { deferSpells: false } });
  assert.equal(strict.plan.levels["2"].state, "incomplete");
  assert.deepEqual(strict.spellsOnDesktop, []);
});
