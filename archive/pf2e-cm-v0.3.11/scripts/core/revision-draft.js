/**
 * Phone drafts for changes to reached levels (R4c, plan Erreichte-Stufen-aendern-plan.md).
 *
 * A draft lives in the player's plan (`plan.revisions`, user flag) and is only a wish: it writes nothing.
 * The GM window reads it, checks it again against the real sheet and the real candidate list (the player
 * can edit the flag, so nothing in it is trusted), and only then calls the writer. All functions return
 * new objects; none uses Foundry globals.
 *
 * Draft: { kind: "featSwap" | "featRemove", level, oldItemId, oldName, newFeat: { uuid, key, name } | null, at }
 */

export const DRAFT_KIND = Object.freeze({ SWAP: "featSwap", REMOVE: "featRemove" });
export const MAX_DRAFTS = 30;

/** Why a draft cannot be applied now (besides the verdict of core/revision-verdict.js). */
export const DRAFT_STATE = Object.freeze({
  OK: "ok",
  GONE: "gone",
  MOVED: "moved",
  NOT_OFFERED: "not-offered",
});

const str = (value, max = 200) => (typeof value === "string" && value.length > 0 && value.length <= max ? value : null);

/** One stored draft cleaned, or null when it is not a well formed draft. */
export function cleanDraft(raw) {
  if (!raw || typeof raw !== "object") return null;
  const kind = raw.kind === DRAFT_KIND.SWAP || raw.kind === DRAFT_KIND.REMOVE ? raw.kind : null;
  const oldItemId = str(raw.oldItemId, 64);
  const level = Number(raw.level);
  if (!kind || !oldItemId || !Number.isInteger(level) || level < 2 || level > 20) return null;
  let newFeat = null;
  if (kind === DRAFT_KIND.SWAP) {
    const uuid = str(raw.newFeat?.uuid, 300);
    const name = str(raw.newFeat?.name);
    if (!uuid || !name) return null;
    newFeat = { uuid, key: str(raw.newFeat?.key, 100), name };
  }
  return { kind, level, oldItemId, oldName: str(raw.oldName) ?? "", newFeat, at: Number.isFinite(raw.at) ? raw.at : 0 };
}

/** All well formed drafts of a plan, oldest first, one per feat. Defensive: the flag is player writable. */
export function draftsOf(plan) {
  const list = Array.isArray(plan?.revisions) ? plan.revisions : [];
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    const draft = cleanDraft(raw);
    if (!draft || seen.has(draft.oldItemId)) continue;
    seen.add(draft.oldItemId);
    out.push(draft);
    if (out.length >= MAX_DRAFTS) break;
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Store or replace the draft for one feat. */
export function withDraft(plan, draft, at = Date.now()) {
  const clean = cleanDraft({ ...draft, at });
  if (!clean) throw new Error("malformed revision draft");
  const others = draftsOf(plan).filter((d) => d.oldItemId !== clean.oldItemId);
  return { ...plan, revisions: [...others, clean].slice(-MAX_DRAFTS) };
}

export function withoutDraft(plan, oldItemId) {
  return { ...plan, revisions: draftsOf(plan).filter((d) => d.oldItemId !== oldItemId) };
}

export function draftFor(plan, oldItemId) {
  return draftsOf(plan).find((d) => d.oldItemId === oldItemId) ?? null;
}

/**
 * Is the draft still sensible against the sheet? slots: reachedFeatSlots(actor); rows: candidate rows
 * for the slot (only needed for a swap). Answers { state, slot, row }.
 */
export function draftStatus(draft, { slots, rows = null }) {
  const slot = slots.find((s) => s.itemId === draft.oldItemId) ?? null;
  if (!slot) return { state: DRAFT_STATE.GONE, slot: null, row: null };
  if (slot.level !== draft.level) return { state: DRAFT_STATE.MOVED, slot, row: null };
  if (draft.kind === DRAFT_KIND.REMOVE) return { state: DRAFT_STATE.OK, slot, row: null };
  const row = (rows ?? []).find((r) => r.uuid === draft.newFeat.uuid && r.selectable) ?? null;
  return { state: row ? DRAFT_STATE.OK : DRAFT_STATE.NOT_OFFERED, slot, row };
}

/** The change object the writer takes (foundry/revision.js), built only from checked parts. */
export function changeFromDraft(draft, { slot, choiceKey, row = null }) {
  return {
    kind: draft.kind,
    level: slot.level,
    oldItemId: slot.itemId,
    newFeat: draft.kind === DRAFT_KIND.SWAP ? { uuid: draft.newFeat.uuid, key: choiceKey ?? null, name: row?.name ?? draft.newFeat.name, choiceSelections: {} } : null,
  };
}
