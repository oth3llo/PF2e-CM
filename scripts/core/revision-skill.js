import { ledgerCovers } from "./revision-verdict.js";

/**
 * Move one skill increase of a reached level to another skill (R8a, plan Erreichte-Stufen-aendern-plan.md).
 * Pure. A swap writes two rank values in one Actor update; nothing else on the sheet moves. It is only offered
 * when the ledger shows nothing after that level touches either skill, and no feat taken since depends on ranks
 * (what cannot be checked counts as not clean, Jules 19.12.2026).
 *
 * change: { kind: "skillSwap", level, from, to }
 */

export const SKILL_SWAP_REASON = Object.freeze({
  LEVEL: "level-unreached",
  ENTRY: "no-increase",
  LEDGER_GAP: "ledger-gap",
  SAME: "same-skill",
  LATER: "later-use",
  DRIFT: "rank-drift",
  RANK_CAP: "rank-cap",
  FEATS: "feat-depends-on-ranks",
  REFERENCED: "referenced",
  MARKER_OPEN: "marker-open",
  VARIANT: "unsupported-variant",
  NOT_A_SKILL: "not-a-skill",
});

/** Level from which a rank can be reached by a skill increase: expert 3, master 7, legendary 15. */
export const RANK_MIN_LEVEL = Object.freeze({ 1: 1, 2: 3, 3: 7, 4: 15 });

const entryOf = (levels, level) => levels?.[level] ?? levels?.[String(level)] ?? null;
const list = (v) => (Array.isArray(v) ? v : []);

/**
 * ctx: { actualLevel, ledgerLevels, ranks: { slug: rank now }, skills: [valid skill slugs], markerOpen, variant,
 *   laterFeats: [{ name, checkable, rankDependent }] (feats taken at the level or later),
 *   selections: [{ name, values: [string] }] (items that name a skill in a choice) }
 * Returns { ok, reasons: [{ code, items? }], toRankFrom, toRankTo } (the new ranks as the ledger will hold them).
 */
export function skillSwapVerdict(change, ctx) {
  const reasons = [];
  const add = (code, items) => reasons.push(items?.length ? { code, items } : { code });
  const { level, from, to } = change;
  const { actualLevel, ledgerLevels = {}, ranks = {} } = ctx;
  if (!Number.isInteger(level) || level < 2 || level > actualLevel) add(SKILL_SWAP_REASON.LEVEL);
  const skills = new Set(ctx.skills ?? []);
  if (!skills.has(from) || !skills.has(to)) add(SKILL_SWAP_REASON.NOT_A_SKILL);
  if (from === to) add(SKILL_SWAP_REASON.SAME);
  if (ctx.markerOpen) add(SKILL_SWAP_REASON.MARKER_OPEN);
  if (ctx.variant?.manualAttributes || ctx.variant?.gradualBoosts) add(SKILL_SWAP_REASON.VARIANT);
  const entry = entryOf(ledgerLevels, level);
  const old = list(entry?.skillIncreases).find((i) => i.skill === from);
  if (!old) add(SKILL_SWAP_REASON.ENTRY);
  if (Number.isInteger(level) && level <= actualLevel && !ledgerCovers(ledgerLevels, level, actualLevel)) add(SKILL_SWAP_REASON.LEDGER_GAP);
  if (reasons.length) return { ok: false, reasons };

  // Nothing after this level may touch either skill, or the chain of +1 steps in the ledger breaks.
  const later = [];
  for (let l = level + 1; l <= actualLevel; l += 1) {
    const e = entryOf(ledgerLevels, l);
    for (const i of list(e?.skillIncreases)) if (i.skill === from || i.skill === to) later.push(`${i.skill} (${l})`);
    for (const s of list(e?.intBonusSkills)) if (s === from || s === to) later.push(`${s} (${l})`);
  }
  if (later.length) add(SKILL_SWAP_REASON.LATER, later);
  // The sheet must still hold what the ledger says: from at the recorded rank, to one rank below its new one.
  const fromRank = Number(old.toRank);
  const toRankTo = Number(ranks[to] ?? 0) + 1;
  if (Number(ranks[from] ?? 0) !== fromRank) add(SKILL_SWAP_REASON.DRIFT, [from]);
  if (toRankTo > 4 || level < RANK_MIN_LEVEL[toRankTo]) add(SKILL_SWAP_REASON.RANK_CAP, [to]);
  const dependent = list(ctx.laterFeats).filter((f) => !f.checkable || f.rankDependent).map((f) => f.name);
  if (dependent.length) add(SKILL_SWAP_REASON.FEATS, dependent);
  const named = list(ctx.selections).filter((s) => s.values.includes(from)).map((s) => s.name);
  if (named.length) add(SKILL_SWAP_REASON.REFERENCED, named);
  return { ok: reasons.length === 0, reasons, toRankFrom: fromRank - 1, toRankTo, oldToRank: fromRank };
}

/** Ledger entry of the level after the swap (idempotent: the way back of phase RC runs it again). */
export function swappedEntry(entry, { from, to, toRankTo, at, by }) {
  if (list(entry?.skillSwaps).some((s) => s.from === from && s.to === to)) return structuredClone(entry);
  const increases = list(entry?.skillIncreases).map((i) => (i.skill === from ? { ...i, skill: to, toRank: toRankTo } : { ...i }));
  return { ...structuredClone(entry ?? {}), skillIncreases: increases, skillSwaps: [...list(entry?.skillSwaps), { at, by, from, to }] };
}
