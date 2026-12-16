import { test } from "node:test";
import assert from "node:assert/strict";
import {
  emptyPlan,
  setDecisions,
  setValidation,
  canEditLevel,
  frontierLevel,
  validatedThroughLevel,
  rebase,
  levelSlots,
  normalizePlan,
  SLOT,
} from "../scripts/core/plan.js";

const validate = (plan, level, state) => setValidation(plan, level, state, plan.levels[String(level)].revision);

function planValidThrough(actual, through) {
  let plan = emptyPlan(actual);
  for (let level = actual + 1; level <= through; level += 1) {
    plan = setDecisions(plan, actual, level, { feat: `f${level}` });
    plan = validate(plan, level, "valid");
  }
  return plan;
}

// PLAN-001 changed (Jules, 16.12.2026): every level above the actual one can be planned, in any order.
test("PLAN-01 (geändert): actual 5, level 6 empty, level 7 and 20 can be planned", () => {
  const plan = emptyPlan(5);
  assert.equal(canEditLevel(plan, 5, 6), true);
  assert.equal(canEditLevel(plan, 5, 7), true);
  assert.equal(canEditLevel(plan, 5, 20), true);
  assert.equal(setDecisions(plan, 5, 9, { feat: "x" }).levels["9"].decisions.feat, "x");
});

test("PLAN-01 (geändert): levels at or below the actual level are not planned", () => {
  const plan = emptyPlan(5);
  assert.equal(canEditLevel(plan, 5, 5), false);
  assert.equal(canEditLevel(plan, 5, 1), false);
  assert.throws(() => setDecisions(plan, 5, 5, {}));
});

test("PLAN-02: level 6 complete and valid opens level 7 without GM approval", () => {
  const plan = planValidThrough(5, 6);
  assert.equal(frontierLevel(plan, 5), 7);
  assert.equal(canEditLevel(plan, 5, 7), true);
});

test("unknown is not valid: no planning beyond an unknown level (RULE-003)", () => {
  let plan = setDecisions(emptyPlan(5), 5, 6, {});
  plan = validate(plan, 6, "unknown");
  assert.equal(validatedThroughLevel(plan, 5), 5);
});

test("PLAN-03: level 7 becomes invalid, level 8 stays stored but stale, level 9 locked", () => {
  let plan = planValidThrough(5, 8);
  assert.equal(validatedThroughLevel(plan, 5), 8);
  plan = validate(plan, 7, "invalid");
  assert.equal(plan.levels["8"].decisions.feat, "f8");
  assert.equal(plan.levels["8"].stale, true);
  assert.equal(validatedThroughLevel(plan, 5), 6);
  assert.equal(canEditLevel(plan, 5, 8), true, "stored levels stay editable");
});

test("PLAN-004: changing an earlier level keeps later decisions and marks them stale", () => {
  let plan = planValidThrough(5, 8);
  plan = setDecisions(plan, 5, 6, { feat: "changed" });
  assert.equal(plan.levels["6"].state, "incomplete");
  assert.equal(plan.levels["7"].stale, true);
  assert.equal(plan.levels["8"].decisions.feat, "f8");
  assert.equal(validatedThroughLevel(plan, 5), 5);
});

test("revalidating a stale level with the same verdict clears only that level", () => {
  let plan = planValidThrough(5, 8);
  plan = setDecisions(plan, 5, 6, { feat: "changed" });
  plan = validate(plan, 6, "valid");
  assert.equal(plan.levels["7"].stale, true);
  plan = validate(plan, 7, "valid");
  assert.equal(plan.levels["7"].stale, false);
  assert.equal(plan.levels["8"].stale, true);
  assert.equal(validatedThroughLevel(plan, 5), 7);
});

test("functions do not mutate their input plan", () => {
  const plan = planValidThrough(5, 7);
  const copy = structuredClone(plan);
  setDecisions(plan, 5, 6, { feat: "other" });
  validate(plan, 7, "invalid");
  rebase(plan, 6);
  assert.deepEqual(plan, copy);
});

test("LVL-005: rebase after level-up drops the applied level and marks the rest stale", () => {
  const plan = rebase(planValidThrough(5, 8), 6);
  assert.equal(plan.baseLevel, 6);
  assert.equal(plan.levels["6"], undefined);
  assert.equal(plan.levels["7"].stale, true);
  assert.equal(validatedThroughLevel(plan, 6), 6);
});

test("level 20 has no frontier", () => {
  assert.equal(frontierLevel(emptyPlan(20), 20), null);
  assert.equal(canEditLevel(emptyPlan(20), 20, 21), false);
});

test("levelSlots reports actual, valid, open and locked levels", () => {
  const slots = levelSlots(planValidThrough(3, 4), 3);
  assert.equal(slots.length, 20);
  assert.equal(slots[2].status, SLOT.ACTUAL);
  assert.equal(slots[3].status, SLOT.VALID);
  assert.equal(slots[4].status, SLOT.OPEN);
  assert.equal(slots[5].status, SLOT.OPEN, "later levels can be planned too (PLAN-001 geändert)");
});

test("normalizePlan discards unknown shapes and rebases stored plans", () => {
  assert.deepEqual(normalizePlan({ foo: 1 }, 4), emptyPlan(4));
  const stored = planValidThrough(4, 6);
  assert.equal(normalizePlan(stored, 5).levels["6"].stale, true);
});

test("review: a validation result for older decisions is discarded", () => {
  let plan = setDecisions(emptyPlan(5), 5, 6, { feat: "A" });
  const revisionA = plan.levels["6"].revision;
  plan = setDecisions(plan, 5, 6, { feat: "B" });
  const after = setValidation(plan, 6, "valid", revisionA);
  assert.equal(after, plan);
  assert.equal(after.levels["6"].state, "incomplete");
  assert.equal(validatedThroughLevel(after, 5), 5);
});

test("review/PLAN-001: after lowering the actor level, stored levels beyond the gap stay editable but stale", () => {
  const plan = rebase(planValidThrough(5, 8), 3);
  assert.equal(canEditLevel(plan, 3, 4), true);
  assert.equal(canEditLevel(plan, 3, 6), true);
  assert.equal(validatedThroughLevel(plan, 3), 3);
  assert.equal(levelSlots(plan, 3)[5].status, SLOT.STALE);
});
