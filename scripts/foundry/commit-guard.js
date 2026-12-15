/**
 * Dialog guard for the full level commit (L5).
 *
 * PF2e asks for a choice inside a feat (ChoiceSet.preCreate) with a PickAThingPrompt
 * unless the rule already carries a matching selection. On a phone that dialog
 * would open behind or over the shell. While the guard runs, every such dialog
 * is closed at once and remembered; the commit then rolls back (PF2e treats a
 * closed dialog as "nothing chosen", the item is created anyway).
 *
 * PF2e 8.7.2 builds its classes with keepNames, so the class name stays
 * "PickAThingPrompt" and the hook renderPickAThingPrompt fires (ApplicationV2
 * calls the render hook for every class in the chain). renderApplicationV2 is
 * the safety net; it only reacts to classes whose name ends in "Prompt".
 */

const itemName = (app) => app?.item?.name ?? app?.options?.item?.name ?? app?.options?.name ?? null;

/**
 * Runs fn with the guard on. Returns { result, prompts } where prompts holds the
 * item names of the dialogs that were closed (null when the name is unknown).
 * The hooks are removed in any case; an error in fn is rethrown.
 */
export async function withPromptGuard(fn) {
  const prompts = [];
  const seen = new Set();
  const handler = (app) => {
    if (seen.has(app)) return;
    if (!String(app?.constructor?.name ?? "").endsWith("Prompt")) return;
    seen.add(app);
    try {
      prompts.push(itemName(app));
      const closing = app.close?.({ animate: false });
      closing?.catch?.((err) => console.warn("pf2e-cm | closing a prompt failed", err));
    } catch (err) {
      console.warn("pf2e-cm | closing a prompt failed", err);
    }
  };
  const ids = [
    ["renderPickAThingPrompt", Hooks.on("renderPickAThingPrompt", handler)],
    ["renderApplicationV2", Hooks.on("renderApplicationV2", handler)],
  ];
  try {
    const result = await fn();
    return { result, prompts };
  } finally {
    for (const [name, id] of ids) Hooks.off(name, id);
  }
}
