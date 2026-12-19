/**
 * Spell slots at level-up (Z5a), pure part. PF2e 8.7.2 does not raise the slots of a spellcasting
 * entry when the level changes; they are plain numbers in the entry's source
 * (system.slots.slotN.max / .value, read from a real sheet 19.12.2026). The sync therefore writes
 * them with the level. The class tables come from the ported Leveler data (classDef.spellcasting.slots),
 * already resolved for the actor's edition (resolveClassEdition) by the caller.
 *
 * Rule (Jules 19.12.2026 "sauber nachziehen"; Opus advisor, twice): per rank 1 to 10, with T the table
 * value of the target level N and `max` the sheet's:
 *   max == T  nothing.
 *   max < T   raise to T ("step" when the rank changes at N and the sheet held the old table value,
 *             otherwise "catchup" for a missed level-up). `value` grows by the same amount.
 *   max > T   never lowered (feat, item, curriculum slot); reported as "slot-above". The only
 *             exception is a table that itself shrinks (bounded casting) and a sheet still on the old value.
 * Bonuses from feats cannot be told from hand-set values (PF2e has no rule element for them), so a
 * bonus below the table step is lost on a raise; the report names every raise with old and new value.
 * Left out entirely (reported, level goes on): classes whose table is not trusted (SLOT_TRUSTED_CLASSES),
 * actors with a feat that reshapes the slots (SLOT_BLOCKING_FEATS), flexible entries, and a sheet that is
 * below the table in more than two ranks (then the table is more likely wrong than the sheet).
 * Cantrip slots (slot0) are never written. Prepared lists (`prepared`) are not touched; PF2e derives them from `max`.
 *
 * No Foundry globals. The adapter reads the actor into plain entry snapshots
 * { id, preparedType, tradition, slots: { slotN: { max, value } } } and applies the result.
 */

export const SLOT_REASON = Object.freeze({
  NO_CLASS: "no-spellcasting",
  ENTRY_MISSING: "spell-entry-missing",
  ENTRY_AMBIGUOUS: "spell-entry-ambiguous",
  DEVIATES: "slots-deviate",
  UNTRUSTED: "slots-class-untrusted",
  BLOCKED: "slots-feat-blocked",
  FLEXIBLE: "slots-flexible",
});

/** Classes whose Leveler table matches Player Core for the plain class entry (Opus review 19.12.2026). */
export const SLOT_TRUSTED_CLASSES = Object.freeze(["wizard", "cleric", "druid", "witch", "bard", "sorcerer", "oracle"]);

/** Feats (slugs) that change the number of slots in a way the class table does not show. */
export const SLOT_BLOCKING_FEATS = Object.freeze(["wellspring-magic", "spell-blending", "flexible-spellcaster"]);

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
 * featSlugs: slugs of the actor's feats (for SLOT_BLOCKING_FEATS).
 * Returns { entryId, writes: [{ rank, key, kind, before: {max, value}, after: {max, value} }], warnings: [{ rank, code, max, table }] }
 * or { skip: reason, ranks? } when the slot part is left out. A level without change in the table and a
 * sheet on the table returns writes: [].
 */
export function planSlotChange({ classDef, level, entries, featSlugs = [] }) {
  const table = classDef?.spellcasting?.slots;
  if (!table) return { skip: SLOT_REASON.NO_CLASS };
  if (!table[level - 1]) return { entryId: null, writes: [], warnings: [] };
  if (!SLOT_TRUSTED_CLASSES.includes(classDef.slug)) return { skip: SLOT_REASON.UNTRUSTED };
  if (featSlugs.some((slug) => SLOT_BLOCKING_FEATS.includes(slug))) return { skip: SLOT_REASON.BLOCKED };

  const found = findSlotEntry(entries, classDef);
  if (!found.entry) return { skip: found.reason };
  const entry = found.entry;
  if (entry.flexible === true) return { skip: SLOT_REASON.FLEXIBLE };

  const now = rankCounts(table[level]);
  const before = rankCounts(table[level - 1]);
  const ranks = [...new Set([...Object.keys(now), ...Object.keys(before)].map(Number))].sort((a, b) => a - b);

  const writes = [];
  const warnings = [];
  for (const rank of ranks) {
    const slot = entry.slots?.[slotKey(rank)] ?? { max: 0, value: 0 };
    const max = Number(slot.max ?? 0);
    const value = Number(slot.value ?? 0);
    const from = before[rank] ?? 0;
    const to = now[rank] ?? 0;
    if (max === to) continue;
    if (max > to) {
      // Above the table: leave it (feat, item, curriculum slot), except a shrinking table the sheet has not followed yet.
      if (to < from && max === from) writes.push({ rank, key: slotKey(rank), kind: "step", before: { max, value }, after: { max: to, value: Math.min(to, value) } });
      else warnings.push({ rank, code: "slot-above", max, table: to });
      continue;
    }
    const kind = from !== to && max === from ? "step" : "catchup";
    writes.push({ rank, key: slotKey(rank), kind, before: { max, value }, after: { max: to, value: Math.min(to, Math.max(0, value + (to - max))) } });
  }
  const behind = writes.filter((w) => w.after.max > w.before.max && w.kind === "catchup");
  const below = ranks.filter((rank) => Number(entry.slots?.[slotKey(rank)]?.max ?? 0) < (now[rank] ?? 0));
  if (below.length > 2 && behind.length) return { skip: SLOT_REASON.DEVIATES, ranks: below };
  return { entryId: writes.length || warnings.length ? entry.id : null, writes, warnings };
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
    after: Object.fromEntries(writes.map((w) => [w.key, { max: w.after.max, kind: w.kind }])),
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
