import { MODULE_ID } from "../core/constants.js";
import { SETTING, getSetting, setSetting } from "./settings.js";

/**
 * Macro "Stufenaufstieg" (M3 S2): created once on the first GM start, for the hotbar. It calls
 * api.levelUp(). A macro the GM deleted is not created again (world setting macroCreated).
 */
export const MACRO_COMMAND = `game.modules.get("${MODULE_ID}").api.levelUp();`;

export async function ensureLevelUpMacro() {
  if (getSetting(SETTING.MACRO_CREATED) === true) return;
  const existing = game.macros.find((m) => m.getFlag?.(MODULE_ID, "levelUp") === true);
  if (!existing) {
    await Macro.create({
      name: game.i18n.localize("PF2ECM.Macro.Name"),
      type: "script",
      img: "icons/svg/upgrade.svg",
      command: MACRO_COMMAND,
      flags: { [MODULE_ID]: { levelUp: true } },
    });
  }
  await setSetting(SETTING.MACRO_CREATED, true);
}
