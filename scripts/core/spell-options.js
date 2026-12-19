/**
 * Spell choice at level-up, pure part (Z3a): which compendium spells a class may pick for a
 * planned level, and how a pick is stored in the plan. No Foundry globals; the adapter
 * (scripts/foundry/spells.js) loads the index and reads the actor's traditions.
 *
 * Storage follows Leveler's plan format (levels[n].spells, entryType "primary"): entries
 * { uuid, name, img, rank, isCantrip, entryType }. Rank is the spell's own rank; picking a spell
 * for a higher-rank slot (heightening) is not planned yet.
 *
 * Rules applied (PF2e Player Core, spell repertoire and spellbook): the spell is on the class's
 * tradition list, its rank is one the class can cast at that level, it is not a focus spell or
 * ritual, not already known, and its rarity is allowed for the player. Cantrips are offered only
 * where the need asks for them.
 */

export const SPELL_REASON = Object.freeze({
  TRADITION: "tradition",
  RANK: "rank",
  KNOWN: "known",
  RARITY: "rarity",
  KIND: "kind",
});

const lower = (value) => String(value ?? "").toLowerCase();

/** Highest spell rank the class can cast at a level, from the class's slot table (0 without one). */
export function maxCastableRank(classDef, level) {
  const slots = classDef?.spellcasting?.slots?.[level] ?? null;
  if (!slots) return 0;
  return Math.max(0, ...Object.keys(slots).map(Number).filter((rank) => Number.isInteger(rank) && rank > 0));
}

/** Plan entry of a spell, in Leveler's stored format. */
export function storedSpell(spell, { entryType = "primary" } = {}) {
  const rank = Number(spell.rank ?? spell.system?.level?.value ?? 0);
  const traits = spell.traits ?? spell.system?.traits?.value ?? [];
  return {
    uuid: spell.uuid,
    name: spell.name,
    img: spell.img ?? null,
    rank,
    isCantrip: traits.map(lower).includes("cantrip"),
    entryType,
  };
}

/** Normalized spell row from a compendium index entry (or spell document). */
export function spellRow(entry) {
  const system = entry.system ?? {};
  const traits = (system.traits?.value ?? entry.traits ?? []).map(lower);
  const category = lower(system.category?.value ?? system.category ?? "spell");
  return {
    uuid: entry.uuid,
    name: entry.name ?? "",
    img: entry.img ?? null,
    rank: Number(system.level?.value ?? entry.rank ?? 0),
    isCantrip: traits.includes("cantrip"),
    traits,
    traditions: (system.traits?.traditions ?? entry.traditions ?? []).map(lower),
    rarity: lower(system.traits?.rarity ?? entry.rarity ?? "common"),
    category,
    search: `${lower(entry.name)} ${traits.join(" ")}`,
  };
}

/**
 * Rows for one spell need of a level.
 * input: { spells (index entries), classDef, level, traditions (class's, from the actor),
 *   cantrips (offer cantrips, not ranked spells), known (Set of uuids already known or planned
 *   elsewhere), rarityAllowed (rarity => boolean) }.
 * Returns [{ ...row, selectable, reason }] sorted by rank, then name. Spells that cannot be
 * picked for a class-independent reason (focus spell, ritual, wrong kind) are left out; the
 * others stay in the list with a reason so the UI can dim them.
 */
export function spellOptions({ spells, classDef, level, traditions, cantrips = false, known = new Set(), rarityAllowed = () => true }) {
  const wanted = new Set((traditions ?? []).map(lower));
  const maxRank = maxCastableRank(classDef, level);
  const rows = [];
  for (const entry of spells ?? []) {
    const row = spellRow(entry);
    if (!row.uuid || row.category !== "spell" || row.traits.includes("focus")) continue;
    let reason = null;
    if (row.isCantrip !== cantrips) reason = SPELL_REASON.KIND;
    else if (!row.traditions.some((tradition) => wanted.has(tradition))) reason = SPELL_REASON.TRADITION;
    else if (!row.isCantrip && (row.rank < 1 || row.rank > maxRank)) reason = SPELL_REASON.RANK;
    else if (known.has(row.uuid)) reason = SPELL_REASON.KNOWN;
    else if (!rarityAllowed(row.rarity)) reason = SPELL_REASON.RARITY;
    // A spell of the wrong kind is not shown at all (cantrips and ranked spells are separate lists).
    if (reason === SPELL_REASON.KIND) continue;
    rows.push({ ...row, selectable: reason === null, reason });
  }
  return rows.sort((a, b) => a.rank - b.rank || a.name.localeCompare(b.name));
}

/**
 * Decisions of a level with the spells of one entry type replaced by `entries`
 * (stored spells, see storedSpell). Spells of other entry types stay; duplicates by uuid are dropped.
 */
export function withSpells(decisions, entries, { entryType = "primary" } = {}) {
  const next = structuredClone(decisions ?? {});
  const kept = (next.spells ?? []).filter((spell) => (spell.entryType ?? "primary") !== entryType);
  const seen = new Set();
  const added = (entries ?? [])
    .map((spell) => ({ ...spell, entryType }))
    .filter((spell) => spell.uuid && !seen.has(spell.uuid) && seen.add(spell.uuid));
  next.spells = [...kept, ...added];
  return next;
}

/** Uuids of the spells planned on all levels except `exceptLevel` (the level being edited). */
export function plannedSpellUuids(levelerPlan, exceptLevel = null) {
  const uuids = new Set();
  for (const [level, data] of Object.entries(levelerPlan?.levels ?? {})) {
    if (exceptLevel !== null && Number(level) === Number(exceptLevel)) continue;
    for (const spell of data?.spells ?? []) if (spell?.uuid) uuids.add(spell.uuid);
  }
  return uuids;
}
