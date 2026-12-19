import { emptyPlan } from "../core/plan.js";
import { toLevelerPlan } from "../core/plan-leveler.js";
import { levelChoices } from "../core/level-choices.js";
import { slotOptions } from "../core/revision-slot.js";
import { scanRevision } from "../core/revision-scan.js";
import { ensureActorClassRegistered } from "../core/leveler/classes/ensure.js";
import { SETTING, getSetting } from "./settings.js";
import { actorLevel } from "./actors.js";
import { featCatalog, archetypeGates, variantOptions } from "./planning.js";
import { readActorSnapshot } from "./commit.js";
import { itemViews } from "./revision.js";

/** Slot group in system.location ("class-4") and the planner's choice type of that slot. */
const TYPE_OF_GROUP = Object.freeze({ class: "classFeat", skill: "skillFeat", general: "generalFeat", ancestry: "ancestryFeat", archetype: "archetypeFeat" });
const SLOT = /^([a-z-]+?)-(\d+)$/u;

/**
 * Feats the character took in a slot of a reached level (level 2 and up, the slots the planner knows),
 * oldest first: [{ itemId, name, level, group, type }]. Level 1 and feats outside a slot are not offered
 * (the sheet gives them with the character's creation).
 */
export function reachedFeatSlots(actor) {
  const out = [];
  for (const item of actor.items ?? []) {
    if (item.type !== "feat") continue;
    const location = item._source?.system?.location ?? item.system?.location;
    const match = SLOT.exec(String(typeof location === "string" ? location : ""));
    if (!match || !TYPE_OF_GROUP[match[1]]) continue;
    const level = Number(match[2]);
    if (level < 2 || level > actorLevel(actor)) continue;
    out.push({ itemId: item.id, name: item.name, level, group: match[1], type: TYPE_OF_GROUP[match[1]] });
  }
  return out.sort((a, b) => a.level - b.level || a.name.localeCompare(b.name));
}

/**
 * Feats that could have taken the place of one feat at its level: { rows, error }.
 * Rows come from core/revision-slot.js (strict reading of prerequisites on a past level). The old feat
 * and what hangs on it do not count as owned.
 */
export async function revisionCandidates(actor, oldItemId) {
  const slot = reachedFeatSlots(actor).find((s) => s.itemId === oldItemId);
  if (!slot) return { rows: [], error: "slot-mismatch" };
  const classDef = ensureActorClassRegistered(actor);
  if (!classDef) return { rows: [], error: "class-unknown" };
  const options = variantOptions(actor);
  const choice = levelChoices(classDef, slot.level, {}, options).find((c) => c.type === slot.type);
  if (!choice) return { rows: [], error: "slot-unknown" };
  const [feats, gates] = await Promise.all([featCatalog(), archetypeGates()]);
  const levelerPlan = toLevelerPlan(emptyPlan(actorLevel(actor)), { classSlug: classDef.slug });
  const scan = scanRevision({ items: itemViews(actor), targetIds: [oldItemId] });
  const rows = slotOptions({
    feats,
    gates,
    actor,
    levelerPlan,
    level: slot.level,
    choice,
    classDef,
    ledgerLevels: getSetting(SETTING.SYNC_LEDGER)?.[actor.uuid]?.levels ?? {},
    actualLevel: actorLevel(actor),
    currentRanks: readActorSnapshot(actor).skills,
    excludeIds: scan.deleteIds,
  });
  return { rows, choice, slot, error: null };
}

