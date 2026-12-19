import { MODULE_ID } from "../core/constants.js";
import { REASON } from "../core/approval.js";
import { rollbackItems, verifyCreated, grantItemUuids, grantedBySnapshot } from "../core/commit-plan.js";
import { ownsMarker } from "../core/transaction.js";
import { scanRevision } from "../core/revision-scan.js";
import { revisionVerdict } from "../core/revision-verdict.js";
import { loweredTarget, slotLevelOf } from "../core/level-undo.js";
import { swappedEntry } from "../core/revision-skill.js";
import {
  REVISION_PHASE,
  beginRevision,
  withRevisionPhase,
  revisionState,
  verifyRevision,
  verifyRestored,
  revisedEntry,
} from "../core/revision-txn.js";
import { SETTING, getSetting, setSetting } from "./settings.js";
import { actorLevel, characterActors } from "./actors.js";
import { withPromptGuard } from "./commit-guard.js";
import { markFeatDesktop } from "./feat-choices.js";
import { commitEnabled, operationState, readActorSnapshot, featsToSkip, buildSources, createdView, sourceIdOf, storedHp, inFlight, now } from "./commit.js";
import { TXN_STATE } from "../core/transaction.js";
import { groupActors } from "./sync.js";

/**
 * Change a reached level: swap or remove one feat (R5, plan Erreichte-Stufen-aendern-plan.md).
 * Written by the GM's client only, behind two world settings (commitInModule and reachedEdits, both off).
 *
 *   RA   marker flags.pf2e-cm.pendingRevision with the journal: sources of everything that will be
 *        deleted, old grantedBy, hit points, the item ids before
 *   RB1  the new feat is created first (dialog guard), then checked
 *   RB3  check: nothing lost, nothing unexpected
 *   RB4  the old feat and what PF2e takes with it (cascade) are deleted last, then checked
 *   RC   ledger entry of the level updated, marker cleared
 * Up to RB3 the way back is exact (delete what was created, re-point grantedBy, hit points). Deleting
 * cannot be undone exactly: PF2e builds re-created children from the compendium again (R0b).
 * Whatever fails leaves the marker if the way back fails; the GM restores from the journal.
 */

const FLAG = "pendingRevision";
const SLOT = /^([a-z-]+?)-(\d+)$/u;

/** Both world settings on: commitInModule and reachedEdits. */
export const reachedEditsEnabled = () => commitEnabled() && getSetting(SETTING.REACHED_EDITS) === true;

export const REVISION_FLAG = FLAG;
export const pendingOf = (actor) => actor.getFlag(MODULE_ID, FLAG) ?? null;

/** Items as the scan needs them. */
export function itemViews(actor) {
  return [...(actor.items ?? [])].map((item) => {
    const flags = item._source?.flags?.pf2e ?? item.flags?.pf2e ?? {};
    const rules = item._source?.system?.rules ?? item.system?.rules ?? [];
    return {
      id: item.id,
      name: item.name,
      type: item.type,
      sourceId: sourceIdOf(item),
      grantedBy: flags.grantedBy ? { id: flags.grantedBy.id, onDelete: flags.grantedBy.onDelete ?? "cascade" } : null,
      itemGrants: Object.values(flags.itemGrants ?? {}).map((g) => ({ id: g.id, onDelete: g.onDelete ?? "detach" })),
      reevaluate: rules.some((r) => r?.key === "GrantItem" && r.reevaluateOnUpdate === true),
      selections: rules.flatMap((r) => [r?.selection, r?.choice].filter((v) => typeof v === "string")),
      // R7: what the level undo needs to tell the sync's items from hand made ones
      category: item._source?.system?.category ?? item.system?.category ?? null,
      level: Number(item._source?.system?.level?.value ?? item.system?.level?.value ?? 0),
      createdTime: Number.isFinite(item._stats?.createdTime) ? item._stats.createdTime : null,
      slotLevel: slotLevelOf(item._source?.system?.location ?? item.system?.location),
      taken: Number.isFinite(Number(item._source?.system?.level?.taken)) && item._source?.system?.level?.taken !== null ? Number(item._source.system.level.taken) : null,
    };
  });
}

const ledgerLevelsOf = (actor) => getSetting(SETTING.SYNC_LEDGER)?.[actor.uuid]?.levels ?? {};

/** Variants the module cannot handle in v1 (true = refuse). */
function variantsOf(actor) {
  const snapshot = readActorSnapshot(actor);
  return { manualAttributes: snapshot.manualAttributes === true, gradualBoosts: snapshot.gradualBoosts === true };
}

/** The slot the old feat sits in ("class-4"), or null when the item is not a feat in a slot of that level. */
function slotOf(item, level) {
  const location = item?._source?.system?.location ?? item?.system?.location;
  const match = SLOT.exec(String(location ?? ""));
  return match && Number(match[2]) === level ? location : null;
}

/**
 * Read only: can this change be applied? change: { kind: "featSwap" | "featRemove", level, oldItemId,
 * newFeat: { uuid, key, name, choiceSelections } | null, rankDependent }.
 * Returns { verdict, scan, location } (verdict.ok false names the reasons).
 */
export function previewRevision(actor, change) {
  const old = actor.items?.get(change.oldItemId);
  const views = itemViews(actor);
  const newGrants = change.newGrants ?? [];
  const scan = old ? scanRevision({ items: views, targetIds: [old.id], newGrants }) : null;
  const snapshot = readActorSnapshot(actor);
  const verdict = revisionVerdict(
    { kind: change.kind, level: change.level, rankDependent: change.rankDependent ?? true },
    {
      actualLevel: actorLevel(actor),
      ledgerLevels: ledgerLevelsOf(actor),
      scan: scan ?? undefined,
      variant: variantsOf(actor),
      markerOpen: Boolean(pendingOf(actor)) || operationState(actor).state !== TXN_STATE.IDLE,
      itemIds: new Set([...(actor.items ?? [])].map((i) => i.id)),
      currentRanks: snapshot.skills,
    },
  );
  const reasons = [...verdict.reasons];
  const location = old ? slotOf(old, change.level) : null;
  if (!old || old.type !== "feat" || !location) reasons.push({ code: "slot-mismatch" });
  return { verdict: { ok: reasons.length === 0, reasons }, scan, location, old: old ? { id: old.id, name: old.name } : null };
}

export const itemsNow = (actor) => [...(actor.items ?? [])].map((item) => ({ id: item.id, name: item.name, sourceId: sourceIdOf(item) }));

/** Way back up to RB3: delete what the revision created, re-point grantedBy, hit points, clear the marker. */
async function undoCreated(actor, marker) {
  const items = [...(actor.items ?? [])].map((item) => ({ id: item.id, grantedById: item.flags?.pf2e?.grantedBy?.id ?? null }));
  const { deleteIds, regrant } = rollbackItems({ marker: { createdItemIds: marker.createdItemIds, snapshot: { grantedBy: marker.journal.grantedBy } }, items });
  if (regrant.length) {
    await actor.updateEmbeddedDocuments(
      "Item",
      regrant.map((r) => (r.grantedBy ? { _id: r.id, "flags.pf2e.grantedBy": r.grantedBy } : { _id: r.id, "flags.pf2e.-=grantedBy": null })),
    );
  }
  if (deleteIds.length) await actor.deleteEmbeddedDocuments("Item", deleteIds);
}

/**
 * Way back from the journal, any phase. Before RB4 only the created items go; from RB4 the deleted ones
 * are re-created first (roots only, PF2e adds their children), judged by source id (R0b: names differ).
 * Returns true when the marker was cleared.
 */
export async function restoreRevision(actor, marker) {
  try {
    // RC: the sheet already shows the change; finish ledger and marker instead of undoing it.
    if (marker.phase === REVISION_PHASE.C) return finishRevision(actor, marker);
    // R8a: one Actor update that carries phase RC; no phase RC in the marker means the update never arrived: nothing to undo.
    if (marker.change?.kind === "skillSwap") {
      await actor.update({ [`flags.${MODULE_ID}.${FLAG}`]: null });
      return true;
    }
    // R7: decided by the level the sheet holds, not by the phase: once the level is N-1 the undo is done and only
    // the bookkeeping is missing; re-creating the items of level N on a sheet of level N-1 would break it.
    if (marker.change?.kind === "levelUndo" && actorLevel(actor) < marker.level) return finishRevision(actor, marker);
    if (marker.phase === REVISION_PHASE.B4) {
      const have = new Set([...(actor.items ?? [])].map((i) => i.id));
      const deleted = marker.journal.deleted.filter((s) => !have.has(s._id));
      const doomed = new Set(marker.journal.deleted.map((s) => s._id));
      const roots = deleted.filter((s) => !s.flags?.pf2e?.grantedBy || !doomed.has(s.flags.pf2e.grantedBy.id));
      if (roots.length) {
        // PF2e asks again for choices of the children it builds; a closed dialog means a choice is lost: not clean.
        const guarded = await withPromptGuard(() => actor.createEmbeddedDocuments("Item", roots.map((s) => structuredClone(s)), { keepId: true }));
        if (guarded.prompts.length) {
          console.error(`${MODULE_ID} | revision restore opened dialogs`, guarded.prompts);
          return false;
        }
      }
      await restoreLevelUndoExtras(actor, marker);
      // Detached children lost their grantedBy when the parent went: give it back.
      const back = Object.entries(marker.journal.detached ?? {}).filter(([id]) => actor.items?.get(id));
      if (back.length) await actor.updateEmbeddedDocuments("Item", back.map(([id, grantedBy]) => ({ _id: id, "flags.pf2e.grantedBy": grantedBy })));
      // A detached child that stayed can be granted a second time by the re-created parent: remove the copy.
      const survivors = new Set(marker.journal.preIds.filter((id) => !doomed.has(id) && actor.items?.get(id)));
      const known = new Set([...marker.journal.preIds, ...marker.createdItemIds]);
      const kept = new Map([...survivors].map((id) => [sourceIdOf(actor.items.get(id)), id]));
      const copies = [...(actor.items ?? [])].filter((i) => !known.has(i.id) && kept.has(sourceIdOf(i))).map((i) => i.id);
      if (copies.length) await actor.deleteEmbeddedDocuments("Item", copies);
      const restored = verifyRestored({ marker, itemsNow: itemsNow(actor) });
      if (!restored.ok) {
        console.error(`${MODULE_ID} | revision restore incomplete`, restored);
        return false;
      }
    }
    await undoCreated(actor, marker);
    const changes = { [`flags.${MODULE_ID}.${FLAG}`]: null };
    if (Number.isFinite(marker.journal.hp) && storedHp(actor) !== marker.journal.hp) changes["system.attributes.hp.value"] = marker.journal.hp;
    await actor.update(changes);
    return true;
  } catch (error) {
    console.error(`${MODULE_ID} | revision way back failed, marker kept`, error);
    return false;
  }
}

/** R7 way back: what the undo changed besides deleting items (pointers it reset, Lore ranks, spell slots). */
async function restoreLevelUndoExtras(actor, marker) {
  if (marker.change?.kind !== "levelUndo") return;
  const pointers = Object.entries(marker.journal.regrantNow ?? {}).filter(([id]) => actor.items?.get(id));
  if (pointers.length) {
    await actor.updateEmbeddedDocuments("Item", pointers.map(([id, grantedBy]) => (grantedBy ? { _id: id, "flags.pf2e.grantedBy": grantedBy } : { _id: id, "flags.pf2e.-=grantedBy": null })));
  }
  const reverts = (marker.journal.itemRevert ?? []).filter((u) => actor.items?.get(u._id));
  if (reverts.length) await actor.updateEmbeddedDocuments("Item", reverts);
}

/**
 * R7 phase RC: the level is N-1. Drop the ledger entry of N, lower the character's target and the recorded level,
 * keep the hit points inside the maximum, then clear the marker (last: the sync waits for it). Each step can be run twice.
 */
async function finishLevelUndo(actor, marker) {
  const level = marker.level;
  const ledger = structuredClone(getSetting(SETTING.SYNC_LEDGER) ?? {});
  if (ledger[actor.uuid]?.levels?.[String(level)]) {
    delete ledger[actor.uuid].levels[String(level)];
    await setSetting(SETTING.SYNC_LEDGER, ledger);
  }
  const target = loweredTarget(getSetting(SETTING.SYNC_TARGET), { groupUuids: groupActors().map((a) => a.uuid), uuid: actor.uuid, level: level - 1 });
  if (JSON.stringify(target) !== JSON.stringify(getSetting(SETTING.SYNC_TARGET))) await setSetting(SETTING.SYNC_TARGET, target);
  const recorded = getSetting(SETTING.LEDGER) ?? {};
  if (recorded[actor.uuid] !== level - 1) await setSetting(SETTING.LEDGER, { ...recorded, [actor.uuid]: level - 1 });
  const changes = { [`flags.${MODULE_ID}.${FLAG}`]: null };
  const hp = actor.system?.attributes?.hp;
  if (Number.isFinite(hp?.max) && Number.isFinite(hp?.value) && hp.value > hp.max) changes["system.attributes.hp.value"] = hp.max;
  await actor.update(changes);
  return true;
}

/** Phase RC: write the ledger entry (once) and clear the marker. Returns true when both are done. */
async function finishRevision(actor, marker) {
  if (marker.change?.kind === "levelUndo") return finishLevelUndo(actor, marker);
  if (marker.change?.kind === "skillSwap") {
    const { from, to, toRankTo } = marker.journal;
    const ledger = structuredClone(getSetting(SETTING.SYNC_LEDGER) ?? {});
    const entry = ledger[actor.uuid]?.levels?.[String(marker.level)];
    if (entry) {
      ledger[actor.uuid].levels[String(marker.level)] = swappedEntry(entry, { from, to, toRankTo, at: Date.now(), by: game.user.name });
      await setSetting(SETTING.SYNC_LEDGER, ledger);
    }
    await actor.update({ [`flags.${MODULE_ID}.${FLAG}`]: null });
    return true;
  }
  const level = marker.level;
  const ledger = structuredClone(getSetting(SETTING.SYNC_LEDGER) ?? {});
  const entry = ledger[actor.uuid]?.levels?.[String(level)];
  if (entry) {
    const newItemId = marker.change.newFeat ? marker.createdItemIds[0] : null;
    ledger[actor.uuid].levels[String(level)] = revisedEntry(entry, { oldItemId: marker.change.oldItemId, newFeat: marker.change.newFeat, newItemId, at: Date.now(), by: game.user.name });
    await setSetting(SETTING.SYNC_LEDGER, ledger);
  }
  await actor.update({ [`flags.${MODULE_ID}.${FLAG}`]: null });
  return true;
}

/**
 * R6: characters that hold a revision marker: [{ actor, state: "in-progress" | "stuck", phase, level, oldName, newName }].
 * The GM window offers the way back for the stuck ones.
 */
export function revisionMarkers() {
  const out = [];
  for (const actor of characterActors()) {
    const marker = pendingOf(actor);
    if (!marker) continue;
    out.push({
      actor,
      state: revisionState(marker, now()),
      phase: marker.phase,
      kind: marker.change?.kind ?? "featSwap",
      level: marker.level,
      oldName: actor.items?.get?.(marker.change?.oldItemId)?.name ?? marker.journal?.deleted?.find?.((s) => s._id === marker.change?.oldItemId)?.name ?? "",
      newName: marker.change?.newFeat?.name ?? "",
    });
  }
  return out;
}

/** GM clears a stuck marker: restore from the journal. */
export async function recoverRevision(actorUuid) {
  if (!game.user?.isGM) return false;
  const actor = await fromUuid(actorUuid);
  const marker = actor ? pendingOf(actor) : null;
  if (!marker || revisionState(marker, now()) !== "stuck") return false;
  return restoreRevision(actor, marker);
}

const fail = (reasons, extra = {}) => ({ ok: false, reasons, ...extra });

/**
 * Apply one change. Returns { ok: true, newItemId } or { ok: false, reasons, items?, rolledBack? }.
 * Nothing is written when the verdict says no.
 */
export async function applyRevision(actor, change) {
  if (!commitEnabled() || getSetting(SETTING.REACHED_EDITS) !== true) return fail(["commit-disabled"]);
  // Only the active GM's client writes (ADR-003).
  if (!game.user?.isGM || !game.users?.activeGM?.isSelf) return fail(["not-active-gm"]);
  if (inFlight.has(actor.uuid)) return fail([REASON.OPERATION_PENDING]);
  inFlight.add(actor.uuid);
  try {
    // GrantItem rules of the new feat: a child that the old feat grants too decides how the swap is judged.
    const newDoc = change.newFeat ? await fromUuid(change.newFeat.uuid) : null;
    const newGrants = (newDoc?.system?.rules ?? [])
      .filter((r) => r?.key === "GrantItem" && typeof r.uuid === "string")
      .map((r) => ({ uuid: r.uuid, allowDuplicate: r.allowDuplicate }));
    const preview = previewRevision(actor, { ...change, newGrants });
    if (!preview.verdict.ok) return fail(preview.verdict.reasons.map((r) => r.code), { items: preview.verdict.reasons.flatMap((r) => r.items ?? []), notReady: true });
    const level = change.level;
    const swap = change.kind === "featSwap" && change.newFeat;
    let sources = [];
    if (swap) {
      const blocked = await featsToSkip(actor, [change.newFeat]);
      if (blocked.length) return fail([...new Set(blocked.map((b) => b.reason))], { items: blocked.map((b) => b.name ?? b.uuid), notReady: true });
      const built = await buildSources({ feats: [{ ...change.newFeat, location: preview.location }], loreCreates: [] }, level);
      sources = built.sources;
    }
    const doomed = preview.scan.deleteIds;
    const all = [...(actor.items ?? [])];
    const byId = new Map(all.map((i) => [i.id, i]));
    const journal = {
      deleted: doomed.map((id) => structuredClone(byId.get(id)._source ?? byId.get(id).toObject())),
      grantedBy: grantedBySnapshot(all.map((i) => ({ id: i.id, sourceId: sourceIdOf(i), grantedBy: i.flags?.pf2e?.grantedBy ?? null })), grantItemUuids(sources)),
      hp: storedHp(actor) ?? null,
      preIds: all.map((i) => i.id),
      preSources: all.map((i) => sourceIdOf(i) ?? i.name),
      detached: {},
      expectedGone: doomed,
    };
    const begun = beginRevision({
      operationId: foundry.utils.randomID(16),
      attemptId: foundry.utils.randomID(16),
      userId: game.user.id,
      now: now(),
      change: { ...change, newFeat: swap ? change.newFeat : null },
      journal,
    });
    let marker = { ...begun, createdItemIds: sources.map((s) => s._id) };
    await actor.setFlag(MODULE_ID, FLAG, marker);
    if (!ownsMarker(pendingOf(actor), begun.attemptId)) return fail([REASON.OPERATION_PENDING]);

    // RB1: create the new feat (with what PF2e grants through it), then check it.
    let created = [];
    try {
      if (sources.length) {
        const guarded = await withPromptGuard(() => actor.createEmbeddedDocuments("Item", sources, { keepId: true }));
        created = [...(guarded.result ?? [])];
        marker = withRevisionPhase(marker, REVISION_PHASE.B1, created.map((i) => i.id));
        await actor.setFlag(MODULE_ID, FLAG, marker);
        const check = verifyCreated({ feats: swap ? [{ ...change.newFeat }] : [], created: created.map(createdView), prompts: guarded.prompts });
        if (!check.ok) {
          for (const uuid of check.featUuids) markFeatDesktop(uuid);
          return fail(check.reasons, { items: check.items, rolledBack: await restoreRevision(actor, marker) });
        }
      } else {
        marker = withRevisionPhase(marker, REVISION_PHASE.B1);
        await actor.setFlag(MODULE_ID, FLAG, marker);
      }
      // RB3: nothing lost, nothing unexpected, old items still all there.
      const mid = verifyRevision({ marker, itemsNow: itemsNow(actor), after: "RB1" });
      if (!mid.ok) return fail(mid.reasons.map((r) => r.code), { items: mid.reasons.flatMap((r) => r.items), rolledBack: await restoreRevision(actor, marker) });
    } catch (error) {
      console.error(`${MODULE_ID} | revision RB1 failed`, error);
      return fail([error.message ?? "error"], { error, rolledBack: await restoreRevision(actor, marker) });
    }

    // RB4: delete the old feat and its cascade, last. The cascade is worked out again on what the actor holds now:
    // a child both feats grant (allowDuplicate false) was re-pointed to the new feat and must stay (R0 / Berater).
    let doomedNow = doomed;
    try {
      const again = scanRevision({ items: itemViews(actor).filter((i) => !marker.createdItemIds.includes(i.id) || i.id === marker.createdItemIds[0]), targetIds: [change.oldItemId] });
      const blocking = again.findings.filter((f) => f.code !== "duplicate-grant" && f.code !== "referenced");
      if (blocking.length) return fail(blocking.map((f) => f.code), { items: blocking.flatMap((f) => f.items), rolledBack: await restoreRevision(actor, marker) });
      doomedNow = again.deleteIds.filter((id) => !marker.createdItemIds.includes(id));
      const known = new Set(marker.journal.deleted.map((s) => s._id));
      const extra = doomedNow.filter((id) => !known.has(id)).map((id) => structuredClone(byId.get(id)?._source ?? actor.items.get(id)._source));
      const detached = Object.fromEntries(again.detached.map((id) => [id, structuredClone(actor.items.get(id)?._source?.flags?.pf2e?.grantedBy ?? null)]).filter(([, v]) => v));
      marker = { ...marker, journal: { ...marker.journal, deleted: [...marker.journal.deleted, ...extra], expectedGone: doomedNow, detached } };
      // Another GM may have cleared the marker after the timeout: then this client must not delete anything.
      if (!ownsMarker(pendingOf(actor), begun.attemptId)) return fail(["marker-lost"]);
      marker = withRevisionPhase(marker, REVISION_PHASE.B4);
      await actor.setFlag(MODULE_ID, FLAG, marker);
      await actor.deleteEmbeddedDocuments("Item", doomedNow);
      const end = verifyRevision({ marker, itemsNow: itemsNow(actor), after: "RB4" });
      if (!end.ok) return fail(end.reasons.map((r) => r.code), { items: end.reasons.flatMap((r) => r.items), rolledBack: await restoreRevision(actor, marker) });
    } catch (error) {
      console.error(`${MODULE_ID} | revision RB4 failed`, error);
      return fail([error.message ?? "error"], { error, rolledBack: await restoreRevision(actor, marker) });
    }

    // RC: the marker stays until ledger and marker are finished; a failure here is completed by recoverRevision, not undone.
    const newItemId = swap ? sources[0]._id : null;
    try {
      marker = withRevisionPhase(marker, REVISION_PHASE.C);
      await actor.setFlag(MODULE_ID, FLAG, marker);
      await finishRevision(actor, marker);
    } catch (error) {
      console.error(`${MODULE_ID} | revision ledger`, error);
      return fail(["ledger-failed"], { error, levelChanged: true, newItemId });
    }
    return { ok: true, newItemId, deleted: doomedNow };
  } catch (error) {
    console.error(`${MODULE_ID} | revision failed`, error);
    return fail([error.message ?? "error"], { error });
  } finally {
    inFlight.delete(actor.uuid);
  }
}
