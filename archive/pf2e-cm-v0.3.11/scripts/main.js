import { MODULE_ID } from "./core/constants.js";
import { invalidateCache } from "./core/leveler/feats/feat-cache.js";
import { setRuntimeRoot } from "./core/leveler/context.js";
import * as entry from "./core/entry.js";
import * as plan from "./core/plan.js";
import * as approval from "./core/approval.js";
import { registerSettings, getSetting, SETTING } from "./foundry/settings.js";
import { ensureLevelUpMacro } from "./foundry/macro.js";
import { isActiveGM } from "./foundry/sync.js";
import { MobileShell, isMobileViewport } from "./ui/shell.js";
import { shellAllowed } from "./core/shell-access.js";
import { SetupApp } from "./ui/setup-app.js";
import { TargetApp } from "./ui/target-app.js";
import { SyncApp, promptSyncOnLogin, levelUpDialog } from "./ui/sync-app.js";
import { prepareFeatNames, resetFeatCatalog } from "./foundry/planning.js";
import { schedulePreload } from "./foundry/preload.js";
import { markBabeleReady } from "./foundry/feat-store.js";
import { loadEnglishPrerequisites } from "./foundry/prerequisites-en.js";

// Registered when the module loads, before "ready": Babele may announce itself early.
Hooks.once("babele.ready", markBabeleReady);
import { suppressLowResolutionWarning, watchForLowResolutionWarning } from "./foundry/usability.js";

function rerenderOpenApps() {
  const shell = MobileShell.instance;
  // An open choice picker shows nothing that other updates change; re-rendering would reset the search field.
  if (shell.rendered && !shell.picker) shell.render();
  if (TargetApp.instance?.rendered) TargetApp.instance.render();
  if (SyncApp.instance?.rendered) SyncApp.instance.render();
}

Hooks.once("init", () => {
  // Ported Leveler logic reads game/CONFIG only through this root (scripts/core/leveler/README.md).
  setRuntimeRoot(globalThis);
  registerSettings({ SetupApp, TargetApp, onWorldStateChange: rerenderOpenApps });
  game.modules.get(MODULE_ID).api = {
    open: () => MobileShell.open(),
    openSetup: () => new SetupApp().render({ force: true }),
    openTargets: () => new TargetApp().render({ force: true }),
    /** Macro "Stufenaufstieg" (M3 S2). */
    levelUp: () => levelUpDialog(),
    sync: () => SyncApp.open(),
    /** R4b: change a reached level (GM, needs the world setting reachedEdits). */
    revise: async () => (await import("./ui/revision-app.js")).RevisionApp.open(),
    core: { entry, plan, approval },
  };
  // English prerequisite texts for the checks (the German ones stay for display). Does not block:
  // checks before it arrives behave as before; open windows are redrawn afterwards.
  loadEnglishPrerequisites()
    .then((count) => { if (count > 0) rerenderOpenApps(); })
    .catch((err) => console.error(`${MODULE_ID} |`, err));
});

// The core warning can be raised before or after "ready" and again on every resize.
watchForLowResolutionWarning();
Hooks.once("setup", suppressLowResolutionWarning);

Hooks.once("ready", () => {
  suppressLowResolutionWarning();
  setTimeout(suppressLowResolutionWarning, 1000);
  console.info(`${MODULE_ID} | ready (${game.modules.get(MODULE_ID).version})`);
  if (game.system.id !== "pf2e") {
    ui.notifications.warn(game.i18n.localize("PF2ECM.Error.WrongSystem"));
    return;
  }
  const setupDone = getSetting(SETTING.SETUP).complete;
  if (game.user.isGM && !setupDone) {
    ui.notifications.info(game.i18n.localize("PF2ECM.GM.SetupFirst"));
  }
  // The sync (ADR-003) runs on the active GM's client only: macro once, then the login question.
  if (setupDone && isActiveGM()) {
    ensureLevelUpMacro().catch((err) => console.error(`${MODULE_ID} | macro`, err));
    promptSyncOnLogin().catch((err) => console.error(`${MODULE_ID} | sync prompt`, err));
  }
  if (!game.user.isGM && getSetting(SETTING.AUTO_OPEN) && isMobileViewport()) {
    MobileShell.open();
  }
  // Load the feat catalog in the background, so planning and the GM overview have it when
  // opened. Delayed a little so the world finishes drawing first; with Babele only after it
  // has translated the compendiums, or the session would keep untranslated names. If
  // "babele.ready" does not arrive within 10 s (it may have fired already), load anyway; a
  // later "babele.ready" then discards that result and loads again.
  // Never throws.
  if (setupDone) {
    schedulePreload({
      waitForBabele: Boolean(game.modules.get("babele")?.active && !game.babele?.initialized),
      onBabeleReady: (callback) => Hooks.once("babele.ready", callback),
      isBabeleInitialized: () => game.babele?.initialized === true,
      run: () => {
        // Logged once: whether Babele has this field at all is still to be confirmed in Foundry.
        console.info(`${MODULE_ID} | preload: babele active ${Boolean(game.modules.get("babele")?.active)}, game.babele?.initialized = ${String(game.babele?.initialized)}`);
        return prepareFeatNames();
      },
      // "babele.ready" after a fallback load: drop the possibly untranslated catalog and load again.
      reload: () => {
        console.info(`${MODULE_ID} | babele.ready after the fallback, reloading the feat catalog`);
        resetFeatCatalog();
        invalidateCache();
        return prepareFeatNames();
      },
    });
  }
});

Hooks.on("updateActor", rerenderOpenApps);
Hooks.on("updateUser", rerenderOpenApps);

/** Entry button in the actor sidebar. In v13+ the hook passes an HTMLElement. */
Hooks.on("renderActorDirectory", (_app, element) => {
  const root = element instanceof HTMLElement ? element : element?.[0];
  if (!root || root.querySelector(`.${MODULE_ID}-open`)) return;
  if (!shellAllowed({ isGM: game.user.isGM, isMobile: isMobileViewport() })) return;
  const target = root.querySelector(".header-actions") ?? root.querySelector(".directory-header");
  if (!target) return;
  const button = document.createElement("button");
  button.type = "button";
  button.className = `${MODULE_ID}-open`;
  const icon = document.createElement("i");
  icon.className = "fa-solid fa-mobile-screen";
  icon.setAttribute("inert", "");
  button.append(icon, ` ${game.i18n.localize("PF2ECM.Title")}`);
  button.addEventListener("click", () => MobileShell.open());
  target.append(button);
});
