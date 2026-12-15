/**
 * Level-only commit as a two-step transaction (POC-TXN, LVL-004 to LVL-006).
 *
 * Step A writes a pending marker on the actor, step B writes the new level,
 * records the operation id and clears the marker in one update. PF2e creates
 * the class features of the new level in its own _preUpdate, before the level
 * is stored; if step B fails, those features may remain without the level.
 * The states below make that visible instead of guessing.
 *
 * This file is pure logic. The Foundry adapter maps the returned data to
 * actor paths and flags.
 */

export const TXN_STATE = Object.freeze({
  /** No operation in flight. */
  IDLE: "idle",
  /** Step B went through: level reached and the operation is recorded. */
  APPLIED: "applied",
  /** Level reached, but the record is missing (crash between update and flag). Safe to record. */
  APPLIED_UNRECORDED: "applied-unrecorded",
  /** Step A written, level still the old one: step B failed or never ran. GM must look. */
  RECOVERY_REQUIRED: "recovery-required",
  /** Level is neither the old nor the target level: someone else changed the actor. */
  CONFLICT: "conflict",
});

/** Step A: the marker that is written before the level changes. */
export function beginOperation({ approval, actualLevel, userId, now }) {
  if (!approval?.operationId) throw new Error("approval with operationId required");
  if (approval.toLevel !== actualLevel + 1) throw new RangeError("approval does not match the current level");
  return { operationId: approval.operationId, fromLevel: actualLevel, toLevel: approval.toLevel, userId, startedAt: now };
}

/** Step B: everything that changes in the single level update. */
export function commitChanges(pending, appliedOperations = []) {
  const ops = appliedOperations.includes(pending.operationId)
    ? appliedOperations
    : [...appliedOperations, pending.operationId];
  return { level: pending.toLevel, appliedOperations: ops, pendingOperation: null };
}

/**
 * State of the operation from what the actor shows right now. Called after
 * step B (verification) and whenever the shell or GM overview opens (recovery).
 */
export function classifyOperation({ pending, actualLevel, appliedOperations = [] }) {
  if (!pending) return { state: TXN_STATE.IDLE };
  const recorded = appliedOperations.includes(pending.operationId);
  if (actualLevel === pending.toLevel) {
    return { state: recorded ? TXN_STATE.APPLIED : TXN_STATE.APPLIED_UNRECORDED, pending };
  }
  if (actualLevel === pending.fromLevel) {
    // Recorded but level back at the old value means a later change, not a failed step B.
    return { state: recorded ? TXN_STATE.CONFLICT : TXN_STATE.RECOVERY_REQUIRED, pending };
  }
  return { state: TXN_STATE.CONFLICT, pending };
}

/** Changes that finish a pending operation whose level already arrived (APPLIED / APPLIED_UNRECORDED). */
export function completeRecord(pending, appliedOperations = []) {
  const { level: _level, ...rest } = commitChanges(pending, appliedOperations);
  return rest;
}
