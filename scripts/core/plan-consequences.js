import { computeBuildState } from "./leveler/plan/build-state.js";
import { levelChoices, withoutChoice, applyChoice, skillIncreaseOptions, intBonusCount, intBonusSkillOptions } from "./level-choices.js";
import { featPrerequisites } from "./plan-leveler.js";
import { featChoiceLabel } from "./feat-choices.js";

/**
 * Consequences of changing one planned choice (M2, Jules 16.12.2026).
 *
 * When a player changes or removes a decision on a planned level, decisions on
 * the same and on later levels can lose their basis: a skill feat that needs
 * the expert rank an earlier increase gave, a later increase to master that
 * builds on it, the extra skill and language an Intelligence boost brought.
 * Those decisions are cleared (not kept as "neu prüfen") so the level shows
 * as incomplete and the player chooses again. The UI lists them in the
 * confirmation dialog before anything is stored.
 *
 * Pure: the caller passes the actor (read only, as in Leveler's build state),
 * the class definition and the world's variant options.
 */

/** What a cleared selection was, for the dialog. */
function describe(choice, selection) {
  if (choice.key) return { kind: "feat", name: selection?.name ?? "", choice: featChoiceLabel(selection) || null };
  if (choice.type === "skillIncrease") return { kind: "skillIncrease", skill: selection?.skill ?? "", toRank: Number(selection?.toRank ?? 0) };
  return { kind: "boosts", boosts: [...(selection ?? [])] };
}

/**
 * Why a stored selection is no longer possible with the plan as it is now, or null.
 * Part of the rules the pickers use: unmet feat prerequisites, a skill increase
 * whose rank no longer follows from the ranks before it. Not checked here: a feat
 * taken twice, the dedication lock and skill feat restrictions; Leveler's
 * validation still marks such a level.
 */
function invalidReason({ actor, plan, level, choice }) {
  const sel = choice.selection;
  if (choice.key) {
    const buildState = computeBuildState(actor, withoutChoice(plan, level, choice), level);
    const result = featPrerequisites(sel, buildState);
    return result.status === "unmet" ? { unmet: result.unmet } : null;
  }
  if (choice.type === "skillIncrease") {
    const option = skillIncreaseOptions({ actor, levelerPlan: plan, level, choice }).find((o) => o.skill === sel?.skill);
    if (!option?.selectable) return { rank: true };
    return option.toRank === Number(sel.toRank) ? null : { rank: true };
  }
  return null;
}

/**
 * Intelligence bonus picks of a level that no longer fit: more picks than the
 * boosts bring, or a skill that is trained by now through something else.
 * Returns { intBonusSkills, intBonusLanguages, dropped } with the kept lists.
 */
function trimIntBonus({ actor, plan, level }) {
  const data = plan.levels?.[level] ?? {};
  const skills = [...(data.intBonusSkills ?? [])];
  const languages = [...(data.intBonusLanguages ?? [])];
  if (!skills.length && !languages.length) return { intBonusSkills: skills, intBonusLanguages: languages, dropped: null };
  const count = (data.abilityBoosts ?? []).includes("int") ? intBonusCount({ actor, levelerPlan: plan, level }) : 0;
  const allowed = new Set(count ? intBonusSkillOptions({ actor, levelerPlan: plan, level }) : []);
  const keptSkills = skills.filter((s) => allowed.has(s)).slice(0, count);
  const keptLanguages = languages.slice(0, count);
  const lostSkills = skills.filter((s) => !keptSkills.includes(s));
  const lostLanguages = languages.filter((l) => !keptLanguages.includes(l));
  const dropped = lostSkills.length || lostLanguages.length ? { skills: lostSkills, languages: lostLanguages } : null;
  return { intBonusSkills: keptSkills, intBonusLanguages: keptLanguages, dropped };
}

const sameJson = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * Plan the change of one choice and everything it takes with it.
 *
 * ctx: { actor, classDef, options, levelerPlan, actualLevel, level, choiceId, decisions }
 *   levelerPlan: the plan as Leveler data (planning.js planContext().levelerPlan)
 *   decisions:   the new decisions of `level` (applyChoice on the old ones)
 *
 * Returns {
 *   levels:   { [level]: decisions } for every level whose decisions change (always includes `level`),
 *   previous: the selection of the changed choice before the change (null when it was empty),
 *   next:     its selection afterwards (null when removed),
 *   cleared:  [{ level, choiceId, type, label, what }] decisions that are emptied with it, by level
 * }
 * what: { kind: "feat", name, choice } | { kind: "skillIncrease", skill, toRank } | { kind: "boosts", boosts }
 *     | { kind: "intBonus", skills, languages }
 */
export function planChange(ctx) {
  const { actor, classDef, options = {}, levelerPlan, actualLevel, level, choiceId, decisions } = ctx;
  const plan = structuredClone(levelerPlan);
  plan.levels ??= {};
  const before = plan.levels[level] ?? {};
  const own = levelChoices(classDef, level, before, options).find((c) => c.id === choiceId) ?? null;
  const ownAfter = levelChoices(classDef, level, decisions, options).find((c) => c.id === choiceId) ?? null;
  plan.levels[level] = structuredClone(decisions);
  const changed = new Set([level]);
  const cleared = [];
  // Choices that were already impossible before this change (e.g. the GM raised a rank on the sheet)
  // are not blamed on it: the level shows them through the normal validation.
  const brokenBefore = new Set();
  for (const l of Object.keys(levelerPlan.levels ?? {}).map(Number).filter((x) => x >= level && x > actualLevel)) {
    for (const c of levelChoices(classDef, l, levelerPlan.levels[l], options)) {
      if (c.supported && c.selection && invalidReason({ actor, plan: levelerPlan, level: l, choice: c })) brokenBefore.add(`${l}:${c.id}`);
    }
  }

  // The change itself can drop picks of the same choice: no Intelligence boost, no bonus skill and language.
  if (own?.type === "abilityBoosts") {
    const lostSkills = (before.intBonusSkills ?? []).filter((s) => !(decisions.intBonusSkills ?? []).includes(s));
    const lostLanguages = (before.intBonusLanguages ?? []).filter((l) => !(decisions.intBonusLanguages ?? []).includes(l));
    // Only what the player did not change by hand in the same dialog: a dropped Intelligence boost.
    if ((lostSkills.length || lostLanguages.length) && !(decisions.abilityBoosts ?? []).includes("int")) {
      cleared.push({ level, choiceId, type: "abilityBoosts", label: own.label, what: { kind: "intBonus", skills: lostSkills, languages: lostLanguages } });
    }
  }

  const levels = Object.keys(plan.levels)
    .map(Number)
    .filter((l) => l >= level && l > actualLevel)
    .sort((a, b) => a - b);
  for (const l of levels) {
    // Within a level one cleared choice can take another with it (an increase and the skill feat on it): repeat until stable.
    for (let pass = 0; pass < 10; pass += 1) {
      let dropped = false;
      for (const choice of levelChoices(classDef, l, plan.levels[l], options)) {
        if (!choice.supported || !choice.selection) continue;
        if (l === level && choice.id === choiceId) continue;
        if (brokenBefore.has(`${l}:${choice.id}`)) continue;
        if (invalidReason({ actor, plan, level: l, choice })) {
          cleared.push({ level: l, choiceId: choice.id, type: choice.type, label: choice.label, what: describe(choice, choice.selection) });
          plan.levels[l] = applyChoice(plan.levels[l], choice, null);
          changed.add(l);
          dropped = true;
        }
      }
      const trimmed = trimIntBonus({ actor, plan, level: l });
      if (trimmed.dropped) {
        cleared.push({ level: l, choiceId: "abilityBoosts", type: "abilityBoosts", label: null, what: { kind: "intBonus", ...trimmed.dropped } });
        plan.levels[l] = { ...plan.levels[l], intBonusSkills: trimmed.intBonusSkills, intBonusLanguages: trimmed.intBonusLanguages };
        changed.add(l);
        dropped = true;
      }
      if (!dropped) break;
    }
  }

  const out = {};
  for (const l of [...changed].sort((a, b) => a - b)) {
    if (l === level || !sameJson(plan.levels[l], levelerPlan.levels?.[l])) out[l] = plan.levels[l];
  }
  return { levels: out, previous: own?.selection ?? null, next: ownAfter?.selection ?? null, cleared };
}

/** True when the change needs the player's confirmation: something set before is changed or removed, or other choices are cleared. */
export function needsConfirmation(change) {
  if (change.cleared.length > 0) return true;
  if (change.previous == null) return false;
  return !sameJson(change.previous, change.next);
}
