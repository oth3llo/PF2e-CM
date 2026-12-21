/**
 * Marker, verification and ledger update of a revision of a reached level (R5, plan
 * Erreichte-Stufen-aendern-plan.md). Pure; scripts/foundry/revision.js reads and writes.
 *
 * The marker has its own flag (flags.pf2e-cm.pendingRevision), not pendingOperation: the level
 * stays the same, and classifyOperation would read such a marker as "level set elsewhere"
 * (transaction.js) and let the GM clear it while a step is still running.
 *
 * Phases: RA (marker written), RB1 (new items created), RB4 (old items are being deleted, the
 * only step that cannot be undone exactly), RC (the sheet is changed, ledger and marker are finished:
 * the way back completes from here instead of undoing).
 */

export const REVISION_PHASE = Object.freeze({ A: "RA", B1: "RB1", B4: "RB4", C: "RC" });

/** A revision marker older than this is treated as failed, not as running. */
export const REVISION_TIMEOUT_MS = 120_000;

/**
 * journal: { deleted: [item source], grantedBy: { id: old grantedBy | null }, hp, preIds: [id], expectedGone: [id] }
 * change: { kind, level, oldItemId, newFeat: { uuid, key, name } | null }
 */
export function beginRevision({ operationId, attemptId, userId, now, change, journal }) {
  if (!operationId) throw new Error("operationId required");
  if (!Number.isFinite(now)) throw new Error("now is required");
  return {
    kind: "revision",
    operationId,
    attemptId: attemptId ?? null,
    userId,
    startedAt: now,
    level: change.level,
    change: { kind: change.kind, level: change.level, oldItemId: change.oldItemId, newFeat: change.newFeat ? { uuid: change.newFeat.uuid, key: change.newFeat.key ?? null, name: change.newFeat.name ?? null } : null },
    phase: REVISION_PHASE.A,
    createdItemIds: [],
    journal: structuredClone(journal),
  };
}

export const withRevisionPhase = (marker, phase, createdIds = null) => ({
  ...marker,
  phase,
  ...(createdIds ? { createdItemIds: [...new Set([...marker.createdItemIds, ...createdIds])] } : {}),
});

/** Marker running (younger than the timeout) or stuck. */
export function revisionState(marker, now) {
  if (!marker) return "idle";
  const age = Number.isFinite(now) && Number.isFinite(marker.startedAt) ? now - marker.startedAt : Infinity;
  return age < REVISION_TIMEOUT_MS ? "in-progress" : "stuck";
}

/**
 * Check against the item set the actor holds now (ids and source ids).
 * after "RB1": every old item is still there, every created id is there, nothing else appeared.
 * after "RB4": exactly the expected items are gone, the created ones are there, nothing else is missing or new.
 * Returns { ok, reasons: [{ code, items }] }.
 */
export function verifyRevision({ marker, itemsNow, after }) {
  const journal = marker.journal;
  const now = new Set(itemsNow.map((i) => i.id));
  const pre = new Set(journal.preIds);
  const created = new Set(marker.createdItemIds);
  const gone = new Set(journal.expectedGone);
  const nameOf = new Map(itemsNow.map((i) => [i.id, i.name ?? i.id]));
  const reasons = [];
  const add = (code, ids) => ids.length && reasons.push({ code, items: ids.map((id) => nameOf.get(id) ?? id) });
  add("item-missing", [...created].filter((id) => !now.has(id) && !gone.has(id)));
  const shouldStay = [...pre].filter((id) => after === "RB4" ? !gone.has(id) : true);
  add("item-lost", shouldStay.filter((id) => !now.has(id)));
  add("item-unexpected", [...now].filter((id) => !pre.has(id) && !created.has(id)));
  if (after === "RB4") add("item-not-deleted", [...gone].filter((id) => now.has(id)));
  return { ok: reasons.length === 0, reasons };
}

/**
 * After the restore from the journal: the actor holds exactly the items it held before (without what the
 * revision created), judged by source id and count; the name of a re-created child can differ (PF2e builds
 * it from the compendium again, R0b). Missing and surplus items both count: a detached child that stayed
 * while its parent was re-created can appear twice (allowDuplicate defaults to true).
 */
export function verifyRestored({ marker, itemsNow }) {
  const created = new Set(marker.createdItemIds);
  const wanted = [...(marker.journal.preSources ?? [])];
  const have = itemsNow.filter((i) => !created.has(i.id)).map((i) => i.sourceId ?? i.name);
  const missing = [];
  for (const key of wanted) {
    const index = have.indexOf(key);
    if (index < 0) missing.push(key);
    else have.splice(index, 1);
  }
  return { ok: missing.length === 0 && have.length === 0, missing, surplus: have };
}

/** Ledger entry of the level with the old feat replaced by the new one (or removed). */
export function revisedEntry(entry, { oldItemId, newFeat, newItemId, at, by }) {
  const feats = (entry?.feats ?? []).filter((f) => f.itemId !== oldItemId);
  if (newFeat) feats.push({ key: newFeat.key ?? null, uuid: newFeat.uuid, name: newFeat.name ?? null, itemId: newItemId ?? null });
  // The way back of phase RC runs this again: once is enough.
  if ((entry?.revisions ?? []).some((r) => r.removed === oldItemId && r.added === (newItemId ?? null))) return structuredClone(entry);
  const log = { at, by, removed: oldItemId, added: newItemId ?? null };
  return { ...structuredClone(entry ?? {}), feats, revisions: [...(entry?.revisions ?? []), log] };
}
