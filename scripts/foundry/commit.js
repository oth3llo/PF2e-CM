import { MODULE_ID } from "../core/constants.js";
import { checkCommit, REASON } from "../core/approval.js";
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
} from "../core/transaction.js";
import {
  buildCommitPlan,
  hasDecisions,
  rollbackPlan,
  rollbackItems,
  verifyCreated,
  grantItemUuids,
  grantedBySnapshot,
} from "../core/commit-plan.js";
import { SKILLS } from "../core/leveler/constants.js";
import { choicesComplete, presetChoiceSelections, CHOICE_MODE } from "../core/feat-choices.js";
import { SETTING, getSetting } from "./settings.js";
import { actorLevel, actorRevision } from "./actors.js";
import { readPlan, variantOptions, planContext } from "./planning.js";
import { inspectFeatChoices, markFeatDesktop } from "./feat-choices.js";
import { withPromptGuard } from "./commit-guard.js";

/**
 * Level commit on the owner's client (POC-TXN, ADR-001 Nachtrag; L5).
 * The only module code that writes to an actor. Off unless the GM enables
 * the world setting "commitInModule". POC-TXN passed for the level step in
 * Foundry (0.1.6); L5 extends exactly this path.
 *
 * Level-only mode (no planned decisions for the next level): flags.pf2e-cm.pendingOperation
 * (step A), then in one update system.details.level.value, flags.pf2e-cm.appliedOperations
 * and flags.pf2e-cm.pendingOperation = null (step B).
 *
 * Full mode (the player's plan has decisions for the next level):
 *   A   marker with snapshot of the values to be overwritten
 *   B1  feats and new Lores in one createEmbeddedDocuments under the dialog guard,
 *       created item ids into the marker, then verification
 *   B2  Lore ranks, then one actor update: skills, boosts, languages, level,
 *       appliedOperations, marker = null
 * An error in B1 or B2 deletes the created items and writes the snapshot back.
 * Foundry has no transactions: the way back is best effort. Prompts that PF2e opens
 * itself during B2 (class features of the new level) are not intercepted.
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

/** The player's plan with a fresh verdict (the stored one if validation fails). */
function currentPlan(actor) {
  const stored = readPlan(actor);
  try {
    return planContext(actor, stored).plan ?? stored;
  } catch (err) {
    console.error(`${MODULE_ID} | plan check`, err);
    return stored;
  }
}

/** Gate as the button sees it. baseRevision is the revision the player confirmed against. */
export function commitGate(actor, { baseRevision, confirmed, requirePlan = false }) {
  const { pending, appliedOperations } = readTxn(actor);
  return checkCommit({
    approval: getSetting(SETTING.APPROVALS)[actor.uuid] ?? null,
    actualLevel: actorLevel(actor),
    // Full commit: judged now, not as stored. The stored verdict is from the last change of a
    // decision and can predate a rule change (0.2.3: spells no longer hold a level). The
    // level-only commit does not check the plan, so it skips the work.
    plan: requirePlan ? currentPlan(actor) : readPlan(actor),
    appliedOperations,
    baseRevision,
    currentRevision: actorRevision(actor),
    playerConfirmed: confirmed,
    isOwner: actor.isOwner,
    requirePlan,
    pendingOperation: pending,
  });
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

const sourceIdOf = (item) => item?._stats?.compendiumSource ?? item?.flags?.core?.sourceId ?? item?.sourceId ?? null;

/**
 * The full commit data of the next level, or null for the level-only commit
 * (the plan has no decisions for it). Reads only.
 */
export function fullCommitData(actor) {
  const plan = readPlan(actor);
  const toLevel = actorLevel(actor) + 1;
  const decisions = plan.levels?.[String(toLevel)]?.decisions;
  if (!hasDecisions(decisions)) return null;
  const plannedLevels = Object.fromEntries(Object.entries(plan.levels ?? {}).map(([level, entry]) => [level, entry?.decisions ?? {}]));
  const options = variantOptions(actor);
  const commit = buildCommitPlan({
    levelData: decisions,
    level: toLevel,
    actorSnapshot: readActorSnapshot(actor),
    options: { ancestralParagon: options.ancestralParagon === true },
    plannedLevels,
  });
  return { toLevel, commit };
}

/** First blocker among the planned feats: a missing choice or one only the desktop can make. Reads only. */
async function choiceBlocker(actor, feats) {
  const desktop = [];
  const missing = [];
  for (const feat of feats) {
    const classification = await inspectFeatChoices(actor, feat.uuid);
    if (classification.mode === CHOICE_MODE.DESKTOP) desktop.push(feat.name ?? feat.uuid);
    else if (!choicesComplete(feat, classification)) missing.push(feat.name ?? feat.uuid);
  }
  if (desktop.length) return { reason: REASON.CHOICE_DESKTOP, items: desktop };
  if (missing.length) return { reason: REASON.CHOICES_MISSING, items: missing };
  return null;
}

/**
 * For the confirmation dialog: { full: false } for the level-only commit, else
 * { full: true, summary, unsupported, blocker } (blocker: { reason, items } or null).
 */
export async function previewCommit(actor) {
  const data = fullCommitData(actor);
  if (!data) return { full: false };
  const blocker = await choiceBlocker(actor, data.commit.feats);
  return { full: true, summary: data.commit.summary, unsupported: data.commit.unsupported, blocker };
}

const storedHp = (actor) => actor._source?.system?.attributes?.hp?.value ?? actor.system?.attributes?.hp?.value;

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

/** Item sources for step B1: planned feats and new Lores. Returns { sources } or { missing: [names] }. */
async function buildSources(commit, level) {
  const sources = [];
  const missing = [];
  for (const feat of commit.feats) {
    const item = await fromUuid(feat.uuid);
    if (!item) {
      missing.push(feat.name ?? feat.uuid);
      continue;
    }
    // Like Leveler's prepareForCreation: location and level taken, then the choices as rule selections.
    const data = foundry.utils.deepClone(item.toObject());
    data.system.location = feat.location;
    data.system.level = { ...data.system.level, taken: level };
    sources.push(presetChoiceSelections(data, feat.choiceSelections));
  }
  for (const lore of commit.loreCreates) {
    sources.push({ name: lore.name, type: "lore", system: { proficient: { value: lore.rank } } });
  }
  // Ids up front: the marker names them before anything is created (created with keepId).
  for (const source of sources) source._id = foundry.utils.randomID(16);
  return missing.length ? { missing } : { sources };
}

const createdView = (item) => ({
  id: item.id,
  name: item.name,
  sourceId: sourceIdOf(item),
  grantedBy: item.flags?.pf2e?.grantedBy?.id ?? null,
  rules: item._source?.system?.rules ?? item.system?.rules ?? [],
});

/**
 * Apply the approved level. Returns { ok, reasons } or { ok: false, error }.
 * Never throws for an expected refusal; unexpected errors leave the marker in
 * place so the next render shows recovery-required after the timeout (level-only
 * mode) or roll back (full mode).
 */
export async function applyApprovedLevel(actorUuid, { baseRevision, confirmed }) {
  if (!commitEnabled()) return { ok: false, reasons: ["commit-disabled"] };
  if (inFlight.has(actorUuid)) return { ok: false, reasons: [REASON.OPERATION_PENDING] };
  inFlight.add(actorUuid);
  try {
    const actor = await fromUuid(actorUuid);
    if (!actor) return { ok: false, reasons: [REASON.NOT_OWNER] };
    const full = fullCommitData(actor);
    const gate = commitGate(actor, { baseRevision, confirmed, requirePlan: Boolean(full) });
    if (!gate.ok) return gate;
    if (full) return await applyFull(actor, full.commit);
    return await applyLevelOnly(actor);
  } catch (error) {
    console.error(`${MODULE_ID} | level commit failed`, error);
    return { ok: false, error };
  } finally {
    inFlight.delete(actorUuid);
  }
}

async function applyLevelOnly(actor) {
  const approval = getSetting(SETTING.APPROVALS)[actor.uuid];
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
}

const SKILL_PATH = /^system\.skills\.([^.]+)\.rank$/;

async function applyFull(actor, commit) {
  if (commit.unsupported.length) return { ok: false, reasons: [...commit.unsupported] };
  const blocker = await choiceBlocker(actor, commit.feats);
  if (blocker) return { ok: false, reasons: [blocker.reason], items: blocker.items };

  const approval = getSetting(SETTING.APPROVALS)[actor.uuid];
  const level = approval.toLevel;
  // Reads only, nothing written yet.
  const built = await buildSources(commit, level);
  if (built.missing) return { ok: false, reasons: ["item-missing"], items: built.missing };
  const plannedIds = built.sources.map((source) => source._id);
  const allItems = [...(actor.items ?? [])];
  const preIds = new Set(allItems.map((item) => item.id));
  const grantedBy = grantedBySnapshot(
    allItems.map((item) => ({ id: item.id, sourceId: sourceIdOf(item), grantedBy: item.flags?.pf2e?.grantedBy ?? null })),
    grantItemUuids(built.sources),
  );
  const begun = beginOperation({
    approval,
    actualLevel: actorLevel(actor),
    userId: game.user.id,
    now: now(),
    attemptId: foundry.utils.randomID(16),
    snapshot: { ...commit.snapshot, grantedBy, hp: storedHp(actor) ?? null },
  });
  // Step A, with the ids of everything step B1 is going to create: a crash while creating leaves a trace.
  let pending = { ...begun, createdItemIds: plannedIds };
  await actor.setFlag(MODULE_ID, "pendingOperation", pending);
  if (!ownsMarker(readTxn(actor).pending, begun.attemptId)) return { ok: false, reasons: [REASON.OPERATION_PENDING] };

  // Step B1: feats and new Lores in one call; PF2e adds the items granted by the feats.
  let created = [];
  let prompts = [];
  try {
    if (built.sources.length) {
      const guarded = await withPromptGuard(() => actor.createEmbeddedDocuments("Item", built.sources, { keepId: true }));
      created = [...(guarded.result ?? [])];
      prompts = guarded.prompts;
    }
    pending = withCreatedItems(pending, [...plannedIds, ...created.map((item) => item.id)]);
    await actor.setFlag(MODULE_ID, "pendingOperation", pending);
    const check = verifyCreated({ feats: commit.feats, created: created.map(createdView), prompts });
    if (!check.ok) {
      for (const uuid of check.featUuids) markFeatDesktop(uuid);
      const rolledBack = await rollBack(actor, pending);
      return { ok: false, reasons: check.reasons, items: check.items, rolledBack };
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
    if (globalThis.PF2ECM_FAIL_AFTER_B1) throw new Error("PF2ECM_FAIL_AFTER_B1 (test switch)");
    if (commit.loreUpdates.length) {
      await actor.updateEmbeddedDocuments("Item", commit.loreUpdates.map((l) => ({ _id: l.id, "system.proficient.value": l.rank })));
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
  const ok = verifyCommitted({
    operationId: pending.operationId,
    toLevel: pending.toLevel,
    actualLevel: actorLevel(after),
    ...readTxn(after),
  });
  // The level is stored at this point; lowering it again would be riskier than reporting.
  if (!ok) return { ok: false, reasons: ["verify-failed"] };
  const stored = after._source ?? after;
  const wrong = Object.entries(commit.update).filter(([path, value]) => {
    const match = SKILL_PATH.exec(path);
    return match && Number(stored.system?.skills?.[match[1]]?.rank) !== value;
  });
  if (wrong.length) return { ok: false, reasons: ["skills-missing"], items: wrong.map(([path]) => SKILL_PATH.exec(path)[1]) };
  return { ok: true, toLevel: pending.toLevel };
}

/** Clear a stuck marker. Level and records stay as they are; a full commit with a snapshot is rolled back first. */
export async function abortOperation(actorUuid) {
  const actor = await fromUuid(actorUuid);
  if (!actor?.isOwner) return false;
  const { state, pending } = operationState(actor);
  if (!canAbort(state)) return false;
  // Full commit that failed: undo it (delete the created items, restore the snapshot).
  if (canRollBack(state, pending, { actualLevel: actorLevel(actor) })) return rollBack(actor, pending);
  await actor.update({ [FLAG("pendingOperation")]: abortChanges().pendingOperation });
  return true;
}
