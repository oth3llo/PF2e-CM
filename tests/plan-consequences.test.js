import { test, before } from "node:test";
import assert from "node:assert/strict";
import { ClassRegistry } from "../scripts/core/leveler/classes/registry.js";
import { ALCHEMIST } from "../scripts/core/leveler/classes/alchemist.js";
import { setRuntimeRoot } from "../scripts/core/leveler/context.js";
import { levelChoices, applyChoice, storedFeat } from "../scripts/core/level-choices.js";
import { planChange, needsConfirmation } from "../scripts/core/plan-consequences.js";

before(() => {
  ClassRegistry.clear();
  ClassRegistry.register(ALCHEMIST);
  setRuntimeRoot({ game: { user: { isGM: false }, i18n: { localize: (k) => k, format: (k) => k } } });
});

const SKILLS = ["acrobatics", "arcana", "athletics", "crafting", "deception", "diplomacy", "intimidation", "medicine",
  "nature", "occultism", "performance", "religion", "society", "stealth", "survival", "thievery"];

function mockActor(level, skillRanks = {}, { intMod = 0 } = {}) {
  return {
    type: "character",
    system: {
      details: { level: { value: level } },
      build: { attributes: { boosts: { 1: [], 5: [], 10: [], 15: [], 20: [] }, flaws: { ancestry: [] } } },
      abilities: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((a) => [a, { mod: a === "int" ? intMod : 0 }])),
      skills: Object.fromEntries(SKILLS.map((s) => [s, { rank: skillRanks[s] ?? 0, value: skillRanks[s] ?? 0 }])),
    },
    class: { name: "Alchemist", slug: "alchemist", system: {} },
    ancestry: { name: "Human", slug: "human" },
    heritage: { name: "Versatile Heritage", slug: "versatile-heritage" },
    items: [],
    skills: {},
    getFlag: () => undefined,
  };
}

function feat(name, level, traits, prerequisites = []) {
  const slug = name.toLowerCase().replace(/\s+/g, "-");
  return {
    uuid: `Compendium.test.feats.Item.${slug}`,
    name,
    slug,
    system: { slug, level: { value: level }, traits: { value: traits, rarity: "common" }, prerequisites: { value: prerequisites.map((value) => ({ value })) } },
  };
}

const plan = (levels) => ({ version: 1, classSlug: "alchemist", dualClassSlug: null, apparitions: [], levels });
const choice = (level, type) => levelChoices(ALCHEMIST, level).find((c) => c.type === type);

// Actor level 2, athletics trained. Level 3: athletics to expert; level 4: skill feat needing expert athletics;
// level 7: athletics to master.
function athleticsPlan() {
  const l3 = applyChoice({}, choice(3, "skillIncrease"), "athletics", { rank: 1 });
  const l4 = applyChoice({}, choice(4, "skillFeat"), feat("Expert Climber", 4, ["general", "skill"], ["expert in Athletics"]));
  const l7 = applyChoice({}, choice(7, "skillIncrease"), "athletics", { rank: 2 });
  return plan({ 3: l3, 4: l4, 7: l7 });
}

test("PLAN-006: removing an earlier skill increase clears the feat and the later increase built on it", () => {
  const actor = mockActor(2, { athletics: 1 });
  const levelerPlan = athleticsPlan();
  const c = levelChoices(ALCHEMIST, 3, levelerPlan.levels[3]).find((x) => x.type === "skillIncrease");
  const decisions = applyChoice(levelerPlan.levels[3], c, null);
  const change = planChange({ actor, classDef: ALCHEMIST, levelerPlan, actualLevel: 2, level: 3, choiceId: c.id, decisions });
  assert.deepEqual(change.cleared.map((x) => [x.level, x.type]), [[4, "skillFeat"], [7, "skillIncrease"]]);
  assert.equal(change.cleared[0].what.name, "Expert Climber");
  assert.deepEqual(change.levels[4].skillFeats, []);
  assert.deepEqual(change.levels[7].skillIncreases, []);
  assert.equal(change.previous.skill, "athletics");
  assert.equal(change.next, null);
  assert.equal(needsConfirmation(change), true);
});

test("PLAN-006: a change without consequences clears nothing and keeps later levels untouched", () => {
  const actor = mockActor(2, { athletics: 1 });
  const levelerPlan = athleticsPlan();
  const c = levelChoices(ALCHEMIST, 4, levelerPlan.levels[4]).find((x) => x.type === "skillFeat");
  const decisions = applyChoice(levelerPlan.levels[4], c, feat("Other Feat", 2, ["general", "skill"]));
  const change = planChange({ actor, classDef: ALCHEMIST, levelerPlan, actualLevel: 2, level: 4, choiceId: c.id, decisions });
  assert.deepEqual(change.cleared, []);
  assert.deepEqual(Object.keys(change.levels), ["4"]);
  assert.equal(needsConfirmation(change), true, "replacing a chosen feat still asks");
});

test("PLAN-006: a first pick without consequences needs no confirmation", () => {
  const actor = mockActor(2, { athletics: 1 });
  const c = choice(4, "classFeat");
  const decisions = applyChoice({}, c, feat("Some Class Feat", 4, ["alchemist"]));
  const change = planChange({ actor, classDef: ALCHEMIST, levelerPlan: plan({}), actualLevel: 2, level: 4, choiceId: c.id, decisions });
  assert.equal(needsConfirmation(change), false);
});

test("PLAN-006: adding an increase on an earlier level clears a later increase of the same skill", () => {
  const actor = mockActor(2, { athletics: 1 });
  const l5 = applyChoice({}, choice(5, "skillIncrease"), "athletics", { rank: 1 });
  const levelerPlan = plan({ 5: l5 });
  const c = choice(3, "skillIncrease");
  const decisions = applyChoice({}, c, "athletics", { rank: 1 });
  const change = planChange({ actor, classDef: ALCHEMIST, levelerPlan, actualLevel: 2, level: 3, choiceId: c.id, decisions });
  assert.deepEqual(change.cleared.map((x) => [x.level, x.what.skill]), [[5, "athletics"]]);
  assert.equal(needsConfirmation(change), true, "a first pick with consequences asks");
});

test("PLAN-006: dropping the Intelligence boost reports the bonus skill and language as cleared on the same level", () => {
  const actor = mockActor(4, {}, { intMod: 1 });
  const boosts = choice(5, "abilityBoosts");
  const withInt = applyChoice(applyChoice({}, boosts, ["int", "dex", "con", "wis"]), boosts, { intBonusSkills: ["society"], intBonusLanguages: ["draconic"] });
  const levelerPlan = plan({ 5: withInt });
  const decisions = applyChoice(withInt, boosts, ["str", "dex", "con", "wis"]);
  const change = planChange({ actor, classDef: ALCHEMIST, levelerPlan, actualLevel: 4, level: 5, choiceId: boosts.id, decisions });
  assert.equal(change.cleared.length, 1);
  assert.deepEqual(change.cleared[0].what, { kind: "intBonus", skills: ["society"], languages: ["draconic"] });
  assert.equal(change.cleared[0].level, 5);
});

test("PLAN-006: cleared feat on a later level drops its stored entry only", () => {
  const actor = mockActor(2, { athletics: 1 });
  const levelerPlan = athleticsPlan();
  const keep = storedFeat(feat("Keeper", 4, ["alchemist"]));
  levelerPlan.levels[4].classFeats = [keep];
  const c = levelChoices(ALCHEMIST, 3, levelerPlan.levels[3]).find((x) => x.type === "skillIncrease");
  const change = planChange({ actor, classDef: ALCHEMIST, levelerPlan, actualLevel: 2, level: 3, choiceId: c.id, decisions: applyChoice(levelerPlan.levels[3], c, null) });
  assert.equal(change.levels[4].classFeats[0].name, "Keeper");
  assert.equal(levelerPlan.levels[4].skillFeats.length, 1, "input plan is not mutated");
});

test("PLAN-006: a choice that was impossible before the change is not listed as its consequence", () => {
  // The sheet already has athletics at expert, so the level 3 increase to expert no longer fits.
  const actor = mockActor(2, { athletics: 2 });
  const levelerPlan = plan({ 3: applyChoice({}, choice(3, "skillIncrease"), "athletics", { rank: 1 }) });
  const c = choice(4, "classFeat");
  const change = planChange({ actor, classDef: ALCHEMIST, levelerPlan, actualLevel: 2, level: 3, choiceId: "ancestryFeat", decisions: levelerPlan.levels[3] });
  assert.deepEqual(change.cleared, []);
  const later = planChange({ actor, classDef: ALCHEMIST, levelerPlan, actualLevel: 2, level: 4, choiceId: c.id, decisions: applyChoice({}, c, feat("X", 4, ["alchemist"])) });
  assert.deepEqual(later.cleared, []);
});

test("PLAN-006: an earlier change that trains the Intelligence bonus skill drops it on the later level", () => {
  const actor = mockActor(4, {}, { intMod: 1 });
  const boosts = choice(10, "abilityBoosts");
  const l10 = applyChoice(applyChoice({}, boosts, ["int", "dex", "con", "wis"]), boosts, { intBonusSkills: ["society"], intBonusLanguages: ["draconic"] });
  const levelerPlan = plan({ 10: l10 });
  const inc = choice(5, "skillIncrease");
  const change = planChange({ actor, classDef: ALCHEMIST, levelerPlan, actualLevel: 4, level: 5, choiceId: inc.id, decisions: applyChoice({}, inc, "society", { rank: 0 }) });
  const intBonus = change.cleared.find((x) => x.what.kind === "intBonus");
  assert.equal(intBonus?.level, 10);
  assert.deepEqual(intBonus.what.skills, ["society"]);
  assert.deepEqual(change.levels[10].intBonusSkills, []);
  assert.deepEqual(change.levels[10].intBonusLanguages, ["draconic"], "the language still fits");
  assert.deepEqual(levelerPlan.levels[10].intBonusSkills, ["society"], "input plan is not mutated");
});
