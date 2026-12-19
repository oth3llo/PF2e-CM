import { MODULE_ID } from "../core/constants.js";
import { REASON } from "../core/approval.js";
import {
  beginOperation,
  commitChanges,
  abortChanges,
  classifyOperation,
  verifyCommitted,
  canAbort,
  canRollBack,
  ownsMarker,
  withCreatedItems,
  withPhase,
  TXN_STATE,
} from "../core/transaction.js";
import {
  buildCommitPlan,
  rollbackPlan,
  rollbackItems,
  verifyCreated,
  grantItemUuids,
  grantedBySnapshot,
} from "../core/commit-plan.js";
import { undoRecord } from "../core/sync-ledger.js";
import { planSlotChange, slotUpdate, slotSnapshot, slotUndoPart, verifySlots, SLOT_REASON } from "../core/spell-slots.js";
import { resolveClassEdition } from "../core/leveler/classes/editions.js";
import { ensureActorClassRegistered } from "../core/leveler/classes/ensure.js";
import { SKILLS } from "../core/leveler/constants.js";
import { choicesComplete, presetChoiceSelections, CHOICE_MODE } from "../core/feat-choices.js";
import { SETTING, getSetting } from "./settings.js";
import { actorLevel } from "./actors.js";
import { variantOptions } from "./planning.js";
import { inspectFeatChoices, markFeatDesktop } from "./feat-choices.js";
import { withPromptGuard } from "./commit-guard.js";
import { prepareClassFeatureStep, leftoverPickFeatures } from "./class-features.js";

/**
 * One level step of the GM's sync (ADR-003, M3 S2; built on the L5 commit).
 * The only module code that writes to an actor. Off unless the GM enables the world
 * setting "commitInModule". Runs on the active GM's client (scripts/foundry/sync.js).
 *
 *   A   marker with snapshot of the values to be overwritten
 *   B1  feats and new Lores in one createEmbeddedDocuments under the dialog guard,
 *       created item ids into the marker, then verification
 *   B2  Lore ranks, then one actor update: skills, boosts, languages, level,
 *       appliedOperations, marker = null
 * An error in B1 or B2 deletes the created items and writes the snapshot back.
 * Foundry has no transactions: the way back is best effort. Prompts that PF2e opens
 * itself during B2 (class features of the new level) are not intercepted.
 *
 * A level is written complete or not at all (Jules, 18.12.2026): a planned feat whose inner choice is
 * missing, can only be made on the desktop or whose item is gone stops the level before step A; a feat
 * that makes PF2e open a dialog rolls the level back (and is marked "desktop"). No attempt without it.
 */

const LEVEL_PATH = "system.details.level.value";
const FLAG = (key) => `flags.${MODULE_ID}.${key}`;

/** Server time where available, so devices with skewed clocks agree on the timeout. */
export const now = () => game.time?.serverTime ?? Date.now();

/** Guards against a double tap on this client before step A is visible. */
export const inFlight = new Set();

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

/** The actor as the commit plan needs it (values that may be overwritten). */
export function readActorSnapshot(actor) {
  const source = actor._source ?? actor;
  // Current ranks come from the prepared data; the source only holds skills set in the sheet.
  const skills = {};
  const skillsSource = {};
  for (const slug of SKILLS) {
    const prepared = actor.system?.skills?.[slug]?.rank;
    const stored = source.system?.skills?.[slug]?.rank;
    skills[slug] = Number(prepared ?? stored ?? 0);
    if (stored !== undefined && stored !== null) skillsSource[slug] = Number(stored);
  }
  const lores = [...(actor.items ?? [])]
    .filter((item) => item.type === "lore")
    .map((item) => ({
      id: item.id,
      slug: item.slug ?? null,
      name: item.name,
      rank: Number(item._source?.system?.proficient?.value ?? item.system?.proficient?.value ?? 0),
    }));
  const featSourceIds = [...(actor.items ?? [])].filter((item) => item.type === "feat").map(sourceIdOf).filter(Boolean);
  const options = variantOptions(actor);
  return {
    skills,
    skillsSource,
    lores,
    boosts: structuredClone(source.system?.build?.attributes?.boosts ?? {}),
    languages: [...(source.system?.details?.languages?.value ?? [])],
    featSourceIds,
    manualAttributes: actor.system?.build?.attributes?.manual === true,
    gradualBoosts: options.gradualBoosts === true,
  };
}

export const sourceIdOf = (item) => item?._stats?.compendiumSource ?? item?.flags?.core?.sourceId ?? item?.sourceId ?? null;

export const storedHp = (actor) => actor._source?.system?.attributes?.hp?.value ?? actor.system?.attributes?.hp?.value;

/**
 * Way back: give re-pointed old items their grantedBy back, delete the created items (and what PF2e granted
 * through them), restore the Lore ranks (only when step B2 was reached), restore hit points, clear the marker.
 * The Actor paths of the snapshot are not written: the level and those values arrive in one update,
 * and the way back only runs while the level is still the old one.
 * Best effort; returns false (marker stays) when anything fails.
 */
async function rollBack(actor, pending) {
  try {
    const plan = rollbackPlan(pending);
    const items = [...(actor.items ?? [])].map((item) => ({ id: item.id, grantedById: item.flags?.pf2e?.grantedBy?.id ?? null }));
    const { deleteIds, regrant } = rollbackItems({ marker: pending, items });
    // PF2e re-points an existing item to a new GrantItem parent instead of duplicating it: do not let it go with the parent.
    if (regrant.length) {
      await actor.updateEmbeddedDocuments(
        "Item",
        regrant.map((r) => (r.grantedBy ? { _id: r.id, "flags.pf2e.grantedBy": r.grantedBy } : { _id: r.id, "flags.pf2e.-=grantedBy": null })),
      );
    }
    if (deleteIds.length) await actor.deleteEmbeddedDocuments("Item", deleteIds);
    if (plan.phase === "B2") {
      const lores = plan.loreRestores.filter((l) => actor.items?.get(l.id));
      if (lores.length) {
        await actor.updateEmbeddedDocuments("Item", lores.map((l) => ({ _id: l.id, "system.proficient.value": l.rank })));
      }
    }
    // Z5a: spell slots are written in B2 only; give them back with the Lore ranks.
    if (plan.phase === "B2" && plan.slotRestore && actor.items?.get(plan.slotRestore._id)) {
      await actor.updateEmbeddedDocuments("Item", [plan.slotRestore]);
    }
    const changes = { [FLAG("pendingOperation")]: abortChanges().pendingOperation };
    // Toughness and similar feats raise the current hit points when they are created.
    if (Number.isFinite(plan.hp) && storedHp(actor) !== plan.hp) changes["system.attributes.hp.value"] = plan.hp;
    await actor.update(changes);
    return true;
  } catch (error) {
    console.error(`${MODULE_ID} | rollback failed, marker kept`, error);
    return false;
  }
}

/**
 * Planned feats that cannot be created as planned: the inner choice is missing, only the desktop can
 * make it, or the compendium item is gone. Reads only. Returns [{ key, uuid, name, reason }].
 */
export async function featsToSkip(actor, feats) {
  const skip = [];
  for (const feat of feats) {
    const item = await fromUuid(feat.uuid);
    if (!item) {
      skip.push({ key: feat.key, uuid: feat.uuid, name: feat.name, reason: "item-missing" });
      continue;
    }
    const classification = await inspectFeatChoices(actor, feat.uuid);
    if (classification.mode === CHOICE_MODE.DESKTOP) skip.push({ key: feat.key, uuid: feat.uuid, name: feat.name, reason: REASON.CHOICE_DESKTOP });
    else if (!choicesComplete(feat, classification)) skip.push({ key: feat.key, uuid: feat.uuid, name: feat.name, reason: REASON.CHOICES_MISSING });
  }
  return skip;
}

/** Item sources for step B1: planned feats and new Lores, with their ids set up front. */
export async function buildSources(commit, level) {
  const sources = [];
  const createdIds = {};
  for (const feat of commit.feats) {
    const item = await fromUuid(feat.uuid);
    // Like Leveler's prepareForCreation: location and level taken, then the choices as rule selections.
    const data = foundry.utils.deepClone(item.toObject());
    data.system.location = feat.location;
    data.system.level = { ...data.system.level, taken: level };
    const source = presetChoiceSelections(data, feat.choiceSelections);
    // Ids up front: the marker names them before anything is created (created with keepId).
    source._id = foundry.utils.randomID(16);
    createdIds[feat.uuid] = source._id;
    sources.push(source);
  }
  for (const lore of commit.loreCreates) {
    sources.push({ _id: foundry.utils.randomID(16), name: lore.name, type: "lore", system: { proficient: { value: lore.rank } } });
  }
  return { sources, createdIds };
}

export const createdView = (item) => ({
  id: item.id,
  name: item.name,
  sourceId: sourceIdOf(item),
  grantedBy: item.flags?.pf2e?.grantedBy?.id ?? null,
  rules: item._source?.system?.rules ?? item.system?.rules ?? [],
});

/** The actor's spellcasting entries as plain data (source values: the slots are stored there). */
export function readSlotEntries(actor) {
  return [...(actor.items ?? [])]
    .filter((item) => item.type === "spellcastingEntry")
    .map((item) => {
      const source = item._source?.system ?? item.system ?? {};
      return {
        id: item.id,
        preparedType: source.prepared?.value ?? null,
        flexible: source.prepared?.flexible === true,
        tradition: source.tradition?.value ?? null,
        slots: Object.fromEntries(
          Object.entries(source.slots ?? {}).map(([key, slot]) => [key, { max: Number(slot?.max ?? 0), value: Number(slot?.value ?? 0) }]),
        ),
      };
    });
}

/** Z5a: what the level writes into the class's spell slots (reads only). */
function prepareSlotStep(actor, level) {
  let classDef = null;
  try {
    classDef = ensureActorClassRegistered(actor);
    if (classDef) classDef = resolveClassEdition(classDef, actor);
  } catch (error) {
    console.error(`${MODULE_ID} | slot plan`, error);
  }
  if (!classDef?.spellcasting?.slots) return { classDef: null, plan: { skip: SLOT_REASON.NO_CLASS } };
  const entries = readSlotEntries(actor);
  const featSlugs = [...(actor.items ?? [])].filter((item) => item.type === "feat").map((item) => item.slug ?? item.system?.slug).filter(Boolean);
  const plan = planSlotChange({ classDef, level, entries, featSlugs });
  const entry = entries.find((e) => e.id === plan.entryId);
  return { classDef, plan, allBefore: entry?.slots ?? {} };
}

const SKILL_PATH = /^system\.skills\.([^.]+)\.rank$/;

/** The commit plan of one level from the actor as it is now. */
function planStep(actor, level, decisions, plannedLevels) {
  const options = variantOptions(actor);
  return buildCommitPlan({
    levelData: decisions ?? {},
    level,
    actorSnapshot: readActorSnapshot(actor),
    options: { ancestralParagon: options.ancestralParagon === true },
    plannedLevels,
  });
}

/**
 * Raise the actor by exactly one level with the planned decisions of that level (also incomplete
 * ones). plannedLevels: { [level]: decisions } of the whole plan (gradual boosts read other levels).
 *
 * Returns { ok: true, toLevel, commit, createdIds } or { ok: false, reasons | error, rolledBack, items }.
 * A failure rolls back this level only; earlier levels stay. notReady: a planned feat cannot be created
 * as planned; nothing was written.
 */
export async function applyLevelStep(actor, { level, decisions = {}, plannedLevels = {}, slotDeviation = "skip" }) {
  if (!commitEnabled()) return { ok: false, reasons: ["commit-disabled"] };
  if (inFlight.has(actor.uuid)) return { ok: false, reasons: [REASON.OPERATION_PENDING] };
  // A revision of a reached level (R5) has its own marker and blocks the sync until it is finished or cleared.
  if (actor.getFlag(MODULE_ID, "pendingRevision")) return { ok: false, reasons: [REASON.OPERATION_PENDING] };
  if (actorLevel(actor) + 1 !== level) return { ok: false, reasons: ["level-mismatch"] };
  if (operationState(actor).state !== TXN_STATE.IDLE) return { ok: false, reasons: [REASON.OPERATION_PENDING] };
  inFlight.add(actor.uuid);
  try {
    const commit = planStep(actor, level, decisions, plannedLevels);
    if (commit.unsupported.length) return { ok: false, reasons: [...commit.unsupported] };
    // Last safeguard behind the plan check: a skill increase that does not follow the sheet's rank.
    if (commit.rankMismatch.length) {
      return { ok: false, reasons: ["skill-rank-mismatch"], items: commit.rankMismatch.map((m) => `${m.skill} (${m.toRank}, ${m.expected})`), notReady: true };
    }
    // Complete or nothing (Jules, 18.12.2026): a feat that cannot be created as planned stops this
    // level before anything is written. No second attempt without the feat.
    const blocked = await featsToSkip(actor, commit.feats);
    if (blocked.length) {
      return { ok: false, reasons: [...new Set(blocked.map((b) => b.reason))], items: blocked.map((b) => b.name ?? b.uuid), notReady: true };
    }
    // K1: class features with choices are created by the module (choices preset), so PF2e finds them
    // and opens no dialog while it stores the level. Missing or outdated choices stop the level.
    const classFeatures = await prepareClassFeatureStep(actor, level, decisions);
    if (classFeatures.blocked.length) {
      return { ok: false, reasons: [...new Set(classFeatures.blocked.map((b) => b.reason))], items: classFeatures.blocked.map((b) => b.name ?? b.uuid), notReady: true };
    }
    // Z5a: spell slots. A sheet that deviates from the class table keeps its slots ("skip": the slot part
    // is left out and reported, the level goes on; "block": the level stops before anything is written).
    const slots = prepareSlotStep(actor, level);
    if (slots.plan.skip === SLOT_REASON.DEVIATES && slotDeviation === "block") {
      return { ok: false, reasons: [SLOT_REASON.DEVIATES], items: slots.plan.ranks.map((r) => `${r}`), notReady: true };
    }
    return await writeStep(actor, level, commit, classFeatures, slots);
  } catch (error) {
    console.error(`${MODULE_ID} | level step failed`, error);
    return { ok: false, error };
  } finally {
    inFlight.delete(actor.uuid);
  }
}

async function writeStep(actor, level, commit, classFeatures = { sources: [], expected: [] }, slots = { plan: { skip: SLOT_REASON.NO_CLASS } }) {
  const slotWrites = slots.plan.writes ?? [];
  // Reads only, nothing written yet.
  const built = await buildSources(commit, level);
  const { createdIds } = built;
  const sources = [...built.sources, ...classFeatures.sources];
  const plannedIds = sources.map((source) => source._id);
  const allItems = [...(actor.items ?? [])];
  const preIds = new Set(allItems.map((item) => item.id));
  const grantedBy = grantedBySnapshot(
    allItems.map((item) => ({ id: item.id, sourceId: sourceIdOf(item), grantedBy: item.flags?.pf2e?.grantedBy ?? null })),
    grantItemUuids(sources),
  );
  const begun = beginOperation({
    toLevel: level,
    operationId: foundry.utils.randomID(16),
    actualLevel: actorLevel(actor),
    userId: game.user.id,
    now: now(),
    attemptId: foundry.utils.randomID(16),
    snapshot: { ...commit.snapshot, grantedBy, hp: storedHp(actor) ?? null, ...(slotWrites.length ? { spellSlots: slotSnapshot(slots.plan.entryId, slotWrites) } : {}) },
  });
  // Step A, with the ids of everything step B1 is going to create: a crash while creating leaves a trace.
  let pending = { ...begun, createdItemIds: plannedIds };
  await actor.setFlag(MODULE_ID, "pendingOperation", pending);
  if (!ownsMarker(readTxn(actor).pending, begun.attemptId)) return { ok: false, reasons: [REASON.OPERATION_PENDING] };

  // Step B1: feats and new Lores in one call; PF2e adds the items granted by the feats.
  let created = [];
  let prompts = [];
  try {
    if (sources.length) {
      const guarded = await withPromptGuard(() => actor.createEmbeddedDocuments("Item", sources, { keepId: true }));
      created = [...(guarded.result ?? [])];
      prompts = guarded.prompts;
    }
    pending = withCreatedItems(pending, [...plannedIds, ...created.map((item) => item.id)]);
    await actor.setFlag(MODULE_ID, "pendingOperation", pending);
    const check = verifyCreated({ feats: commit.feats, created: created.map(createdView), prompts, expected: classFeatures.expected });
    if (!check.ok) {
      for (const uuid of check.featUuids) markFeatDesktop(uuid);
      const rolledBack = await rollBack(actor, pending);
      return { ok: false, reasons: check.reasons, items: check.items, rolledBack };
    }
    // PF2e must find nothing left that it would ask about while storing the level (it filters by source id).
    if (classFeatures.expected.length) {
      const left = await leftoverPickFeatures(actor);
      if (left.length) {
        const rolledBack = await rollBack(actor, pending);
        return { ok: false, reasons: ["class-features-left"], items: left, rolledBack };
      }
    }
  } catch (error) {
    console.error(`${MODULE_ID} | step B1 failed`, error);
    const rolledBack = await rollBack(actor, pending);
    return { ok: false, error, rolledBack };
  }

  // Step B2
  try {
    // Only once stored: the way back restores Lore ranks only for a phase B2 the marker really holds.
    const reached = withPhase(pending, "B2");
    await actor.setFlag(MODULE_ID, "pendingOperation", reached);
    pending = reached;
    // Test switch: true fails every level, a number only that level (SMOKETEST S2-11).
    const failSwitch = globalThis.PF2ECM_FAIL_AFTER_B1;
    if (failSwitch === true || failSwitch === level) throw new Error("PF2ECM_FAIL_AFTER_B1 (test switch)");
    if (commit.loreUpdates.length) {
      await actor.updateEmbeddedDocuments("Item", commit.loreUpdates.map((l) => ({ _id: l.id, "system.proficient.value": l.rank })));
    }
    // Z5a: the slots of the class entry (an item field: not part of the actor update below).
    if (slotWrites.length) {
      await actor.updateEmbeddedDocuments("Item", [slotUpdate(slots.plan.entryId, slotWrites)]);
      const slotFail = globalThis.PF2ECM_FAIL_AFTER_SLOTS;
      if (slotFail === true || slotFail === level) throw new Error("PF2ECM_FAIL_AFTER_SLOTS (test switch)");
    }
    const changes = commitChanges(pending, readTxn(actor).appliedOperations);
    await actor.update({
      ...commit.update,
      [LEVEL_PATH]: changes.level,
      [FLAG("appliedOperations")]: changes.appliedOperations,
      [FLAG("pendingOperation")]: changes.pendingOperation,
    });
  } catch (error) {
    // The update may have reached the server although the call failed: then there is nothing to undo.
    const now1 = game.actors.get(actor.id) ?? actor;
    const arrived = verifyCommitted({
      operationId: pending.operationId,
      toLevel: pending.toLevel,
      actualLevel: actorLevel(now1),
      ...readTxn(now1),
    });
    if (!arrived) {
      console.error(`${MODULE_ID} | step B2 failed`, error);
      const rolledBack = await rollBack(actor, pending);
      // PF2e may have created class features of the new level before the update failed: not ours to delete, but say so.
      const known = new Set([...preIds, ...(pending.createdItemIds ?? [])]);
      const classFeatures = [...(actor.items ?? [])].some(
        (item) => item.type === "feat" && (item.system?.category ?? item._source?.system?.category) === "classfeature" && !known.has(item.id),
      );
      return { ok: false, error, rolledBack, ...(classFeatures ? { classFeatures: true } : {}) };
    }
  }

  const after = game.actors.get(actor.id) ?? actor;
  const parts = slotWrites.length ? { spellSlots: slotUndoPart(slots.plan.entryId, slotWrites) } : {};
  const slotInfo = slotWrites.length
    ? { written: slotWrites.map((w) => ({ rank: w.rank, from: w.before.max, max: w.after.max, kind: w.kind })), warnings: slots.plan.warnings ?? [] }
    : { skipped: slots.plan.skip ?? null, ranks: slots.plan.ranks ?? [], warnings: slots.plan.warnings ?? [] };
  const ok = verifyCommitted({
    operationId: pending.operationId,
    toLevel: pending.toLevel,
    actualLevel: actorLevel(after),
    ...readTxn(after),
  });
  if (!ok) {
    // The update returned without error but did not arrive (e.g. another module's preUpdate hook
    // returned false): the level is still the old one, so undo B1 now instead of leaving it to the timeout.
    if (actorLevel(after) === pending.fromLevel) {
      const rolledBack = await rollBack(actor, pending);
      return { ok: false, reasons: ["verify-failed"], rolledBack };
    }
    // The level is stored at this point; lowering it again would be riskier than reporting.
    return { ok: false, reasons: ["verify-failed"], levelSet: actorLevel(after) === level, commit, createdIds, undo: undoRecord(pending, parts), slots: slotInfo };
  }
  const stored = after._source ?? after;
  const wrong = Object.entries(commit.update).filter(([path, value]) => {
    const match = SKILL_PATH.exec(path);
    return match && Number(stored.system?.skills?.[match[1]]?.rank) !== value;
  });
  if (slotWrites.length) {
    const check = verifySlots({ classDef: slots.classDef, entryId: slots.plan.entryId, writes: slotWrites, entries: readSlotEntries(after), allBefore: slots.allBefore });
    // The level is stored: no way back here (as with skills), the report says what is wrong.
    if (!check.ok) return { ok: false, reasons: ["spell-slots-missing"], items: check.problems, levelSet: true, commit, createdIds, undo: undoRecord(pending, parts), slots: slotInfo };
  }
  if (wrong.length) return { ok: false, reasons: ["skills-missing"], items: wrong.map(([path]) => SKILL_PATH.exec(path)[1]), levelSet: true, commit, createdIds, missingSkills: wrong.map(([path]) => SKILL_PATH.exec(path)[1]), undo: undoRecord(pending, parts), slots: slotInfo };
  return { ok: true, toLevel: pending.toLevel, commit, createdIds, undo: undoRecord(pending, parts), slots: slotInfo };
}

/** Clear a stuck marker. Level and records stay as they are; a full commit with a snapshot is rolled back first. */
export async function abortOperation(actorUuid) {
  // Only the GM's sync sets markers now (ADR-003), so only a GM clears them.
  if (!game.user?.isGM) return false;
  const actor = await fromUuid(actorUuid);
  if (!actor?.isOwner) return false;
  const { state, pending } = operationState(actor);
  if (!canAbort(state)) return false;
  // Full commit that failed: undo it (delete the created items, restore the snapshot).
  if (canRollBack(state, pending, { actualLevel: actorLevel(actor) })) return rollBack(actor, pending);
  await actor.update({ [FLAG("pendingOperation")]: abortChanges().pendingOperation });
  return true;
}
