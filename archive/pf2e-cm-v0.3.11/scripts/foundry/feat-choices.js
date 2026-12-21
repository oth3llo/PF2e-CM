import { MODULE_ID } from "../core/constants.js";
import {
  CHOICE_MODE,
  DESKTOP_REASON,
  classifyChoiceRules,
  desktopClassification,
  openPickRules,
  presetChoiceSelections,
} from "../core/feat-choices.js";

/**
 * Foundry side of the choices inside feats (L5a). Reads only: the options come
 * from a temporary item on a clone of the actor, built like PF2e builds items
 * before adding them (ItemPF2e.createDocuments in 8.7.2). Nothing is written.
 *
 * Any failure turns the feat into "desktop" (not selectable in the picker),
 * never into a crash.
 */

/** uuid -> classification (settled results only). */
const classifications = new Map();
const inflight = new Map();
const listeners = new Set();

/** Cached classification of a feat, or null while unknown. Synchronous, for rendering. */
export function cachedFeatChoices(uuid) {
  return classifications.get(uuid) ?? null;
}

/** Called after new classifications arrived (the UI draws again). Returns an unsubscribe function. */
export function onFeatChoicesLoaded(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Tests: forget everything. */
export function resetFeatChoices() {
  classifications.clear();
  inflight.clear();
}

/** Mark a feat as desktop after a failure at a later step (e.g. no options). */
export function markFeatDesktop(uuid, reason = DESKTOP_REASON.ERROR) {
  classifications.set(uuid, desktopClassification(reason));
}

async function classify(featUuid) {
  const feat = await fromUuid(featUuid);
  if (!feat) return desktopClassification(DESKTOP_REASON.ERROR);
  const source = typeof feat.toObject === "function" ? feat.toObject() : feat;
  const rules = source?.system?.rules ?? [];
  const grantedChoiceUuids = [];
  for (const rule of rules) {
    // Only static UUIDs; a dynamic one ({item|...}) is unknown before the feat is added.
    if (rule?.key !== "GrantItem" || typeof rule.uuid !== "string" || rule.uuid.includes("{")) continue;
    try {
      const granted = await fromUuid(rule.uuid);
      const grantedRules = granted?.system?.rules ?? [];
      if (grantedRules.some((r) => r?.key === "ChoiceSet" && r.selection == null)) grantedChoiceUuids.push(rule.uuid);
    } catch {
      // A grant that cannot be read is treated as one with a choice: better desktop than a wrong guess.
      grantedChoiceUuids.push(rule.uuid);
    }
  }
  return classifyChoiceRules(rules, { grantedChoiceUuids });
}

/**
 * Classification of a feat's choice rules (see classifyChoiceRules), cached per uuid.
 * Never throws: an error gives a desktop classification.
 */
export async function inspectFeatChoices(_actor, featUuid) {
  const known = classifications.get(featUuid);
  if (known) return known;
  if (!inflight.has(featUuid)) {
    const run = classify(featUuid)
      .catch((err) => {
        console.debug(`${MODULE_ID} | feat choices: ${featUuid}`, err);
        return desktopClassification(DESKTOP_REASON.ERROR);
      })
      .then((result) => {
        classifications.set(featUuid, result);
        return result;
      })
      .finally(() => inflight.delete(featUuid));
    inflight.set(featUuid, run);
  }
  return inflight.get(featUuid);
}

/**
 * Classify many feats in the background, a few at a time. Resolves with the number of newly known
 * classifications; listeners are told once at the end. Never throws.
 */
export async function classifyFeats(actor, uuids, { concurrency = 6 } = {}) {
  const todo = [...new Set(uuids)].filter((uuid) => uuid && !classifications.has(uuid));
  if (!todo.length) return 0;
  let next = 0;
  const worker = async () => {
    while (next < todo.length) await inspectFeatChoices(actor, todo[next++]);
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, todo.length) }, worker));
  for (const fn of [...listeners]) {
    try {
      fn(todo);
    } catch (err) {
      console.error(`${MODULE_ID} |`, err);
    }
  }
  return todo.length;
}

/** Uuids without a known classification (for background loading). */
export function unclassified(uuids) {
  return [...new Set(uuids)].filter((uuid) => uuid && !classifications.has(uuid));
}

const localize = (key) => (typeof key === "string" && globalThis.game?.i18n ? game.i18n.localize(key) : String(key ?? ""));

/** Roll options as PF2e's ChoiceSet preCreate builds them. */
function rollOptionsOf(item) {
  return new Set([item.actor.getRollOptions(), item.getRollOptions("parent")].flat());
}

function cloneValue(value) {
  return value !== null && typeof value === "object" ? structuredClone(value) : value;
}

/**
 * The next open choice of a feat given the choices made so far.
 * selections: { [ruleIndex]: { flag, value, label?, skipped? } } (a skipped rule has value null).
 *
 * Returns { skipped, next }:
 * - skipped: { [ruleIndex]: { flag, value: null, label: "", skipped: true } } for rules whose predicate does not
 *   hold (PF2e does not ask them either); the caller adds them to its selections.
 * - next: { index, flag, prompt, options: [{ value, label, img }] } for the first rule still open, or null
 *   when everything is chosen.
 * Returns { desktop: true, reason } when the feat cannot be handled here (error, no options).
 */
export async function choiceOptions(actor, featUuid, selections = {}) {
  try {
    const classification = await inspectFeatChoices(actor, featUuid);
    if (classification.mode === CHOICE_MODE.DESKTOP) {
      return { desktop: true, reason: classification.rules.find((r) => r.mode === CHOICE_MODE.DESKTOP)?.reason ?? DESKTOP_REASON.ERROR };
    }
    const open = openPickRules(classification, selections);
    if (!open.length) return { skipped: {}, next: null };

    const feat = await fromUuid(featUuid);
    const source = presetChoiceSelections(feat.toObject(), selections);
    const clone = actor.clone({}, { keepId: true });
    const item = new CONFIG.Item.documentClass(source, { parent: clone });
    item.prepareActorData?.();
    const rules = item.prepareRuleElements({ suppressWarnings: true });
    const skipped = {};
    for (const entry of open) {
      // PF2e skips rules it cannot build, so the array index may differ from the source index.
      const rule = rules.find((r) => r.sourceIndex === entry.index) ?? null;
      if (!rule || rule.key !== "ChoiceSet" || typeof rule.inflateChoices !== "function") {
        return { desktop: true, reason: DESKTOP_REASON.ERROR };
      }
      const rollOptions = rollOptionsOf(item);
      const predicate = rule.resolveInjectedProperties(rule.predicate);
      // Like preCreate: a feat suppressed by another one, or a predicate that does not hold, is not asked.
      if (item.suppressed || !predicate.test(rollOptions)) {
        skipped[entry.index] = { flag: rule.flag ?? entry.flag, value: null, label: "", skipped: true };
        continue;
      }
      const options = (await rule.inflateChoices(rollOptions, [item])).map((o) => ({
        value: cloneValue(o.value),
        label: String(o.label ?? ""),
        img: o.img ?? null,
      }));
      if (!options.length) return { desktop: true, reason: DESKTOP_REASON.EMPTY };
      return { skipped, next: { index: entry.index, flag: rule.flag ?? entry.flag, prompt: localize(rule.prompt), options } };
    }
    return { skipped, next: null };
  } catch (err) {
    console.warn(`${MODULE_ID} | feat choice options failed`, err);
    return { desktop: true, reason: DESKTOP_REASON.ERROR };
  }
}

/**
 * True when the stored choices of a feat still fit what PF2e offers now: every stored value is one of the
 * options PF2e builds today (in order, like its dialog would ask). Reads only. Used right before the
 * commit, because PF2e's preselection only skips its dialog for a value it lists (#getPreselection).
 */
export async function storedChoicesStillValid(actor, featUuid, stored) {
  const selections = {};
  for (let guard = 0; guard < 20; guard += 1) {
    const result = await choiceOptions(actor, featUuid, selections);
    if (result.desktop) return false;
    Object.assign(selections, result.skipped);
    if (!result.next) return true;
    const saved = stored?.choiceSelections?.[result.next.index];
    if (!saved || saved.value === null || saved.value === undefined) return false;
    const wanted = JSON.stringify(saved.value);
    if (!result.next.options.some((option) => JSON.stringify(option.value) === wanted)) return false;
    selections[result.next.index] = saved;
  }
  return false;
}
