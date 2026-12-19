import { getGradualBoostGroupLevels, ANCESTRAL_PARAGON_FEAT_LEVELS } from "./leveler/classes/progression.js";
import { featChoiceLabel } from "./feat-choices.js";
import { SKILLS } from "./leveler/constants.js";
import { slotRestore } from "./spell-slots.js";

/**
 * What the full level commit (L5) writes, as plain data, and how to undo it.
 * No Foundry globals: the Foundry side (scripts/foundry/commit.js) reads the
 * actor into `actorSnapshot` and applies the result.
 *
 * Adapted from PF2e Leveler (MIT, see scripts/core/leveler/LICENSE):
 * - featGroup, CATEGORY_TO_GROUP: apply/apply-feats.js (getFeatGroup)
 * - boost bucket and milestone key: apply/apply-boosts.js (buildBoostBucket, findBoostKey)
 * - skill increases, Int bonus skills, Lore creation, language union:
 *   apply/apply-skills.js, apply/apply-languages.js
 * Changes: pure functions over a snapshot instead of writing to the actor one
 * step at a time; the result also carries the old values for the way back.
 */

const CATEGORY_TO_GROUP = Object.freeze({
  classFeats: "class",
  skillFeats: "skill",
  generalFeats: "general",
  ancestryFeats: "ancestry",
  archetypeFeats: "archetype",
  mythicFeats: "mythic",
  dualClassFeats: "class",
  customFeats: "bonus",
});

/** Order in which feats are created (Leveler's FEAT_KEYS order). */
export const COMMIT_FEAT_KEYS = Object.freeze(Object.keys(CATEGORY_TO_GROUP));

/** Snapshot value for a path the actor's source does not hold (a skill never set in the sheet). */
export const MISSING = "fehlt";

const BOOST_MILESTONES = [5, 10, 15, 20];
const ATTRIBUTES = ["str", "dex", "con", "int", "wis", "cha"];

/** Reason strings for `unsupported` (also keys in PF2ECM.Reason). */
export const UNSUPPORTED = Object.freeze({ MANUAL_ATTRIBUTES: "manual-attributes" });

/**
 * Feat group of the item location. Ancestral Paragon and Dual Class only
 * differ from the default when the options say so (Leveler reads them from
 * the world): options = { ancestralParagon, paragonGroup, dualClassGroup }.
 */
export function featGroup(key, level, options = {}) {
  if (key === "dualClassFeats") return options.dualClassGroup ?? CATEGORY_TO_GROUP.dualClassFeats;
  if (key === "ancestryFeats" && options.ancestralParagon && ANCESTRAL_PARAGON_FEAT_LEVELS.includes(level)) {
    return options.paragonGroup ?? "xdy_ancestryparagon";
  }
  return CATEGORY_TO_GROUP[key];
}

export const featLocation = (key, level, options = {}) => `${featGroup(key, level, options)}-${level}`;

/** True when a level's decisions hold at least one choice (an empty list or empty object does not count). */
export function hasDecisions(decisions) {
  return Object.values(decisions ?? {}).some((value) => {
    if (Array.isArray(value)) return value.length > 0;
    if (value && typeof value === "object") return Object.keys(value).length > 0;
    return value !== undefined && value !== null && value !== "" && value !== false;
  });
}

const slugify = (value) =>
  String(value ?? "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

/** Lore name from its slug: every word capitalised, ending in "Lore" (Leveler humanizeLoreSlug). */
export function loreName(slug) {
  const name = String(slug ?? "")
    .split("-")
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
  return /\bLore$/.test(name) ? name : `${name} Lore`.trim();
}

/** Lore slug with "lore" in it, as Leveler matches (normalizeLoreSlug): "guild" and "guild-lore" are the same. */
export function normalizeLoreSlug(value) {
  const slug = slugify(value);
  if (!slug) return "";
  return /(^|-)lore(-|$)/.test(slug) ? slug : `${slug}-lore`;
}

function skillSlug(value) {
  const raw = typeof value === "string" ? value : value?.skill ?? value?.slug ?? value?.value ?? "";
  return slugify(String(raw).replace(/^system\.skills\./, "").replace(/\.rank$/, ""));
}

const attributeKey = (value) => {
  const aliases = { strength: "str", dexterity: "dex", constitution: "con", intelligence: "int", wisdom: "wis", charisma: "cha" };
  const key = String(value ?? "").trim().toLowerCase();
  return aliases[key] ?? key;
};

function boostList(value) {
  const entries = Array.isArray(value) ? value : value && typeof value === "object" ? Object.values(value).flat() : [value];
  return entries.map(attributeKey).filter((entry) => ATTRIBUTES.includes(entry));
}

/** Smallest milestone (5, 10, 15, 20) at or above the level, or null. */
export function boostKey(level) {
  return BOOST_MILESTONES.find((m) => m >= level) ?? null;
}

/**
 * Boosts stored under the milestone key after this level (Leveler buildBoostBucket).
 * plannedLevels: { [level]: levelData } for the gradual variant, which reads the other levels of the group.
 */
function boostBucket(existing, level, boosts, { gradualBoosts, plannedLevels }) {
  const planned = boostList(boosts);
  if (!gradualBoosts) return [...boostList(existing), ...planned];
  const groupLevels = getGradualBoostGroupLevels(level);
  const currentIndex = groupLevels.indexOf(level);
  if (currentIndex < 0) return [...boostList(existing), ...planned];
  if (planned.length > 1) return planned.slice(0, currentIndex + 1);
  const bucket = boostList(existing);
  for (const [index, groupLevel] of groupLevels.entries()) {
    if (index > currentIndex) break;
    const other = groupLevel === level ? planned[0] : boostList(plannedLevels?.[groupLevel]?.abilityBoosts)[0];
    if (other) bucket[index] = other;
  }
  return bucket.slice(0, currentIndex + 1).filter(Boolean);
}

const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Everything the commit of one level writes.
 *
 * @param {object} input
 * @param {object} input.levelData  decisions of the level (Leveler format)
 * @param {number} input.level      the level being reached
 * @param {object} input.actorSnapshot { skills: {slug: rank} (prepared ranks), skillsSource: {slug: rank} (only skills
 *   set in the actor source; optional), lores: [{id, slug, name, rank}], boosts: {5: [...]},
 *   languages: [...], featSourceIds: [...], manualAttributes, gradualBoosts }
 * @param {object} [input.options]  { ancestralParagon, paragonGroup, dualClassGroup }
 * @param {object} [input.plannedLevels] { [level]: levelData }, only for the gradual boost variant
 */
export function buildCommitPlan({ levelData = {}, level, actorSnapshot = {}, options = {}, plannedLevels = {} }) {
  const skills = actorSnapshot.skills ?? {};
  const existingLores = actorSnapshot.lores ?? [];
  const summary = [];
  const unsupported = [];

  // Feats
  const feats = [];
  const taken = new Set(actorSnapshot.featSourceIds ?? []);
  for (const key of COMMIT_FEAT_KEYS) {
    for (const entry of levelData[key] ?? []) {
      if (!entry?.uuid) continue;
      const repeatable = Number(entry.maxTakable ?? entry.system?.maxTakable ?? 1) > 1;
      if (!repeatable && taken.has(entry.uuid)) continue;
      taken.add(entry.uuid);
      feats.push({
        uuid: entry.uuid,
        key,
        name: entry.name ?? null,
        location: featLocation(key, level, options),
        level,
        choiceSelections: entry.choiceSelections ?? {},
      });
      summary.push({ kind: "feat", label: entry.name ?? entry.uuid, detail: featChoiceLabel(entry) });
    }
  }

  // Skills
  const update = {};
  const snapshotUpdate = {};
  const touch = (path, oldValue, newValue) => {
    if (!(path in snapshotUpdate)) snapshotUpdate[path] = structuredClone(oldValue);
    update[path] = newValue;
  };
  const rankNow = (slug) => (`system.skills.${slug}.rank` in update ? update[`system.skills.${slug}.rank`] : Number(skills[slug] ?? 0));
  // What the source holds (the way back); "fehlt" when the sheet never set the skill.
  const sourceRank = (slug) => {
    const source = actorSnapshot.skillsSource;
    if (!source) return skills[slug] ?? 0;
    return slug in source ? source[slug] : MISSING;
  };
  // Only the fixed skill list is a normal skill; the actor's source holds just the skills set in the sheet.
  const isLore = (slug) => !SKILLS.includes(slug);
  const loreWanted = new Map();
  const wantLore = (rawSlug, toRank) => {
    const slug = normalizeLoreSlug(rawSlug);
    if (!loreWanted.has(slug) || toRank > loreWanted.get(slug)) loreWanted.set(slug, toRank);
  };

  const rankMismatch = [];
  const intTrained = new Set((levelData.intBonusSkills ?? []).map(skillSlug).filter((slug) => slug && !isLore(slug)));
  const increases = [...(levelData.skillIncreases ?? []), ...(levelData.customSkillIncreases ?? [])];
  for (const increase of increases) {
    const slug = skillSlug(increase?.skill);
    const toRank = Number(increase?.toRank);
    if (!slug || !Number.isFinite(toRank)) continue;
    if (isLore(slug)) {
      wantLore(slug, toRank);
      continue;
    }
    // Jules, 18.12.2026: only rule-conforming levels are written. An increase must raise the rank by exactly
    // one (a skill the Int bonus of the same level trains counts as trained); anything else is reported.
    const expected = Math.max(rankNow(slug), intTrained.has(slug) ? 1 : 0) + 1;
    if (toRank !== expected) {
      rankMismatch.push({ skill: slug, toRank, expected });
      continue;
    }
    touch(`system.skills.${slug}.rank`, sourceRank(slug), toRank);
    summary.push({ kind: "skill", label: slug, detail: String(toRank), rank: toRank });
  }
  for (const raw of levelData.intBonusSkills ?? []) {
    const slug = skillSlug(raw);
    if (!slug) continue;
    if (isLore(slug)) {
      wantLore(slug, 1);
      continue;
    }
    if (rankNow(slug) < 1) {
      touch(`system.skills.${slug}.rank`, sourceRank(slug), 1);
      summary.push({ kind: "skill", label: slug, detail: "1", rank: 1, intBonus: true });
    }
  }

  // Lores
  const loreUpdates = [];
  const loreCreates = [];
  const snapshotLores = [];
  for (const [slug, toRank] of loreWanted) {
    const existing = existingLores.find((l) => normalizeLoreSlug(l.slug ?? l.name) === slug);
    if (existing) {
      if (toRank > Number(existing.rank ?? 0)) {
        loreUpdates.push({ id: existing.id, rank: toRank });
        snapshotLores.push({ id: existing.id, rank: Number(existing.rank ?? 0) });
        summary.push({ kind: "lore", label: existing.name ?? loreName(slug), detail: String(toRank), rank: toRank });
      }
    } else {
      const name = loreName(slug);
      loreCreates.push({ name, rank: toRank });
      summary.push({ kind: "lore", label: name, detail: String(toRank), rank: toRank });
    }
  }

  // Attribute boosts
  const boosts = boostList(levelData.abilityBoosts);
  const key = boostKey(level);
  if (boosts.length && key) {
    if (actorSnapshot.manualAttributes === true) unsupported.push(UNSUPPORTED.MANUAL_ATTRIBUTES);
    else {
      const old = actorSnapshot.boosts?.[key] ?? [];
      const bucket = boostBucket(old, level, boosts, { gradualBoosts: actorSnapshot.gradualBoosts === true, plannedLevels });
      if (!sameJson(old, bucket)) touch(`system.build.attributes.boosts.${key}`, old, bucket);
      for (const boost of boosts) summary.push({ kind: "boost", label: boost, detail: "" });
    }
  }

  // Languages
  const currentLanguages = actorSnapshot.languages ?? [];
  const wantedLanguages = (levelData.intBonusLanguages ?? []).filter((l) => typeof l === "string" && l.trim());
  const merged = [...new Set([...currentLanguages, ...wantedLanguages])];
  if (merged.length !== currentLanguages.length) {
    touch("system.details.languages.value", currentLanguages, merged);
    for (const language of merged.filter((l) => !currentLanguages.includes(l))) {
      summary.push({ kind: "language", label: language, detail: "" });
    }
  }

  return {
    feats,
    update,
    loreUpdates,
    loreCreates,
    snapshot: { update: snapshotUpdate, lores: snapshotLores },
    summary,
    unsupported,
    rankMismatch,
  };
}

/** What the way back needs, from the marker (flags.pf2e-cm.pendingOperation). */
export function rollbackPlan(marker) {
  return {
    deleteItemIds: [...(marker?.createdItemIds ?? [])],
    update: structuredClone(marker?.snapshot?.update ?? {}),
    loreRestores: structuredClone(marker?.snapshot?.lores ?? []),
    grantedBy: structuredClone(marker?.snapshot?.grantedBy ?? {}),
    hp: marker?.snapshot?.hp ?? null,
    // Z5a: item update that puts the spell slots of the class entry back (null: none were written)
    slotRestore: slotRestore(marker?.snapshot?.spellSlots),
    phase: marker?.phase ?? "A",
  };
}

/** Static item uuids of the GrantItem rules of the planned feat sources (rule.uuid, a string). */
export function grantItemUuids(sources) {
  const uuids = new Set();
  for (const source of sources ?? []) {
    for (const rule of source?.system?.rules ?? []) {
      if (rule?.key === "GrantItem" && typeof rule.uuid === "string" && rule.uuid) uuids.add(rule.uuid);
    }
  }
  return [...uuids];
}

/**
 * Step A: the old grantedBy of the actor's items that a GrantItem of a planned feat could re-point
 * (PF2e re-points an existing item instead of creating a duplicate). items: [{ id, sourceId, grantedBy }]
 * with grantedBy the flags.pf2e.grantedBy object or null. Returns { [id]: grantedBy | null }.
 */
export function grantedBySnapshot(items, uuids) {
  const wanted = new Set(uuids);
  const result = {};
  for (const item of items ?? []) {
    if (item?.sourceId && wanted.has(item.sourceId)) result[item.id] = structuredClone(item.grantedBy ?? null);
  }
  return result;
}

/**
 * What the way back does with the actor's items. items: [{ id, grantedById, grantedBy }] (all items now).
 * - deleteIds: ids in the marker that still exist plus every item whose grantedBy leads, over any number of
 *   steps, to one of them. Items that were already there (keys of snapshot.grantedBy) are never deleted.
 * - regrant: those old items that PF2e re-pointed to a created item: back to the old value, or null = drop the flag.
 */
export function rollbackItems({ marker, items }) {
  const old = marker?.snapshot?.grantedBy ?? {};
  const present = new Map((items ?? []).map((item) => [item.id, item]));
  const doomed = new Set((marker?.createdItemIds ?? []).filter((id) => present.has(id) && !(id in old)));
  let grew = true;
  while (grew) {
    grew = false;
    for (const item of present.values()) {
      if (doomed.has(item.id) || item.id in old) continue;
      if (item.grantedById && doomed.has(item.grantedById)) {
        doomed.add(item.id);
        grew = true;
      }
    }
  }
  const created = new Set(marker?.createdItemIds ?? []);
  const regrant = [];
  for (const [id, before] of Object.entries(old)) {
    const item = present.get(id);
    if (!item) continue;
    const pointsAtNew = item.grantedById && (doomed.has(item.grantedById) || created.has(item.grantedById));
    if (pointsAtNew) regrant.push({ id, grantedBy: before ?? null });
  }
  return { deleteIds: [...doomed], regrant };
}

/** PF2e's own test for item choices (ChoiceSet #hasItemChoices). */
function hasItemChoices(rule) {
  if (rule.allowedDrops) return true;
  const choices = rule.choices;
  if (Array.isArray(choices)) return choices.some((c) => typeof c?.value === "string" && /^(Compendium|Item|Actor)\./.test(c.value));
  return Boolean(choices) && typeof choices === "object" && !choices.config;
}

/** allowCustom with item choices: PF2e sets the rule ignored without a dialog (choice-set preCreate), nothing was asked. */
const ignoredWithoutDialog = (rule) => rule.allowCustom === true && hasItemChoices(rule);

/**
 * Check after step B1.
 * feats: planned feats of the commit plan. created: what the actor now holds from the creation, as
 * [{ id, name, sourceId, grantedBy, rules }] with rules = the item's source rules.
 * prompts: names of dialogs the guard closed.
 * expected: [{ uuid, name }] class features the module created itself (K1); each must be there.
 * Returns { ok, reasons, items, featUuids }: items are names for the message, featUuids the planned feats
 * that must be marked "desktop".
 */
export function verifyCreated({ feats = [], created = [], prompts = [], expected = [] }) {
  const reasons = new Set();
  const items = new Set();
  const featUuids = new Set();
  const byId = new Map(created.map((item) => [item.id, item]));
  const rootOf = (item) => {
    let current = item;
    for (let i = 0; i < 10 && current?.grantedBy && byId.has(current.grantedBy); i += 1) current = byId.get(current.grantedBy);
    return current;
  };

  if (prompts.length) {
    reasons.add("choice-prompt");
    for (const name of prompts) if (name) items.add(name);
    const named = feats.filter((f) => f.name && prompts.includes(f.name));
    // A prompt of a class feature the module created itself is not the fault of a planned feat.
    const ownFeature = expected.some((f) => f.name && prompts.includes(f.name));
    const blamed = named.length ? named : ownFeature ? [] : feats.filter((f) => Object.keys(f.choiceSelections ?? {}).length);
    for (const feat of blamed) featUuids.add(feat.uuid);
  }

  // Every planned feat must be there (multiset by source id).
  const available = created.map((item) => item.sourceId).filter(Boolean);
  for (const feat of feats) {
    const index = available.indexOf(feat.uuid);
    if (index < 0) {
      reasons.add("item-missing");
      items.add(feat.name ?? feat.uuid);
    } else available.splice(index, 1);
  }

  for (const feature of expected) {
    const index = available.indexOf(feature.uuid);
    if (index < 0) {
      reasons.add("item-missing");
      items.add(feature.name ?? feature.uuid);
    } else available.splice(index, 1);
  }

  // A ChoiceSet that PF2e could not fill is ignored without a selection.
  for (const item of created) {
    const open = (item.rules ?? []).some(
      (rule) =>
        rule?.key === "ChoiceSet" &&
        (rule.selection === undefined || rule.selection === null) &&
        rule.ignored === true &&
        !ignoredWithoutDialog(rule),
    );
    if (!open) continue;
    reasons.add("choice-prompt");
    const root = rootOf(item);
    items.add(root?.name ?? item.name);
    const planned = feats.find((f) => f.uuid === root?.sourceId || f.uuid === item.sourceId);
    if (planned) featUuids.add(planned.uuid);
  }

  return { ok: reasons.size === 0, reasons: [...reasons], items: [...items].filter(Boolean), featUuids: [...featUuids] };
}
