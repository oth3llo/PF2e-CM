import { test, before } from "node:test";
import assert from "node:assert/strict";
import { emptyPlan, setDecisions, frontierLevel, validatedThroughLevel, levelSlots, SLOT } from "../scripts/core/plan.js";
import {
  toLevelerPlan,
  levelStateFromLeveler,
  applyLevelerValidation,
  validateWithLeveler,
  featPrerequisites,
} from "../scripts/core/plan-leveler.js";
import { computeBuildState } from "../scripts/core/leveler/plan/build-state.js";
import { ClassRegistry } from "../scripts/core/leveler/classes/registry.js";
import { ALCHEMIST } from "../scripts/core/leveler/classes/alchemist.js";
import { createPlan, setLevelFeat } from "../scripts/core/leveler/plan/plan-model.js";

before(() => {
  ClassRegistry.clear();
  ClassRegistry.register(ALCHEMIST);
});

const feat = (slug) => ({ uuid: `Compendium.test.${slug}`, name: slug, slug });

/** Leveler level data for an alchemist level, filled or empty. */
function alchemistLevel(level, filled) {
  const lp = createPlan("alchemist");
  if (filled && level === 2) {
    setLevelFeat(lp, 2, "classFeats", feat("class-2"));
    setLevelFeat(lp, 2, "skillFeats", feat("skill-2"));
  }
  return structuredClone(lp.levels[level]);
}

const context = { classSlug: "alchemist" };

const SKILLS = ["acrobatics", "arcana", "athletics", "crafting", "deception", "diplomacy", "intimidation", "medicine",
  "nature", "occultism", "performance", "religion", "society", "stealth", "survival", "thievery"];

/** Minimal PF2e character as Leveler's build state reads it (Leveler tests/setup.js createMockActor). */
function mockActor(level, skillRanks = {}) {
  return {
    type: "character",
    system: {
      details: { level: { value: level } },
      build: { attributes: { boosts: { 1: [], 5: [], 10: [], 15: [], 20: [] }, flaws: { ancestry: [] } } },
      abilities: Object.fromEntries(["str", "dex", "con", "int", "wis", "cha"].map((a) => [a, { mod: 0 }])),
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

/** Alchemist level 4 with a class feat and the given skill feat (actor is level 3). */
function alchemistLevel4(skillFeat) {
  const lp = createPlan("alchemist");
  setLevelFeat(lp, 4, "classFeats", feat("class-4"));
  setLevelFeat(lp, 4, "skillFeats", skillFeat);
  return structuredClone(lp.levels[4]);
}

const quietAllies = (prerequisite) => ({
  uuid: "quiet-allies",
  name: "Quiet Allies",
  slug: "quiet-allies",
  traits: ["general", "skill"],
  system: { prerequisites: { value: [{ value: prerequisite }] } },
});

test("PLAN-001: level 2 complete by Leveler rules opens level 3 (actual level 1)", () => {
  let plan = setDecisions(emptyPlan(1), 1, 2, alchemistLevel(2, true));
  ({ plan } = validateWithLeveler(plan, 1, { ...context, actor: mockActor(1) }));
  assert.equal(plan.levels["2"].state, "valid");
  assert.equal(validatedThroughLevel(plan, 1), 2);
  assert.equal(frontierLevel(plan, 1), 3);
});

test("PLAN-001: level 2 missing a feat stays incomplete and keeps level 3 locked", () => {
  let plan = setDecisions(emptyPlan(1), 1, 2, alchemistLevel(2, false));
  const result = validateWithLeveler(plan, 1, { ...context, actor: mockActor(1) });
  plan = result.plan;
  assert.equal(plan.levels["2"].state, "incomplete");
  assert.equal(result.validation.levelResults[2].status, "incomplete");
  assert.equal(frontierLevel(plan, 1), 2);
  assert.equal(levelSlots(plan, 1)[2].status, SLOT.OPEN, "level 3 can be planned anyway (PLAN-001 geändert 16.12.2026)");
});

test("PLAN-001: unknown class leaves the level unknown, the next level stays locked", () => {
  let plan = setDecisions(emptyPlan(1), 1, 2, alchemistLevel(2, true));
  ({ plan } = validateWithLeveler(plan, 1, { classSlug: "no-such-class" }));
  assert.equal(plan.levels["2"].state, "unknown");
  assert.equal(frontierLevel(plan, 1), 2);
});

test("PLAN-001: Leveler status maps to level state (warning blocks as invalid, missing choice incomplete)", () => {
  assert.equal(levelStateFromLeveler({ status: "complete", issues: [] }), "valid");
  assert.equal(levelStateFromLeveler({ status: "warning", issues: [{ severity: "warning" }] }), "invalid");
  assert.equal(levelStateFromLeveler({ status: "empty", issues: [] }), "valid");
  assert.equal(levelStateFromLeveler({ status: "incomplete", issues: ["No selections made"] }), "incomplete");
  assert.equal(levelStateFromLeveler({ status: "incomplete", issues: [{ severity: "error", message: "x" }] }), "incomplete");
  assert.equal(levelStateFromLeveler(undefined), "unknown");
});

test("PLAN-004: a result computed on older decisions is discarded", () => {
  let plan = setDecisions(emptyPlan(1), 1, 2, alchemistLevel(2, true));
  const oldRevision = plan.levels["2"].revision;
  plan = setDecisions(plan, 1, 2, alchemistLevel(2, false));
  const stale = { levelResults: { 2: { status: "complete", issues: [] } } };
  const next = applyLevelerValidation(plan, 1, stale, { 2: oldRevision });
  assert.equal(next.levels["2"].state, "incomplete");
});

test("PLAN-001: level 2 turning incomplete keeps the frontier at 2 even when level 3 validates", () => {
  let plan = setDecisions(emptyPlan(1), 1, 2, alchemistLevel(2, true));
  plan = applyLevelerValidation(plan, 1, { levelResults: { 2: { status: "complete", issues: [] } } });
  plan = setDecisions(plan, 1, 3, {});
  plan = applyLevelerValidation(plan, 1, {
    levelResults: {
      2: { status: "incomplete", issues: [{ severity: "error", message: "prerequisite" }] },
      3: { status: "complete", issues: [] },
    },
  });
  assert.equal(plan.levels["2"].state, "incomplete");
  assert.equal(plan.levels["3"].state, "valid");
  assert.equal(frontierLevel(plan, 1), 2);
});

test("PLAN-001: toLevelerPlan copies decisions and does not share them", () => {
  const plan = setDecisions(emptyPlan(1), 1, 2, alchemistLevel(2, true));
  const lp = toLevelerPlan(plan, context);
  assert.equal(lp.classSlug, "alchemist");
  assert.deepEqual(Object.keys(lp.levels), ["2"]);
  lp.levels["2"].classFeats.push(feat("extra"));
  assert.equal(plan.levels["2"].decisions.classFeats.length, 1);
  assert.throws(() => toLevelerPlan(plan, {}), /classSlug/);
});

test("PLAN-001: met feat prerequisite at N+1 makes the level valid", () => {
  let plan = setDecisions(emptyPlan(3), 3, 4, alchemistLevel4(quietAllies("expert in Stealth")));
  ({ plan } = validateWithLeveler(plan, 3, { ...context, actor: mockActor(3, { stealth: 2 }) }));
  assert.equal(plan.levels["4"].state, "valid");
  assert.equal(frontierLevel(plan, 3), 5);
});

test("RULE-003: unmet feat prerequisite (Leveler warning) blocks the next level", () => {
  let plan = setDecisions(emptyPlan(3), 3, 4, alchemistLevel4(quietAllies("expert in Stealth")));
  const result = validateWithLeveler(plan, 3, { ...context, actor: mockActor(3, { stealth: 1 }) });
  plan = result.plan;
  assert.equal(result.validation.levelResults[4].status, "warning");
  assert.equal(plan.levels["4"].state, "invalid");
  assert.equal(frontierLevel(plan, 3), 4);
});

const COMPANION = "you don't have an animal companion, construct companion, or other companion that functions similarly";

test("RULE-003: prerequisite Leveler cannot check keeps the level valid but lists the feat for review", () => {
  let plan = setDecisions(emptyPlan(3), 3, 4, alchemistLevel4(quietAllies(COMPANION)));
  const result = validateWithLeveler(plan, 3, { ...context, actor: mockActor(3, { stealth: 1 }) });
  plan = result.plan;
  assert.equal(plan.levels["4"].state, "valid");
  assert.equal(frontierLevel(plan, 3), 5);
  assert.deepEqual(result.review[4], [{ name: "Quiet Allies", uuid: "quiet-allies", prerequisites: [COMPANION] }]);
});

test("RULE-003: a level without unverifiable prerequisites has no review entry", () => {
  const plan = setDecisions(emptyPlan(3), 3, 4, alchemistLevel4(quietAllies("expert in Stealth")));
  const result = validateWithLeveler(plan, 3, { ...context, actor: mockActor(3, { stealth: 2 }) });
  assert.deepEqual(result.review, {});
});

test("RULE-003: feat picker status: unmet not selectable, unknown selectable with texts, met selectable", () => {
  const lp = toLevelerPlan(emptyPlan(3), context);
  const stateFor = (ranks) => computeBuildState(mockActor(3, ranks), lp, 4);
  const unmet = featPrerequisites(quietAllies("expert in Stealth"), stateFor({ stealth: 1 }));
  assert.equal(unmet.status, "unmet");
  assert.equal(unmet.selectable, false);
  assert.deepEqual(unmet.unmet, ["expert in Stealth"]);
  const met = featPrerequisites(quietAllies("expert in Stealth"), stateFor({ stealth: 2 }));
  assert.deepEqual(met, { status: "met", selectable: true, unmet: [], unknown: [] });
  const unknown = featPrerequisites(quietAllies(COMPANION), stateFor({}));
  assert.equal(unknown.status, "unknown");
  assert.equal(unknown.selectable, true);
  assert.deepEqual(unknown.unknown, [COMPANION]);
});

test("RULE-003: without the actor no level becomes valid", () => {
  let plan = setDecisions(emptyPlan(1), 1, 2, alchemistLevel(2, true));
  const result = validateWithLeveler(plan, 1, context);
  plan = result.plan;
  assert.deepEqual(result.review, {});
  assert.equal(plan.levels["2"].state, "unknown");
  assert.equal(frontierLevel(plan, 1), 2);
});

test("PLAN-004: a result older than a change at level 2 is dropped for level 3 too", () => {
  let plan = setDecisions(emptyPlan(1), 1, 2, alchemistLevel(2, true));
  plan = applyLevelerValidation(plan, 1, { levelResults: { 2: { status: "complete", issues: [] } } });
  plan = setDecisions(plan, 1, 3, {});
  plan = applyLevelerValidation(plan, 1, { levelResults: { 3: { status: "complete", issues: [] } } }, null, { 2: "valid" });
  const revisions = { 2: plan.levels["2"].revision, 3: plan.levels["3"].revision };
  plan = setDecisions(plan, 1, 2, alchemistLevel(2, true));
  const old = { levelResults: { 2: { status: "complete", issues: [] }, 3: { status: "complete", issues: [] } } };
  plan = applyLevelerValidation(plan, 1, old, revisions);
  assert.equal(plan.levels["2"].state, "incomplete");
  assert.equal(plan.levels["3"].stale, true);
  assert.equal(frontierLevel(plan, 1), 2);
});

test("RULE-003: an 'or' prerequisite already met by one branch needs no review (unlike Leveler's hint)", () => {
  const lp = toLevelerPlan(emptyPlan(3), context);
  const state = computeBuildState(mockActor(3, { stealth: 2 }), lp, 4);
  const result = featPrerequisites(quietAllies("expert in Stealth or you have a familiar"), state);
  assert.deepEqual(result, { status: "met", selectable: true, unmet: [], unknown: [] });
});

test("RULE-003: an unmet prerequisite next to an unverifiable one blocks the feat", () => {
  const lp = toLevelerPlan(emptyPlan(3), context);
  const state = computeBuildState(mockActor(3), lp, 4);
  const feat = { ...quietAllies(""), system: { prerequisites: { value: [{ value: "trained in Athletics" }, { value: "you have a familiar" }] } } };
  const result = featPrerequisites(feat, state);
  assert.equal(result.status, "unmet");
  assert.equal(result.selectable, false);
  assert.deepEqual(result.unmet, ["trained in Athletics"]);
});

// ------------------------------------------------------------------ L5a: choices inside feats

test("L5A-14: a planned feat whose own choice is missing keeps an otherwise valid level incomplete; stored choice makes it valid", async () => {
  const { classifyChoiceRules } = await import("../scripts/core/feat-choices.js");
  const classification = classifyChoiceRules([{ key: "ChoiceSet", flag: "assurance", choices: { config: "skills" } }]);
  const level = alchemistLevel(2, true);
  level.skillFeats = [{ ...level.skillFeats[0], uuid: "Compendium.test.skill-2" }];
  const featChoices = (uuid) => (uuid === "Compendium.test.skill-2" ? classification : null);
  const run = (data, fc) => {
    const plan = setDecisions(emptyPlan(1), 1, 2, data);
    return validateWithLeveler(plan, 1, { ...context, actor: mockActor(1), featChoices: fc });
  };
  const without = run(level, featChoices);
  assert.equal(without.plan.levels["2"].state, "incomplete");
  assert.deepEqual(without.missingChoices[2].map((f) => f.uuid), ["Compendium.test.skill-2"]);
  assert.equal(run(level, undefined).plan.levels["2"].state, "valid", "without classifications nothing blocks");
  assert.equal(run(level, () => null).plan.levels["2"].state, "valid", "classification not loaded yet blocks nothing");
  level.skillFeats[0].choiceSelections = { 0: { flag: "assurance", value: "athletics", label: "Athletik" } };
  const withChoice = run(level, featChoices);
  assert.equal(withChoice.plan.levels["2"].state, "valid");
  assert.deepEqual(withChoice.missingChoices, {});
});

/** Plan for level `level` with the given skill increases (actor one level below). */
function rankPlan(level, increases) {
  const data = alchemistLevel(level, false);
  data.skillIncreases = increases;
  return setDecisions(emptyPlan(level - 1), level - 1, level, data);
}

test("M3-S2-RANK-1: untrained to master is invalid and reports the expected rank", () => {
  const plan = rankPlan(7, [{ skill: "arcana", toRank: 3 }]);
  const result = validateWithLeveler(plan, 6, { ...context, actor: mockActor(6) });
  assert.equal(result.plan.levels["7"].state, "invalid");
  assert.deepEqual(result.rankIssues[7], [{ skill: "arcana", toRank: 3, expected: 1 }]);
});

test("M3-S2-RANK-2: a rank at or below the sheet rank is invalid too (too low)", () => {
  const plan = rankPlan(7, [{ skill: "arcana", toRank: 2 }]);
  const result = validateWithLeveler(plan, 6, { ...context, actor: mockActor(6, { arcana: 2 }) });
  assert.equal(result.plan.levels["7"].state, "invalid");
  assert.deepEqual(result.rankIssues[7], [{ skill: "arcana", toRank: 2, expected: 3 }]);
});

test("M3-S2-RANK-3: rank exactly one above the sheet rank raises no rank issue", () => {
  const plan = rankPlan(7, [{ skill: "arcana", toRank: 3 }]);
  const result = validateWithLeveler(plan, 6, { ...context, actor: mockActor(6, { arcana: 2 }) });
  assert.equal(result.rankIssues[7], undefined);
});

test("M3-S2-RANK-4: a chain over two planned levels is checked against the earlier plan", () => {
  let plan = rankPlan(3, [{ skill: "arcana", toRank: 1 }]);
  const data = alchemistLevel(4, false);
  data.skillIncreases = [{ skill: "arcana", toRank: 3 }];
  plan = setDecisions(plan, 2, 4, data);
  const result = validateWithLeveler(plan, 2, { ...context, actor: mockActor(2) });
  assert.equal(result.rankIssues[3], undefined);
  assert.deepEqual(result.rankIssues[4], [{ skill: "arcana", toRank: 3, expected: 2 }]);
});
