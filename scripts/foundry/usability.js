import { MODULE_ID } from "../core/constants.js";
import { isLowResolutionWarning } from "../core/usability.js";

/** Touch devices only: a narrow desktop window keeps the warning. */
const TOUCH_QUERY = "(pointer: coarse)";
const FILTERED = Symbol(`${MODULE_ID}.lowResolutionFilter`);

export function isTouchDevice() {
  return globalThis.matchMedia?.(TOUCH_QUERY).matches ?? false;
}

/**
 * On phones and tablets the mobile shell is the intended interface, so Foundry's
 * warning about a window below 1024x768 is wrong there and covers the shell's tabs.
 * Drops it when it is raised and removes one already shown. Safe to call repeatedly.
 */
export function suppressLowResolutionWarning() {
  if (!isTouchDevice()) return;
  const notifications = globalThis.ui?.notifications;
  if (notifications && !notifications[FILTERED]) {
    notifications[FILTERED] = true;
    for (const method of ["notify", "error", "warn", "info"]) {
      const original = notifications[method];
      if (typeof original !== "function") continue;
      notifications[method] = function (message, ...rest) {
        if (isLowResolutionWarning(message)) return null;
        return original.call(this, message, ...rest);
      };
    }
  }
  for (const el of document.querySelectorAll(".notification")) {
    if (isLowResolutionWarning(el.textContent)) el.remove();
  }
}
