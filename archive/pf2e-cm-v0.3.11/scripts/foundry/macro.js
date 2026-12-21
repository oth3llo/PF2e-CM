import { MODULE_ID } from "../core/constants.js";
import { SETTING, getSetting, setSetting } from "./settings.js";

/**
 * Macro "Stufenaufstieg" (M3 S2): created once on the first GM start, for the hotbar. It calls
 * api.levelUp(). A macro the GM deleted is not created again (world setting macroCreated).
 */
export const MACRO_COMMAND = `game.modules.get("${MODULE_ID}").api.levelUp();`;

export async function ensureLevelUpMacro() {
  let macro = game.macros.find((m) => m.getFlag?.(MODULE_ID, "levelUp") === true);
  if (!macro && getSetting(SETTING.MACRO_CREATED) !== true) {
    macro = await Macro.create({
      name: game.i18n.localize("PF2ECM.Macro.Name"),
      type: "script",
      img: "icons/svg/upgrade.svg",
      command: MACRO_COMMAND,
      flags: { [MODULE_ID]: { levelUp: true } },
    });
  }
  if (getSetting(SETTING.MACRO_CREATED) !== true) await setSetting(SETTING.MACRO_CREATED, true);
  if (macro) await removeFromHotbar(macro);
}

/**
 * Jules (19.12.2026): the macro stays in the macro directory, not on the hotbar. 0.3.4 placed it on
 * the hotbar (user flag hotbarPlaced); this takes that placement away once. The macro itself and
 * anything the GM put on the hotbar by hand are left alone: only a user whose flag says the module
 * placed it is touched. Never throws.
 */
async function removeFromHotbar(macro) {
  try {
    const user = game.user;
    if (user.getFlag(MODULE_ID, "hotbarPlaced") !== true) return;
    for (const [slot, id] of Object.entries(user.hotbar ?? {})) {
      if (id === macro.id) await user.assignHotbarMacro(null, Number(slot));
    }
    await user.unsetFlag(MODULE_ID, "hotbarPlaced");
  } catch (err) {
    console.warn(`${MODULE_ID} | hotbar`, err);
  }
}
