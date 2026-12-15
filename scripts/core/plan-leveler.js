import { LEVEL_STATE } from "./constants.js";
import { setValidation } from "./plan.js";
import { PLAN_STATUS } from "./leveler/constants.js";
import { validatePlan } from "./leveler/plan/plan-validator.js";

/**
 * Bridge between this module's plan (scripts/core/plan.js) and the plan
 * format ported from PF2e Leveler (scripts/core/leveler/plan/).
 *
 * plan.js keeps the order rules: no gaps, only the first not yet valid level
 * may be started, later levels turn stale when an earlier one changes
 * (PLAN-001 to PLAN-005). The decisions of each stored level are Leveler level
 * data (feats, boosts, skill increases, ...), and Leveler's validator decides
 * whether a level is complete. This file translates between the two.
 */

/** Leveler plan for the stored levels of a plan, as validatePlan expects it. */
export function toLevelerPlan(plan, { classSlug, dualClassSlug = null, version = 1 } = {}) {
  if (!classSlug) throw new Error("classSlug required");
  const levels = {};
  for (const [key, value] of Object.entries(plan.levels)) {
    levels[key] = structuredClone(value.decisions ?? {});
  }
  return { version, classSlug, dualClassSlug, apparitions: [], levels };
}

/**
 * Leveler status of one level to this module's LEVEL_STATE.
 * Warnings do not block a level in Leveler, so they count as valid here too.
 * Leveler reports a missing choice and a broken one (for example unmet
 * prerequisites) the same way, as status incomplete with severity error, so
 * both become incomplete; the issue texts tell them apart for the user.
 */
export function levelStateFromLeveler(result) {
  switch (result?.status) {
    case PLAN_STATUS.COMPLETE:
    case PLAN_STATUS.WARNING:
    case PLAN_STATUS.EMPTY:
      return LEVEL_STATE.VALID;
    case PLAN_STATUS.INCOMPLETE:
      return LEVEL_STATE.INCOMPLETE;
    default:
      return LEVEL_STATE.UNKNOWN;
  }
}

/**
 * Apply a Leveler validation result to every stored level above the actual
 * level. revisions maps level to the revision the result was computed on
 * (default: the current ones); setValidation drops results for older
 * decisions. Unknown class (validatePlan without levelResults) leaves every
 * level unknown, which never opens the next level (PLAN-001).
 */
export function applyLevelerValidation(plan, actualLevel, validation, revisions = null) {
  let next = plan;
  const levels = Object.keys(plan.levels).map(Number).filter((l) => l > actualLevel).sort((a, b) => a - b);
  for (const level of levels) {
    const revision = revisions?.[level] ?? next.levels[String(level)].revision;
    const result = validation?.levelResults?.[level];
    next = setValidation(next, level, levelStateFromLeveler(result), revision);
  }
  return next;
}

/**
 * Validate a plan with Leveler's rules and store the verdicts.
 * context: { classSlug, dualClassSlug, options (variant flags), actor }.
 * Returns { plan, validation } so the UI can show Leveler's issue texts.
 */
export function validateWithLeveler(plan, actualLevel, context = {}) {
  const levelerPlan = toLevelerPlan(plan, context);
  const revisions = Object.fromEntries(Object.entries(plan.levels).map(([k, v]) => [k, v.revision]));
  const validation = validatePlan(levelerPlan, context.options ?? {}, context.actor ?? null);
  return { plan: applyLevelerValidation(plan, actualLevel, validation, revisions), validation };
}
