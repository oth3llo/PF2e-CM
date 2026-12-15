import { LEVEL_STATE, MAX_LEVEL } from "./constants.js";

/**
 * Sequential future planning (PLAN-001 to PLAN-005, tests PLAN-01 to PLAN-03).
 *
 * A plan never touches the actor. It is a plain object, all functions return
 * a new plan instead of mutating:
 *
 *   {
 *     schema: 1,
 *     baseLevel: 5,            // actual actor level the plan was last rebased on
 *     levels: {
 *       "6": { decisions: {...}, state: "valid", stale: false, revision: 3 },
 *       ...
 *     }
 *   }
 *
 * "stale" means: an earlier level changed after this level was validated, so
 * its stored state can no longer be trusted. Decisions are kept (PLAN-004).
 *
 * "revision" increases with every change of a level's decisions. A validation
 * result is only accepted for the revision it was computed on.
 */

export const PLAN_SCHEMA = 1;

/** Display status of one level in the planning grid. */
export const SLOT = Object.freeze({
  ACTUAL: "actual",
  VALID: "valid",
  INVALID: "invalid",
  UNKNOWN: "unknown",
  INCOMPLETE: "incomplete",
  STALE: "stale",
  OPEN: "open",
  LOCKED: "locked",
});

export function emptyPlan(actualLevel) {
  assertLevel(actualLevel, 1);
  return { schema: PLAN_SCHEMA, baseLevel: actualLevel, levels: {} };
}

function assertLevel(level, min = 1) {
  if (!Number.isInteger(level) || level < min || level > MAX_LEVEL) {
    throw new RangeError(`level ${level} outside ${min}..${MAX_LEVEL}`);
  }
}

function entry(plan, level) {
  return plan.levels[String(level)] ?? null;
}

function isTrusted(e) {
  return Boolean(e) && e.state === LEVEL_STATE.VALID && !e.stale;
}

/**
 * Highest level up to which every level from actualLevel+1 is planned, valid
 * and not stale. Returns actualLevel when the next level is not yet valid.
 * The derived value of PLAN-005.
 */
export function validatedThroughLevel(plan, actualLevel) {
  let level = actualLevel;
  while (level < MAX_LEVEL && isTrusted(entry(plan, level + 1))) level += 1;
  return level;
}

/** The only level that may be newly started (PLAN-001), or null at level 20. */
export function frontierLevel(plan, actualLevel) {
  const through = validatedThroughLevel(plan, actualLevel);
  return through < MAX_LEVEL ? through + 1 : null;
}

/**
 * May the user open the given level for editing?
 * New levels only at the frontier; already stored levels stay editable even
 * behind an invalid level (PLAN-001, PLAN-03), but only while every level
 * between the actual level and them is stored. After the actor's level was
 * lowered, levels beyond such a gap stay locked (no gaps, PLAN-001).
 */
export function canEditLevel(plan, actualLevel, level) {
  if (!Number.isInteger(level) || level <= actualLevel || level > MAX_LEVEL) return false;
  if (entry(plan, level)) {
    for (let l = actualLevel + 1; l < level; l += 1) if (!entry(plan, l)) return false;
    return true;
  }
  return level === frontierLevel(plan, actualLevel);
}

/**
 * Store decisions for a level. The level's own state resets to incomplete
 * until revalidated, every later stored level becomes stale (PLAN-004).
 */
export function setDecisions(plan, actualLevel, level, decisions) {
  if (!canEditLevel(plan, actualLevel, level)) {
    throw new Error(`level ${level} is locked for planning`);
  }
  const levels = { ...plan.levels };
  const revision = (entry(plan, level)?.revision ?? 0) + 1;
  levels[String(level)] = { decisions: structuredClone(decisions), state: LEVEL_STATE.INCOMPLETE, stale: false, revision };
  return { ...plan, levels: markStaleAbove(levels, level) };
}

/**
 * Store the validation result for one level. revision is the level revision
 * the result was computed on; a result for older decisions is discarded and
 * the plan returned unchanged (an asynchronous check must not validate
 * decisions it never saw).
 */
export function setValidation(plan, level, state, revision) {
  if (!Object.values(LEVEL_STATE).includes(state)) throw new Error(`unknown level state ${state}`);
  const current = entry(plan, level);
  if (!current) throw new Error(`level ${level} is not planned`);
  if (revision !== current.revision) return plan;
  const levels = { ...plan.levels, [String(level)]: { ...current, state, stale: false } };
  // A level whose verdict changes invalidates what was built on top of it.
  const next = current.state === state && !current.stale ? levels : markStaleAbove(levels, level);
  return { ...plan, levels: next };
}

function markStaleAbove(levels, level) {
  const out = {};
  for (const [key, value] of Object.entries(levels)) {
    out[key] = Number(key) > level ? { ...value, stale: true } : value;
  }
  return out;
}

/**
 * The actor's real level changed (committed level-up or a change outside the
 * module). Levels at or below the new actual level leave the plan; the rest
 * is kept but marked stale, because it was validated on a simulated, not the
 * real, predecessor (LVL-005).
 */
export function rebase(plan, newActualLevel) {
  assertLevel(newActualLevel, 1);
  if (newActualLevel === plan.baseLevel) return plan;
  const levels = {};
  for (const [key, value] of Object.entries(plan.levels)) {
    if (Number(key) > newActualLevel) levels[key] = { ...value, stale: true };
  }
  return { ...plan, baseLevel: newActualLevel, levels };
}

/** Status of every level 1..20 for the planning grid. */
export function levelSlots(plan, actualLevel) {
  const frontier = frontierLevel(plan, actualLevel);
  const slots = [];
  for (let level = 1; level <= MAX_LEVEL; level += 1) {
    const e = entry(plan, level);
    let status;
    if (level <= actualLevel) status = SLOT.ACTUAL;
    else if (e?.stale) status = SLOT.STALE;
    else if (e) status = e.state;
    else status = level === frontier ? SLOT.OPEN : SLOT.LOCKED;
    slots.push({ level, status, editable: canEditLevel(plan, actualLevel, level) });
  }
  return slots;
}

/** Defensive read of a plan stored in a flag; unknown shapes start fresh. */
export function normalizePlan(raw, actualLevel) {
  if (!raw || raw.schema !== PLAN_SCHEMA || typeof raw.levels !== "object") return emptyPlan(actualLevel);
  return rebase(raw, actualLevel);
}
