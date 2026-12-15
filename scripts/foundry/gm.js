import {
  approveNextLevel,
  revokeApproval,
  classifyActor,
  ACTOR_STATUS,
} from "../core/approval.js";
import { SETTING, getSetting, setSetting, canWriteWorldState } from "./settings.js";
import { actorLevel, characterActors, playerOwners, summarize } from "./actors.js";
import { operationState } from "./commit.js";
import { planSummary } from "./planning.js";

/**
 * GM-side operations. Every function re-checks write permission, because the
 * UI is not a security boundary (PRD 3.6).
 */

function requireGM() {
  if (!canWriteWorldState()) throw new Error(game.i18n.localize("PF2ECM.Error.GMOnly"));
}

export function overviewRows() {
  const approvals = getSetting(SETTING.APPROVALS);
  const ledger = getSetting(SETTING.LEDGER);
  return characterActors().map((actor) => {
    const actualLevel = actorLevel(actor);
    const approval = approvals[actor.uuid] ?? null;
    return {
      ...summarize(actor),
      owners: playerOwners(actor).map((u) => u.name),
      ledgerLevel: ledger[actor.uuid] ?? null,
      approval,
      ...classifyActor({ actualLevel, ledgerLevel: ledger[actor.uuid], approval }),
      txn: operationState(actor).state,
      plan: planSummary(actor),
    };
  });
}

export async function approve(actorUuid) {
  requireGM();
  const actor = await fromUuid(actorUuid);
  const store = approveNextLevel(getSetting(SETTING.APPROVALS), {
    actorUuid,
    actualLevel: actorLevel(actor),
    userId: game.user.id,
    now: Date.now(),
    operationId: foundry.utils.randomID(16),
  });
  await setSetting(SETTING.APPROVALS, store);
}

export async function revoke(actorUuid) {
  requireGM();
  await setSetting(SETTING.APPROVALS, revokeApproval(getSetting(SETTING.APPROVALS), actorUuid));
}

/**
 * Record the current level of actors as the trusted baseline. Writes no actor (SET-03).
 * onlyUnrecorded: leave existing entries alone, so finishing setup again does
 * not silently acknowledge pending untracked changes (LVL-007).
 */
export async function recordLevels({ actorUuids = null, onlyUnrecorded = false } = {}) {
  requireGM();
  const ledger = { ...getSetting(SETTING.LEDGER) };
  const approvals = { ...getSetting(SETTING.APPROVALS) };
  for (const actor of characterActors()) {
    if (actorUuids && !actorUuids.includes(actor.uuid)) continue;
    if (onlyUnrecorded && Number.isInteger(ledger[actor.uuid])) continue;
    ledger[actor.uuid] = actorLevel(actor);
    // An approval only makes sense for exactly the next level of the acknowledged one.
    if (approvals[actor.uuid] && approvals[actor.uuid].toLevel !== ledger[actor.uuid] + 1) delete approvals[actor.uuid];
  }
  await setSetting(SETTING.LEDGER, ledger);
  await setSetting(SETTING.APPROVALS, approvals);
}

/**
 * Called on the active GM's client after actor updates: a reached approval is
 * consumed and the ledger advanced. Untracked changes are left for the GM to
 * acknowledge explicitly.
 */
export async function reconcile(actor) {
  if (actor.type !== "character") return;
  if (!game.users.activeGM?.isSelf) return;
  await bookApplied(actor);
}

/**
 * Book every reached approval. Runs on the active GM's client when it becomes
 * ready, so levels reached while no GM was online are booked at the next GM
 * login (ADR-001).
 */
export async function reconcileAll() {
  if (!game.users.activeGM?.isSelf) return;
  for (const actor of characterActors()) await bookApplied(actor);
}

/** Book one reached approval. Also offered as a button to any GM. */
export async function bookApplied(actor) {
  requireGM();
  const approvals = getSetting(SETTING.APPROVALS);
  const ledger = getSetting(SETTING.LEDGER);
  const approval = approvals[actor.uuid];
  const result = classifyActor({ actualLevel: actorLevel(actor), ledgerLevel: ledger[actor.uuid], approval });
  if (result.status !== ACTOR_STATUS.APPROVAL_APPLIED) return;
  await setSetting(SETTING.LEDGER, { ...ledger, [actor.uuid]: result.toLevel });
  await setSetting(SETTING.APPROVALS, revokeApproval(approvals, actor.uuid));
}
