/**
 * Read-only preview of the GM's sync (M3, S1, S2): what bringing one character
 * from its sheet level up to the target level would write, from the owners'
 * plan. Pure: the caller passes the planned levels as planning.js
 * planContext().levels returns them (choices with selection, state).
 *
 * A level is written only when it is complete and valid (Jules, 18.12.2026, replacing the
 * 16.12. rule "set the level anyway"): the sync writes the ready levels from the sheet level
 * up and stops below the first level that is not ready. The preview names the reason.
 */

/**
 * Why a planned level is not ready, or null. planned: one entry of planContext().levels
 * ({ state, choices, missingChoices }); no entry = nothing planned, which is ready only when
 * the level has no required choice.
 * - level-invalid: the plan's verdict is "ungültig"
 * - level-stale: an earlier change makes the stored verdict untrustworthy
 * - level-incomplete: a required choice (or the choice inside a feat) is open
 * Unsupported choices (spells, dual class, mythic, gradual boosts) do not block: the module
 * cannot plan them and Jules' 0.2.3 rule leaves spells to the PC. State "unknown" ("bitte prüfen")
 * does not block either; the GM sees it in the preview.
 * Returns { code, choices } with the open choices (objects) for the message.
 */
export function levelBlocker(planned) {
  if (!planned) return null;
  if (planned.state === "invalid") return { code: "level-invalid", choices: [] };
  if (planned.state === "stale") return { code: "level-stale", choices: [] };
  const open = (planned.choices ?? []).filter((c) => c.supported && (c.choiceMissing || (!c.optional && !c.selection)));
  if (open.length || planned.state === "incomplete" || (planned.missingChoices ?? []).length) {
    return { code: "level-incomplete", choices: open };
  }
  return null;
}

/**
 * First level from actualLevel + 1 to targetLevel that is not ready, or null:
 * { level, code, choices }. levels: planContext().levels (array of { level, state, choices, ... }).
 */
export function firstBlockedLevel(levels, actualLevel, targetLevel) {
  const byLevel = new Map((levels ?? []).map((l) => [l.level, l]));
  for (let level = actualLevel + 1; level <= targetLevel; level += 1) {
    const blocker = levelBlocker(byLevel.get(level));
    if (blocker) return { level, ...blocker };
  }
  return null;
}

/**
 * { fromLevel, toLevel, reach, blockedAt, blocker, levels: [{ level, state, picks, open, desktop, missingChoices }], openCount }
 * picks: choices with a selection; open: required choices without one (or with a missing
 * choice inside the feat); desktop: choices the module cannot plan (chosen on the PC).
 * reach: the level the sync really reaches (below the first level that is not ready).
 */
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
    out.push({ level, state: planned.state ?? null, picks, open, desktop, missingChoices: planned.missingChoices ?? [], rankIssues: planned.rankIssues ?? [] });
  }
  const blocker = firstBlockedLevel(levels, actualLevel, targetLevel);
  return { fromLevel: actualLevel, toLevel: targetLevel, reach: blocker ? blocker.level - 1 : targetLevel, blockedAt: blocker?.level ?? null, blocker, levels: out, openCount };
}
