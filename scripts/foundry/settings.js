import { MODULE_ID } from "../core/constants.js";

export const SETTING = Object.freeze({
  SETUP: "setup",
  APPROVALS: "approvals",
  LEDGER: "levelLedger",
  AUTO_OPEN: "autoOpenOnMobile",
  COMMIT_ENABLED: "commitInModule",
  SYNC_TARGET: "syncTarget",
});

/**
 * World settings are written only by users with the SETTINGS_MODIFY
 * permission (GM and Assistant GM by default). That is why approvals and the
 * level ledger live here and not in actor flags, which every owner can write.
 * See docs/adr/ADR-001-autoritaetsmodell.md.
 */
export function registerSettings({ SetupApp, TargetApp, onWorldStateChange }) {
  game.settings.register(MODULE_ID, SETTING.SETUP, {
    scope: "world",
    config: false,
    type: Object,
    default: { complete: false, revision: 0, completedAt: null },
    onChange: onWorldStateChange,
  });
  game.settings.register(MODULE_ID, SETTING.APPROVALS, {
    scope: "world",
    config: false,
    type: Object,
    default: {},
    onChange: onWorldStateChange,
  });
  game.settings.register(MODULE_ID, SETTING.LEDGER, {
    scope: "world",
    config: false,
    type: Object,
    default: {},
    onChange: onWorldStateChange,
  });
  game.settings.register(MODULE_ID, SETTING.AUTO_OPEN, {
    name: "PF2ECM.Settings.AutoOpen.Name",
    hint: "PF2ECM.Settings.AutoOpen.Hint",
    scope: "client",
    config: true,
    type: Boolean,
    default: true,
  });
  // POC-TXN: the only switch that lets module code write to actors. Off by default.
  game.settings.register(MODULE_ID, SETTING.COMMIT_ENABLED, {
    name: "PF2ECM.Settings.CommitEnabled.Name",
    hint: "PF2ECM.Settings.CommitEnabled.Hint",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    onChange: onWorldStateChange,
  });
  // M3: target level of the GM's sync, see core/target-level.js.
  game.settings.register(MODULE_ID, SETTING.SYNC_TARGET, {
    scope: "world",
    config: false,
    type: Object,
    default: { mode: "group", groupLevel: null, perActor: {} },
    onChange: onWorldStateChange,
  });
  if (TargetApp) {
    game.settings.registerMenu(MODULE_ID, "targetMenu", {
      name: "PF2ECM.Settings.TargetMenu.Name",
      label: "PF2ECM.Settings.TargetMenu.Label",
      hint: "PF2ECM.Settings.TargetMenu.Hint",
      icon: "fa-solid fa-stairs",
      type: TargetApp,
      restricted: true,
    });
  }
  game.settings.registerMenu(MODULE_ID, "setupMenu", {
    name: "PF2ECM.Settings.SetupMenu.Name",
    label: "PF2ECM.Settings.SetupMenu.Label",
    hint: "PF2ECM.Settings.SetupMenu.Hint",
    icon: "fa-solid fa-wand-magic-sparkles",
    type: SetupApp,
    restricted: true,
  });
}

export const getSetting = (key) => game.settings.get(MODULE_ID, key);
export const setSetting = (key, value) => game.settings.set(MODULE_ID, key, value);

/** Settings that only GM-level users may write. */
export function canWriteWorldState(user = game.user) {
  return user.can?.("SETTINGS_MODIFY") ?? user.isGM;
}
