/**
 * Runtime context for the logic ported from PF2e Leveler.
 *
 * The original code reads Foundry globals (game, CONFIG) directly. In this
 * module scripts/core must not touch them (CLAUDE.md), so every such read goes
 * through runtimeRoot(). The Foundry adapter calls setRuntimeRoot(globalThis)
 * on init; tests pass a stub. Without a root the code behaves as if no
 * Foundry world were loaded (variants off, labels untranslated).
 *
 * moduleSetting() replaces Leveler's own world settings, which this module
 * does not register. Defaults match Leveler 3.13.5.
 */

const LEVELER_SETTING_DEFAULTS = Object.freeze({
  enableDualClassSupport: false,
  ancestralParagon: false,
});

let root = {};
let moduleSettings = { ...LEVELER_SETTING_DEFAULTS };

export function setRuntimeRoot(value) {
  root = value ?? {};
}

export function runtimeRoot() {
  return root;
}

export function setModuleSettings(values = {}) {
  moduleSettings = { ...LEVELER_SETTING_DEFAULTS, ...values };
}

export function moduleSetting(key) {
  return moduleSettings[key];
}
