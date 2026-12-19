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
  if (macro) await placeOnHotbar(macro);
}

/**
 * Puts the macro on the first free slot of the first hotbar page, once per GM user (user flag
 * hotbarPlaced). 0.3.3 only created it in the macro directory, where it is easy to miss. Never
 * throws: a missing slot just leaves the macro in the directory.
 */
async function placeOnHotbar(macro) {
  try {
    const user = game.user;
    if (user.getFlag(MODULE_ID, "hotbarPlaced") === true) return;
    const hotbar = user.hotbar ?? {};
    const onBar = Object.values(hotbar).includes(macro.id);
    if (!onBar) {
      const slot = Array.from({ length: 10 }, (_, i) => i + 1).find((n) => !hotbar[n]);
      if (slot) await user.assignHotbarMacro(macro, slot);
    }
    await user.setFlag(MODULE_ID, "hotbarPlaced", true);
  } catch (err) {
    console.warn(`${MODULE_ID} | hotbar`, err);
  }
}
