import {
  getChoicesForLevel,
  getSkillIncreaseSelection,
  normalizeSkillIncreaseSource,
  getSkillFeatRestriction,
} from "./leveler/classes/progression.js";
import { computeBuildState, getIntelligenceBenefitCount } from "./leveler/plan/build-state.js";
import { getFeatsForSelection, featMatchesSkills } from "./leveler/feats/feat-filter.js";
import { checkArchetypeFeatGate } from "./leveler/feats/archetype-feat-gates.js";
import { isRarityAllowedForCurrentUser } from "./leveler/access/player-content.js";
import { getDedicationAliasesFromDescription } from "./leveler/utils/feat-aliases.js";
import { getMaxSkillRank } from "./leveler/utils/pf2e-api.js";
import { ATTRIBUTES, SKILLS } from "./leveler/constants.js";
import { featPrerequisites } from "./plan-leveler.js";
import { choiceData } from "./feat-choices.js";
import { setFeatNames } from "./leveler/prerequisites/feat-names.js";

/**
 * Choices of one planned level for the mobile level-up (L4), on top of the
 * logic ported from PF2e Leveler. Pure: the Foundry adapter passes in the
 * actor, the loaded feats, archetype gates and language list.
 *
 * Supported here: class, skill, general, ancestry and free archetype feats,
 * skill increases, attribute boosts and the Intelligence bonus that a boost
 * can bring. Anything else (spells, dual class, mythic, ABP, gradual boosts)
 * is listed as unsupported and has to be chosen on the desktop for now.
 */

export const FEAT_CHOICES = Object.freeze({
  classFeat: { key: "classFeats", category: "class" },
  skillFeat: { key: "skillFeats", category: "skill" },
  generalFeat: { key: "generalFeats", category: "general" },
  ancestryFeat: { key: "ancestryFeats", category: "ancestry" },
  archetypeFeat: { key: "archetypeFeats", category: "archetype" },
});

const SUPPORTED = new Set([...Object.keys(FEAT_CHOICES), "skillIncrease", "abilityBoosts"]);

/** Stable id of a choice within its level. */
function choiceId(choice) {
  return choice.type === "skillIncrease" && choice.source ? `skillIncrease:${choice.source}` : choice.type;
}

/**
 * Choices of a level as the UI lists them, with the current selection.
 * Duplicates of a feat type (e.g. Ancestral Paragon on top of a regular
 * ancestry feat) share one stored list in Leveler's format; only the first is
 * offered here, the rest is unsupported.
 */
export function levelChoices(classDef, level, decisions = {}, options = {}) {
  const seen = new Set();
  return getChoicesForLevel(classDef, level, options).map((choice) => {
    const id = choiceId(choice);
    const duplicate = seen.has(id);
    seen.add(id);
    const feat = FEAT_CHOICES[choice.type];
    // Gradual boosts: earlier boosts of the same group sit on the actor, which Leveler's
    // duplicate check does not see; choose them on the desktop for now.
    const gradual = choice.type === "abilityBoosts" && options.gradualBoosts;
    const supported = SUPPORTED.has(choice.type) && !duplicate && !gradual;
    let selection = null;
    if (feat) selection = decisions?.[feat.key]?.[0] ?? null;
    else if (choice.type === "skillIncrease") selection = getSkillIncreaseSelection(decisions, choice);
    else if (choice.type === "abilityBoosts") selection = decisions?.abilityBoosts?.length ? decisions.abilityBoosts : null;
    return {
      id,
      type: choice.type,
      supported,
      optional: choice.type === "archetypeFeat",
      key: feat?.key ?? null,
      category: feat?.category ?? null,
      count: choice.count ?? 1,
      source: choice.source ?? null,
      label: choice.label ?? null,
      allowedSkills: choice.allowedSkills ?? [],
      selection,
    };
  });
}

/** Feat entry in Leveler's stored format (subset Leveler's planner writes). */
export function storedFeat(feat, { selections = null } = {}) {
  const prerequisites = (feat?.system?.prerequisites?.value ?? [])
    .map((entry) => (typeof entry === "string" ? entry : entry?.value))
    .filter((value) => typeof value === "string" && value.trim())
    .map((value) => ({ value: value.trim() }));
  return {
    uuid: feat.uuid,
    name: feat.name,
    slug: feat.slug ?? feat.system?.slug ?? null,
    img: feat.img ?? null,
    level: Number(feat.system?.level?.value ?? feat.level ?? 0),
    traits: [...(feat.system?.traits?.value ?? feat.traits ?? [])],
    ...(prerequisites.length ? { system: { prerequisites: { value: prerequisites } } } : {}),
    // Leveler's validator only checks skill feat restrictions for entries with core metadata.
    coreMetadataVersion: 2,
    // L5a: choices made inside the feat (ChoiceSet), see core/feat-choices.js. "choices" is Leveler's
    // format (flag -> value); choiceSelections keeps the rule index and the label for the UI and the later commit.
    ...(selections && Object.keys(selections).length ? choiceData(selections) : { choices: {} }),
    aliases: getDedicationAliasesFromDescription(feat),
    aliasesResolved: true,
  };
}

const sameSource = (increase, choice) =>
  normalizeSkillIncreaseSource(increase?.source) === normalizeSkillIncreaseSource(choice.source);

/** Leveler plan without the selection of one choice, so its own pick does not count as "already taken". */
export function withoutChoice(levelerPlan, level, choice) {
  const plan = structuredClone(levelerPlan);
  const data = plan.levels?.[level];
  if (!data) return plan;
  if (choice.key) data[choice.key] = [];
  if (choice.type === "skillIncrease") {
    data.skillIncreases = (data.skillIncreases ?? []).filter((i) => !sameSource(i, choice));
  }
  if (choice.type === "abilityBoosts") {
    data.abilityBoosts = [];
    data.intBonusSkills = [];
    data.intBonusLanguages = [];
  }
  return plan;
}

const isDedication = (feat) => (feat.system?.traits?.value ?? []).map((t) => String(t).toLowerCase()).includes("dedication");

/**
 * Feats offered for a feat choice, each with why it can or cannot be picked,
 * like Leveler's feat picker: unmet prerequisites, archetype gates and an
 * open dedication block; a feat already taken (max once) blocks; rarities
 * the GM does not allow for players are left out. Unverifiable prerequisites
 * leave the feat selectable with review = true ("bitte prüfen").
 *
 * A skill feat outside the class's restriction for this level (e.g.
 * Swashbuckler's Stylish Tricks) is blocked too.
 *
 * ctx: { feats, actor, levelerPlan, level, choice, classDef, gates }
 */
export function featOptions(ctx) {
  const { feats, actor, levelerPlan, level, choice, classDef = null, gates = null } = ctx;
  setFeatNames(feats);
  const base = withoutChoice(levelerPlan, level, choice);
  const buildState = computeBuildState(actor, base, level);
  const list = getFeatsForSelection(feats, choice.category, actor, level, {
    buildState,
    includeDedications: choice.category === "class",
    includeSkillFeats: choice.category === "general",
    sortMethod: "LEVEL_DESC",
  });
  const restriction = choice.category === "skill" ? getSkillFeatRestriction(classDef, level, actor) : null;
  const owned = buildState.feats ?? new Set();
  const dedications = buildState.archetypeDedications ?? new Set();
  const ownedItems = (actor?.items?.filter?.((item) => item?.type !== "feat")) ?? [];
  const rows = [];
  for (const feat of list) {
    const rarity = feat.system?.traits?.rarity ?? "common";
    if (!isRarityAllowedForCurrentUser(rarity)) continue;
    const prereq = featPrerequisites(feat, buildState);
    const blocked = prereq.selectable ? [] : prereq.unmet.length ? [...prereq.unmet] : [{ prerequisite: true }];
    const slug = feat.slug ?? feat.system?.slug ?? null;
    // null means "any number of times" in PF2e; Leveler checks for exactly 1 as well.
    if (slug && feat.system?.maxTakable === 1 && owned.has(slug)) blocked.push({ taken: true });
    if (restriction && !featMatchesSkills(feat, restriction.skills)) blocked.push({ restriction: restriction.skills });
    if (isDedication(feat) && buildState.canTakeNewArchetypeDedication === false && !(slug && dedications.has(slug))) {
      blocked.push({ dedicationLock: true });
    }
    const gate = checkArchetypeFeatGate(feat, gates, { dedications, ownedItems });
    if (gate && gate.met === false) blocked.push(gate.text);
    rows.push({
      feat,
      uuid: feat.uuid,
      name: feat.name,
      level: Number(feat.system?.level?.value ?? 0),
      rarity,
      selectable: blocked.length === 0,
      blocked,
      // Babele (e.g. the German PF2e translation) renames compendium entries and keeps the
      // English name in flags.babele.originalName; search both.
      search: [feat.name, feat.flags?.babele?.originalName ?? "", ...(feat.system?.traits?.value ?? [])].join(" ").toLowerCase(),
      traits: [...(feat.system?.traits?.value ?? [])].map((trait) => String(trait).toLowerCase()),
      review: blocked.length === 0 && prereq.status === "unknown",
      unknown: prereq.unknown,
    });
  }
  // Class feats include every archetype dedication (hundreds at level 2). Own class feats
  // come first so they are not pushed out of the shortened list (Foundry test 0.1.8).
  if (choice.category === "class") {
    for (const row of rows) row.group = isArchetypeFeat(row.feat) ? "archetype" : "class";
    rows.sort((a, b) => (a.group === b.group ? 0 : a.group === "class" ? -1 : 1));
  }
  return rows;
}

const isArchetypeFeat = (feat) => {
  const traits = (feat.system?.traits?.value ?? []).map((t) => String(t).toLowerCase());
  return traits.includes("archetype") || traits.includes("dedication");
};

/**
 * Skills for a skill increase: current rank (with everything planned before,
 * without this increase) and whether one more rank is allowed at this level.
 */
export function skillIncreaseOptions({ actor, levelerPlan, level, choice }) {
  const buildState = computeBuildState(actor, withoutChoice(levelerPlan, level, choice), level);
  const maxRank = getMaxSkillRank(level);
  const allowed = (choice.allowedSkills ?? []).map((s) => String(s).toLowerCase());
  return SKILLS.map((skill) => {
    const rank = Number(buildState.skills?.[skill] ?? 0);
    const toRank = rank + 1;
    const ok = toRank <= maxRank && (allowed.length === 0 || allowed.includes(skill));
    return { skill, rank, toRank, selectable: ok };
  });
}

export const BOOST_ATTRIBUTES = ATTRIBUTES;

/** How many Intelligence bonus skills and languages the planned boosts of a level bring. */
export function intBonusCount({ actor, levelerPlan, level }) {
  return getIntelligenceBenefitCount(actor, levelerPlan, level);
}

/** Skills that can take an Intelligence bonus training (untrained, including this level's increase). */
export function intBonusSkillOptions({ actor, levelerPlan, level }) {
  // This level's own skill increase counts; the bonus picks themselves must not.
  const plan = structuredClone(levelerPlan);
  if (plan.levels?.[level]) plan.levels[level] = { ...plan.levels[level], intBonusSkills: [], intBonusLanguages: [] };
  const buildState = computeBuildState(actor, plan, level);
  return SKILLS.filter((skill) => Number(buildState.skills?.[skill] ?? 0) < 1);
}

/**
 * New decisions for a level after picking value for a choice. Returns a copy.
 * value: a feat document (feat choice), a skill slug (skill increase), an
 * array of attributes (boosts), { intBonusSkills } / { intBonusLanguages },
 * or null to clear.
 */
export function applyChoice(decisions, choice, value, { rank = 0, selections = null } = {}) {
  const next = structuredClone(decisions ?? {});
  if (choice.key) {
    next[choice.key] = value ? [storedFeat(value, { selections })] : [];
    return next;
  }
  if (choice.type === "skillIncrease") {
    const rest = (next.skillIncreases ?? []).filter((i) => !sameSource(i, choice));
    next.skillIncreases = value ? [...rest, { skill: value, toRank: rank + 1, ...(choice.source ? { source: choice.source } : {}) }] : rest;
    return next;
  }
  if (choice.type === "abilityBoosts") {
    if (value && !Array.isArray(value)) {
      if (value.intBonusSkills) next.intBonusSkills = [...value.intBonusSkills];
      if (value.intBonusLanguages) next.intBonusLanguages = [...value.intBonusLanguages];
      return next;
    }
    next.abilityBoosts = value ? [...new Set(value)] : [];
    if (!next.abilityBoosts.includes("int")) {
      next.intBonusSkills = [];
      next.intBonusLanguages = [];
    }
    return next;
  }
  throw new Error(`unsupported choice ${choice.type}`);
}

/** Rows matching a search text (name or trait), case-insensitive. */
export function searchRows(rows, text) {
  const words = String(text ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return rows;
  return rows.filter((row) => words.every((word) => row.search.includes(word)));
}

/** Traits that say nothing useful in a feat filter: the category traits. Class names are added by the caller. */
export const PLAIN_FEAT_TRAITS = Object.freeze(["general", "skill"]);

/** Rows of one tab: "class" / "archetype" by row.group, anything else ("all") keeps every row. */
function inTab(rows, tab) {
  return tab === "class" || tab === "archetype" ? rows.filter((row) => row.group === tab) : rows;
}

/** Highest feat level among the rows (0 for none). */
export function maxRowLevel(rows) {
  return rows.reduce((max, row) => Math.max(max, Number(row.level) || 0), 0);
}

/** Rarities that occur in the rows, in the order common, uncommon, rare, unique, then others. */
export function rowRarities(rows) {
  const order = ["common", "uncommon", "rare", "unique"];
  const found = new Set(rows.map((row) => row.rarity ?? "common"));
  return [...order.filter((r) => found.has(r)), ...[...found].filter((r) => !order.includes(r)).sort()];
}

/** Traits that occur in the rows of a tab, sorted, without the slugs in exclude (class names, general, skill). */
export function rowTraits(rows, { tab = "all", exclude = [] } = {}) {
  const skip = new Set([...PLAIN_FEAT_TRAITS, ...exclude].map((slug) => String(slug).toLowerCase()));
  const found = new Set();
  for (const row of inTab(rows, tab)) for (const trait of row.traits ?? []) if (!skip.has(trait)) found.add(trait);
  return [...found].sort();
}

/**
 * Rows for the feat picker after all filters, selectable feats before blocked ones
 * (stable: the order within each of the two kinds, and class before archetype rows, is kept).
 * Options: eligibleOnly (selectable only), levelOnly (a level number: only that level),
 * rarity (slug, "" or null for all), traits (a feat must have every one), tab ("class",
 * "archetype" or "all"), search (see searchRows).
 */
export function filterRows(rows, { eligibleOnly = false, levelOnly = null, rarity = "", traits = [], tab = "all", search = "" } = {}) {
  let out = inTab(rows, tab);
  if (eligibleOnly) out = out.filter((row) => row.selectable);
  if (levelOnly !== null && levelOnly !== undefined && levelOnly !== false) out = out.filter((row) => Number(row.level) === Number(levelOnly));
  if (rarity) out = out.filter((row) => (row.rarity ?? "common") === rarity);
  if (traits?.length) out = out.filter((row) => traits.every((trait) => (row.traits ?? []).includes(trait)));
  out = searchRows(out, search);
  const rank = (row) => (row.group === "archetype" ? 2 : 0) + (row.selectable ? 0 : 1);
  return out
    .map((row, index) => ({ row, index }))
    .sort((a, b) => rank(a.row) - rank(b.row) || a.index - b.index)
    .map(({ row }) => row);
}

/** Languages the build does not know yet, from a [{ slug, label }] list. */
export function intBonusLanguageOptions({ actor, levelerPlan, level, languages }) {
  const known = new Set([...(computeBuildState(actor, levelerPlan, level).languages ?? [])].map((l) => String(l).toLowerCase()));
  return languages.filter((l) => !known.has(String(l.slug).toLowerCase()));
}
