import { MODULE_ID } from "../core/constants.js";
import { REASON } from "../core/approval.js";
import { SKILLS } from "../core/leveler/constants.js";
import { ownsMarker, TXN_STATE } from "../core/transaction.js";
import { skillSwapVerdict } from "../core/revision-skill.js";
import { prerequisiteNeeds } from "../core/revision-slot.js";
import { REVISION_PHASE, beginRevision } from "../core/revision-txn.js";
import { SETTING, getSetting } from "./settings.js";
import { actorLevel } from "./actors.js";
import { commitEnabled, operationState, readActorSnapshot, sourceIdOf, storedHp, inFlight, now } from "./commit.js";
import { REVISION_FLAG, pendingOf, restoreRevision, itemViews, reachedEditsEnabled } from "./revision.js";

/**
 * Move a skill increase of a reached level to another skill (R8a). One Actor update writes both ranks and
 * carries phase RC of the marker; ledger and marker are finished after it. Nothing to undo before the update,
 * nothing to redo after it (restoreRevision knows "skillSwap").
 */

const fail = (reasons, extra = {}) => ({ ok: false, reasons, ...extra });

/** Read only: the verdict for moving the increase of `from` at `level` to `to`. Returns { verdict, ... }. */
export function previewSkillSwap(actor, change) {
  const snapshot = readActorSnapshot(actor);
  const views = itemViews(actor);
  const sourceOf = new Map([...(actor.items ?? [])].map((i) => [i.id, i]));
  const laterFeats = views
    .filter((v) => v.type === "feat" && v.category !== "classfeature" && ((v.slotLevel ?? 0) >= change.level || (v.taken ?? 0) >= change.level))
    .map((v) => {
      const item = sourceOf.get(v.id);
      const needs = prerequisiteNeeds({ uuid: v.sourceId, name: v.name, system: item?._source?.system ?? item?.system, _source: item?._source });
      return { name: v.name, checkable: needs.checkable, rankDependent: needs.rankDependent };
    });
  const selections = views.filter((v) => v.type === "feat" && v.category !== "classfeature" && ((v.slotLevel ?? 0) >= change.level || (v.taken ?? 0) >= change.level)).map((v) => ({ name: v.name, values: v.selections ?? [] })).filter((s) => s.values.length);
  const verdict = skillSwapVerdict(change, {
    actualLevel: actorLevel(actor),
    ledgerLevels: getSetting(SETTING.SYNC_LEDGER)?.[actor.uuid]?.levels ?? {},
    ranks: snapshot.skills,
    skills: SKILLS,
    markerOpen: Boolean(pendingOf(actor)) || operationState(actor).state !== TXN_STATE.IDLE,
    variant: { manualAttributes: snapshot.manualAttributes === true, gradualBoosts: snapshot.gradualBoosts === true },
    laterFeats,
    selections,
  });
  return { verdict, laterFeats };
}

/** Apply the swap. Returns { ok: true } or { ok: false, reasons, items?, levelChanged? }. */
export async function applySkillSwap(actor, change) {
  if (!commitEnabled() || !reachedEditsEnabled()) return fail(["commit-disabled"]);
  if (!game.user?.isGM || !game.users?.activeGM?.isSelf) return fail(["not-active-gm"]);
  if (inFlight.has(actor.uuid)) return fail([REASON.OPERATION_PENDING]);
  inFlight.add(actor.uuid);
  try {
    const { verdict } = previewSkillSwap(actor, change);
    if (!verdict.ok) return fail(verdict.reasons.map((r) => r.code), { items: verdict.reasons.flatMap((r) => r.items ?? []), notReady: true });
    const journal = { from: change.from, to: change.to, toRankTo: verdict.toRankTo, toRankFrom: verdict.toRankFrom, preIds: [], preSources: [], deleted: [], expectedGone: [], hp: storedHp(actor) ?? null };
    const begun = beginRevision({
      operationId: foundry.utils.randomID(16),
      attemptId: foundry.utils.randomID(16),
      userId: game.user.id,
      now: now(),
      change: { kind: "skillSwap", level: change.level, oldItemId: null, newFeat: null },
      journal,
    });
    await actor.setFlag(MODULE_ID, REVISION_FLAG, begun);
    if (!ownsMarker(pendingOf(actor), begun.attemptId)) return fail([REASON.OPERATION_PENDING]);
    try {
      await actor.update({
        [`system.skills.${change.from}.rank`]: verdict.toRankFrom,
        [`system.skills.${change.to}.rank`]: verdict.toRankTo,
        [`flags.${MODULE_ID}.${REVISION_FLAG}.phase`]: REVISION_PHASE.C,
      });
    } catch (error) {
      console.error(`${MODULE_ID} | skill swap failed`, error);
      return fail([error.message ?? "error"], { error, rolledBack: await restoreRevision(actor, begun) });
    }
    const stored = (game.actors.get(actor.id) ?? actor)._source?.system?.skills ?? {};
    if (Number(stored[change.from]?.rank) !== verdict.toRankFrom || Number(stored[change.to]?.rank) !== verdict.toRankTo) {
      return fail(["verify-failed"], { rolledBack: await restoreRevision(actor, begun) });
    }
    try {
      await restoreRevision(actor, { ...begun, phase: REVISION_PHASE.C });
    } catch (error) {
      console.error(`${MODULE_ID} | skill swap ledger`, error);
      return fail(["ledger-failed"], { error, levelChanged: true });
    }
    return { ok: true, from: change.from, to: change.to, toRankFrom: verdict.toRankFrom, toRankTo: verdict.toRankTo };
  } catch (error) {
    console.error(`${MODULE_ID} | skill swap failed`, error);
    return fail([error.message ?? "error"], { error });
  } finally {
    inFlight.delete(actor.uuid);
  }
}
