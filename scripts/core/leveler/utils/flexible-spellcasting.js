const FLEXIBLE_CLASSES = new Set(['wizard', 'druid', 'cleric', 'witch']);

export function supportsFlexiblePreparation(classDef) {
  if (typeof classDef === 'string') return FLEXIBLE_CLASSES.has(classDef);
  return FLEXIBLE_CLASSES.has(classDef?.slug) && classDef?.spellcasting?.type === 'prepared';
}

export function getFlexibleSpellSlots(slots, level) {
  const adjusted = { cantrips: Number(level) >= 4 ? 5 : Number(level) >= 2 ? 4 : 3 };
  for (const [rank, counts] of Object.entries(slots ?? {})) {
    if (!Number.isInteger(Number(rank)) || Number(rank) < 1 || Number(rank) > 9) continue;
    const count = Array.isArray(counts) ? counts[0] : Number(counts);
    adjusted[rank] = Math.min(2, count);
  }
  return adjusted;
}

export function findClassSpellcastingEntry(actor, { classSlug, tradition, prepared, name }) {
  const entries = getActorItems(actor).filter((item) =>
    item.type === 'spellcastingEntry'
    && (!prepared || item.system?.prepared?.value === prepared)
    && (!tradition || item.system?.tradition?.value === tradition)
    && !item.flags?.['pf2e-leveler']?.archetypeSpellcastingEntry
    && !item.flags?.['pf2e-leveler']?.classRestrictedSpellcastingEntry
    && !item.flags?.['pf2e-leveler']?.customSpellcastingEntry
    && !/curriculum|font|studious|10th|tenth/i.test(item.name ?? ''),
  ) ?? [];
  const identified = entries.find((entry) => entry.flags?.['pf2e-leveler']?.classSpellcastingEntry === classSlug);
  if (identified) return identified;
  const unassigned = entries.filter((entry) => !entry.flags?.['pf2e-leveler']?.classSpellcastingEntry);
  const className = String(name ?? classSlug).trim().toLowerCase().replace(/ spells$/, '');
  const named = unassigned.find((entry) => String(entry.name ?? '').trim().toLowerCase().replace(/ spells$/, '') === className);
  if (named) return named;
  if (actor?.class?.slug && actor.class.slug !== classSlug) return null;
  const generic = unassigned.filter((entry) => !/wizard|druid|cleric|witch/i.test(entry.name ?? ''));
  return generic.length === 1 ? generic[0] : null;
}

export function isFlexibleClassEntry(entry, classDef) {
  return supportsFlexiblePreparation(classDef) && entry?.system?.prepared?.value === 'prepared' && entry.system.prepared.flexible === true;
}

// PF2e-CM: ensureFlexibleRank10Entry (writes items on the actor) removed. This module writes
// actors only via scripts/foundry/commit.js (POC-TXN). See README.md.

function getActorItems(actor) {
  if (Array.isArray(actor?.items)) return actor.items;
  if (Array.isArray(actor?.items?.contents)) return actor.items.contents;
  if (typeof actor?.items?.filter === 'function') return actor.items.filter(() => true);
  return [];
}
