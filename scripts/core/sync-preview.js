/**
 * Read-only preview of the GM's sync (M3, S1): what bringing one character
 * from its sheet level up to the target level would write, from the owners'
 * plan. Pure: the caller passes the planned levels as planning.js
 * planContext().levels returns them (choices with selection, state).
 *
 * Open choices do not stop the sync (Jules 16.12.2026: set the level anyway,
 * fill the gaps at the next sync); the preview names each of them.
 */

/**
 * { fromLevel, toLevel, reach, invalidAt, levels: [{ level, state, picks, open, desktop, missingChoices }], openCount }
 * picks: choices with a selection; open: required choices without one (or with a missing
 * choice inside the feat); desktop: choices the module cannot plan (chosen on the PC).
 */
/**
 * First planned level from actualLevel + 1 to targetLevel whose plan is invalid, or null.
 * Jules, 16.12.2026: an invalid new level is not applied, so the sync stops below it.
 * levels: [{ level, state }] (planContext().levels) or the plan's levels object.
 */
export function firstInvalidLevel(levels, actualLevel, targetLevel) {
  // A stale entry keeps its last verdict in "state"; invalid counts either way.
  const state = (level) => (Array.isArray(levels) ? levels.find((l) => l.level === level)?.state : levels?.[String(level)]?.state);
  for (let level = actualLevel + 1; level <= targetLevel; level += 1) if (state(level) === "invalid") return level;
  return null;
}

export function syncPreview({ actualLevel, targetLevel, levels = [] }) {
  const byLevel = new Map(levels.map((l) => [l.level, l]));
  const out = [];
  let openCount = 0;
  for (let level = actualLevel + 1; level <= targetLevel; level += 1) {
    const planned = byLevel.get(level) ?? { level, choices: [], state: null };
    const picks = [];
    const open = [];
    const desktop = [];
    for (const c of planned.choices ?? []) {
      if (!c.supported) desktop.push(c);
      else if (c.selection && !c.choiceMissing) picks.push(c);
      else if (!c.optional || c.choiceMissing) open.push(c);
    }
    openCount += open.length;
    out.push({ level, state: planned.state ?? null, picks, open, desktop, missingChoices: planned.missingChoices ?? [] });
  }
  const invalidAt = firstInvalidLevel(levels, actualLevel, targetLevel);
  // What the sync really reaches: below the first invalid level.
  const reach = invalidAt ? invalidAt - 1 : targetLevel;
  return { fromLevel: actualLevel, toLevel: targetLevel, reach, invalidAt, levels: out, openCount };
}
