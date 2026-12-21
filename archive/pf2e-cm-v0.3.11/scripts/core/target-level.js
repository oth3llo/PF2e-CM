import { MAX_LEVEL } from "./constants.js";

/**
 * Target level for the GM's sync (M3, Jules 16.12.2026). The GM chooses
 * either one level for the whole group or one level per character of the
 * group (not per player). The sync brings each sheet up to its target; it
 * never lowers a level.
 *
 * Stored as a world setting: { mode: "group" | "character", groupLevel, perActor: { [actorUuid]: level } }.
 */

export const TARGET_MODE = Object.freeze({ GROUP: "group", CHARACTER: "character" });

const clampLevel = (value) => {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value !== "number" && typeof value !== "string") return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 ? Math.min(MAX_LEVEL, n) : null;
};

/** Defensive read of the stored setting. */
export function normalizeTarget(raw) {
  const mode = raw?.mode === TARGET_MODE.CHARACTER ? TARGET_MODE.CHARACTER : TARGET_MODE.GROUP;
  const perActor = {};
  for (const [uuid, level] of Object.entries(raw?.perActor ?? {})) {
    const l = clampLevel(level);
    if (l) perActor[uuid] = l;
  }
  return { mode, groupLevel: clampLevel(raw?.groupLevel), perActor };
}

/**
 * Level the sync brings this character to: the group level or its own one;
 * without a value, or below the sheet, the sheet's level (nothing to do).
 */
export function targetLevelFor(raw, actorUuid, actualLevel) {
  const target = normalizeTarget(raw);
  const wanted = target.mode === TARGET_MODE.GROUP ? target.groupLevel : target.perActor[actorUuid] ?? null;
  return Math.max(actualLevel, wanted ?? actualLevel);
}

/**
 * New setting with the target set: level for the group (mode group) or for
 * one character (mode character). Returns a new object.
 */
export function withTarget(raw, { mode, groupLevel, actorUuid, level }) {
  const target = normalizeTarget(raw);
  const next = { ...target, perActor: { ...target.perActor } };
  if (mode) next.mode = mode === TARGET_MODE.CHARACTER ? TARGET_MODE.CHARACTER : TARGET_MODE.GROUP;
  if (groupLevel !== undefined) next.groupLevel = clampLevel(groupLevel);
  if (actorUuid) {
    const l = clampLevel(level);
    if (l) next.perActor[actorUuid] = l;
    else delete next.perActor[actorUuid];
  }
  return next;
}

/**
 * Level-up from the macro (M3, S2): the target one level higher for the whole group or for one
 * character. sheetLevels: { [actorUuid]: level } of every character of the group.
 *
 * - Group: mode group, groupLevel = highest target of the group + 1 (a target below the sheet
 *   counts as the sheet level, so the step is never swallowed by an old, lower value).
 * - One character: its target + 1. Coming from mode group, every character keeps its current
 *   target as its own value first, so switching the mode lowers nobody.
 * Capped at MAX_LEVEL. Returns a new object.
 */
export function raiseTarget(raw, { actorUuid = null, sheetLevels = {} } = {}) {
  const target = normalizeTarget(raw);
  const current = (uuid) => targetLevelFor(target, uuid, Number(sheetLevels[uuid] ?? 1));
  if (!actorUuid) {
    const highest = Math.max(0, ...Object.keys(sheetLevels).map(current), target.mode === TARGET_MODE.GROUP ? target.groupLevel ?? 0 : 0);
    return { ...target, mode: TARGET_MODE.GROUP, groupLevel: Math.min(MAX_LEVEL, Math.max(1, highest + 1)) };
  }
  const perActor = { ...target.perActor };
  if (target.mode === TARGET_MODE.GROUP) for (const uuid of Object.keys(sheetLevels)) perActor[uuid] = current(uuid);
  perActor[actorUuid] = Math.min(MAX_LEVEL, current(actorUuid) + 1);
  return { ...target, mode: TARGET_MODE.CHARACTER, perActor };
}
