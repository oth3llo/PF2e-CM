import { CHOICE_MODE, choiceData, choicesComplete } from "./feat-choices.js";

/**
 * Choices inside class features (K1, 0.3.7). PF2e adds the class features of a new level while it
 * stores the level and asks (ChoiceSet) for choices such as Fighter Weapon Mastery. The plan asks
 * for these choices up front, per level, in the same form as the choices inside planned feats.
 *
 * Stored in the decisions of a level, next to Leveler's own keys (which ignore it):
 *   decisions.classFeatureChoices = { [featUuid]: { uuid, name, choiceSelections, choices } }
 *
 * Pure logic, no Foundry globals. The Foundry side is scripts/foundry/class-features.js.
 */

export const CLASS_FEATURE_KEY = "classFeatureChoices";

/** Entry for one class feature with the choices made, as stored in the plan. */
export function storedClassFeature({ uuid, name }, selections = {}) {
  return { uuid, name: name ?? null, ...choiceData(selections) };
}

/** New decisions with the entry of one class feature set (entry null removes it). The input stays untouched. */
export function withClassFeatureChoice(decisions, uuid, entry) {
  const next = { ...(decisions ?? {}) };
  const all = { ...(next[CLASS_FEATURE_KEY] ?? {}) };
  if (entry) all[uuid] = structuredClone(entry);
  else delete all[uuid];
  if (Object.keys(all).length) next[CLASS_FEATURE_KEY] = all;
  else delete next[CLASS_FEATURE_KEY];
  return next;
}

/**
 * The choice entry the planner lists for one class feature of a level.
 * classification: classifyChoiceRules result (mode "pick" or "desktop"); stored: the plan's entry or null.
 * A desktop feature is not supported (PF2e asks the GM at the sheet), a pick feature without all its
 * choices is open (blocks the level in the sync).
 */
export function classFeatureChoice({ uuid, name, classification, stored = null }) {
  const desktop = classification?.mode === CHOICE_MODE.DESKTOP;
  const complete = !stored || choicesComplete(stored, classification);
  return {
    id: `classFeature:${uuid}`,
    type: "classFeature",
    supported: !desktop,
    optional: false,
    key: null,
    category: null,
    count: 1,
    source: null,
    label: name ?? null,
    allowedSkills: [],
    featUuid: uuid,
    selection: stored ?? null,
    ...(stored && !complete ? { choiceMissing: true } : {}),
  };
}
