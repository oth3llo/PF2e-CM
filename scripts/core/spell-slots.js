/**
 * Spell slots at level-up (Z5a), pure part. PF2e 8.7.2 does not raise the slots of a spellcasting
 * entry when the level changes; they are plain numbers in the entry's source
 * (system.slots.slotN.max / .value, read from a real sheet 19.12.2026). The sync therefore writes
 * them with the level. The class tables come from the ported Leveler data (classDef.spellcasting.slots),
 * already resolved for the actor's edition (resolveClassEdition) by the caller.
 *
 * Rule (Opus advisor, 19.12.2026): per rank the module writes the difference between the table of
 * level N and level N-1, and only when the sheet still holds the table value of level N-1 for that
 * rank. Anything else (hand-set values, feat bonuses) is never overwritten: the slot part of the
 * level is left out and reported, the level itself still goes through. Cantrip slots (slot0) are
 * never written. Prepared lists (`prepared`) are not touched; PF2e derives them from `max`.
 *
 * No Foundry globals. The adapter reads the actor into plain entry snapshots
 * { id, preparedType, tradition, slots: { slotN: { max, value } } } and applies the result.
 */

export const SLOT_REASON = Object.freeze({
  NO_CLASS: "no-spellcasting",
  ENTRY_MISSING: "spell-entry-missing",
  ENTRY_AMBIGUOUS: "spell-entry-ambiguous",
  DEVIATES: "slots-deviate",
});

const TRADITIONS = ["arcane", "divine", "occult", "primal"];

export const slotKey = (rank) => `slot${rank}`;

/** Count of one table cell: a number, or Leveler's [regular, bonus] pair. */
function cell(value) {
  if (Array.isArray(value)) return Number(value[0] ?? 0) + Number(value[1] ?? 0);
  return Number(value ?? 0) || 0;
}

/** Numeric ranks of a slot table row, rank -> count (cantrips and other keys left out). */
function rankCounts(row) {
  const out = {};
  for (const [key, value] of Object.entries(row ?? {})) {
    const rank = Number(key);
    if (Number.isInteger(rank) && rank >= 1 && rank <= 10) out[rank] = cell(value);
  }
  return out;
}

/**
 * The entry that holds the class's slots: type of casting equal to the class's (prepared or
 * spontaneous), tradition equal when the class has a fixed one. Focus, innate, items and ritual
 * entries never count. None or several candidates: refused.
 * entries: [{ id, preparedType, tradition }]. Returns { entry } or { reason }.
 */
export function findSlotEntry(entries, classDef) {
  const type = classDef?.spellcasting?.type;
  if (!type || !classDef?.spellcasting?.slots) return { reason: SLOT_REASON.NO_CLASS };
  const fixed = TRADITIONS.includes(classDef.spellcasting.tradition) ? classDef.spellcasting.tradition : null;
  const candidates = (entries ?? []).filter((e) => e.preparedType === type && (!fixed || e.tradition === fixed));
  if (candidates.length === 0) return { reason: SLOT_REASON.ENTRY_MISSING };
  if (candidates.length > 1) return { reason: SLOT_REASON.ENTRY_AMBIGUOUS };
  return { entry: candidates[0] };
}

/**
 * What the level-up to `level` writes into the class entry.
 * Returns { entryId, writes: [{ rank, key, before: {max, value}, after: {max, value} }], warnings: [{ rank, code }] }
 * or { skip: reason, ranks? } when the slot part is left out (no spellcasting, no entry, hand-set slots).
 * A level without change in the table returns writes: [].
 */
export function planSlotChange({ classDef, level, entries }) {
  const table = classDef?.spellcasting?.slots;
  if (!table) return { skip: SLOT_REASON.NO_CLASS };
  const now = rankCounts(table[level]);
  const before = rankCounts(table[level - 1]);
  if (!table[level - 1]) return { entryId: null, writes: [], warnings: [] };
  const ranks = [...new Set([...Object.keys(now), ...Object.keys(before)].map(Number))].sort((a, b) => a - b);
  const changing = ranks.filter((rank) => (now[rank] ?? 0) !== (before[rank] ?? 0));
  if (changing.length === 0) return { entryId: null, writes: [], warnings: [] };

  const found = findSlotEntry(entries, classDef);
  if (!found.entry) return { skip: found.reason };
  const entry = found.entry;

  const writes = [];
  const warnings = [];
  const deviating = [];
  for (const rank of ranks) {
    const slot = entry.slots?.[slotKey(rank)] ?? { max: 0, value: 0 };
    const max = Number(slot.max ?? 0);
    const value = Number(slot.value ?? 0);
    const from = before[rank] ?? 0;
    const to = now[rank] ?? 0;
    if (from === to) {
      if (max !== to) warnings.push({ rank, code: "slot-deviates" });
      continue;
    }
    if (max !== from) {
      deviating.push(rank);
      continue;
    }
    const nextValue = Math.min(to, Math.max(0, value + (to - from)));
    writes.push({ rank, key: slotKey(rank), before: { max, value }, after: { max: to, value: nextValue } });
  }
  if (deviating.length) return { skip: SLOT_REASON.DEVIATES, ranks: deviating };
  return { entryId: entry.id, writes, warnings };
}

/** The item update for the entry: both `max` and `value` of every changed rank (PF2e caps value at the old max otherwise). */
export function slotUpdate(entryId, writes) {
  const update = { _id: entryId };
  for (const w of writes) {
    update[`system.slots.${w.key}.max`] = w.after.max;
    update[`system.slots.${w.key}.value`] = w.after.value;
  }
  return update;
}

/** For the transaction marker: the old values, to put back on rollback. */
export function slotSnapshot(entryId, writes) {
  return { entryId, before: Object.fromEntries(writes.map((w) => [w.key, { max: w.before.max, value: w.before.value }])) };
}

/** For the ledger (undo.parts.spellSlots): old and new values of the changed ranks. */
export function slotUndoPart(entryId, writes) {
  return {
    v: 1,
    entryId,
    before: Object.fromEntries(writes.map((w) => [w.key, { max: w.before.max, value: w.before.value }])),
    after: Object.fromEntries(writes.map((w) => [w.key, { max: w.after.max }])),
  };
}

/** Item update that puts the snapshot back (rollback), or null for nothing to restore. */
export function slotRestore(snapshot) {
  const keys = Object.keys(snapshot?.before ?? {});
  if (!snapshot?.entryId || keys.length === 0) return null;
  const update = { _id: snapshot.entryId };
  for (const key of keys) {
    update[`system.slots.${key}.max`] = snapshot.before[key].max;
    update[`system.slots.${key}.value`] = snapshot.before[key].value;
  }
  return update;
}

/**
 * Check after writing. entries: fresh snapshots of the actor's entries; allBefore: the entry's
 * slots before the write ({ slotN: { max, value } }). Returns { ok, problems: [string] }.
 */
export function verifySlots({ classDef, entryId, writes, entries, allBefore }) {
  const problems = [];
  const found = findSlotEntry(entries, classDef);
  if (!found.entry) return { ok: false, problems: [found.reason] };
  if (found.entry.id !== entryId) problems.push("entry-changed");
  const slots = found.entry.slots ?? {};
  const written = new Set(writes.map((w) => w.key));
  for (const w of writes) {
    const slot = slots[w.key] ?? {};
    if (Number(slot.max) !== w.after.max) problems.push(`${w.key}-max`);
    if (Number(slot.value) !== w.after.value) problems.push(`${w.key}-value`);
  }
  for (const [key, was] of Object.entries(allBefore ?? {})) {
    if (written.has(key)) continue;
    const slot = slots[key] ?? {};
    if (Number(slot.max) !== Number(was.max) || Number(slot.value) !== Number(was.value)) problems.push(`${key}-changed`);
  }
  return { ok: problems.length === 0, problems };
}
