import { MAX_LEVEL } from "./constants.js";
import { validatedThroughLevel } from "./plan.js";

/**
 * GM level-up approvals and the commit gate (LVL-001 to LVL-005).
 *
 * Authority model: see docs/adr/ADR-001-autoritaetsmodell.md.
 * Approvals live in a world setting that only GM-level users can write. The
 * commit itself runs on the owner's client. The module therefore prevents
 * accidental level-ups and makes untracked changes visible; it cannot stop an
 * owner who edits the actor through the normal sheet.
 *
 * Store shape (world setting "approvals"):
 *   { [actorUuid]: { toLevel, operationId, approvedBy, approvedAt } }
 */

export const REASON = Object.freeze({
  NO_APPROVAL: "no-approval",
  APPROVAL_LEVEL_MISMATCH: "approval-level-mismatch",
  PLAN_NOT_VALID: "plan-not-valid",
  ALREADY_APPLIED: "already-applied",
  ACTOR_CHANGED: "actor-changed",
  NOT_CONFIRMED: "not-confirmed",
  NOT_OWNER: "not-owner",
  PLAN_OUTDATED: "plan-outdated",
  MAX_LEVEL: "max-level",
  OPERATION_PENDING: "operation-pending",
  /** A planned feat still lacks a choice inside the feat (L5). */
  CHOICES_MISSING: "choices-missing",
  /** A planned feat needs its choice on the desktop sheet (L5). */
  CHOICE_DESKTOP: "choice-desktop",
});

/** GM approves exactly the next level of one actor (LVL-001). */
export function approveNextLevel(store, { actorUuid, actualLevel, userId, now, operationId }) {
  if (!actorUuid || !operationId) throw new Error("actorUuid and operationId are required");
  if (!Number.isInteger(actualLevel) || actualLevel < 1) throw new RangeError(`invalid level ${actualLevel}`);
  if (actualLevel >= MAX_LEVEL) throw new RangeError(REASON.MAX_LEVEL);
  return {
    ...store,
    [actorUuid]: { toLevel: actualLevel + 1, operationId, approvedBy: userId, approvedAt: now },
  };
}

/** Approve several actors; each one independently (LVL-001 group action). */
export function approveMany(store, actors, { userId, now, newOperationId }) {
  const results = [];
  let next = store;
  for (const actor of actors) {
    try {
      next = approveNextLevel(next, { ...actor, userId, now, operationId: newOperationId() });
      results.push({ actorUuid: actor.actorUuid, ok: true });
    } catch (err) {
      results.push({ actorUuid: actor.actorUuid, ok: false, reason: err.message });
    }
  }
  return { store: next, results };
}

export function revokeApproval(store, actorUuid) {
  if (!(actorUuid in store)) return store;
  const { [actorUuid]: _removed, ...rest } = store;
  return rest;
}

/**
 * An approval is only meaningful while the actor is still one level below it.
 * Once the actor reached toLevel (via this module or otherwise) it is spent.
 */
export function isApprovalCurrent(approval, actualLevel) {
  return Boolean(approval) && approval.toLevel === actualLevel + 1;
}

/** Remove approvals the actors have already reached or passed. GM-side housekeeping. */
export function pruneSpentApprovals(store, levelByUuid) {
  const out = {};
  for (const [uuid, approval] of Object.entries(store)) {
    const level = levelByUuid[uuid];
    if (level === undefined || approval.toLevel > level) out[uuid] = approval;
  }
  return out;
}

/**
 * Final check right before a level-up is applied (LVL-002, LVL-003, LVL-004).
 *
 * @param {object} input
 * @param {object|null} input.approval        entry from the approvals store
 * @param {number} input.actualLevel          level read from the actor right now
 * @param {object} input.plan                 the actor's plan
 * @param {string[]} input.appliedOperations  operation ids recorded on the actor
 * @param {string|number} input.baseRevision  actor revision the plan was validated against
 * @param {string|number} input.currentRevision
 * @param {boolean} input.playerConfirmed
 * @param {boolean} input.isOwner            the committing user owns the actor (checked again here, LVL-002)
 * @param {object|null} [input.pendingOperation] marker of a running two-step commit (transaction.js); blocks a second one
 * @param {boolean} [input.requirePlan=true] false for the level-only commit (POC-TXN, narrow scope):
 *   the module writes only the level number and PF2e derives HP and class features.
 * @returns {{ok: boolean, reasons: string[], toLevel: number|null}}
 */
export function checkCommit({
  approval,
  actualLevel,
  plan,
  appliedOperations = [],
  baseRevision,
  currentRevision,
  playerConfirmed,
  isOwner,
  requirePlan = true,
  pendingOperation = null,
}) {
  const reasons = [];
  if (pendingOperation) reasons.push(REASON.OPERATION_PENDING);
  if (isOwner !== true) reasons.push(REASON.NOT_OWNER);
  if (!approval) reasons.push(REASON.NO_APPROVAL);
  else {
    if (!isApprovalCurrent(approval, actualLevel)) reasons.push(REASON.APPROVAL_LEVEL_MISMATCH);
    if (appliedOperations.includes(approval.operationId)) reasons.push(REASON.ALREADY_APPLIED);
  }
  const toLevel = actualLevel + 1;
  if (!requirePlan) {
    // Level-only commit: no plan check.
  } else if (plan.baseLevel !== actualLevel) reasons.push(REASON.PLAN_OUTDATED);
  else if (validatedThroughLevel(plan, actualLevel) < toLevel) reasons.push(REASON.PLAN_NOT_VALID);
  // A missing revision must block, never compare equal to another missing one.
  if (baseRevision == null || currentRevision == null || baseRevision !== currentRevision) {
    reasons.push(REASON.ACTOR_CHANGED);
  }
  if (!playerConfirmed) reasons.push(REASON.NOT_CONFIRMED);
  return { ok: reasons.length === 0, reasons, toLevel: reasons.length === 0 ? toLevel : null };
}

/**
 * Detect level changes the module did not perform. lastRecordedLevel is the
 * level after the last module commit (or at setup); a higher actual level
 * means someone levelled the actor outside the approval flow.
 */
export function detectUntrackedChange({ actualLevel, lastRecordedLevel }) {
  if (!Number.isInteger(lastRecordedLevel)) return null;
  if (actualLevel === lastRecordedLevel) return null;
  return { from: lastRecordedLevel, to: actualLevel, direction: actualLevel > lastRecordedLevel ? "up" : "down" };
}

export const ACTOR_STATUS = Object.freeze({
  UNRECORDED: "unrecorded",
  IN_SYNC: "in-sync",
  APPROVAL_OPEN: "approval-open",
  APPROVAL_APPLIED: "approval-applied",
  UNTRACKED_CHANGE: "untracked-change",
});

/**
 * Status of one actor for the GM overview (GM-001).
 *
 * ledgerLevel is the level the GM side last recorded (world setting). An
 * approved level that the actor has reached is "applied" and can be
 * reconciled by the GM client; any other difference is an untracked change.
 */
export function classifyActor({ actualLevel, ledgerLevel, approval }) {
  if (!Number.isInteger(ledgerLevel)) return { status: ACTOR_STATUS.UNRECORDED };
  if (approval && actualLevel === approval.toLevel && ledgerLevel === approval.toLevel - 1) {
    return { status: ACTOR_STATUS.APPROVAL_APPLIED, toLevel: approval.toLevel };
  }
  const change = detectUntrackedChange({ actualLevel, lastRecordedLevel: ledgerLevel });
  if (change) return { status: ACTOR_STATUS.UNTRACKED_CHANGE, ...change };
  if (approval && isApprovalCurrent(approval, actualLevel)) {
    return { status: ACTOR_STATUS.APPROVAL_OPEN, toLevel: approval.toLevel };
  }
  return { status: ACTOR_STATUS.IN_SYNC };
}
