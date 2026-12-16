import { classifyActor } from "../core/approval.js";
import { SETTING, getSetting, setSetting, canWriteWorldState } from "./settings.js";
import { actorLevel, characterActors, playerOwners, summarize } from "./actors.js";
import { operationState } from "./commit.js";
import { planSummary } from "./planning.js";

/**
 * GM-side operations. Every function re-checks write permission, because the
 * UI is not a security boundary (PRD 3.6). Per-level approvals are gone (ADR-003):
 * the GM sets target levels and runs the sync (scripts/foundry/sync.js).
 */

function requireGM() {
  if (!canWriteWorldState()) throw new Error(game.i18n.localize("PF2ECM.Error.GMOnly"));
}

export function overviewRows() {
  const ledger = getSetting(SETTING.LEDGER);
  return characterActors().map((actor) => {
    const actualLevel = actorLevel(actor);
    return {
      ...summarize(actor),
      owners: playerOwners(actor).map((u) => u.name),
      ledgerLevel: ledger[actor.uuid] ?? null,
      ...classifyActor({ actualLevel, ledgerLevel: ledger[actor.uuid], approval: null }),
      txn: operationState(actor).state,
      plan: planSummary(actor),
    };
  });
}

/**
 * Record the current level of actors as the trusted baseline. Writes no actor (SET-03).
 * onlyUnrecorded: leave existing entries alone, so finishing setup again does
 * not silently acknowledge pending untracked changes (LVL-007).
 */
export async function recordLevels({ actorUuids = null, onlyUnrecorded = false } = {}) {
  requireGM();
  const ledger = { ...getSetting(SETTING.LEDGER) };
  for (const actor of characterActors()) {
    if (actorUuids && !actorUuids.includes(actor.uuid)) continue;
    if (onlyUnrecorded && Number.isInteger(ledger[actor.uuid])) continue;
    ledger[actor.uuid] = actorLevel(actor);
  }
  await setSetting(SETTING.LEDGER, ledger);
}
