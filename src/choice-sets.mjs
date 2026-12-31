/**
 * Choices inside a feat (L5a): PF2e rule elements "ChoiceSet" ask the player
 * for a value (a skill for Assurance, ...) when the feat is added to a
 * character. The mobile picker asks right away and stores the value, so the
 * later commit (L5) can hand it to PF2e as `rule.selection`; PF2e then skips
 * its own dialog (ChoiceSetRuleElement#getPreselection, checked in 8.7.2).
 *
 * Pure logic, no Foundry globals (ported from the archived module, v0.3.11). The Foundry side (choice-options.mjs)
 * builds the options from PF2e itself.
 *
 * Values are stored exactly as PF2e lists them (string, number or object),
 * never converted to a string.
 */

// LIVE: the feat grants an item that asks its own question (ChoiceSet inside a granted item). The question cannot be
// answered in advance (the grant may depend on an earlier choice), so the module asks it while PF2e creates the item.
export const CHOICE_MODE = Object.freeze({ NONE: "none", PICK: "pick", LIVE: "live", DESKTOP: "desktop" });

/** Reasons a choice cannot be made on the phone (keys, not texts). */
export const DESKTOP_REASON = Object.freeze({
  OWNED_ITEMS: "owned-items",
  QUERY: "query",
  GRANTED_CHOICE: "granted-choice",
  DROPS_ONLY: "drops-only",
  NO_CHOICES: "no-choices",
  ERROR: "error",
  EMPTY: "empty",
});

const isObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/** PF2e treats a missing or null selection as "not chosen yet". */
const hasSelection = (rule) => rule?.selection !== undefined && rule?.selection !== null;

/** Flag as PF2e writes it: an explicit flag without anything but letters, digits and hyphen. */
function explicitFlag(rule) {
  return typeof rule?.flag === "string" && rule.flag.length > 0 ? rule.flag.replace(/[^-a-z0-9]/gi, "") : null;
}

/** Mode and reason of one ChoiceSet rule. */
function classifyChoiceSet(rule) {
  const choices = rule.choices;
  if (Array.isArray(choices)) return { mode: CHOICE_MODE.PICK };
  if (typeof choices === "string" && choices.length > 0) return { mode: CHOICE_MODE.PICK };
  if (isObject(choices)) {
    // "query" is ignored by PF2e since Foundry 11.
    if ("query" in choices) return { mode: CHOICE_MODE.DESKTOP, reason: DESKTOP_REASON.QUERY };
    // "ownedItems": PF2e lists the actor's own matching items itself (inflateChoices); an empty list falls back to desktop in choice-options.mjs.
    if (choices.ownedItems) return { mode: CHOICE_MODE.PICK };
    if (choices.config || Array.isArray(choices.filter) || choices.attacks || choices.unarmedAttacks) {
      return { mode: CHOICE_MODE.PICK };
    }
    // An empty object offers nothing to choose from.
    return { mode: CHOICE_MODE.DESKTOP, reason: DESKTOP_REASON.NO_CHOICES };
  }
  // No list at all: only drag and drop can fill it.
  if (rule.allowedDrops) return { mode: CHOICE_MODE.DESKTOP, reason: DESKTOP_REASON.DROPS_ONLY };
  return { mode: CHOICE_MODE.DESKTOP, reason: DESKTOP_REASON.NO_CHOICES };
}

/**
 * Which rules of a feat ask for a choice, and whether the phone can handle them.
 * rules: system.rules of the feat source. grantedChoiceUuids: UUIDs of granted
 * items that have ChoiceSet rules themselves (the Foundry side looks them up).
 *
 * Returns { mode, rules: [{ index, flag, kind, mode, reason }] }. kind is
 * "choiceSet" or "grantItem". Overall mode: "none" without such rules, "desktop"
 * as soon as one rule is desktop, "pick" when a ChoiceSet of the feat itself is open, else "live" (only granted items ask). ChoiceSets that already carry a
 * selection in the source are not asked by PF2e and do not count.
 */
export function classifyChoiceRules(rules, { grantedChoiceUuids = [] } = {}) {
  const granted = new Set(grantedChoiceUuids);
  const out = [];
  (Array.isArray(rules) ? rules : []).forEach((rule, index) => {
    if (!isObject(rule)) return;
    if (rule.key === "ChoiceSet") {
      if (hasSelection(rule)) return;
      out.push({ index, flag: explicitFlag(rule), kind: "choiceSet", ...classifyChoiceSet(rule) });
    } else if (rule.key === "GrantItem" && typeof rule.uuid === "string" && granted.has(rule.uuid)) {
      out.push({ index, flag: null, kind: "grantItem", mode: CHOICE_MODE.LIVE, reason: DESKTOP_REASON.GRANTED_CHOICE });
    }
  });
  const mode = out.length === 0
    ? CHOICE_MODE.NONE
    : out.some((r) => r.mode === CHOICE_MODE.DESKTOP) ? CHOICE_MODE.DESKTOP
      : out.some((r) => r.mode === CHOICE_MODE.PICK) ? CHOICE_MODE.PICK : CHOICE_MODE.LIVE;
  return { mode, rules: out };
}

/** A classification for a feat that cannot be handled (error, empty option list). */
export function desktopClassification(reason = DESKTOP_REASON.ERROR) {
  return { mode: CHOICE_MODE.DESKTOP, rules: [{ index: -1, flag: null, kind: "choiceSet", mode: CHOICE_MODE.DESKTOP, reason }] };
}

/** Indices of the ChoiceSet rules still to ask, in order, skipping those in `done` (an object keyed by index). */
export function openPickRules(classification, done = {}) {
  return (classification?.rules ?? []).filter((r) => r.kind === "choiceSet" && r.mode === CHOICE_MODE.PICK && !(r.index in (done ?? {})));
}

/**
 * Feat source with the player's choices set as rule selections, so PF2e skips its dialog.
 * choices: { [ruleIndex]: { flag, value } }. Only ChoiceSet rules without a selection of their own are
 * changed; a value of null or undefined (skipped rule) changes nothing. The input stays untouched.
 * Also writes flags.pf2e.rulesSelections[flag], like PF2e's constructor does for the item.
 */
export function presetChoiceSelections(itemSource, choices = {}) {
  const source = structuredClone(itemSource);
  const rules = source?.system?.rules;
  if (!Array.isArray(rules)) return source;
  for (const [key, choice] of Object.entries(choices ?? {})) {
    const index = Number(key);
    const rule = rules[index];
    if (!isObject(rule) || rule.key !== "ChoiceSet" || hasSelection(rule)) continue;
    const value = choice?.value;
    if (value === undefined || value === null) continue;
    rule.selection = structuredClone(value);
    const flag = choice?.flag ?? explicitFlag(rule);
    if (typeof flag === "string" && flag) {
      source.flags ??= {};
      source.flags.pf2e ??= {};
      source.flags.pf2e.rulesSelections ??= {};
      source.flags.pf2e.rulesSelections[flag] = structuredClone(value);
    }
  }
  return source;
}

/** True when every pick rule of the classification has a stored value (a skipped rule counts, its value is null). */
export function choiceSetComplete(entry, classification) {
  // A desktop feat cannot be fixed on the phone; PF2e asks for its choices on the desktop sheet.
  if (classification?.mode === CHOICE_MODE.DESKTOP) return true;
  const stored = entry?.choiceSelections ?? {};
  return openPickRules(classification).every((rule) => {
    const choice = stored[rule.index];
    return choice !== undefined && choice !== null && choice.value !== undefined;
  });
}

/** Stored choices of a feat entry as "Label, Label" (skipped rules left out); "" for none. */
export function featChoiceLabel(entry) {
  return Object.keys(entry?.choiceSelections ?? {})
    .sort((a, b) => Number(a) - Number(b))
    .map((key) => entry.choiceSelections[key])
    .filter((choice) => choice && !choice.skipped && choice.value !== null && choice.value !== undefined)
    .map((choice) => String(choice.label ?? ""))
    .filter(Boolean)
    .join(", ");
}

/** Entry data for a planned feat from the chosen selections: { choiceSelections, choices } (both empty when nothing was chosen). */
export function choiceData(selections = {}) {
  const choiceSelections = {};
  const choices = {};
  for (const [index, choice] of Object.entries(selections ?? {})) {
    if (!choice) continue;
    choiceSelections[index] = {
      flag: choice.flag ?? null,
      value: structuredClone(choice.value ?? null),
      label: choice.label ?? "",
      ...(choice.skipped ? { skipped: true } : {}),
    };
    if (!choice.skipped && choice.flag && choice.value !== null && choice.value !== undefined) {
      choices[choice.flag] = structuredClone(choice.value);
    }
  }
  return { choiceSelections, choices };
}

/**
 * Planned feats of one level (Leveler level data) whose choices are still missing, as [{ name, uuid }].
 * classify: uuid -> classification or null (not known yet; such a feat is not reported, so nothing blocks).
 */
export function missingFeatChoices(levelData, featKeys, classify) {
  const out = [];
  for (const key of featKeys) {
    for (const feat of levelData?.[key] ?? []) {
      const classification = feat?.uuid ? classify(feat.uuid) : null;
      if (classification && !choiceSetComplete(feat, classification)) out.push({ name: feat.name ?? null, uuid: feat.uuid });
    }
  }
  return out;
}

/**
 * Apply known classifications to picker rows (mutates them): a feat with mode "desktop" is no longer
 * selectable and gets the blocked marker { choiceDesktop: true }. Idempotent. Returns the number of rows changed.
 * modeOf: uuid -> mode string or null (unknown, row stays as it is).
 */
export function applyChoiceModes(rows, modeOf) {
  let changed = 0;
  for (const row of rows) {
    if (row.choiceDesktop || modeOf(row.uuid) !== CHOICE_MODE.DESKTOP) continue;
    row.choiceDesktop = true;
    row.selectable = false;
    row.review = false;
    row.blocked = [...(row.blocked ?? []), { choiceDesktop: true }];
    changed += 1;
  }
  return changed;
}
