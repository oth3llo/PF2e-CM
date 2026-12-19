import { MODULE_ID } from "../core/constants.js";
import { targetLevelFor } from "../core/target-level.js";
import { firstBlockedLevel } from "../core/sync-preview.js";
import { stepRecord, recordStep, syncReport } from "../core/sync-ledger.js";
import { SETTING, getSetting, setSetting } from "./settings.js";
import { actorLevel, characterActors, playerOwners } from "./actors.js";
import { readOwnersPlan, readPlan, planContext } from "./planning.js";
import { loadClassFeatures } from "./class-features.js";
import { applyLevelStep, commitEnabled } from "./commit.js";
import { appendLog } from "./sync-log.js";

/**
 * The GM's sync (ADR-003, M3 S2): brings each character of the group up to its target level with
 * what its owners planned. Runs only on the active GM's client; one level step after the other,
 * one character after the other (PF2e hooks and the dialog guard are not safe in parallel).
 */

/** The group: character actors with at least one player owner. */
export function groupActors() {
  return characterActors().filter((actor) => playerOwners(actor).length > 0);
}

export const isActiveGM = () => Boolean(game.user?.isGM && game.users?.activeGM?.isSelf);

/** Characters whose target is above the sheet: [{ actor, actual, to }]. Cheap, reads no plan. */
export function syncCandidates() {
  const target = getSetting(SETTING.SYNC_TARGET);
  return groupActors()
    .map((actor) => {
      const actual = actorLevel(actor);
      return { actor, actual, to: targetLevelFor(target, actor.uuid, actual) };
    })
    .filter((row) => row.to > row.actual);
}

let planCheck = planContext;

/** Tests: replace the plan check (null restores planContext). */
export function setPlanCheckForTests(fn) {
  planCheck = fn ?? planContext;
}

/** Decisions per level of the plan: { [level]: decisions }. */
const plannedLevelsOf = (plan) => Object.fromEntries(Object.entries(plan?.levels ?? {}).map(([level, entry]) => [level, entry?.decisions ?? {}]));

/**
 * Bring one character from its sheet level up to targetLevel. Returns the raw result for
 * syncReport: { name, user, fromLevel, reached, targetLevel, steps: [{ level, entry }], failedAt, reasons }.
 * A failure in level k rolls back level k only (applyLevelStep); earlier levels stay written.
 */
export async function syncActor(actor, targetLevel) {
  const fromLevel = actorLevel(actor);
  const refused = (reason) => ({ name: actor.name, user: null, fromLevel, reached: fromLevel, targetLevel, steps: [], failedAt: fromLevel + 1, reasons: [reason] });
  if (!isActiveGM()) return refused("not-active-gm");
  if (!commitEnabled()) return refused("commit-disabled");
  const owned = readOwnersPlan(actor);
  const base = { name: actor.name, user: owned?.user?.name ?? null, fromLevel, reached: fromLevel, targetLevel, steps: [], failedAt: null, reasons: [] };
  // Judged now, not as stored: the stored verdict can predate a rule change. Without a verdict
  // (check failed, class unknown) nothing is written: an invalid level must not slip through.
  let plan;
  let levels;
  try {
    // K1: the class features of the levels in between must be known before the plan is judged.
    await loadClassFeatures(actor, fromLevel + 1, targetLevel);
    const ctx = planCheck(actor, owned?.plan ?? readPlan(actor, null));
    if (!ctx.classDef) return { ...base, failedAt: fromLevel + 1, reasons: ["class-unknown"] };
    plan = ctx.plan;
    // The planner's levels carry the open choices; a bare plan (tests) only has the verdict per level.
    levels = ctx.levels ?? Object.entries(plan?.levels ?? {}).map(([level, entry]) => ({ level: Number(level), state: entry?.stale ? "stale" : entry?.state, choices: [] }));
  } catch (err) {
    console.error(`${MODULE_ID} | sync plan`, err);
    return { ...base, failedAt: fromLevel + 1, reasons: ["plan-check-failed"] };
  }
  const plannedLevels = plannedLevelsOf(plan);
  const result = { ...base };
  // A level is written only when it is complete and valid (Jules, 18.12.2026): the sync ends below
  // the first level that is not ready, with the reason in the report.
  const blocked = firstBlockedLevel(levels, fromLevel, targetLevel);
  const last = blocked ? blocked.level - 1 : targetLevel;
  for (let level = fromLevel + 1; level <= last; level += 1) {
    const decisions = plannedLevels[String(level)] ?? {};
    const step = await applyLevelStep(actor, { level, decisions, plannedLevels });
    const levelSet = step.ok || step.levelSet === true;
    if (levelSet) {
      const entry = stepRecord({ decisions, commit: step.commit, createdIds: step.createdIds, missingSkills: step.missingSkills ?? [], undo: step.undo ?? null, slots: step.slots ?? null, at: Date.now(), by: game.user.name });
      // In the report first: a failing ledger write must not hide a level that is on the sheet.
      result.steps.push({ level, entry });
      result.reached = level;
      try {
        await record(actor, level, entry);
      } catch (err) {
        console.error(`${MODULE_ID} | sync ledger`, err);
        result.failedAt = level;
        result.partial = true;
        result.reasons = ["ledger-failed"];
        break;
      }
    }
    if (!step.ok) {
      result.failedAt = level;
      result.partial = levelSet;
      result.reasons = step.reasons ?? [step.error?.message ?? "error"];
      result.items = step.items ?? [];
      if (step.rolledBack === false) result.reasons.push("rollback-failed");
      if (step.classFeatures) result.reasons.push("class-features");
      break;
    }
  }
  if (blocked && !result.failedAt) {
    result.failedAt = blocked.level;
    result.reasons = [blocked.code];
    result.items = blocked.choices.map((c) => c.label ?? c.type);
    result.blockedChoices = blocked.choices;
    result.stoppedBefore = true;
  }
  return result;
}

/** Ledger entry of the step and the trusted level of ADR-001 (so the overview shows no untracked change). */
async function record(actor, level, entry) {
  await setSetting(SETTING.SYNC_LEDGER, recordStep(getSetting(SETTING.SYNC_LEDGER), actor.uuid, level, entry));
  await setSetting(SETTING.LEDGER, { ...getSetting(SETTING.LEDGER), [actor.uuid]: level });
}

/**
 * Sync the chosen characters one after the other. rows: [{ actor, to }]. onProgress(uuid, state)
 * with state "running" | "done" | "failed". Returns the reports (core/sync-ledger.js syncReport).
 * Each report is also appended to the character's log page.
 */
export async function syncAll(rows, onProgress = () => {}) {
  const reports = [];
  for (const { actor, to } of rows) {
    onProgress(actor.uuid, "running");
    let raw;
    try {
      raw = await syncActor(actor, to);
    } catch (err) {
      console.error(`${MODULE_ID} | sync ${actor.name}`, err);
      raw = { name: actor.name, fromLevel: actorLevel(actor), reached: actorLevel(actor), targetLevel: to, steps: [], failedAt: actorLevel(actor) + 1, reasons: [err.message] };
    }
    const report = syncReport(raw);
    reports.push(report);
    if (report.levels.length || !report.ok) {
      try {
        await appendLog(actor, report);
      } catch (err) {
        console.error(`${MODULE_ID} | sync log ${actor.name}`, err);
      }
    }
    onProgress(actor.uuid, report.ok ? "done" : "failed");
  }
  return reports;
}
