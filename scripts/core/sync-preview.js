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
 * { fromLevel, toLevel, levels: [{ level, state, picks, open, desktop, missingChoices }], openCount }
 * picks: choices with a selection; open: required choices without one (or with a missing
 * choice inside the feat); desktop: choices the module cannot plan (chosen on the PC).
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
    out.push({ level, state: planned.state ?? null, picks, open, desktop, missingChoices: planned.missingChoices ?? [] });
  }
  return { fromLevel: actualLevel, toLevel: targetLevel, levels: out, openCount };
}
