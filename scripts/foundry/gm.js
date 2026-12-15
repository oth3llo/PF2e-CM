import {
  approveNextLevel,
  revokeApproval,
  classifyActor,
  ACTOR_STATUS,
} from "../core/approval.js";
import { SETTING, getSetting, setSetting, canWriteWorldState } from "./settings.js";
import { actorLevel, characterActors, playerOwners, summarize } from "./actors.js";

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

/** Record the current level of actors as the trusted baseline. Writes no actor (SET-03). */
export async function recordLevels(actorUuids = null) {
  requireGM();
  const ledger = { ...getSetting(SETTING.LEDGER) };
  const approvals = { ...getSetting(SETTING.APPROVALS) };
  for (const actor of characterActors()) {
    if (actorUuids && !actorUuids.includes(actor.uuid)) continue;
    ledger[actor.uuid] = actorLevel(actor);
    // An acknowledged level makes an approval for a lower level meaningless.
    if (approvals[actor.uuid] && approvals[actor.uuid].toLevel <= ledger[actor.uuid]) delete approvals[actor.uuid];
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
  const approvals = getSetting(SETTING.APPROVALS);
  const ledger = getSetting(SETTING.LEDGER);
  const approval = approvals[actor.uuid];
  const result = classifyActor({ actualLevel: actorLevel(actor), ledgerLevel: ledger[actor.uuid], approval });
  if (result.status !== ACTOR_STATUS.APPROVAL_APPLIED) return;
  await setSetting(SETTING.LEDGER, { ...ledger, [actor.uuid]: result.toLevel });
  await setSetting(SETTING.APPROVALS, revokeApproval(approvals, actor.uuid));
}
