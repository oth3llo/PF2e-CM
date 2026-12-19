import { parseAllPrerequisiteNodes } from "./leveler/prerequisites/parsers.js";
import { englishPrerequisiteView } from "./leveler/prerequisites/english-prerequisites.js";
import { featOptions } from "./level-choices.js";
import { ranksAfterLevel } from "./revision-verdict.js";

/**
 * Which feats a reached level's slot could have held (R4a, plan Erreichte-Stufen-aendern-plan.md).
 *
 * Leveler's prerequisite check reads the actor as it is now. For a level below the sheet level that is too
 * generous (an "expert in Athletics" feat looks fine at level 2 although the character was trained then).
 * So the check runs on a view of the actor at that level (`actorAtLevel`) and, stricter than for planned
 * levels (Jules, 19.12.2026: write only what can be checked): a feat is offered only when every
 * prerequisite is of a kind the view can answer. Attributes are never rewound (PF2e keeps only the
 * milestone sums), so a feat with an attribute prerequisite is not offered; neither is one with a
 * prerequisite the checker cannot read ("bitte prüfen").
 *
 * Pure: no Foundry globals; the caller passes the actor as it reads it.
 */

/** Prerequisite kinds the view at a level can answer, and which of them depend on proficiency ranks. */
const CHECKABLE = new Set(["skill", "anySkill", "recallKnowledgeSkill", "assuranceRecallKnowledgeSkill", "lore", "proficiency", "weaponFamilyProficiency", "level", "feat", "classFeature", "classIdentity", "ancestry", "ancestryFeatAccess", "heritage", "background"]);
const RANK_DEPENDENT = new Set(["skill", "anySkill", "recallKnowledgeSkill", "assuranceRecallKnowledgeSkill", "lore", "proficiency", "weaponFamilyProficiency"]);

function leafTypes(node, out) {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node.children)) node.children.forEach((child) => leafTypes(child, out));
  else if (node.child) leafTypes(node.child, out);
  else out.push(node.type ?? "unknown");
  return out;
}

/** { empty, checkable, rankDependent, types } for a feat's prerequisites. */
export function prerequisiteNeeds(feat) {
  const nodes = parseAllPrerequisiteNodes(englishPrerequisiteView(feat).feat);
  const types = nodes.flatMap((node) => leafTypes(node, []));
  return {
    empty: types.length === 0,
    checkable: types.every((type) => CHECKABLE.has(type)),
    rankDependent: types.some((type) => RANK_DEPENDENT.has(type)),
    types: [...new Set(types)],
  };
}

const SLOT = /^([a-z-]+?)-(\d+)$/u;
const slotLevel = (location) => {
  const match = SLOT.exec(String(location ?? ""));
  return match ? Number(match[2]) : null;
};

/** Items the character did not have at `level`: feats in a later slot, later class features, and what they granted. */
export function laterItemIds(items, level) {
  const later = new Set();
  for (const item of items ?? []) {
    const slot = slotLevel(item._source?.system?.location ?? item.system?.location);
    const category = item._source?.system?.category ?? item.system?.category;
    const itemLevel = Number(item._source?.system?.level?.value ?? item.system?.level?.value ?? 0);
    if (slot !== null && slot > level) later.add(item.id);
    else if (category === "classfeature" && slot === null && itemLevel > level) later.add(item.id);
  }
  // Children of those, any depth.
  let grew = true;
  while (grew) {
    grew = false;
    for (const item of items ?? []) {
      const parent = item._source?.flags?.pf2e?.grantedBy?.id ?? item.flags?.pf2e?.grantedBy?.id;
      if (parent && later.has(parent) && !later.has(item.id)) {
        later.add(item.id);
        grew = true;
      }
    }
  }
  return later;
}

class ItemList extends Array {
  static get [Symbol.species]() {
    return Array;
  }
  get contents() {
    return [...this];
  }
  get size() {
    return this.length;
  }
  get(id) {
    return this.find((item) => item.id === id);
  }
  has(id) {
    return this.some((item) => item.id === id);
  }
}

/**
 * The actor as it was after `level`: proficiency ranks as given, level set, items without `excludeIds`.
 * Attributes, ancestry, class and the rest stay as they are (see the file comment).
 * ranks: { skill: rank } or null (ranks then stay as they are now; the caller refuses rank-dependent checks).
 *
 * Built with Object.create, not a Proxy: Foundry defines `items` and `system` as read-only,
 * non-configurable properties, and a Proxy may not report another value for those (found in the
 * test world). The view inherits everything else, getters included, so `actor.class` and
 * `actor.heritage` read the view's items.
 */
export function actorAtLevel(actor, { level, ranks = null, excludeIds = new Set() }) {
  const items = ItemList.from([...(actor.items ?? [])].filter((item) => !excludeIds.has(item.id)));
  const system = Object.create(actor.system ?? {});
  if (ranks) {
    const skills = Object.fromEntries(Object.entries(actor.system?.skills ?? {}).map(([slug, data]) => [slug, { ...data, rank: ranks[slug] ?? data?.rank ?? 0 }]));
    Object.defineProperty(system, "skills", { value: skills, enumerable: true });
  }
  Object.defineProperty(system, "details", { value: { ...(actor.system?.details ?? {}), level: { ...(actor.system?.details?.level ?? {}), value: level } }, enumerable: true });
  const view = Object.create(actor);
  Object.defineProperty(view, "items", { value: items, enumerable: true });
  Object.defineProperty(view, "system", { value: system, enumerable: true });
  return view;
}

/**
 * Rows for the slot of the feat being replaced: featOptions on the view at that level, then the strict rule.
 * ctx: { feats, actor, levelerPlan, level, choice, classDef, gates, ledgerLevels, actualLevel, currentRanks, excludeIds }
 * Extra blocked entries: { revision: "attribute-or-unreadable", types } and { revision: "ledger-gap" }.
 */
export function slotOptions(ctx) {
  const { actor, level, actualLevel, ledgerLevels, currentRanks } = ctx;
  const ranks = ranksAfterLevel({ currentRanks, ledgerLevels, level, actualLevel });
  const later = laterItemIds([...(actor.items ?? [])], level);
  const view = actorAtLevel(actor, { level, ranks, excludeIds: new Set([...later, ...(ctx.excludeIds ?? [])]) });
  const rows = featOptions({ ...ctx, actor: view });
  return rows.map((row) => {
    const needs = prerequisiteNeeds(row.feat);
    const blocked = [...row.blocked];
    if (!needs.checkable) blocked.push({ revision: "attribute-or-unreadable", types: needs.types.filter((type) => !CHECKABLE.has(type)) });
    if (needs.rankDependent && !ranks) blocked.push({ revision: "ledger-gap" });
    if (row.review) blocked.push({ revision: "attribute-or-unreadable", types: ["unknown"] });
    return { ...row, blocked, selectable: blocked.length === 0, review: false };
  });
}
