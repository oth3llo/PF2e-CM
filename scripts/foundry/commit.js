import { MODULE_ID } from "../core/constants.js";
import { checkCommit, REASON } from "../core/approval.js";
import {
  beginOperation,
  commitChanges,
  abortChanges,
  classifyOperation,
  verifyCommitted,
  canAbort,
  ownsMarker,
} from "../core/transaction.js";
import { SETTING, getSetting } from "./settings.js";
import { actorLevel, actorRevision } from "./actors.js";
import { readPlan } from "./planning.js";

/**
 * Level-only commit on the owner's client (POC-TXN, ADR-001 Nachtrag).
 * The only module code that writes to an actor. Off unless the GM enables
 * the world setting "commitInModule".
 *
 * Writes: flags.pf2e-cm.pendingOperation (step A), then in one update
 * system.details.level.value, flags.pf2e-cm.appliedOperations and
 * flags.pf2e-cm.pendingOperation = null (step B).
 */

const LEVEL_PATH = "system.details.level.value";
const FLAG = (key) => `flags.${MODULE_ID}.${key}`;

/** Server time where available, so devices with skewed clocks agree on the timeout. */
export const now = () => game.time?.serverTime ?? Date.now();

/** Guards against a double tap on this client before step A is visible. */
const inFlight = new Set();

export function commitEnabled() {
  return getSetting(SETTING.COMMIT_ENABLED) === true;
}

export function readTxn(actor) {
  return {
    pending: actor.getFlag(MODULE_ID, "pendingOperation") ?? null,
    appliedOperations: actor.getFlag(MODULE_ID, "appliedOperations") ?? [],
  };
}

export function operationState(actor, at = now()) {
  const { pending, appliedOperations } = readTxn(actor);
  return classifyOperation({ pending, actualLevel: actorLevel(actor), appliedOperations, now: at });
}

/** Gate as the button sees it. baseRevision is the revision the player confirmed against. */
export function commitGate(actor, { baseRevision, confirmed }) {
  const { pending, appliedOperations } = readTxn(actor);
  return checkCommit({
    approval: getSetting(SETTING.APPROVALS)[actor.uuid] ?? null,
    actualLevel: actorLevel(actor),
    plan: readPlan(actor),
    appliedOperations,
    baseRevision,
    currentRevision: actorRevision(actor),
    playerConfirmed: confirmed,
    isOwner: actor.isOwner,
    requirePlan: false,
    pendingOperation: pending,
  });
}

/**
 * Apply the approved level. Returns { ok, reasons } or { ok: false, error }.
 * Never throws for an expected refusal; unexpected errors leave the marker in
 * place so the next render shows recovery-required after the timeout.
 */
export async function applyApprovedLevel(actorUuid, { baseRevision, confirmed }) {
  if (!commitEnabled()) return { ok: false, reasons: ["commit-disabled"] };
  if (inFlight.has(actorUuid)) return { ok: false, reasons: [REASON.OPERATION_PENDING] };
  inFlight.add(actorUuid);
  try {
    const actor = await fromUuid(actorUuid);
    if (!actor) return { ok: false, reasons: [REASON.NOT_OWNER] };
    const gate = commitGate(actor, { baseRevision, confirmed });
    if (!gate.ok) return gate;

    const approval = getSetting(SETTING.APPROVALS)[actorUuid];
    const pending = beginOperation({
      approval,
      actualLevel: actorLevel(actor),
      userId: game.user.id,
      now: now(),
      attemptId: foundry.utils.randomID(16),
    });
    // Step A
    await actor.setFlag(MODULE_ID, "pendingOperation", pending);
    // Foundry has no compare-and-swap. If another device wrote its marker after ours,
    // stop here: this narrows, but cannot close, the window for a double step B
    // (residual risk: duplicate class features, see ENTWICKLUNGSSTAND).
    if (!ownsMarker(readTxn(actor).pending, pending.attemptId)) {
      return { ok: false, reasons: [REASON.OPERATION_PENDING] };
    }
    // Step B
    const changes = commitChanges(pending, readTxn(actor).appliedOperations);
    await actor.update({
      [LEVEL_PATH]: changes.level,
      [FLAG("appliedOperations")]: changes.appliedOperations,
      [FLAG("pendingOperation")]: changes.pendingOperation,
    });
    // Verify against what the client now holds after the server confirmed the update.
    const after = game.actors.get(actor.id) ?? actor;
    const ok = verifyCommitted({
      operationId: pending.operationId,
      toLevel: pending.toLevel,
      actualLevel: actorLevel(after),
      ...readTxn(after),
    });
    return ok ? { ok: true, toLevel: pending.toLevel } : { ok: false, reasons: ["verify-failed"] };
  } catch (error) {
    console.error(`${MODULE_ID} | level commit failed`, error);
    return { ok: false, error };
  } finally {
    inFlight.delete(actorUuid);
  }
}

/** Clear a stuck marker. Level and records stay as they are. */
export async function abortOperation(actorUuid) {
  const actor = await fromUuid(actorUuid);
  if (!actor?.isOwner) return false;
  if (!canAbort(operationState(actor).state)) return false;
  await actor.update({ [FLAG("pendingOperation")]: abortChanges().pendingOperation });
  return true;
}
