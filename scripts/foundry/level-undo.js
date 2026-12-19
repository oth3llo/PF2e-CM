import { MODULE_ID } from "../core/constants.js";
import { REASON } from "../core/approval.js";
import { ownsMarker, TXN_STATE } from "../core/transaction.js";
import { levelUndoVerdict, previousToUpdate } from "../core/level-undo.js";
import { REVISION_PHASE, beginRevision, withRevisionPhase, verifyRevision } from "../core/revision-txn.js";
import { slotRestore } from "../core/spell-slots.js";
import { SETTING, getSetting } from "./settings.js";
import { actorLevel } from "./actors.js";
import { commitEnabled, operationState, readActorSnapshot, sourceIdOf, storedHp, inFlight, now } from "./commit.js";
import { REVISION_FLAG, pendingOf, itemViews, itemsNow, restoreRevision } from "./revision.js";

/**
 * Take the top level back, N to N-1 (R7, ADR-004). Written by the active GM's client only, behind commitInModule
 * and levelUndo (both off by default). Order (Opus review 19.12.2026): everything that can be undone exactly first,
 * the one update that lowers the level last, so a failure never has to raise the level again (PF2e asks questions then).
 *
 *   RA   marker (flag pendingRevision, change.kind "levelUndo") with the journal
 *   RB4  old pointers back, the items of the level deleted (feats, class features, what PF2e deletes itself at N-1)
 *   b    Lore ranks and spell slots back
 *   c    ONE actor update: ranks, boosts, languages back, level N-1, phase RC in the same write
 *   RC   ledger entry of N dropped, target and recorded level N-1, hit points kept inside the maximum, marker cleared
 * Before c the way back is restoreRevision (re-create from the journal); from c on only finishing is right.
 */

const fail = (reasons, extra = {}) => ({ ok: false, reasons, ...extra });

export const levelUndoEnabled = () => commitEnabled() && getSetting(SETTING.LEVEL_UNDO) === true;

const entryOf = (actor, level) => (getSetting(SETTING.SYNC_LEDGER)?.[actor.uuid]?.levels ?? {})[String(level)] ?? null;
const read = (actor, path) => foundry.utils.getProperty(actor._source ?? actor, path);

/** Read only: may the top level of this character be taken back? Returns { level, verdict, deleteNames, detachedNames, hp }. */
export function previewLevelUndo(actor) {
  const level = actorLevel(actor);
  const entry = entryOf(actor, level);
  const undo = entry?.undo;
  const views = itemViews(actor);
  const byId = new Map(views.map((v) => [v.id, v]));
  const values = {};
  for (const path of Object.keys(undo?.previous ?? {})) values[path] = read(actor, path);
  const loreRanks = Object.fromEntries((undo?.loreRanks ?? []).map((l) => [l.id, Number(actor.items?.get(l.id)?._source?.system?.proficient?.value)]));
  const slotEntry = undo?.parts?.spellSlots?.entryId ? actor.items?.get(undo.parts.spellSlots.entryId) : null;
  const slots = slotEntry ? { entryId: slotEntry.id, slots: slotEntry._source?.system?.slots ?? {} } : null;
  const pointers = Object.fromEntries(views.map((v) => [v.id, v.grantedBy?.id ?? null]));
  const snapshot = readActorSnapshot(actor);
  const classItemUuids = new Set(Object.values(actor.class?.system?.items ?? {}).filter((i) => Number(i.level) >= level).map((i) => i.uuid));
  const verdict = levelUndoVerdict({
    level,
    actualLevel: level,
    entry,
    views,
    at: entry?.at,
    markerOpen: Boolean(pendingOf(actor)) || operationState(actor).state !== TXN_STATE.IDLE,
    variant: { manualAttributes: snapshot.manualAttributes === true, gradualBoosts: snapshot.gradualBoosts === true },
    now: { values, loreRanks, slots, itemIds: new Set(views.map((v) => v.id)), pointers },
    classItemUuids,
  });
  const names = (ids) => ids.map((id) => byId.get(id)?.name ?? id);
  const hp = actor.system?.attributes?.hp;
  return { level, entry, verdict, deleteNames: names(verdict.deleteIds), detachedNames: names(verdict.detached), hp: { value: hp?.value ?? null, max: hp?.max ?? null } };
}

/** Take the top level back. Returns { ok: true, level, hp, detached } or { ok: false, reasons, items?, rolledBack?, levelChanged? }. */
export async function undoLevel(actor) {
  if (!levelUndoEnabled()) return fail(["undo-disabled"]);
  if (!game.user?.isGM || !game.users?.activeGM?.isSelf) return fail(["not-active-gm"]);
  if (inFlight.has(actor.uuid)) return fail([REASON.OPERATION_PENDING]);
  inFlight.add(actor.uuid);
  try {
    const preview = previewLevelUndo(actor);
    const { verdict, entry, level } = preview;
    if (!verdict.ok) return fail(verdict.reasons.map((r) => r.code), { items: verdict.reasons.flatMap((r) => r.items ?? []), notReady: true });
    const undo = entry.undo;
    const all = [...(actor.items ?? [])];
    const byId = new Map(all.map((i) => [i.id, i]));
    const doomed = verdict.deleteIds;
    const grantedByOf = (item) => structuredClone(item?._source?.flags?.pf2e?.grantedBy ?? null);
    const revert = [];
    for (const lore of undo.loreRanks ?? []) {
      const item = byId.get(lore.id);
      if (item) revert.push({ _id: lore.id, "system.proficient.value": Number(item._source?.system?.proficient?.value) });
    }
    const slotPart = undo.parts?.spellSlots;
    if (slotPart?.entryId && byId.get(slotPart.entryId)) {
      const entryItem = byId.get(slotPart.entryId);
      const update = { _id: slotPart.entryId };
      for (const key of Object.keys(slotPart.after ?? {})) {
        update[`system.slots.${key}.max`] = entryItem._source.system.slots[key].max;
        update[`system.slots.${key}.value`] = entryItem._source.system.slots[key].value;
      }
      revert.push(update);
    }
    const journal = {
      deleted: doomed.map((id) => structuredClone(byId.get(id)._source ?? byId.get(id).toObject())),
      grantedBy: {},
      hp: storedHp(actor) ?? null,
      preIds: all.map((i) => i.id),
      preSources: all.map((i) => sourceIdOf(i) ?? i.name),
      detached: Object.fromEntries(verdict.detached.map((id) => [id, grantedByOf(byId.get(id))]).filter(([, v]) => v)),
      expectedGone: doomed,
      regrantNow: Object.fromEntries(Object.keys(undo.grantedBy ?? {}).filter((id) => byId.has(id)).map((id) => [id, grantedByOf(byId.get(id))])),
      itemRevert: revert,
    };
    const begun = beginRevision({
      operationId: foundry.utils.randomID(16),
      attemptId: foundry.utils.randomID(16),
      userId: game.user.id,
      now: now(),
      change: { kind: "levelUndo", level, oldItemId: null, newFeat: null },
      journal,
    });
    let marker = { ...begun, createdItemIds: [] };
    await actor.setFlag(MODULE_ID, REVISION_FLAG, marker);
    if (!ownsMarker(pendingOf(actor), begun.attemptId)) return fail([REASON.OPERATION_PENDING]);

    // RB4: from here the items are re-created from the journal on failure.
    try {
      marker = withRevisionPhase(marker, REVISION_PHASE.B4);
      await actor.setFlag(MODULE_ID, REVISION_FLAG, marker);
      const pointers = Object.entries(undo.grantedBy ?? {}).filter(([id]) => actor.items.get(id));
      if (pointers.length) {
        await actor.updateEmbeddedDocuments("Item", pointers.map(([id, old]) => (old ? { _id: id, "flags.pf2e.grantedBy": old } : { _id: id, "flags.pf2e.-=grantedBy": null })));
      }
      await actor.deleteEmbeddedDocuments("Item", doomed);
      const end = verifyRevision({ marker, itemsNow: itemsNow(actor), after: "RB4" });
      if (!end.ok) return fail(end.reasons.map((r) => r.code), { items: end.reasons.flatMap((r) => r.items), rolledBack: await restoreRevision(actor, marker) });
      // b: Lore ranks and spell slots back
      const lores = (undo.loreRanks ?? []).filter((l) => actor.items.get(l.id)).map((l) => ({ _id: l.id, "system.proficient.value": l.rank }));
      if (lores.length) await actor.updateEmbeddedDocuments("Item", lores);
      const restore = slotPart ? slotRestore({ entryId: slotPart.entryId, before: slotPart.before }) : null;
      if (restore && actor.items.get(slotPart.entryId)) await actor.updateEmbeddedDocuments("Item", [restore]);
    } catch (error) {
      console.error(`${MODULE_ID} | level undo (items) failed`, error);
      return fail([error.message ?? "error"], { error, rolledBack: await restoreRevision(actor, marker) });
    }

    // c: the one write that lowers the level, with phase RC in the same update.
    let arrived = false;
    try {
      await actor.update({
        ...previousToUpdate(undo.previous),
        "system.details.level.value": level - 1,
        [`flags.${MODULE_ID}.${REVISION_FLAG}.phase`]: REVISION_PHASE.C,
      });
      arrived = true;
    } catch (error) {
      console.error(`${MODULE_ID} | level undo (level update) failed`, error);
      arrived = actorLevel(game.actors.get(actor.id) ?? actor) < level;
      if (!arrived) return fail([error.message ?? "error"], { error, rolledBack: await restoreRevision(actor, marker) });
    }
    const after = game.actors.get(actor.id) ?? actor;
    if (!arrived || actorLevel(after) !== level - 1) {
      // The update returned without error but did not arrive (a hook refused it): still level N, so the items come back.
      return fail(["verify-failed"], { rolledBack: await restoreRevision(actor, marker) });
    }
    // PF2e deletes class features above the new level in the same write; nothing of them may be left.
    const left = [...(after.items ?? [])].filter((i) => i.type === "feat" && (i._source?.system?.category ?? i.system?.category) === "classfeature" && Number(i._source?.system?.level?.value) > level - 1 && !i._source?.flags?.pf2e?.grantedBy).map((i) => i.name);
    if (left.length) return fail(["class-features-left"], { items: left, levelChanged: true });
    try {
      await restoreRevisionFinish(after, { ...marker, phase: REVISION_PHASE.C });
    } catch (error) {
      console.error(`${MODULE_ID} | level undo ledger`, error);
      return fail(["ledger-failed"], { error, levelChanged: true });
    }
    const hp = (game.actors.get(actor.id) ?? actor).system?.attributes?.hp;
    return { ok: true, level: level - 1, hp: { value: hp?.value ?? null, max: hp?.max ?? null }, detached: preview.detachedNames, deleted: preview.deleteNames };
  } catch (error) {
    console.error(`${MODULE_ID} | level undo failed`, error);
    return fail([error.message ?? "error"], { error });
  } finally {
    inFlight.delete(actor.uuid);
  }
}

// restoreRevision of a marker in phase RC finishes instead of undoing (revision.js); reuse it for the final step.
const restoreRevisionFinish = (actor, marker) => restoreRevision(actor, marker);
