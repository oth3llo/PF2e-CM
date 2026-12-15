import { test, before } from "node:test";
import assert from "node:assert/strict";
import { emptyPlan, setDecisions, frontierLevel, validatedThroughLevel, levelSlots, SLOT } from "../scripts/core/plan.js";
import {
  toLevelerPlan,
  levelStateFromLeveler,
  applyLevelerValidation,
  validateWithLeveler,
} from "../scripts/core/plan-leveler.js";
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

test("PLAN-001: level 2 complete by Leveler rules opens level 3 (actual level 1)", () => {
  let plan = setDecisions(emptyPlan(1), 1, 2, alchemistLevel(2, true));
  ({ plan } = validateWithLeveler(plan, 1, context));
  assert.equal(plan.levels["2"].state, "valid");
  assert.equal(validatedThroughLevel(plan, 1), 2);
  assert.equal(frontierLevel(plan, 1), 3);
});

test("PLAN-001: level 2 missing a feat stays incomplete and keeps level 3 locked", () => {
  let plan = setDecisions(emptyPlan(1), 1, 2, alchemistLevel(2, false));
  const result = validateWithLeveler(plan, 1, context);
  plan = result.plan;
  assert.equal(plan.levels["2"].state, "incomplete");
  assert.equal(result.validation.levelResults[2].status, "incomplete");
  assert.equal(frontierLevel(plan, 1), 2);
  assert.equal(levelSlots(plan, 1)[2].status, SLOT.LOCKED);
});

test("PLAN-001: unknown class leaves the level unknown, the next level stays locked", () => {
  let plan = setDecisions(emptyPlan(1), 1, 2, alchemistLevel(2, true));
  ({ plan } = validateWithLeveler(plan, 1, { classSlug: "no-such-class" }));
  assert.equal(plan.levels["2"].state, "unknown");
  assert.equal(frontierLevel(plan, 1), 2);
});

test("PLAN-001: Leveler status maps to level state (warning counts as valid, any error as incomplete)", () => {
  assert.equal(levelStateFromLeveler({ status: "complete", issues: [] }), "valid");
  assert.equal(levelStateFromLeveler({ status: "warning", issues: [{ severity: "warning" }] }), "valid");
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
