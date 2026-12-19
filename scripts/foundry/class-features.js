import { MODULE_ID } from "../core/constants.js";
import { CHOICE_MODE, choicesComplete, presetChoiceSelections } from "../core/feat-choices.js";
import { CLASS_FEATURE_KEY, classFeatureChoice } from "../core/class-feature-choices.js";
import { actorLevel } from "./actors.js";
import { cachedFeatChoices, classifyFeats, inspectFeatChoices, storedChoicesStillValid } from "./feat-choices.js";

/**
 * Foundry side of the choices inside class features (K1, 0.3.7, plan Klassenmerkmal-Wahlen-plan.md).
 *
 * Planning reads which class features a level brings from the class item (system.items: level -> uuid)
 * and asks the choices of their ChoiceSet rules like those of a feat. Writing: PF2e adds the features of
 * a new level itself while the level is stored (CharacterPF2e._preUpdate) and would open its dialog there.
 * So the sync creates them first, in step B1, from class.createGrantedItems (PF2e's own source, so the
 * source id matches) with the planned choices as rule selections; PF2e then finds them on the actor.
 */

let validator = storedChoicesStillValid;

/** Tests: replace the check of stored choices against PF2e's options (null restores it). */
export function setChoiceValidatorForTests(fn) {
  validator = fn ?? storedChoicesStillValid;
}

/** uuid -> display name (the compendium's, translated when the world is). */
const names = new Map();
const warming = new Set();

/** The class features a level brings, as the class item lists them: [{ uuid, name }]. */
export function classFeatureRefs(actor, level) {
  const items = actor?.class?.system?.items;
  if (!items || typeof items !== "object") return [];
  return Object.values(items)
    .filter((entry) => entry?.uuid && Number(entry.level) === level)
    .map((entry) => ({ uuid: entry.uuid, name: names.get(entry.uuid) ?? entry.name ?? null }));
}

/**
 * Choices for the class features of a level, from the cache (synchronous, for rendering). Features whose
 * classification is not known yet are left out until warmClassFeatures has loaded them.
 */
export function classFeatureChoicesFor(actor, level, decisions = {}) {
  const out = [];
  const onSheet = new Set([...(actor?.items ?? [])].map((item) => item?._stats?.compendiumSource).filter(Boolean));
  for (const ref of classFeatureRefs(actor, level)) {
    if (onSheet.has(ref.uuid)) continue; // PF2e does not add it again, so nothing is asked
    const classification = cachedFeatChoices(ref.uuid);
    if (!classification || classification.mode === CHOICE_MODE.NONE) continue;
    out.push(classFeatureChoice({ ...ref, classification, stored: decisions?.[CLASS_FEATURE_KEY]?.[ref.uuid] ?? null }));
  }
  return out;
}

/** Load names and classifications of the class features of the levels fromLevel to toLevel; never throws. */
export async function loadClassFeatures(actor, fromLevel, toLevel) {
  try {
    const uuids = [];
    for (let level = Math.max(fromLevel, 1); level <= toLevel; level += 1) uuids.push(...classFeatureRefs(actor, level).map((r) => r.uuid));
    const unique = [...new Set(uuids)];
    await Promise.all(unique.filter((uuid) => !names.has(uuid)).map(async (uuid) => {
      try {
        const doc = await fromUuid(uuid);
        if (doc?.name) names.set(uuid, doc.name);
      } catch (err) {
        console.debug(`${MODULE_ID} | class feature name`, err);
      }
    }));
    await classifyFeats(actor, unique);
  } catch (err) {
    console.debug(`${MODULE_ID} | class features`, err);
  }
}

/** Background load for the planner; the UI draws again when classifications arrive (feat choice listeners). */
export function warmClassFeatures(actor, fromLevel, toLevel = 20) {
  const key = `${actor?.id}|${actor?.class?.id ?? actor?.class?.uuid ?? ""}|${fromLevel}|${toLevel}`;
  if (warming.has(key)) return;
  warming.add(key);
  loadClassFeatures(actor, fromLevel, toLevel).finally(() => warming.delete(key));
}

/** Tests: forget names. */
export function resetClassFeatures() {
  names.clear();
  warming.clear();
}

/**
 * The class features PF2e would add for the actor's next level, as PF2e's _preUpdate filters them:
 * from class.createGrantedItems (reads only), above the sheet's level, not yet on the actor by source id.
 */
export async function pendingClassFeatures(actor) {
  if (typeof actor?.class?.createGrantedItems !== "function") return [];
  const level = actorLevel(actor);
  const current = (actor.itemTypes?.feat ?? []).filter((feat) => feat.category === "classfeature");
  const granted = await actor.class.createGrantedItems({ level: level + 1 });
  return granted.filter((feature) => Number(feature.system?.level?.value) > level && !current.some((cf) => cf.sourceId === feature.sourceId));
}

/**
 * What the step to `level` does about class features. Reads only.
 * Returns { sources, expected, blocked }:
 * - blocked: [{ uuid, name, reason }] features with choices that are missing or no longer fit
 *   ("choices-missing", "choice-stale"); the level is not written then.
 * - sources: item sources to create in step B1 (every feature PF2e would add that the sheet can handle,
 *   choices preset), only when at least one feature has choices. Features that need the desktop stay
 *   with PF2e (its dialog; the GM answers it).
 * - expected: [{ uuid, name }] the features with choices (verified after B1).
 */
export async function prepareClassFeatureStep(actor, level, decisions = {}) {
  const none = { sources: [], expected: [], blocked: [] };
  const pending = await pendingClassFeatures(actor);
  if (!pending.length) return none;
  const infos = [];
  for (const feature of pending) {
    const uuid = feature.sourceId;
    const classification = uuid ? await inspectFeatChoices(actor, uuid) : { mode: CHOICE_MODE.NONE, rules: [] };
    infos.push({ feature, uuid, name: feature.name, classification });
  }
  const picks = infos.filter((i) => i.classification.mode === CHOICE_MODE.PICK);
  if (!picks.length) return none;
  const blocked = [];
  for (const info of picks) {
    const stored = decisions?.[CLASS_FEATURE_KEY]?.[info.uuid] ?? null;
    if (!stored || !choicesComplete(stored, info.classification)) blocked.push({ uuid: info.uuid, name: info.name, reason: "choices-missing" });
    else if (!(await validator(actor, info.uuid, stored))) blocked.push({ uuid: info.uuid, name: info.name, reason: "choice-stale" });
  }
  if (blocked.length) return { ...none, blocked };
  const sources = [];
  for (const info of infos.filter((i) => i.classification.mode !== CHOICE_MODE.DESKTOP)) {
    const stored = decisions?.[CLASS_FEATURE_KEY]?.[info.uuid];
    const data = foundry.utils.deepClone(info.feature.toObject());
    const source = info.classification.mode === CHOICE_MODE.PICK ? presetChoiceSelections(data, stored.choiceSelections) : data;
    source._id = foundry.utils.randomID(16);
    sources.push(source);
  }
  return { sources, expected: picks.map((i) => ({ uuid: i.uuid, name: i.name })), blocked: [] };
}

/** After B1: class features PF2e would still add and that this module meant to create itself (inconsistent: roll back). */
export async function leftoverPickFeatures(actor) {
  const left = await pendingClassFeatures(actor);
  const out = [];
  for (const feature of left) {
    const classification = feature.sourceId ? await inspectFeatChoices(actor, feature.sourceId) : null;
    if (classification?.mode === CHOICE_MODE.PICK) out.push(feature.name);
  }
  return out;
}
