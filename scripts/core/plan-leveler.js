import { LEVEL_STATE } from "./constants.js";
import { setValidation } from "./plan.js";
import { PLAN_STATUS } from "./leveler/constants.js";
import { validatePlan } from "./leveler/plan/plan-validator.js";
import { computeBuildState } from "./leveler/plan/build-state.js";
import { checkPrerequisites } from "./leveler/prerequisites/prerequisite-checker.js";
import { parseAllPrerequisiteNodes } from "./leveler/prerequisites/parsers.js";
import { PLAN_FEAT_KEYS } from "./leveler/utils/feat-skill-rules.js";

/**
 * Bridge between this module's plan (scripts/core/plan.js) and the plan
 * format ported from PF2e Leveler (scripts/core/leveler/plan/).
 *
 * plan.js keeps the order rules: no gaps, only the first not yet valid level
 * may be started, later levels turn stale when an earlier one changes
 * (PLAN-001 to PLAN-005). The decisions of each stored level are Leveler level
 * data (feats, boosts, skill increases, ...), and Leveler's validator judges
 * them. This module is stricter than Leveler, because PLAN-001 and RULE-003
 * only open the next level after a fully validated one:
 *
 * - Leveler "warning" (unmet feat prerequisites, rank above the maximum, a
 *   retrained original that is gone, grant choices still to configure, a
 *   skill training that is already trained) blocks: invalid.
 * - A prerequisite Leveler cannot check counts as met in Leveler; here the
 *   level is unknown.
 * - Without the actor Leveler skips prerequisite checks entirely, so every
 *   level that would otherwise be valid is unknown.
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
 * Leveler status of one level to this module's LEVEL_STATE (see above).
 * Leveler reports a missing choice as status incomplete with severity error;
 * that stays incomplete.
 */
export function levelStateFromLeveler(result) {
  switch (result?.status) {
    case PLAN_STATUS.COMPLETE:
    case PLAN_STATUS.EMPTY:
      return LEVEL_STATE.VALID;
    case PLAN_STATUS.WARNING:
      return LEVEL_STATE.INVALID;
    case PLAN_STATUS.INCOMPLETE:
      return LEVEL_STATE.INCOMPLETE;
    default:
      return LEVEL_STATE.UNKNOWN;
  }
}

/**
 * True when a feat planned at this level has a prerequisite that Leveler
 * cannot evaluate. Same feat selection as Leveler's own prerequisite check
 * (customFeats and feats with waived archetype prerequisites are skipped).
 */
export function hasUnverifiablePrerequisites(levelerPlan, level, actor) {
  const feats = PLAN_FEAT_KEYS.filter((key) => key !== "customFeats")
    .flatMap((key) => levelerPlan?.levels?.[level]?.[key] ?? [])
    .filter((feat) => !feat?.additionalArchetype && parseAllPrerequisiteNodes(feat).length > 0);
  if (feats.length === 0) return false;
  const buildState = computeBuildState(actor, levelerPlan, level);
  return feats.some((feat) => {
    const check = checkPrerequisites(feat, buildState);
    return check.met !== false && check.evaluated == null;
  });
}

/**
 * Apply a Leveler validation result to the stored levels above the actual
 * level, lowest first. states maps level to an already derived LEVEL_STATE
 * (overrides validation). revisions maps level to the revision the result
 * was computed on (default: the current ones). As soon as one level's
 * decisions changed since then, the result is dropped for it and for every
 * level above it, because those were judged on the old decisions (PLAN-004).
 * Unknown class (validatePlan without levelResults) leaves every level
 * unknown, which never opens the next level (PLAN-001).
 */
export function applyLevelerValidation(plan, actualLevel, validation, revisions = null, states = null) {
  let next = plan;
  const levels = Object.keys(plan.levels).map(Number).filter((l) => l > actualLevel).sort((a, b) => a - b);
  for (const level of levels) {
    const current = next.levels[String(level)].revision;
    const revision = revisions?.[level] ?? current;
    if (revision !== current) break;
    const state = states?.[level] ?? levelStateFromLeveler(validation?.levelResults?.[level]);
    next = setValidation(next, level, state, revision);
  }
  return next;
}

/**
 * Validate a plan with Leveler's rules and store the verdicts.
 * context: { classSlug, dualClassSlug, actor, options }.
 * options must carry the world's variants as Leveler's planner passes them
 * (freeArchetype, gradualBoosts, abp, mythic, dualClass, dualClassDef,
 * ancestralParagon, ancestryParagonFeatLevels); without them a world with
 * Free Archetype would validate levels without the archetype slot.
 * Returns { plan, validation } so the UI can show Leveler's issue texts.
 */
export function validateWithLeveler(plan, actualLevel, context = {}) {
  const levelerPlan = toLevelerPlan(plan, context);
  const actor = context.actor ?? null;
  const revisions = Object.fromEntries(Object.entries(plan.levels).map(([k, v]) => [k, v.revision]));
  const validation = validatePlan(levelerPlan, { ...(context.options ?? {}), actor }, actor);
  const states = {};
  for (const key of Object.keys(plan.levels)) {
    const level = Number(key);
    let state = levelStateFromLeveler(validation?.levelResults?.[level]);
    if (state === LEVEL_STATE.VALID && (!actor || hasUnverifiablePrerequisites(levelerPlan, level, actor))) {
      state = LEVEL_STATE.UNKNOWN;
    }
    states[level] = state;
  }
  return { plan: applyLevelerValidation(plan, actualLevel, validation, revisions, states), validation };
}
