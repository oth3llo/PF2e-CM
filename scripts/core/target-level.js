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
