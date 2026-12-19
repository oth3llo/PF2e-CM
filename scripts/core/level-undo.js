import { MISSING } from "./commit-plan.js";
import { scanRevision } from "./revision-scan.js";
import { normalizeTarget, TARGET_MODE } from "./target-level.js";

/**
 * Taking the top level back, N to N-1 (R7, ADR-004, plan Erreichte-Stufen-aendern-plan.md).
 * Pure: the Foundry adapter (foundry/level-undo.js) reads the actor into plain views, this file decides.
 *
 * Rule (Jules, 19.12.2026): only when everything fits exactly. What cannot be shown to be exactly what the
 * sync wrote counts as not clean, and nothing is written.
 */

export const UNDO_REASON = Object.freeze({
  DISABLED: "undo-disabled",
  LEVEL_NOT_TOP: "level-not-top",
  NO_ENTRY: "no-entry",
  NO_UNDO: "no-undo",
  REVISED: "revised-level",
  MARKER_OPEN: "marker-open",
  VARIANT: "unsupported-variant",
  DRIFT: "undo-drift",
  MANUAL: "manual-items",
  OLDER: "older-items",
  UNKNOWN_PATH: "undo-unknown-path",
});

/** Slot group in system.location ("class-4"): the level the item sits in. */
const SLOT = /^[a-z-]+?-(\d+)$/u;
/** A cascade child created longer than this before the ledger entry was written is not from the sync's step. */
export const OLDER_MS = 120_000;

const list = (value) => (Array.isArray(value) ? value : []);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/**
 * What the sync wrote at the paths of `undo.previous`, derived from the ledger entry (exact values, not "contains").
 * Returns { expected: { path: value }, unknown: [path] }; a path that cannot be derived is unknown (gradual
 * boosts write a bucket that depends on other levels).
 */
export function writtenValues(entry, undo) {
  const expected = {};
  const unknown = [];
  const increases = new Map(list(entry?.skillIncreases).map((i) => [i.skill, Number(i.toRank)]));
  for (const [path, old] of Object.entries(undo?.previous ?? {})) {
    let match = /^system\.skills\.([^.]+)\.rank$/u.exec(path);
    if (match) {
      const slug = match[1];
      if (increases.has(slug)) expected[path] = increases.get(slug);
      else if (list(entry?.intBonusSkills).includes(slug)) expected[path] = 1;
      else unknown.push(path);
      continue;
    }
    match = /^system\.build\.attributes\.boosts\.(\d+)$/u.exec(path);
    if (match) {
      const before = old === MISSING ? [] : old;
      if (Array.isArray(before)) expected[path] = [...before, ...list(entry?.boosts)];
      else unknown.push(path);
      continue;
    }
    if (path === "system.details.languages.value") {
      const before = old === MISSING ? [] : old;
      if (Array.isArray(before)) expected[path] = [...new Set([...before, ...list(entry?.intBonusLanguages)])];
      else unknown.push(path);
      continue;
    }
    unknown.push(path);
  }
  return { expected, unknown };
}

/**
 * Differences between the sheet and what the sync wrote at this level. `now`:
 *   values { [path]: current value }, loreRanks { [itemId]: rank }, slots { entryId, slots: { slotN: { max } } } | null,
 *   itemIds Set, pointers { [itemId]: current grantedBy id | null }, doomedIds Set (what the undo would delete).
 * Returns [{ what, name }].
 */
export function undoDrift({ entry, undo, now }) {
  const out = [];
  const { expected, unknown } = writtenValues(entry, undo);
  for (const path of unknown) out.push({ what: UNDO_REASON.UNKNOWN_PATH, name: path });
  for (const [path, value] of Object.entries(expected)) {
    const current = now.values?.[path];
    const equal = Array.isArray(value) && path.endsWith("languages.value")
      ? same([...new Set(list(current))].sort(), [...value].sort())
      : same(current, value);
    if (!equal) out.push({ what: "value-differs", name: path });
  }
  const maxIncrease = Math.max(1, ...list(entry?.skillIncreases).map((i) => Number(i.toRank) || 0));
  for (const lore of list(undo?.loreRanks)) {
    const rank = now.loreRanks?.[lore.id];
    if (!Number.isFinite(rank) || rank <= lore.rank || rank > maxIncrease) out.push({ what: "lore-differs", name: lore.id });
  }
  for (const feat of list(entry?.feats)) {
    if (feat.itemId && !now.itemIds?.has(feat.itemId)) out.push({ what: "item-missing", name: feat.name ?? feat.uuid });
  }
  for (const [id, old] of Object.entries(undo?.grantedBy ?? {})) {
    if (!now.itemIds?.has(id)) {
      out.push({ what: "grantedby-missing", name: id });
      continue;
    }
    // The old item must still hang on one of the items this undo deletes (re-pointed by the step), else someone changed it since.
    const pointer = now.pointers?.[id] ?? null;
    if (pointer !== (old?.id ?? null) && !now.doomedIds?.has(pointer)) out.push({ what: "grantedby-changed", name: id });
  }
  const slots = undo?.parts?.spellSlots;
  if (slots) {
    const sameEntry = now.slots?.entryId === slots.entryId;
    for (const [key, after] of Object.entries(slots.after ?? {})) {
      if (!sameEntry || Number(now.slots?.slots?.[key]?.max) !== Number(after.max)) out.push({ what: "spell-slots", name: key });
    }
  }
  return out;
}

/**
 * Items PF2e itself deletes when the level drops to N-1 (character/document.ts _preUpdate, 8.7.2): class features
 * of level N or higher without grantedBy. views: [{ id, type, category, level, grantedBy }].
 */
export function levelDropFeatures(views, newLevel) {
  return views.filter((v) => v.type === "feat" && v.category === "classfeature" && Number(v.level) > newLevel && !v.grantedBy).map((v) => v.id);
}

/**
 * Items that sit in a slot or were taken at level N but are not part of what the undo deletes: they would stay
 * in a slot that does not exist at N-1.
 */
export function manualItemsAt(views, level, doomedIds) {
  return views.filter((v) => !doomedIds.has(v.id) && v.type === "feat" && (v.slotLevel === level || v.taken === level)).map((v) => v.name);
}

/**
 * The whole decision. ctx:
 *   level, actualLevel, entry (ledger entry of level), markerOpen, variant { manualAttributes, gradualBoosts },
 *   views (item views as in revision-scan, plus type, category, level, createdTime, slotLevel, taken),
 *   now (see undoDrift), classItemUuids: Set (compendium ids of the class's features, level >= N), at (entry.at)
 * Returns { ok, reasons: [{ code, items? }], deleteIds, targetIds, detached, regrantIds }.
 */
export function levelUndoVerdict(ctx) {
  const { level, actualLevel, entry, views = [], now = {} } = ctx;
  const reasons = [];
  const add = (code, items) => reasons.push(items?.length ? { code, items } : { code });
  if (!Number.isInteger(level) || level < 2 || level !== actualLevel) add(UNDO_REASON.LEVEL_NOT_TOP);
  const undo = entry?.undo;
  if (!entry) add(UNDO_REASON.NO_ENTRY);
  else if (entry.levelSet === false) add(UNDO_REASON.NO_ENTRY);
  else if (!undo || undo.version !== 1 || !Array.isArray(undo.createdItemIds)) add(UNDO_REASON.NO_UNDO);
  if (entry && (list(entry.revisions).length || list(entry.skillSwaps).length)) add(UNDO_REASON.REVISED);
  if (ctx.markerOpen) add(UNDO_REASON.MARKER_OPEN);
  if (ctx.variant?.manualAttributes || ctx.variant?.gradualBoosts) add(UNDO_REASON.VARIANT);
  if (!entry || !undo || undo.version !== 1) return { ok: false, reasons, deleteIds: [], targetIds: [], detached: [], regrantIds: [] };

  // The step re-pointed some old items to what it created; the undo gives them their old pointer back first, so the
  // cascade is worked out on that state.
  const reset = undo.grantedBy ?? {};
  const asReset = views.map((v) => (v.id in reset ? { ...v, grantedBy: reset[v.id] ? { id: reset[v.id].id, onDelete: reset[v.id].onDelete ?? "cascade" } : null } : v));
  const present = new Set(views.map((v) => v.id));
  const created = list(undo.createdItemIds).filter((id) => present.has(id));
  const dropped = levelDropFeatures(views, level - 1);
  const targetIds = [...new Set([...created, ...dropped])];
  const scan = scanRevision({ items: asReset, targetIds, newGrants: [] });
  for (const f of scan.findings) add(f.code, f.items);
  const doomed = new Set(scan.deleteIds);
  const drift = undoDrift({ entry, undo, now: { ...now, doomedIds: doomed } });
  if (drift.length) add(UNDO_REASON.DRIFT, drift.map((d) => `${d.what}: ${d.name}`));
  const manual = manualItemsAt(views, level, doomed);
  if (manual.length) add(UNDO_REASON.MANUAL, manual);

  // What PF2e would delete that the sync never made: not ours to take away (hand made, second class).
  const known = new Set(created);
  const foreign = dropped.filter((id) => !known.has(id)).map((id) => views.find((v) => v.id === id)).filter((v) => !ctx.classItemUuids?.has(v.sourceId));
  if (foreign.length) add(UNDO_REASON.MANUAL, foreign.map((v) => v.name));
  // Cascade children from before the step: a re-pointed item (allowDuplicate false) of an earlier level.
  const cutoff = Number(ctx.at ?? entry.at) - OLDER_MS;
  const older = scan.deleteIds.filter((id) => !known.has(id) && !dropped.includes(id)).map((id) => views.find((v) => v.id === id)).filter((v) => Number.isFinite(v?.createdTime) && v.createdTime < cutoff);
  if (older.length) add(UNDO_REASON.OLDER, older.map((v) => v.name));

  return { ok: reasons.length === 0, reasons, deleteIds: scan.deleteIds, targetIds, detached: scan.detached, regrantIds: Object.keys(undo.grantedBy ?? {}) };
}

/** `previous` as an Actor update: "fehlt" removes the path, every other value is written back. */
export function previousToUpdate(previous) {
  const update = {};
  for (const [path, value] of Object.entries(previous ?? {})) {
    if (value === MISSING) {
      const at = path.lastIndexOf(".");
      update[`${path.slice(0, at)}.-=${path.slice(at + 1)}`] = null;
    } else update[path] = structuredClone(value);
  }
  return update;
}

/**
 * New target setting after taking level N back: this character's target is N-1. In group mode every group
 * character keeps the group level as its own target and the mode switches to per character (ADR-004), so the
 * others are unchanged. groupUuids: uuids of the group characters.
 */
export function loweredTarget(raw, { groupUuids = [], uuid, level }) {
  const target = normalizeTarget(raw);
  const next = { ...target, perActor: { ...target.perActor } };
  if (target.mode === TARGET_MODE.GROUP) {
    if (target.groupLevel) for (const id of groupUuids) next.perActor[id] = target.groupLevel;
    next.mode = TARGET_MODE.CHARACTER;
  }
  next.perActor[uuid] = level;
  return next;
}

/** Item view fields for the slot level and the taken level of a feat (adapter helper, pure). */
export function slotLevelOf(location) {
  const match = SLOT.exec(String(typeof location === "string" ? location : ""));
  return match ? Number(match[1]) : null;
}
