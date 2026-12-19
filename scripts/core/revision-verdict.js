/**
 * Whether a change on a reached level may be applied (R2, plan Erreichte-Stufen-aendern-plan.md).
 * Pure. Jules, 19.12.2026: the sheet is changed only when everything is clean and rule-valid; what cannot
 * be checked counts as not clean.
 *
 * ledgerLevels: { [level]: ledger entry } of the character (core/sync-ledger.js), entries written by the sync.
 */

export const REVISION_REASON = Object.freeze({
  LEDGER_GAP: "ledger-gap",
  LEVEL_UNREACHED: "level-unreached",
  UNSUPPORTED_KIND: "unsupported-kind",
  UNSUPPORTED_VARIANT: "unsupported-variant",
  MARKER_OPEN: "marker-open",
  DRIFT: "drift",
  NOT_IN_LEDGER: "not-in-ledger",
});

/** True when the ledger holds a level-setting entry for every level from..to (both included). */
export function ledgerCovers(ledgerLevels, from, to) {
  for (let level = from; level <= to; level += 1) {
    if (!ledgerLevels?.[level] && !ledgerLevels?.[String(level)]) return false;
    const entry = ledgerLevels[level] ?? ledgerLevels[String(level)];
    if (entry.levelSet === false) return false;
  }
  return true;
}

const entryOf = (ledgerLevels, level) => ledgerLevels?.[level] ?? ledgerLevels?.[String(level)] ?? null;

/**
 * Skill ranks the character had after `level`: today's ranks minus the increases the ledger recorded for
 * the later levels (each increase is exactly +1, which the sync enforces). Null when the ledger does not
 * cover level+1..actualLevel (the earlier state is then not known). [Wahrscheinlich]: holds while only the
 * module wrote ranks; ledgerDrift catches the rest.
 */
export function ranksAfterLevel({ currentRanks = {}, ledgerLevels = {}, level, actualLevel }) {
  if (level >= actualLevel) return { ...currentRanks };
  if (!ledgerCovers(ledgerLevels, level + 1, actualLevel)) return null;
  const ranks = { ...currentRanks };
  for (let l = level + 1; l <= actualLevel; l += 1) {
    for (const increase of entryOf(ledgerLevels, l).skillIncreases ?? []) {
      if (typeof increase?.skill === "string" && increase.skill in ranks) ranks[increase.skill] = Math.max(0, ranks[increase.skill] - 1);
    }
  }
  return ranks;
}

/**
 * Differences between the ledger and the sheet for levels from..to: a recorded feat whose item is gone,
 * a skill whose rank is below the last recorded increase. Returns [{ level, what, name }].
 * itemIds: Set of the item ids on the actor.
 */
export function ledgerDrift({ ledgerLevels = {}, from, to, itemIds = new Set(), currentRanks = {} }) {
  const out = [];
  const lastIncrease = {};
  for (let level = from; level <= to; level += 1) {
    const entry = entryOf(ledgerLevels, level);
    if (!entry) continue;
    for (const feat of entry.feats ?? []) {
      if (feat.itemId && !itemIds.has(feat.itemId)) out.push({ level, what: "item-missing", name: feat.name ?? feat.uuid });
    }
    for (const increase of entry.skillIncreases ?? []) lastIncrease[increase.skill] = increase.toRank;
  }
  for (const [skill, toRank] of Object.entries(lastIncrease)) {
    if (Number(currentRanks[skill] ?? 0) < toRank) out.push({ level: to, what: "rank-below-ledger", name: skill });
  }
  return out;
}

/**
 * The verdict for one change.
 * change: { kind: "featSwap" | "featRemove" | "boost" | "skillIncrease", level, rankDependent }
 *   rankDependent: the new feat's prerequisites, or those of the feats above it, depend on proficiency ranks
 *   or attributes (true when unknown).
 * ctx: { actualLevel, ledgerLevels, scan (scanRevision result, optional), variant: { manualAttributes, mythic,
 *   dualClass }, markerOpen, itemIds, currentRanks }
 * Returns { ok, reasons: [{ code, items? }] }.
 */
export function revisionVerdict(change, ctx) {
  const reasons = [];
  const add = (code, items) => reasons.push(items?.length ? { code, items } : { code });
  const { actualLevel, ledgerLevels = {} } = ctx;
  if (!Number.isInteger(change?.level) || change.level < 2 || change.level > actualLevel) {
    add(REVISION_REASON.LEVEL_UNREACHED);
    return { ok: false, reasons };
  }
  // v1: feats only. Boosts and skill increases of reached levels come with R8.
  if (change.kind !== "featSwap" && change.kind !== "featRemove") add(REVISION_REASON.UNSUPPORTED_KIND);
  const variants = Object.entries(ctx.variant ?? {}).filter(([, on]) => on === true).map(([name]) => name);
  if (variants.length) add(REVISION_REASON.UNSUPPORTED_VARIANT, variants);
  if (ctx.markerOpen) add(REVISION_REASON.MARKER_OPEN);
  // Levels from the changed one up must be known to the ledger when ranks matter (the state below is derived from it).
  if (change.rankDependent !== false && !ledgerCovers(ledgerLevels, change.level, actualLevel)) add(REVISION_REASON.LEDGER_GAP);
  const drift = ledgerDrift({ ledgerLevels, from: change.level, to: actualLevel, itemIds: ctx.itemIds, currentRanks: ctx.currentRanks });
  if (drift.length) add(REVISION_REASON.DRIFT, drift.map((d) => d.name));
  for (const finding of ctx.scan?.findings ?? []) add(finding.code, finding.items);
  return { ok: reasons.length === 0, reasons };
}
