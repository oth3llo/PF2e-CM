import { LEVEL_STATE } from "./constants.js";
import { setValidation } from "./plan.js";
import { PLAN_STATUS } from "./leveler/constants.js";
import { validatePlan, getSpellSelectionNeeds } from "./leveler/plan/plan-validator.js";
import { ClassRegistry } from "./leveler/classes/registry.js";
import { computeBuildState } from "./leveler/plan/build-state.js";
import { checkPrerequisites } from "./leveler/prerequisites/prerequisite-checker.js";
import { parseAllPrerequisiteNodes } from "./leveler/prerequisites/parsers.js";
import { withEnglishPrerequisites } from "./leveler/prerequisites/english-prerequisites.js";
import { PLAN_FEAT_KEYS } from "./leveler/utils/feat-skill-rules.js";
import { featChoiceLabel, missingFeatChoices } from "./feat-choices.js";
import { SKILLS, MAX_LEVEL } from "./leveler/constants.js";

/**
 * Bridge between this module's plan (scripts/core/plan.js) and the plan
 * format ported from PF2e Leveler (scripts/core/leveler/plan/).
 *
 * plan.js keeps the order rules: no gaps, only the first not yet valid level
 * may be started, later levels turn stale when an earlier one changes
 * (PLAN-001 to PLAN-005). The decisions of each stored level are Leveler level
 * data (feats, boosts, skill increases, ...), and Leveler's validator judges
 * them. Prerequisites are handled like in Leveler's feat picker (Jules,
 * 15.12.2026):
 *
 * - Unmet prerequisite: the feat picker does not offer it (featPrerequisites).
 *   If a later change breaks an already chosen feat, Leveler reports a
 *   "warning"; here that blocks the level (invalid), together with Leveler's
 *   other warnings (rank above the maximum, a retrained original that is
 *   gone, grant choices still to configure, a skill already trained).
 * - Prerequisite Leveler cannot check: the feat stays selectable and the
 *   level valid, but it is listed in review ("bitte prüfen") for the GM's
 *   approval. RULE-003 holds per feat: its status is unknown, never silently
 *   met.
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
 * Prerequisite status of one feat against a Leveler build state, for the feat
 * picker: "met", "unmet" (not selectable) or "unknown" (selectable, needs the
 * GM's review). unmet and unknown list the prerequisite texts concerned.
 *
 * Only the prerequisites. Leveler's picker also blocks archetype gates
 * (checkArchetypeFeatGate), a new dedication while one is open, feats already
 * taken (maxTakable 1) and guidance blocks, and uses its own build state plus
 * waivedPrerequisites for additional archetype feats; the L4 picker must add
 * those. Unlike Leveler, an "or" prerequisite that one branch already meets
 * is "met" even when another branch cannot be checked.
 */
export function featPrerequisites(feat, buildState, { waivedPrerequisites = null } = {}) {
  const check = checkPrerequisites(feat, buildState, { waivedPrerequisites });
  const texts = (met) => (check.results ?? []).filter((r) => r.met === met).map((r) => r.text);
  const unmet = check.met === false ? texts(false) : [];
  const unknown = check.met !== false && check.evaluated == null ? (check.results ?? []).filter((r) => r.met == null).map((r) => r.text) : [];
  const status = check.met === false ? "unmet" : unknown.length > 0 ? "unknown" : "met";
  return { status, selectable: status !== "unmet", unmet, unknown };
}

/**
 * Feats planned at this level whose prerequisites Leveler cannot check, as
 * [{ name, uuid, prerequisites }]. Same feat selection as Leveler's own
 * prerequisite check (customFeats and feats with waived archetype
 * prerequisites are skipped).
 */
export function unverifiedFeats(levelerPlan, level, actor) {
  const feats = PLAN_FEAT_KEYS.filter((key) => key !== "customFeats")
    .flatMap((key) => levelerPlan?.levels?.[level]?.[key] ?? [])
    .filter((feat) => !feat?.additionalArchetype && parseAllPrerequisiteNodes(withEnglishPrerequisites(feat)).length > 0);
  if (feats.length === 0) return [];
  const buildState = computeBuildState(actor, levelerPlan, level);
  return feats.flatMap((feat) => {
    const result = featPrerequisites(feat, buildState);
    if (result.status !== "unknown") return [];
    const choice = featChoiceLabel(feat);
    return [{ name: feat.name ?? null, uuid: feat.uuid ?? null, prerequisites: result.unknown, ...(choice ? { choice } : {}) }];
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
 * context.featChoices (optional): uuid -> classification of the feat's own choices (core/feat-choices.js)
 * or null while unknown. A planned feat whose choices are missing keeps an otherwise valid level
 * "incomplete" (L5a); an unknown classification blocks nothing.
 * Spells are not planned in this module yet: missing spell choices do not hold a level (Jules,
 * 16.12.2026: spellcasters commit, spells are chosen on the desktop afterwards). context.options.deferSpells
 * false restores Leveler's behaviour.
 * Returns { plan, validation, review, missingChoices, spellsOnDesktop }: validation for Leveler's issue texts,
 * review maps a level to its unverified feats for the GM's approval, missingChoices maps a level to
 * its feats with missing choices ([{ name, uuid }]), spellsOnDesktop lists the levels with spell
 * choices left for the desktop.
 */
/**
 * Skill increases of a planned level whose rank is not "rank before + 1" (Jules, 18.12.2026: write
 * only complete and rule-conforming levels). Leveler's validator only checks the maximum rank of the
 * level, so untrained to master at level 7 passed. The rank before comes from the sheet plus the
 * earlier planned levels and the other choices of this level, as the picker computes it
 * (level-choices.js skillIncreaseOptions). Lores are not checked here (no fixed skill list).
 * Returns [{ skill, toRank, expected }].
 */
export function skillRankIssues(levelerPlan, level, actor) {
  const data = levelerPlan?.levels?.[level];
  if (!actor || !data) return [];
  const issues = [];
  for (const key of ["skillIncreases", "customSkillIncreases"]) {
    (data[key] ?? []).forEach((increase, index) => {
      const skill = String(increase?.skill ?? "").trim().toLowerCase();
      if (!SKILLS.includes(skill)) return;
      const without = structuredClone(levelerPlan);
      without.levels[level][key] = without.levels[level][key].filter((_, i) => i !== index);
      const rank = Number(computeBuildState(actor, without, level).skills?.[skill] ?? 0);
      if (Number(increase.toRank) !== rank + 1) issues.push({ skill, toRank: Number(increase.toRank), expected: rank + 1 });
    });
  }
  return issues;
}

/**
 * Spell choices still open per level above actualLevel (Z2): { [level]: needs } with only the levels
 * where the class picks spells at level-up and the need list is not empty (see getSpellSelectionNeeds).
 * Display only: deferSpells still keeps them from holding a level.
 */
export function spellNeedsByLevel(levelerPlan, actualLevel, actor = null) {
  const classDef = ClassRegistry.get(levelerPlan?.classSlug, actor);
  const result = {};
  if (!classDef) return result;
  for (let level = Math.max(2, actualLevel + 1); level <= MAX_LEVEL; level += 1) {
    const needs = getSpellSelectionNeeds(levelerPlan.levels?.[level] ?? {}, level, classDef, actor, levelerPlan);
    if (needs?.some((n) => n.required > 0)) result[level] = needs.filter((n) => n.required > 0);
  }
  return result;
}

export function validateWithLeveler(plan, actualLevel, context = {}) {
  const levelerPlan = toLevelerPlan(plan, context);
  const actor = context.actor ?? null;
  const revisions = Object.fromEntries(Object.entries(plan.levels).map(([k, v]) => [k, v.revision]));
  const validation = validatePlan(levelerPlan, { deferSpells: true, ...(context.options ?? {}), actor }, actor);
  const states = {};
  const review = {};
  const missingChoices = {};
  const rankIssues = {};
  for (const key of Object.keys(plan.levels)) {
    const level = Number(key);
    let state = levelStateFromLeveler(validation?.levelResults?.[level]);
    if (state === LEVEL_STATE.VALID && !actor) state = LEVEL_STATE.UNKNOWN;
    if (actor && level > actualLevel) {
      const feats = unverifiedFeats(levelerPlan, level, actor);
      if (feats.length > 0) review[level] = feats;
      const ranks = skillRankIssues(levelerPlan, level, actor);
      if (ranks.length > 0) {
        rankIssues[level] = ranks;
        if (state !== LEVEL_STATE.UNKNOWN) state = LEVEL_STATE.INVALID;
      }
    }
    if (typeof context.featChoices === "function" && level > actualLevel) {
      const missing = missingFeatChoices(levelerPlan.levels[key], PLAN_FEAT_KEYS.filter((k) => k !== "customFeats"), context.featChoices);
      if (missing.length > 0) {
        missingChoices[level] = missing;
        if (state === LEVEL_STATE.VALID) state = LEVEL_STATE.INCOMPLETE;
      }
    }
    states[level] = state;
  }
  const spellsOnDesktop = Object.entries(validation?.levelResults ?? {})
    .filter(([level, result]) => Number(level) > actualLevel && result?.deferredSpells?.length > 0)
    .map(([level]) => Number(level));
  return { plan: applyLevelerValidation(plan, actualLevel, validation, revisions, states), validation, review, missingChoices, spellsOnDesktop, rankIssues, spellNeeds: spellNeedsByLevel(levelerPlan, actualLevel, actor) };
}
