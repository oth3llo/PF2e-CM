import { MODULE_ID } from "../core/constants.js";
import { getCompendiumKeysForCategory } from "../core/leveler/compendiums/catalog.js";
import { loadPackEntries } from "../core/leveler/compendiums/pack-entries.js";

/**
 * Read-only Foundry side of the spell picker (Z3a): the spell index and what the actor tells
 * about its casting. Nothing here writes to an actor.
 */

const FIELDS = ["system.level.value", "system.traits.value", "system.traits.rarity", "system.traits.traditions", "system.category"];
let spellsPromise = null;

/** Index entries of the configured spell packs (default pf2e.spells-srd), loaded once per session. */
export function spellCatalog() {
  spellsPromise ??= (async () => {
    const entries = [];
    for (const key of getCompendiumKeysForCategory("spells")) {
      const pack = game.packs.get(key);
      if (!pack) continue;
      entries.push(...(await loadPackEntries(pack, FIELDS)));
    }
    console.info(`${MODULE_ID} | spell catalog: ${entries.length} spells`);
    return entries;
  })().catch((err) => {
    spellsPromise = null;
    throw err;
  });
  return spellsPromise;
}

export function resetSpellCatalog() {
  spellsPromise = null;
}

/**
 * Traditions of the actor's class casting. Sorcerer (bloodline), summoner and witch (patron) get
 * theirs from a choice, so they are read from the actor's own spellcasting entries; a class with
 * a fixed tradition falls back to the class definition when the actor has no entry yet.
 */
export function classTraditions(actor, classDef) {
  const fixed = String(classDef?.spellcasting?.tradition ?? "");
  const entries = (actor?.items ?? []).filter?.((item) => item.type === "spellcastingEntry") ?? [];
  const fromEntries = [...new Set(entries.map((entry) => entry.system?.tradition?.value).filter(Boolean))];
  if (fromEntries.length) return fromEntries;
  return ["arcane", "divine", "occult", "primal"].includes(fixed) ? [fixed] : [];
}

/** Uuids of the spells the actor already has (compendium source), to block duplicates. */
export function knownSpellUuids(actor) {
  const known = new Set();
  for (const item of actor?.items ?? []) {
    if (item.type !== "spell") continue;
    const source = item.sourceId ?? item._stats?.compendiumSource ?? null;
    if (source) known.add(source);
  }
  return known;
}
