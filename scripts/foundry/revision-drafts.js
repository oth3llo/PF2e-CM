import { CHOICE_MODE } from "../core/feat-choices.js";
import { draftsOf, withDraft, withoutDraft, draftStatus, changeFromDraft, DRAFT_STATE } from "../core/revision-draft.js";
import { inspectFeatChoices } from "./feat-choices.js";
import { readPlan, savePlan, rewriteStoredPlan } from "./planning.js";
import { groupActors } from "./sync.js";
import { playerOwners } from "./actors.js";
import { reachedFeatSlots, revisionCandidates } from "./revision-options.js";

/**
 * Foundry side of the phone drafts (R4c, core/revision-draft.js). The player keeps drafts in the own plan;
 * the GM window lists the drafts of every group character and checks each one again before it may be applied.
 */

/** The current user's drafts for this character. */
export function ownDrafts(actor) {
  return draftsOf(readPlan(actor));
}

export async function saveOwnDraft(actor, draft) {
  await savePlan(actor, withDraft(readPlan(actor), draft));
}

export async function discardOwnDraft(actor, oldItemId) {
  await savePlan(actor, withoutDraft(readPlan(actor), oldItemId));
}

/** GM: every open draft of the group characters [{ actor, user, draft }], of every player owner. */
export function openDrafts() {
  const out = [];
  for (const actor of groupActors()) {
    for (const user of playerOwners(actor)) {
      for (const draft of draftsOf(readPlan(actor, user))) out.push({ actor, user, draft });
    }
  }
  return out;
}

/** GM: take a handled or rejected draft out of the plan of the player who wrote it (user: the owner from openDrafts). */
export async function dropDraft(actor, oldItemId, user) {
  const owners = user ? [user] : playerOwners(actor);
  for (const owner of owners) {
    await rewriteStoredPlan(owner, actor, (raw) => ({ ...raw, revisions: draftsOf(raw).filter((d) => d.oldItemId !== oldItemId) }));
  }
}

/**
 * GM: is the draft still sensible on the real sheet? Re-reads the slot and the candidate list (the flag is
 * player writable, so the draft proves nothing). A feat with choices of its own is not accepted (version 1).
 * Answers { state, slot, row, change, candidates } and only carries `change` when the state is ok; the verdict
 * of previewRevision / applyRevision comes on top of this.
 */
export async function checkDraft(actor, draft) {
  const slots = reachedFeatSlots(actor);
  const hasSlot = slots.some((s) => s.itemId === draft.oldItemId && s.level === draft.level);
  const candidates = draft.newFeat && hasSlot ? await revisionCandidates(actor, draft.oldItemId) : null;
  let status = draftStatus(draft, { slots, rows: candidates?.rows ?? null });
  if (status.state === DRAFT_STATE.OK && draft.newFeat) {
    const classification = await inspectFeatChoices(actor, draft.newFeat.uuid);
    if (classification?.mode !== CHOICE_MODE.NONE) status = { ...status, state: DRAFT_STATE.NOT_OFFERED, row: null, reason: "choice-own" };
  }
  const result = { ...status, candidates };
  if (status.state === DRAFT_STATE.OK) result.change = changeFromDraft(draft, { slot: status.slot, choiceKey: candidates?.choice?.key ?? null, row: status.row });
  return result;
}
