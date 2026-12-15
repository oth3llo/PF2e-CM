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
  // Compendium and player content settings (Leveler settings.js defaults).
  customCompendiums: {},
  additionalFeatCompendiums: "",
  playerAllowCustomFeats: true,
  playerAllowUncommon: true,
  playerAllowRare: false,
  playerAllowUnique: false,
  playerCompendiumAccess: { enabled: false, selections: {} },
  restrictPlayerCompendiumAccess: false,
  // Plan validation (Leveler settings.js default).
  enforceSubclassDedicationRequirement: false,
});

let root = {};
let moduleSettings = { ...LEVELER_SETTING_DEFAULTS };
/** Optional backing store, e.g. world settings this module registers later. */
let store = null;

export function setRuntimeRoot(value) {
  root = value ?? {};
}

export function runtimeRoot() {
  return root;
}

export function setModuleSettings(values = {}) {
  moduleSettings = { ...LEVELER_SETTING_DEFAULTS, ...values };
}

/**
 * Route reads and writes to a store ({ get(key), set(key, value) }). get may
 * return undefined to fall back to the defaults. null restores the in-memory values.
 */
export function setModuleSettingsStore(value) {
  store = value ?? null;
}

/** Change single settings and keep the others (Leveler migrates its compendium setting this way). */
export async function updateModuleSettings(values = {}) {
  // Store first: if it refuses (e.g. no SETTINGS_MODIFY), memory stays consistent with it.
  if (store) for (const [key, value] of Object.entries(values)) await store.set(key, value);
  moduleSettings = { ...moduleSettings, ...values };
}

export function moduleSetting(key) {
  const stored = store?.get(key);
  return stored === undefined ? moduleSettings[key] : stored;
}
