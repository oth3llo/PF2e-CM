/**
 * Level commit as a two-step transaction (POC-TXN, LVL-004 to LVL-006).
 *
 * Step A writes a pending marker on the actor. Step B writes the new level,
 * records the operation id and clears the marker in one update. PF2e creates
 * the class features of the new level in its own _preUpdate, before the level
 * is stored; if step B fails, those features may remain without the level.
 * PF2e skips features whose sourceId already exists, so a retry of step B does
 * not duplicate them (CharacterPF2e._preUpdate, PF2e 8.7.2).
 *
 * This file is pure logic. The Foundry adapter maps the returned data to
 * actor paths and flags.
 */

/** A pending marker older than this is treated as a failed step B, not as running. */
export const PENDING_TIMEOUT_MS = 60_000;

export const TXN_STATE = Object.freeze({
  /** No operation in flight. */
  IDLE: "idle",
  /** Step A written, step B may still be running. Show "läuft", do not recover. */
  IN_PROGRESS: "in-progress",
  /** Level reached and the operation recorded. */
  APPLIED: "applied",
  /** Marker set, target level reached, operation not recorded: someone else set the level (sheet, GM). */
  REACHED_ELSEWHERE: "reached-elsewhere",
  /** Marker older than the timeout and level still the old one: step B failed. Retry or abort. */
  RECOVERY_REQUIRED: "recovery-required",
  /** Level is neither the old nor the target level, or went back after being recorded. */
  CONFLICT: "conflict",
});

/**
 * Step A: the marker that is written before the level changes.
 * The GM's sync (ADR-003) passes toLevel and operationId; `approval` is the older form
 * ({ toLevel, operationId }) and is read the same way.
 */
export function beginOperation({ approval, toLevel = approval?.toLevel, operationId = approval?.operationId, actualLevel, userId, now, attemptId, snapshot }) {
  if (!operationId) throw new Error("operationId required");
  if (!Number.isFinite(now)) throw new Error("now is required");
  if (toLevel !== actualLevel + 1) throw new RangeError("toLevel does not match the current level");
  return {
    operationId,
    // Distinguishes two devices that start the same approved operation at once.
    attemptId: attemptId ?? null,
    fromLevel: actualLevel,
    toLevel,
    userId,
    startedAt: now,
    // Full commit (L5) only: old values for the way back, items created so far, step reached.
    // A marker without snapshot is the level-only commit and cannot be rolled back.
    ...(snapshot ? { snapshot, createdItemIds: [], phase: "A" } : {}),
  };
}

/** After step B1: the ids of every item the creation returned (feats, their grants, Lores). */
export function withCreatedItems(pending, ids) {
  return { ...pending, createdItemIds: [...new Set(ids)], phase: "B1" };
}

/** Marks the step the commit has reached ("A", "B1", "B2"). */
export function withPhase(pending, phase) {
  return { ...pending, phase };
}

/**
 * May "Zurücksetzen" undo the operation (delete created items, restore the snapshot)?
 * Only for a failed or conflicting operation that stored a snapshot and whose level is
 * still the old one. A reached level (APPLIED, REACHED_ELSEWHERE) is never rolled back:
 * only the marker is cleared. actualLevel is optional; when given it must equal fromLevel.
 */
export function canRollBack(state, pending, { actualLevel } = {}) {
  if (state !== TXN_STATE.RECOVERY_REQUIRED && state !== TXN_STATE.CONFLICT) return false;
  if (!pending?.snapshot) return false;
  if (actualLevel !== undefined && actualLevel !== pending.fromLevel) return false;
  return true;
}

/** Step B: everything that changes in the single level update. */
export function commitChanges(pending, appliedOperations = []) {
  const ops = appliedOperations.includes(pending.operationId)
    ? appliedOperations
    : [...appliedOperations, pending.operationId];
  return { level: pending.toLevel, appliedOperations: ops, pendingOperation: null };
}

/** Abort: clear the marker without touching level or records. For RECOVERY_REQUIRED and REACHED_ELSEWHERE. */
export function abortChanges() {
  return { pendingOperation: null };
}

/**
 * State of the operation from what the actor shows right now. Called after
 * step B (verification) and whenever the shell or GM overview renders.
 */
export function classifyOperation({ pending, actualLevel, appliedOperations = [], now, timeoutMs = PENDING_TIMEOUT_MS }) {
  if (!pending) return { state: TXN_STATE.IDLE };
  const recorded = appliedOperations.includes(pending.operationId);
  if (actualLevel === pending.toLevel) {
    return { state: recorded ? TXN_STATE.APPLIED : TXN_STATE.REACHED_ELSEWHERE, pending };
  }
  if (actualLevel === pending.fromLevel && !recorded) {
    const age = Number.isFinite(now) && Number.isFinite(pending.startedAt) ? now - pending.startedAt : Infinity;
    return { state: age < timeoutMs ? TXN_STATE.IN_PROGRESS : TXN_STATE.RECOVERY_REQUIRED, pending };
  }
  return { state: TXN_STATE.CONFLICT, pending };
}

/** After step B: did exactly this operation arrive? Reads the actor as stored, not as sent. */
export function verifyCommitted({ operationId, toLevel, actualLevel, appliedOperations = [], pending }) {
  return actualLevel === toLevel && appliedOperations.includes(operationId) && !pending;
}

/**
 * States in which the owner may clear the marker. Never while step B may still
 * run. APPLIED with a marker left over (a second device's step A after the
 * first one's step B) only needs the marker removed.
 */
export function canAbort(state) {
  return [TXN_STATE.RECOVERY_REQUIRED, TXN_STATE.REACHED_ELSEWHERE, TXN_STATE.CONFLICT, TXN_STATE.APPLIED].includes(state);
}

/** After step A: is the stored marker still ours? If not, another device started too and we stop. */
export function ownsMarker(stored, attemptId) {
  return Boolean(stored) && Boolean(attemptId) && stored.attemptId === attemptId;
}
